import {summary} from "./summary.ts"
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { shop, schema, initial, type Database } from "./shop.ts";
const env = process.env,
  port = Number(env.PORT || 4173),
  origin = env.PUBLIC_ORIGIN || "http://localhost:" + port;
const db = new DatabaseSync(env.DB_PATH || "shop.db");
db.exec(`PRAGMA journal_mode=WAL;
${schema}`);
const get = (k: string) => JSON.parse(String(db.prepare("SELECT v FROM store WHERE k=?").get(k)?.v));
for (const [k, v] of Object.entries(initial())) db.prepare("INSERT OR IGNORE INTO store VALUES(?,?)").run(k, JSON.stringify(v));
const check = (x: any, msg = "Провери данните / Invalid input") => {
  if (!x) throw new Error(msg);
};
const rand = () => randomBytes(32).toString("hex"),
  hash = (v: string) => createHash("sha256").update(v).digest("hex");
const limits = new Map<string, number>();
setInterval(() => limits.clear(), 60000).unref();
const adapter: Database = {
  async all(sql,...args){ return db.prepare(sql).all(...args); },
  async get(sql,...args){ return db.prepare(sql).get(...args); },
  async run(sql,...args){ return Number(db.prepare(sql).run(...args).changes); },
  async batch(statements){
    db.exec("BEGIN IMMEDIATE");
    try {
      const changes = statements.map(([sql,...args])=>Number(db.prepare(sql).run(...args).changes));
      db.exec("COMMIT");
      return changes;
    } catch(error) { db.exec("ROLLBACK"); throw error; }
  }
};
export const server = createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'");
  const path = req.url!.split("?")[0];
  if (req.method === "GET") {
    if (path === "/api" && req.url?.startsWith("/api?image=")) {
      const pic = db.prepare("SELECT v FROM store WHERE k=?").get("image:" + req.url.slice(11));
      if (!pic) { res.writeHead(404).end(); return; }
      res.setHeader("Content-Type","image/webp");
      res.end(Buffer.from(String(pic.v),"base64"));
      return;
    }
    const file = path === "/logo.jpg" ? path : /^\/(assets\/[\w.-]+|\w+\.webp)$/.test(path) ? path : "/index.html";
    try {
      const data = await readFile("dist" + file);
      res.setHeader("Content-Type", ({
        "jpg":"image/jpeg", "js": "text/javascript",
        "css": "text/css",
        "webp": "image/webp"
      } as any)[file.split(".").pop()!] || "text/html; charset=utf-8");
      if(file==="/index.html"){
        if(path!=="/"&&!get("products").some((p:any)=>path==="/p/"+p.id))res.statusCode=404
        res.end(summary(data.toString(),path,get("products")))
      }else res.end(data);
    } catch {
      res.writeHead(404).end();
    }
    return;
  }
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  const send = (v: any) => res.end(JSON.stringify(v));
  try {
    check(req.method === "POST" && path === "/api" && req.headers.origin === origin && req.headers["content-type"] === "application/json");
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      check(raw.length < 380000);
    }
    const b = JSON.parse(raw),
      token = hash(req.headers.cookie?.match(/(?:^|; )sid=(\w+)/)?.[1] || "");
    send(await shop({
      db:adapter,b,token,ip:req.socket.remoteAddress||"",secure:origin.startsWith("https:"),
      adminId:env.ADMIN_EMAIL,adminEmail:env.ADMIN_EMAIL,support:env.SUPPORT_EMAIL,
      hash,rand,limits,cookie:value=>res.setHeader("Set-Cookie",value),
      async authenticate(a,e,pw){
      const u = db.prepare("SELECT * FROM users WHERE email=?").get(e),
        salt = String(u?.salt || rand());
      const key = (await promisify(scrypt)(pw, salt, 64)) as Buffer;
      if (a === "register") {
        check(e !== env.ADMIN_EMAIL, "Reserved account");
        check(!u, "Зает имейл / Email taken");
        db.prepare("INSERT INTO users VALUES(?,?,?,?,0)").run(e, salt, key, "{}");
      } else check(u && !u.blocked && timingSafeEqual(key, u.secret as Uint8Array), "Грешен вход / Login failed");
        return e;
      }
    }));
  } catch (e: any) {
    res.statusCode = 400;
    send({
      error: e.code || e instanceof TypeError || e instanceof SyntaxError ? "Грешка / Request failed" : e.message
    });
  }
});
if (env.NODE_ENV !== "test") server.listen(port, "127.0.0.1", () => console.log(origin));