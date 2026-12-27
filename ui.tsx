import React, { useEffect, useState } from "react";
const paths = {
  search: "M20 20l-5-5 M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0",
  heart: "M12 21 3 12C-4 3 8 0 12 7c4-7 16-4 9 5Z",
  cart: "M2 3h3l3 13h11l3-10H6M10 20h.1M18 20h.1",
  user: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21c0-10 16-10 16 0",
  menu: "M3 5h18M3 12h18M3 19h18",
  arrow: "M3 12h18m-7-7 7 7-7 7",
  truck: "M1 17V5h13v12H7m7-9h5l4 5v4h-2m-4 0h-3M7 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0M21 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  bolt: "M14 1 3 14h8l-1 9L21 9h-8Z",
  down: "M6 9l6 6 6-6",
  plus: "M12 4v16M4 12h16",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2"
};
export function I({
  n
}: {
  n: keyof typeof paths;
}) {
  return <svg aria-hidden width="21" height="21" viewBox="0 0 24 24" fill={n === "bolt" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={paths[n]} /></svg>;
}
export const money = (c: number) => (c / 100).toFixed(2).replace(".", ",") + " €";
export function Timer({
  end
}: {
  end: number;
}) {
  const [s, set] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.floor((end - s) / 1000));
  return <span className="timer"><I n="clock" />{[Math.floor(left / 3600), Math.floor(left / 60) % 60, left % 60].map(x => String(x).padStart(2, "0")).join(" : ")}</span>;
}
export function fields(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form));
}
export const api = async (action: string, data = {}) => {
  const failure = { error: 'Неуспешна заявка / Request failed' };
  try {
    const response = await fetch("/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, action }),
      signal: AbortSignal.timeout(12000)
    });
    const text = (await response.text()).trim();
    const type = response.headers.get("content-type") || "";
    if (!/^application\/json\b/i.test(type) || !text.startsWith("{")) {
      console.error("Expected a JSON object from /api", action, response.status, type, text.length);
      return failure;
    }
    const value = JSON.parse(text);
    if (!response.ok || value.error) {
      console.error("Store API rejected request", action, response.status);
      return typeof value.error === "string" && value.error ? { error: value.error } : failure;
    }
    if (action === "load" &&
        (!["ps", "cs", "reviews", "best"].every(key => Array.isArray(value[key])) ||
          !value.promo || !value.ps.some((p: { id: number }) => p.id === value.promo.id))) {
      console.error("Invalid catalog returned by /api");
      return failure;
    }
    return value;
  } catch (error) {
    console.error("Failed to fetch or decode /api", action, error);
    return failure;
  }
};
export function Address({
  t,
  office,
  value = {}
}: any) {
  return <>{Object.entries({
      name: t("Име и фамилия", "Full name"),
      phone: t("Телефон", "Phone"),
      city: t("Град", "Town"),
      zip: t("Пощенски код", "Postcode"),
      street: office ? t("Офис и номер", "Office and number") : t("Улица, №, бл., вх., ет., ап.", "Street, number, flat")
    }).map(([k, label]: any) => <label key={k}>{label}<input name={k} required defaultValue={value[k]} pattern={k === "phone" ? "(0|[+]359)[0-9]{8,9}" : k === "zip" ? "[0-9]{4}" : undefined} /></label>)}</>;
}
export function Orders({
  ctx
}: any) {
  const {
    t,
    d,
    save
  } = ctx;
  return <><h2>{t("Поръчки", "Orders")}</h2>{!d.orders.length && "—"}{d.orders.map((o: any) => <details key={o.id}><summary>#{o.id} · {new Date(o.date).toLocaleDateString()} · {money(o.total)} · {t(["Получена", "Подготвя се", "Изпратена", "Доставена", "Отказана"], ["Received", "Preparing", "Sent", "Delivered", "Cancelled"])[o.status]}</summary>
<p>{o.contact} · {o.courier} · {o.office ? "Office" : "Address"} · {Object.values(o.address).join(", ")}</p>
{o.items.map((x: any, i: number) => <p key={i}>{x.model} · {x.variant} × {x.q} · {money(x.q * x.price)}</p>)}
{d.admin && <select aria-label="Status" value={o.status} onChange={e => save("status", {
        id: o.id,
        status: +e.target.value
      })}>{["Received", "Preparing", "Sent", "Delivered", "Cancelled"].map((s, i) => <option key={i} value={i}>{s}</option>)}</select>}</details>)}</>;
}
export function Account({
  ctx
}: any) {
  const {
      d,
      t,
      save,
      go
    } = ctx,
    [reg, set] = useState(false);
  const addresses = d.profile.addresses || [];
  if (!d.email) return <form className="panel narrow" onSubmit={e => {
    e.preventDefault();
    save(reg ? "register" : "login", fields(e.currentTarget));
  }}><h1>{reg ? t("Регистрация", "Register") : t("Вход", "Sign in")}</h1>
<label>Email<input name="email" type="email" required /></label><label>{t("Парола (10+ знака)", "Password (10+ characters)")}<input type="password" name="password" minLength={10} required /></label><button className="primary">{t("Продължи", "Continue")}</button><button type="button" onClick={() => set(!reg)}>{reg ? t("Имам профил", "Sign in") : t("Създай профил", "Create account")}</button></form>;
  return <div className="panel"><h1>{d.profile.name || d.email}</h1><div className="row"><button onClick={() => go("likes")}>♡ {t("Любими", "Wishlist")}</button>{d.admin && <button onClick={() => go("admin")}>Admin</button>}<button onClick={() => save("logout", {})}>{t("Изход", "Logout")}</button></div><Orders ctx={ctx} />
<h2>{t("Настройки", "Settings")}</h2><form onSubmit={e => {
      e.preventDefault();
      save("profile", fields(e.currentTarget));
    }}><input aria-label="Name" name="name" required placeholder={t("Име", "Name")} defaultValue={d.profile.name} /><button>{t("Запази", "Save")}</button></form>
<h2>{t("Адреси", "Addresses")}</h2>{addresses.map((x: any, i: number) => <p key={i}>{Object.values(x).join(", ")} <button aria-label="Delete" onClick={() => save("profile", {
        addresses: addresses.filter((_: any, j: number) => i !== j)
      })}>×</button></p>)}
<details><summary>+ {t("Нов адрес", "New address")}</summary><form onSubmit={e => {
        e.preventDefault();
        save("profile", {
          addresses: [...addresses, fields(e.currentTarget)]
        });
      }}><Address t={t} /><button className="primary">{t("Добави", "Add")}</button></form></details></div>;
}
import { photo, subgroup } from "./catalog";
import { Stock } from "./stock";

