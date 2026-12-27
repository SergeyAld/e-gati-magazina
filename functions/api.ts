import { initial, schema, shop, InputError, type Database } from "../shop.ts";

type Result = { results: unknown[]; meta: { changes: number } };
type Statement = {
  bind(...args:unknown[]):Statement;
  first():Promise<any>;
  all():Promise<Result>;
  run():Promise<Result>;
};
type D1 = { prepare(sql:string):Statement; batch(queries:Statement[]):Promise<Result[]> };
type Env = { DB?:D1; ADMIN_EMAIL?:string; ADMIN_PASSWORD?:string; SUPPORT_EMAIL?:string };
const encoder = new TextEncoder();
const hex = (bytes:ArrayBuffer) => Array.from(new Uint8Array(bytes), x=>x.toString(16).padStart(2,"0")).join("");
const rand = () => hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
const hash = async (value:string) => hex(await crypto.subtle.digest("SHA-256",encoder.encode(value)));
async function derive(password:string,salt:string) {
  const key = await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:encoder.encode(salt),iterations:100000},key,256));
}
async function matches(a:string,b:string) {
  const key = await crypto.subtle.generateKey({name:"HMAC",hash:"SHA-256"},false,["sign","verify"]);
  const signature = await crypto.subtle.sign("HMAC",key,encoder.encode(a));
  return crypto.subtle.verify("HMAC",key,signature,encoder.encode(b));
}
const ready = new WeakSet<D1>();
async function connect(db:D1):Promise<Database> {
  const stmt = (sql:string,args:unknown[])=>args.length ? db.prepare(sql).bind(...args) : db.prepare(sql);
  if (!ready.has(db)) {
    const exists = await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='store'").first();
    if (!exists) {
      await db.batch([
        ...schema.split(";").map(s=>s.trim()).filter(Boolean).map(sql=>db.prepare(sql)),
        ...Object.entries(initial()).map(([k,v])=>db.prepare("INSERT OR IGNORE INTO store VALUES(?,?)").bind(k,JSON.stringify(v)))
      ]);
    }
    ready.add(db);
  }
  return {
    get:(sql,...args)=>stmt(sql,args).first(),
    all:async(sql,...args)=>(await stmt(sql,args).all()).results,
    run:async(sql,...args)=>(await stmt(sql,args).run()).meta.changes,
    batch:async statements=>(await db.batch(statements.map(([sql,...args])=>stmt(sql,args)))).map(r=>r.meta.changes)
  };
}
const limits = new Map<string,number>();
let reset = 0;
export async function onRequest({request,env}:{request:Request;env:Env}) {
  const headers = new Headers({"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
  const fail=(status:number,error:string)=>Response.json({error},{status,headers});
  if (!env.DB) return fail(503,"Missing Cloudflare D1 binding DB");
  const url = new URL(request.url);
  try {
    if(request.method==="GET") {
      const id=url.searchParams.get("image");
      if(!id || !/^[a-f0-9]{64}$/.test(id)) return fail(404,"Unknown image");
      const pic=await env.DB.prepare("SELECT v FROM store WHERE k=?").bind("image:"+id).first();
      if(!pic) return fail(404,"Unknown image");
      return new Response(Uint8Array.from(atob(pic.v),c=>c.charCodeAt(0)),{headers:{
        "Content-Type":"image/webp","Cache-Control":"public,max-age=31536000,immutable","X-Content-Type-Options":"nosniff"
      }});
    }
    if(request.method!=="POST" || request.headers.get("Origin")!==url.origin ||
       request.headers.get("Content-Type")!=="application/json") return fail(403,"Forbidden");
    if(Number(request.headers.get("Content-Length"))>380000) return fail(413,"Request too large");
    const reader=request.body?.getReader();
    if(!reader) return fail(400,"Missing body");
    const decoder=new TextDecoder();
    let raw="",size=0;
    for(;;) {
      const {value,done}=await reader.read();
      if(done) break;
      size+=value.length;
      if(size>380000) return fail(413,"Request too large");
      raw+=decoder.decode(value,{stream:true});
    }
    const b=JSON.parse(raw+decoder.decode());
    if(!b || typeof b.action!=="string") return fail(400,"Missing action");
    const db=await connect(env.DB);
    if(Date.now()>reset) { limits.clear(); reset=Date.now()+60000; }
    const adminEmail=env.ADMIN_EMAIL?.trim().toLowerCase();
    const secret=env.ADMIN_PASSWORD;
    // A public registration can never claim this non-email identity.
    const adminId=adminEmail && secret && secret.length>=16 ? "!owner" : undefined;
    const token=await hash(request.headers.get("Cookie")?.match(/(?:^|; *)sid=(\w+)/)?.[1]||"");
    const result=await shop({
      db,b,adminEmail,adminId,support:env.SUPPORT_EMAIL,limits,token,secure:true,
      ip:request.headers.get("CF-Connecting-IP")||"unknown",hash,rand,
      cookie:value=>headers.set("Set-Cookie",value),
      async authenticate(action,email,password) {
        const denied=new InputError("Грешен вход / Login failed");
        if(email===adminEmail) {
          if(!adminId || !secret || action!=="login" || !await matches(password,secret)) throw denied;
          await db.run("INSERT OR IGNORE INTO users VALUES(?,?,?,?,0)",adminId,"","","{}");
          return adminId;
        }
        const user=await db.get("SELECT * FROM users WHERE email=?",email);
        const salt=user?.salt||rand();
        const key=await derive(password,salt);
        if(action==="register") {
          if(user || !await db.run("INSERT OR IGNORE INTO users VALUES(?,?,?,?,0)",email,salt,key,"{}"))
            throw new InputError("Зает имейл / Email taken");
        } else if(!user || user.blocked || !await matches(key,user.secret)) throw denied;
        return email;
      }
    });
    return Response.json(result,{headers});
  } catch(error) {
    if(error instanceof InputError) return fail(400,error.message);
    if(error instanceof SyntaxError) return fail(400,"Invalid JSON");
    console.error("Shop request failed", error instanceof Error ? error.name : "Unknown error");
    return fail(500,"Store unavailable");
  }
}
