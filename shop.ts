import { categories, products } from "./seed.ts";
export const schema = `CREATE TABLE IF NOT EXISTS store(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY,salt TEXT,secret BLOB,profile TEXT,blocked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,email TEXT,expires INTEGER);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,email TEXT,data TEXT,status INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS reviews(email TEXT,pid INTEGER,stars INTEGER,body TEXT,PRIMARY KEY(email,pid));
CREATE TABLE IF NOT EXISTS newsletter(email TEXT PRIMARY KEY,stamp INTEGER)`;
export const initial = () => ({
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
});
export class InputError extends Error {}
const check = (x: any, msg = "Провери данните / Invalid input") => {
  if (!x) throw new InputError(msg);
};
const str = (v: any, n = 120, min = 1): string => {
  check(typeof v === "string" && v.trim().length >= min && v.length <= n);
  return v.trim();
};
const num = (v: any, max = 1000000, min = 0) => {
  check(Number.isSafeInteger(v) && v >= min && v <= max);
  return v;
};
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

export type Database = {
  get(sql:string,...args:any[]):Promise<any>;
  all(sql:string,...args:any[]):Promise<any[]>;
  run(sql:string,...args:any[]):Promise<number>;
  batch(statements:[string,...any[]][]):Promise<number[]>;
};
export async function shop({db,b,token,ip,secure,adminId,adminEmail,support,authenticate,hash,rand,cookie,limits}:{
  db:Database; b:any; token:string; ip:string; secure:boolean;
  adminId?:string; adminEmail?:string; support?:string;
  authenticate:(action:string,email:string,password:string)=>Promise<string>;
  hash:(value:string)=>Promise<string>|string; rand:()=>string;
  cookie:(value:string)=>void; limits:Map<string,number>;
}) {
    const a=b.action;

    const user = await db.get("SELECT users.email,profile FROM users JOIN sessions USING(email) WHERE token=? AND expires>? AND blocked=0",token, Date.now());
    const email = String(user?.email || ""),
      admin = !!email && email === adminId;
    const values = new Map((await db.all("SELECT k,v FROM store WHERE k IN ('products','categories','promo')")).map(r=>[r.k,r.v]));
    const get = (k:string)=>JSON.parse(values.get(k));
    const ps = get("products"),
      cs = get("categories"),
      promo = get("promo");
    const product = (id: number) => ps.find((p: any) => p.id === id);
    const profile = user ? JSON.parse(String(user.profile)) : {};

    const count = (limits.get(ip) || 0) + (a === "login" || a === "register" ? 10 : 1);
    limits.set(ip, count);
    check(count <= 300, "Опитай след минута / Retry in one minute");
    if (a === "load") {
      const orders = (await db.all("SELECT * FROM orders WHERE email=? OR ? ORDER BY rowid DESC",email, +admin)).map(o => ({
        ...JSON.parse(String(o.data)),
        id: o.id,
        status: o.status
      }));
      const sold: Record<number, number> = {};
      for (const row of (await db.all("SELECT data FROM orders WHERE status<>4"))) for (const item of JSON.parse(String(row.data)).items) sold[item.id] = (sold[item.id] || 0) + item.q;
      const best = ps.map((p: any) => p.id).sort((a: number, b: number) => (sold[b] || 0) - (sold[a] || 0));
      return {
        best,
        ps,
        cs,
        promo: {
          ...promo,
          code: admin ? promo.code : undefined
        },
        email: admin ? adminEmail : email,
        admin,
        profile,
        orders,
        support,
        reviews: (await db.all("SELECT pid,stars,body FROM reviews")),
        users: admin ? await db.all("SELECT email,blocked FROM users WHERE email<>?",email) : []
      };
    }
    if (a === "login" || a === "register") {
      const e = mail(b.email),
        pw = str(b.password, 128, 10);
      check(pw === b.password);
      const identity = await authenticate(a,e,pw);
      const sid = rand();
      await db.run("DELETE FROM sessions WHERE token=? OR expires<=?",token,Date.now());
      await db.run("INSERT INTO sessions VALUES(?,?,?)",await hash(sid),identity,Date.now()+604800000);
      cookie("sid=" + sid + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800" + (secure ? "; Secure" : ""));
    } else if (a === "logout") await db.run("DELETE FROM sessions WHERE token=?",token);else if (a === "subscribe" || a === "unsubscribe") {
      const e = mail(b.email);
      if (a === "subscribe") await db.run("REPLACE INTO newsletter VALUES(?,?)",e, Date.now());else await db.run("DELETE FROM newsletter WHERE email=?",e);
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
      if (a === "quote") return quote;
      check(b.total === quote.total && ["Econt", "Speedy"].includes(b.courier) && typeof b.office === "boolean" && b.accept === true);
      const id = rand().slice(0, 12);
      // Compare the catalog snapshot inside the same transaction as the order.
      const data = JSON.stringify({
        ...quote, items, date: Date.now(), address: address(b),
        contact: admin ? adminEmail : email || mail(b.email), courier: b.courier, office: b.office
      });
      const snapshot = values.get("products");
      const changes = await db.batch([
        ["INSERT INTO orders(id,email,data) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM store WHERE k='products' AND v=?)",id,email||null,data,snapshot],
        ["UPDATE store SET v=? WHERE k='products' AND v=?",JSON.stringify(ps),snapshot]
      ]);
      check(changes[0]===1, "Наличността се промени / Stock changed. Refresh and retry.");
      return {
        id
      };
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
        await db.run("UPDATE users SET profile=? WHERE email=?",JSON.stringify(profile), email);
      } else if (a === "review") {
        check(product(b.pid));
        await db.run("REPLACE INTO reviews VALUES(?,?,?,?)",email, b.pid, num(b.stars, 5, 1), str(b.body, 800));
      } else {
        check(admin, "Няма достъп / Forbidden");
        if (a === "block") {
          check(mail(b.email) !== email);
          await db.run("UPDATE users SET blocked=? WHERE email=?",num(b.blocked, 1), mail(b.email));
          await db.run("DELETE FROM sessions WHERE email=?",b.email);
        } else if (a === "status") await db.run("UPDATE orders SET status=? WHERE id=?",num(b.status, 4), str(b.id));else if (a === "promo") {
          check(product(b.id));
          await db.run("UPDATE store SET v=? WHERE k='promo'", JSON.stringify({
            id: b.id,
            title: str(b.title, 45),
            en: str(b.en, 45),
            code: str(b.code, 24),
            percent: num(b.percent, 90),
            end: num(b.end, 1e13)
          }));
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
            check(list[id-1] || b.picture, "Product image required");
            if (list[id-1]) check(b.previousStock === list[id-1].stock, "Stock changed. Refresh and retry.");
            check(cs.some((c: any) => c.id === b.cat));
            row = {
              ...row,
              brand: str(b.brand),
              model: str(b.model),
              cat: b.cat,
              image: list[id-1]?.image || 1,
              sub: str(b.sub, 90),
              photo: list[id-1]?.photo,
              price: num(b.price, 10000000, 1),
              old: num(b.old, 10000000),
              stock: num(b.stock),
              spec: str(b.spec, 500),
              variants: str(b.variants).split(",").map(v=>v.trim()).join(",")
            };
            check(row.variants.split(",").every((s: string) => s.trim()));
          }
          if (a === "products" && b.picture) {
            check(typeof b.picture==="string" && b.picture.length<=350000 && /^UklGR[A-Za-z0-9+/=]+$/.test(b.picture) && atob(b.picture).slice(8,12)==="WEBP");
            row.photo = rand();

          }
          const previous = list[id-1];
          list[id - 1] = row;
          const snapshot = values.get(a);
          const statements: [string,...any[]][] = [];
          if (a === "products" && b.picture) {
            statements.push(["INSERT INTO store SELECT ?,? WHERE EXISTS(SELECT 1 FROM store WHERE k=? AND v=?)",
              "image:"+row.photo,b.picture,a,snapshot]);
            if (previous?.photo) statements.push(["DELETE FROM store WHERE k=? AND EXISTS(SELECT 1 FROM store WHERE k=? AND v=?)",
              "image:"+previous.photo,a,snapshot]);
          }
          statements.push(["UPDATE store SET v=? WHERE k=? AND v=?", JSON.stringify(list),a,snapshot]);
          check((await db.batch(statements)).at(-1) === 1,"Refresh and retry");
        }
      }
    }
    return {ok: true};
}