async function compress(file: File) {
  if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 10000000) throw Error("JPG, PNG, WebP · max 10 MB");
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 960 / Math.max(img.width,img.height));
  canvas.width = Math.max(1,Math.round(img.width*scale));
  canvas.height = Math.max(1,Math.round(img.height*scale));
  canvas.getContext("2d")!.drawImage(img,0,0,canvas.width,canvas.height);
  img.close();
  for (const q of [.86,.7,.5,.3]) {
    const data = canvas.toDataURL("image/webp",q);
    if (data.startsWith("data:image/webp;") && data.length < 350000) return data.split(",")[1];
  }
  throw Error("Choose a smaller image");
}

function ProductEditor({p,ctx}:any) {
  const {d,save,t,alert} = ctx;
  const [busy,lock] = useState(false);
  return <details className="edit">
    <summary>{p ? <><img width="54" height="54" src={photo(p)} alt=""/>{p.name} · {p.model} <b>{money(p.price)}</b> × {p.stock} <Stock stock={p.stock} t={t}/></> : t("+ Нов продукт","+ Add product")}</summary>
    <form onSubmit={async e=>{
      e.preventDefault();
      const form=e.currentTarget, f=new FormData(form);
      const text=(key:string)=>String(f.get(key)||"").trim();
      const file=f.get("picture") as File;
      lock(true);
      try {
        const ok=await save("products",{
          id:p?.id||0, name:text("name"), en:text("en")||text("name"),
          brand:text("brand"), model:text("model"), variants:text("variants"),
          spec:text("spec"), cat:+text("cat"), sub:text("sub"),
          price:Math.round(+text("price")*100), old:Math.round(+text("old")*100),
          stock:+text("stock"), previousStock:p?.stock,
          picture:file.size ? await compress(file) : undefined
        });
        if(ok) {
          form.reset();
          form.closest("details")!.open=false;
        }
      } catch(err) {alert(String(err));} finally {lock(false);}
    }}>
    <label>{t("Цена","Price")} €<input name="price" type="number" step=".01" min=".01" required defaultValue={p && p.price/100}/></label>
    <label>{t("Количество","Quantity")}<input name="stock" type="number" min="0" required defaultValue={p?.stock}/></label>
    <label>{t("Стара цена","Old price")} €<input name="old" type="number" step=".01" min="0" defaultValue={p && p.old/100}/></label>
    <label>{t("Име","Name")}<input name="name" required defaultValue={p?.name}/></label>
    <label>English<input name="en" defaultValue={p?.en}/></label>
    <label>{t("Марка","Brand")}<input name="brand" required defaultValue={p?.brand}/></label>
    <label>{t("Модел","Model")}<input name="model" required defaultValue={p?.model}/></label>
    <label>{t("Категория","Category")}<select name="cat" defaultValue={p?.cat}>{d.cs.map((c:any)=><option key={c.id} value={c.id}>{t(c.name,c.en)}</option>)}</select></label>
    <label>{t("Подкатегория","Subcategory")}<input name="sub" required list="subs" defaultValue={p && subgroup(p)} placeholder="Клавиатури|Keyboards"/></label>
    <label>{t("Варианти","Variants")}<input name="variants" required defaultValue={p?.variants||"Standard"}/></label>
    <label>{t("Снимка","Photo")}<input type="file" name="picture" required={!p} accept="image/jpeg,image/png,image/webp"/></label>
    <label>{t("Описание","Description")}<textarea name="spec" required maxLength={500} defaultValue={p?.spec}/></label>
    <button className="primary" disabled={busy}>{t("Запази","Save")}</button></form>
  </details>;
}

