import {summary} from "./summary.ts"
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, scrypt, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { categories, products } from "./seed.ts";
const env = process.env,
  port = Number(env.PORT || 4173),
  origin = env.PUBLIC_ORIGIN || "http://localhost:" + port;
const db = new DatabaseSync(env.DB_PATH || "shop.db");
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS store(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY,salt TEXT,secret BLOB,profile TEXT,blocked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,email TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,email TEXT,data TEXT,status INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS reviews(email TEXT,pid INTEGER,stars INTEGER,body TEXT,PRIMARY KEY(email,pid));
CREATE TABLE IF NOT EXISTS newsletter(email TEXT PRIMARY KEY,stamp INTEGER)`);
const get = (k: string) => JSON.parse(String(db.prepare("SELECT v FROM store WHERE k=?").get(k)?.v));
const put = (k: string, v: any) => db.prepare("REPLACE INTO store VALUES(?,?)").run(k, JSON.stringify(v));
for (const [k, v] of Object.entries({
  categories,
  products,
  promo: {
    code: "GATI10",
    percent: 10,
    title: "Звук без граници",
    en: "Sound without limits",
    id: 1,
    end: Date.now() + 86400000
  }
})) db.prepare("INSERT OR IGNORE INTO store VALUES(?,?)").run(k, JSON.stringify(v));
const check = (x: any, msg = "Провери данните / Invalid input") => {
  if (!x) throw new Error(msg);
};
const str = (v: any, n = 120, min = 1) => {
  check(typeof v === "string" && v.trim().length >= min && v.length <= n);
  return v.trim();
};
const num = (v: any, max = 1000000, min = 0) => {
  check(Number.isSafeInteger(v) && v >= min && v <= max);
  return v;
};
const rand = () => randomBytes(32).toString("hex"),
  hash = (v: string) => createHash("sha256").update(v).digest("hex");
const limits = new Map<string, number>();
setInterval(() => limits.clear(), 60000).unref();
const mail = (v: any) => {
  let e = str(v, 200).toLowerCase();
  check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  return e;
};
function address(b: any) {
  check(/^(\+359|0)\d{8,9}$/.test(b.phone) && /^\d{4}$/.test(b.zip));
  return {
    name: str(b.name),
    city: str(b.city),
    zip: str(b.zip, 4),
    phone: str(b.phone, 14),
    street: str(b.street, 240)
  };
}
export const server = createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'");
  const path = req.url!.split("?")[0];
  if (req.method === "GET") {
    const file = /^\/(assets\/[\w.-]+|\w+\.webp)$/.test(path) ? path : "/index.html";
    try {
      const data = await readFile("dist" + file);
      res.setHeader("Content-Type", ({
        "js": "text/javascript",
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
      check(raw.length < 32000);
    }
    const b = JSON.parse(raw),
      a = b.action,
      token = hash(req.headers.cookie?.match(/(?:^|; )sid=(\w+)/)?.[1] || "");
    const user = db.prepare("SELECT users.email,profile FROM users JOIN sessions USING(email) WHERE token=? AND expires>? AND blocked=0").get(token, Date.now());
    const email = String(user?.email || ""),
      admin = !!email && email === env.ADMIN_EMAIL;
    const ps = get("products"),
      cs = get("categories"),
      promo = get("promo");
    const product = (id: number) => ps.find((p: any) => p.id === id);
    const profile = user ? JSON.parse(String(user.profile)) : {};
    const ip = req.socket.remoteAddress || "";
    const count = (limits.get(ip) || 0) + (a === "login" || a === "register" ? 10 : 1);
    limits.set(ip, count);
    check(count <= 300, "Опитай след минута / Retry in one minute");
    if (a === "load") {
      const orders = db.prepare("SELECT * FROM orders WHERE email=? OR ? ORDER BY rowid DESC").all(email, +admin).map(o => ({
        ...JSON.parse(String(o.data)),
        id: o.id,
        status: o.status
      }));
      const sold: Record<number, number> = {};
      for (const row of db.prepare("SELECT data FROM orders WHERE status<>4").all()) for (const item of JSON.parse(String(row.data)).items) sold[item.id] = (sold[item.id] || 0) + item.q;
      const best = ps.map((p: any) => p.id).sort((a: number, b: number) => (sold[b] || 0) - (sold[a] || 0));
      return send({
        best,
        ps,
        cs,
        promo: {
          ...promo,
          code: admin ? promo.code : undefined
        },
        email,
        admin,
        profile,
        orders,
        support: env.SUPPORT_EMAIL,
        reviews: db.prepare("SELECT pid,stars,body FROM reviews").all(),
        users: admin ? db.prepare("SELECT email,blocked FROM users").all() : []
      });
    }
    if (a === "login" || a === "register") {
      const e = mail(b.email),
        pw = str(b.password, 128, 10);
      check(pw === b.password);
      const u = db.prepare("SELECT * FROM users WHERE email=?").get(e),
        salt = String(u?.salt || rand());
      const key = (await promisify(scrypt)(pw, salt, 64)) as Buffer;
      if (a === "register") {
        check(e !== env.ADMIN_EMAIL, "Reserved account");
        check(!u, "Зает имейл / Email taken");
        db.prepare("INSERT INTO users VALUES(?,?,?,?,0)").run(e, salt, key, "{}");
      } else check(u && !u.blocked && timingSafeEqual(key, u.secret as Uint8Array), "Грешен вход / Login failed");
      const sid = rand();
      db.prepare("DELETE FROM sessions WHERE token=? OR expires<=?").run(token, Date.now());
      db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hash(sid), e, Date.now() + 604800000);
      res.setHeader("Set-Cookie", "sid=" + sid + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800" + (origin.startsWith("https:") ? "; Secure" : ""));
    } else if (a === "logout") db.prepare("DELETE FROM sessions WHERE token=?").run(token);else if (a === "subscribe" || a === "unsubscribe") {
      const e = mail(b.email);
      if (a === "subscribe") db.prepare("REPLACE INTO newsletter VALUES(?,?)").run(e, Date.now());else db.prepare("DELETE FROM newsletter WHERE email=?").run(e);
    } else if (a === "quote" || a === "buy") {
      check(Array.isArray(b.items) && b.items.length && b.items.length <= 100);
      let subtotal = 0;
      const items = b.items.map((x: any) => {
        const p = product(x.id),
          q = num(x.q, 99, 1);
        check(p && p.stock >= q && p.variants.split(",").includes(x.variant), "Недостатъчна наличност / Check stock");
        p.stock -= q;
        subtotal += p.price * q;
        return {
          id: p.id,
          model: p.brand + " " + p.model,
          variant: x.variant,
          q,
          price: p.price
        };
      });
      if (b.code) check(b.code === promo.code && promo.percent, "Невалиден код / Invalid code");
      const discount = b.code ? Math.round(subtotal * promo.percent / 100) : 0,
        shipping = subtotal - discount >= 7500 ? 0 : b.office ? 350 : 550;
      const quote = {
        subtotal,
        discount,
        shipping,
        total: subtotal - discount + shipping
      };
      if (a === "quote") return send(quote);
      check(b.total === quote.total && ["Econt", "Speedy"].includes(b.courier) && typeof b.office === "boolean" && b.accept === true);
      const id = rand().slice(0, 12);
      db.exec("BEGIN IMMEDIATE");
      try {
        put("products", ps);
        db.prepare("INSERT INTO orders(id,email,data) VALUES(?,?,?)").run(id, email || null, JSON.stringify({
          ...quote,
          items,
          date: Date.now(),
          address: address(b),
          contact: email || mail(b.email),
          courier: b.courier,
          office: b.office
        }));
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      return send({
        id
      });
    } else {
      check(user, "Влез в профила / Sign in");
      if (a === "profile") {
        if (b.addresses) {
          check(Array.isArray(b.addresses) && b.addresses.length <= 10);
          profile.addresses = b.addresses.map(address);
        }
        if (b.likes) {
          check(Array.isArray(b.likes) && b.likes.every(product));
          profile.likes = b.likes;
        }
        if (b.name !== undefined) profile.name = str(b.name);
        db.prepare("UPDATE users SET profile=? WHERE email=?").run(JSON.stringify(profile), email);
      } else if (a === "review") {
        check(product(b.pid));
        db.prepare("REPLACE INTO reviews VALUES(?,?,?,?)").run(email, b.pid, num(b.stars, 5, 1), str(b.body, 800));
      } else {
        check(admin, "Няма достъп / Forbidden");
        if (a === "block") {
          check(b.email !== email);
          db.prepare("UPDATE users SET blocked=? WHERE email=?").run(num(b.blocked, 1), mail(b.email));
          db.prepare("DELETE FROM sessions WHERE email=?").run(b.email);
        } else if (a === "status") db.prepare("UPDATE orders SET status=? WHERE id=?").run(num(b.status, 4), str(b.id));else if (a === "promo") {
          check(product(b.id));
          put("promo", {
            id: b.id,
            title: str(b.title, 45),
            en: str(b.en, 45),
            code: str(b.code, 24),
            percent: num(b.percent, 90),
            end: num(b.end, 1e13)
          });
        } else {
          check(["categories", "products"].includes(a));
          const list = a === "products" ? ps : cs,
            id = b.id ? num(b.id) : list.length + 1;
          check(id > 0 && id <= list.length + 1);
          let row: any = {
            id,
            name: str(b.name),
            en: str(b.en)
          };
          if (a === "products") {
            check(cs.some((c: any) => c.id === b.cat));
            row = {
              ...row,
              brand: str(b.brand),
              model: str(b.model),
              cat: b.cat,
              image: num(b.image, 16, 1),
              price: num(b.price, 10000000, 1),
              old: num(b.old, 10000000),
              stock: num(b.stock),
              spec: str(b.spec, 500),
              variants: str(b.variants)
            };
            check(row.variants.split(",").every((s: string) => s.trim()));
          }
          list[id - 1] = row;
          put(a, list);
        }
      }
    }
    send({
      ok: true
    });
  } catch (e: any) {
    res.statusCode = 400;
    send({
      error: e.code || e instanceof TypeError || e instanceof SyntaxError ? "Грешка / Request failed" : e.message
    });
  }
});
if (env.NODE_ENV !== "test") server.listen(port, "127.0.0.1", () => console.log(origin));