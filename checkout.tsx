import { photo } from "./catalog";
import React, { useEffect, useState } from "react";
import { api, Address, fields, money } from "./ui";
export default function Checkout({
  ctx
}: any) {
  const {
    t,
    d,
    cart,
    setCart,
    product,
    go,
    refresh,
    alert
  } = ctx;
  const [step, next] = useState(0),
    [code, apply] = useState(""),
    [office, choose] = useState(true),
    [quote, set] = useState<any>(),
    [info, details] = useState<any>({}),
    [busy, lock] = useState(false),
    [address, select] = useState(-1),
    [id, done] = useState("");
  useEffect(() => {
    let alive = true;
    set(null);
    if (!d.staticOnly && cart.length) api("quote", {
      items: cart,
      office,
      code
    }).then(v => {
      if (!alive) return;
      if (!v.error) set(v);
      else {
        alert(v.error);
        apply("");
        next(0);
      }
    });
    return () => {
      alive = false;
    };
  }, [cart, office, code, d.staticOnly]);
  if (id) return <div className="panel"><h1>{t("Приета демо поръчка", "Demo order received")} #{id}</h1>{t("Няма да има доставка или плащане.", "No shipment or payment will occur.")}<p><button onClick={() => go("")}>{t("Към магазина", "Shop")}</button></p></div>;
  return <div className="panel"><h1>{step + 1} / 3 · {t(["Количка", "Доставка", "Преглед"], ["Cart", "Delivery", "Review"])[step]}</h1>
{!cart.length ? <button onClick={() => go("all")}>{t("Празна количка · Виж продукти", "Empty cart · Browse")}</button> : <>
{step !== 1 && cart.map((x: any, i: number) => {
        const p = product(x.id);
        function change(q: number) {
          setCart(cart.map((v: any, j: number) => i === j ? {
            ...v,
            q
          } : v).filter((v: any) => v.q));
        }
        if (!p) return <button key={i} onClick={() => change(0)}>{t("Премахни липсващ продукт", "Remove unavailable product")}</button>;
        return <div className="line" key={i}><img src={photo(p)} alt="" /><span>{p.brand} {p.model} · {x.variant}</span>{!step && <button onClick={() => change(x.q - 1)}>−</button>}{x.q}{!step && <><button disabled={x.q >= p.stock} onClick={() => change(x.q + 1)}>+</button><button aria-label="Remove" onClick={() => change(0)}>×</button></>}<b>{money(p.price * x.q)}</b></div>;
      })}
{d.staticOnly ? <p>{t("Само преглед на количката", "Cart preview only")}</p> : <>
{!step && <form className="row" onSubmit={e => {
        e.preventDefault();
        apply(String(fields(e.currentTarget).code).trim());
      }}><input name="code" placeholder={t("Промокод", "Promo code")} defaultValue={code} /><button>{t("Приложи", "Apply")}</button></form>}
{step < 2 && <label>{t("Получаване", "Destination")}<select value={+office} onChange={e => choose(!!+e.target.value)}><option value="1">{t("Офис", "Office")}</option><option value="0">{t("Личен адрес", "Home address")}</option></select></label>}
{quote && <p>{t("Стоки", "Goods")} {money(quote.subtotal)} − {money(quote.discount)} + {t("доставка", "shipping")} {money(quote.shipping)} <strong> = {money(quote.total)}</strong></p>}
<p>{t("Демо магазин. Използвай само измислени данни. Няма реална доставка или плащане.", "Demo store. Use fictional data only. No actual payment or delivery.")}</p>
{step === 0 ? <button className="primary" disabled={!quote} onClick={() => next(1)}>{t("Към доставка", "Delivery")}</button> : step === 1 ? <form onSubmit={e => {
        e.preventDefault();
        details(fields(e.currentTarget));
        next(2);
      }}>
<label>Email<input name="email" required type="email" defaultValue={d.email || info.email} readOnly={!!d.email} /></label>
<select aria-label="Courier" name="courier" defaultValue={info.courier}><option>Econt</option><option>Speedy</option></select>
{!office && d.profile.addresses?.length > 0 && <select aria-label="Address" onChange={e => select(+e.target.value)} defaultValue={address}><option value="-1">—</option>{d.profile.addresses.map((x: any, i: number) => <option key={i} value={i}>{x.street}</option>)}</select>}
<Address key={address + String(office)} t={t} office={office} value={!office && address >= 0 ? d.profile.addresses[address] : info} />
<select aria-label="Payment"><option>{t("Наложен платеж · демо", "Cash on delivery · demo")}</option><option disabled>{t("Карта · неактивно", "Card · unavailable")}</option></select>
<button className="primary" disabled={!quote}>{t("Преглед", "Review")}</button></form> : <form onSubmit={async e => {
        e.preventDefault();
        if (busy) return;
        lock(true);
        try {
          const result = await api("buy", {
            ...info,
            office,
            items: cart,
            code,
            total: quote.total,
            accept: true
          });
          if (result.error) { next(0); return alert(result.error); }
          done(result.id);
          setCart([]);
          refresh();
        } catch (e: any) {
          alert(e.message);
          next(0);
        } finally {
          lock(false);
        }
      }}>
<p>{Object.values(info).join(" · ")} · {office ? t("Офис", "Office") : t("Адрес", "Address")} · COD</p><label><input required type="checkbox" />{t("Разбирам, че поръчката е тестова", "I understand this is a demo")}</label>
<button disabled={busy || !quote} className="primary">{t("Потвърди", "Confirm")}</button></form>}
{step > 0 && <button onClick={() => next(step - 1)}>← {t("Назад", "Back")}</button>}</>}</>}</div>;
}