export function Admin({
  orders,
  ctx
}: any) {
  const {
    d,
    save
  } = ctx;
  const {t, go, refresh} = ctx;
  useEffect(() => {
    if (!orders) return;
    void refresh();
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, 30000);
    return () => clearInterval(timer);
  }, [orders]);
  function edit(action: string, x: any, fresh = false) {
    return <details key={fresh ? "new" : x.id}><summary>{fresh ? "+ New" : x.model || x.name || x.title}</summary><form onSubmit={e => {
        e.preventDefault();
        let data: any = fields(e.currentTarget);
        for (const k in data) if (typeof x[k] === "number") data[k] = +data[k];
        save(action, data);
      }}>{Object.keys(x).map(k => <label key={k}>{k}<input name={k} required readOnly={k === "id" && action !== "promo"} type={typeof x[k] === "number" ? "number" : "text"} defaultValue={fresh ? k === "id" ? 0 : "" : x[k]} /></label>)}<button className="primary">Save</button></form></details>;
  }
  return <div className="panel"><h1>Admin</h1>
<div className="row tabs"><button aria-pressed={!orders} onClick={()=>go("admin")}>{t("Продукти","Products")} · {d.ps.length}</button>
<button data-orders aria-pressed={orders} onClick={()=>go("admin/orders")}>{t("Поръчки","Orders")} · {d.orders.length}</button>
<button onClick={()=>refresh()}>{t("Обнови","Refresh")}</button></div>
{orders ? <><h2>Delivered · {money(d.orders.reduce((v: number, o: any) => v + (o.status === 3 ? o.total : 0), 0))}</h2>
<Orders ctx={ctx} /><h2>Customers</h2>{d.users.map((u: any) => <p key={u.email}>{u.email} {u.email !== d.email && <button onClick={() => save("block", {
        email: u.email,
        blocked: 1 - u.blocked
      })}>{u.blocked ? "Enable" : "Block"}</button>}</p>)}
</> : <>
<datalist id="subs">{Array.from(new Set<string>(d.ps.map(subgroup))).map(g=><option key={g} value={g}/>)}</datalist>
<ProductEditor ctx={ctx}/>
{d.ps.map((p:any)=><ProductEditor key={JSON.stringify(p)} p={p} ctx={ctx}/>)}
<h2>{t("Категории","Categories")}</h2>{edit("categories",d.cs[0],true)}{d.cs.map((c:any)=>edit("categories",c))}
<h2>Campaign · end in Unix ms</h2>{edit("promo",d.promo)}
</>}</div>;
}
