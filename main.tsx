import { photo, subgroup } from "./catalog";
import { Stock } from "./stock";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { I, Timer, money, api, fields, Account, Admin } from "./ui";
import Checkout from "./checkout";
import "./style.css";
import { stored, persist, read } from "./storage";
import { categories, products } from "./seed";

// Only HTML produced by the Node server advertises its API.
const connected = location.hostname.endsWith(".pages.dev") || !!document.querySelector('meta[name="shop-api"][content="/api"]');
const catalog = {
  staticOnly: true, ps: products, cs: categories, reviews: [],
  best: products.map(p => p.id),
  promo: { id: 1, title: "Звук без граници", en: "Sound without limits", end: 0 }
};
function route(){
  if(!location.hash)return location.pathname.slice(1)
  try{return decodeURIComponent(location.hash.slice(1))}catch{return ""}
}
function App() {
  const [d, data] = useState<any>(),
    [page, nav] = useState(route),
    [en, lang] = useState(stored("lang") === "en"),
    [menu, toggle] = useState(false),
    [q, query] = useState(""),
    [toast, alert] = useState(""),
    [cart, items] = useState<any[]>(() => read("cart")),
    [likes, wish] = useState<number[]>(() => read("likes")),
    [recent, view] = useState<number[]>(() => read("recent")),
    [slide, show] = useState(0);
  const t = (bg: any, eng: any) => en ? eng : bg;
  function go(s: string) {
    if(!s&&location.pathname!=="/"){location.assign("/");return}
    location.hash = encodeURIComponent(s);
    toggle(false);
    query("");
    window.scrollTo(0, 0);
  }
  async function refresh() {
    try {
      const v = connected ? await api("load") : catalog;
      if (v.error) {
        data(catalog);
        return;
      }
      data(v);
      if (v.email) wish(v.profile.likes || []);else wish(read("likes"));
    } catch (e: any) {
      console.error("Store initialization failed", e);
      data(catalog);
    }
  }
  async function save(a: string, b: any) {
    try {
      const result = await api(a, b);
      if (result.error) return alert(result.error);
      await refresh();
      alert(t("Готово", "Done"));
      return true;
    } catch (e: any) {
      alert(e.message);
    }
  }
  useEffect(() => {
    refresh();
    window.onhashchange = () => {
      nav(route());
      window.scrollTo(0, 0);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "bg";
    persist("lang", en ? "en" : "bg");
  }, [en]);
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => alert(""), 3200);
      return () => clearTimeout(id);
    }
  }, [toast]);
  useEffect(() => {
    if (!stored("noHistory") && page.startsWith("p/") && d?.ps.some((p: any) => p.id === +page.slice(2))) {
      let id = +page.slice(2);
      view(old => {
        let v = [id, ...old.filter(i => i !== id)].slice(0, 10);
        persist("recent", v);
        return v;
      });
    }
  }, [page, !!d]);
  if (!d) return <p>{toast || "E-GATI MAGAZINA…"}</p>;
  const {
    ps,
    cs,
    promo
  }: {
    ps: any[];
    cs: any[];
    promo: any;
  } = d;
  const name = (p: any) => t(p.name, p.en),
    title = (p: any) => name(p) + " " + p.brand + " " + p.model,
    product = (id: number) => ps.find(p => p.id === id);
  function setCart(v: any[]) {
    items(v);
    persist("cart", v);
  }
  function add(p: any, variant = p.variants.split(",")[0]) {
    const index = cart.findIndex(x => x.id === p.id && x.variant === variant);
    if (cart.reduce((n, x) => n + (x.id === p.id ? x.q : 0), 0) >= p.stock) return alert(t("Лимит на наличността", "Stock limit"));
    setCart(index < 0 ? [...cart, {
      id: p.id,
      q: 1,
      variant
    }] : cart.map((x, i) => i === index ? {
      ...x,
      q: x.q + 1
    } : x));
    alert(t("Добавено в количката", "Added to cart"));
  }
  function like(p: any) {
    const next = likes.includes(p.id) ? likes.filter(x => x !== p.id) : [...likes, p.id];
    if (d.email) save("profile", {
      likes: next
    });else {
      wish(next);
      persist("likes", next);
    }
  }
  const ctx = {
    t,
    d,
    likes,
    cart,
    setCart,
    product,
    go,
    refresh,
    alert,
    save,
    add,
    name,
    title,
    like
  };
  const match = (s: string) => ps.filter(p => [p.brand, p.model, p.name, p.en, p.spec].join(" ").toLowerCase().includes(s.trim().toLowerCase()));
  const deals = ps.filter(p => p.old > p.price),
    latest = ps.slice().reverse(),
    brands = [...new Set(ps.map(p => p.brand))];
  const hits = d.best.map(product);
  const rec = ps.filter(p => recent.some(id => product(id)?.cat === p.cat) && !recent.includes(p.id));
  const picks = [...new Set([...rec, ...ps.slice(5), ...ps])];
  const links: any = {
    all: t("Всички продукти", "All products"),
    deals: t("Промоции", "Deals"),
    new: t("Нови продукти", "New arrivals"),
    best: t("Най-продавани", "Bestsellers"),
    picks: t("Подбрано за теб", "For you"),
    likes: t("Любими", "Wishlist"),
    recent: t("Последно разгледани", "Recently viewed")
  };
  const lists: any = {
    all: ps,
    deals,
    new: latest,
    best: hits,
    picks,
    likes: ps.filter(p => likes.includes(p.id)),
    recent: recent.map(product).filter(Boolean)
  };
  const [kind, key] = page.split(/\/(.*)/);
  const category = cs.find(c => c.id === +key);
  const list = lists[page] instanceof Array ? lists[page] : kind === "cat" ? ps.filter(p => p.cat === +key || (+key === 1 && p.cat === 3 && [5,6].includes(p.id))) : kind === "brand" ? ps.filter(p => p.brand === key) : kind === "search" ? match(key || "") : null;
  const heading = list ? links[page] || (category && kind === "cat" ? name(category) : key) : "";
  document.title = (kind === "p" && product(+key) ? title(product(+key)) : heading || t("Техника и забавление", "Tech & entertainment")) + " | E-GATI MAGAZINA";
  const info: any = {
    privacy: t(["Поверителност", "Профилът, адресите, мненията и тестовите поръчки се пазят на сървъра. Не въвеждай лични данни. За изтриване се обърни към оператора."], ["Privacy", "Accounts, addresses, reviews and demo orders are stored on the store server. Use fictional information. Contact the operator for deletion."]),
    cookies: t(["Бисквитки", "Само сесията за вход използва бисквитка. Количката, езикът, историята и любимите се запазват в браузъра. Няма рекламно проследяване."], ["Cookies", "Only login uses a cookie. Cart, language, history and favorites use browser storage. No ad tracking."]),
    terms: t(["Общи условия", "Тестова среда с примерни продукти и цени. Поръчките не създават договор и не се изпълняват."], ["Terms", "Sample products and prices. Orders are simulated and create no contract."]),
    returns: t(["Връщане и възстановяване", "Няма реални плащания или пратки. За анулиране на тестова поръчка изпрати номера ѝ до оператора."], ["Returns and refunds", "No money or goods are exchanged. Contact the operator with your demo order number for cancellation."]),
    contact: t(["Контакти", d.support || "Демо среда · обслужването все още не е активно."], ["Contact", d.support || "Support is not connected in this demo."]),
    delivery: t(["Доставка", "Примерни тарифи за Еконт и Спиди · офис 3,50 €, адрес 5,50 €. Безплатно от 75 € след отстъпки."], ["Shipping", "Example Econt and Speedy rates · office €3.50, home €5.50. Free from €75 after discounts."])
  };
  const logo = <a className="logo" href="/"><img src="/logo.jpg" alt="Е-ГАТИ МАГАЗИНА" /></a>;
  const link = (s: string, label?: any) => <a key={s} href={s?"#" + encodeURIComponent(s):"/"} onClick={() => toggle(false)}>{label || links[s]}</a>;
  const gallery = (values: any[]) => <div className="grid">{values.map(p => <Card p={p} ctx={ctx} key={p.id} />)}</div>;
  function section(s: string) {
    return <section><div className="row heading"><h2>{s === "deals" ? <><I n="bolt" />{t("Светкавични оферти", "Flash deals")}</> : links[s]}</h2>{s === "deals" && <Timer end={promo.end} />}{link(s, <>{t("Виж всички", "View all")} <I n="arrow" /></>)}</div>{gallery(lists[s].slice(0, 5))}</section>;
  }
  const hero = product([promo.id, 2, 3][slide]);
  const catBar = (categories: any[]) => categories.map(c => link("cat/" + c.id, name(c)));
  return <div onKeyDown={e => {
    if (e.key === "Escape") {
      toggle(false);
      query("");
    }
  }}>
 <div className="notice"><div className="wrap row"><button onClick={() => go("delivery")}><I n="truck" />{t("Безплатна доставка от 75 €", "Free delivery from €75")}</button><span />{link("contact", info.contact[0])}<button onClick={() => lang(!en)}>{en ? "EN / BG" : "BG / EN"}</button></div></div>
 {d.staticOnly && <div className="wrap">{t("Демо каталог · Поръчките и профилите са недостъпни.", "Demo catalog · Orders and accounts are unavailable.")}</div>}
 <header><div className="wrap row top">{logo}<form role="search" onSubmit={e => {
          e.preventDefault();
          go(q ? "search/" + q : "all");
        }}><input type="search" aria-label="Search" value={q} onChange={e => {
            toggle(false);
            query(e.target.value);
          }} placeholder={t("Търси продукти, марки и категории…", "Search products, brands and categories…")} /><button aria-label="Search"><I n="search" /></button>
 {q && <div className="suggest">{cs.filter(c => name(c).toLowerCase().includes(q.toLowerCase())).map(c => <button type="button" key={c.id} onClick={() => go("cat/" + c.id)}>{name(c)}</button>)}{match(q).slice(0, 5).map(p => <button key={p.id} type="button" onClick={() => go("p/" + p.id)}><img alt="" src={photo(p)} />{title(p)} · {money(p.price)}</button>)}<button>{t("Резултати", "Results")} ({match(q).length})</button></div>}</form>
 {(["account", "likes", "cart"] as const).map((s, i) => <button key={s} aria-label={s} onClick={() => go(s)}><I n={i === 0 ? "user" : i === 1 ? "heart" : "cart"} /><span>{[t("Профил", "Account"), links.likes, t("Количка", "Cart")][i]}</span>{i === 2 && <b>{cart.reduce((n, x) => n + x.q, 0)}</b>}</button>)}</div>
 <nav className="wrap row"><button aria-expanded={menu} onClick={() => {
          toggle(!menu);
          query("");
        }}><I n="menu" />{t("Категории", "Categories")}<I n="down" /></button>{link("deals", <><I n="bolt" />{links.deals}</>)}{catBar(cs.slice(0, 5))}{link("new")}{menu && <div className="mega">{link("all")}{catBar(cs)}{link("deals")}</div>}</nav></header>
 <main className="wrap" onClick={() => {
      toggle(false);
      if (q) query("");
    }}>
 {!page ? <><div className={"hero slide" + slide}>{slide !== 0 || hero.photo || hero.image !== 1 ? <img src={photo(hero)} alt="" /> : null}
 <div className="copy"><small>{hero.brand} {hero.model}</small><h1>{slide ? name(hero) : t(promo.title, promo.en)}</h1><p>{slide ? hero.spec : t("Потопи се в любимата си музика.", "Immerse yourself in your favorite music.")}</p><button className="lime" onClick={() => go("p/" + hero.id)}>{t("Виж офертата", "See offer")} <I n="arrow" /></button></div>
 <div className="dots">{[0, 1, 2].map(i => <button aria-label={"Slide " + (i + 1)} key={i} className={slide === i ? "active" : ""} onClick={() => show(i)} />)}</div><div className="arrows">{[-1, 1].map(x => <button aria-label={x === 1 ? "Next" : "Previous"} key={x} onClick={() => show((slide + x + 3) % 3)}><I n="arrow" /></button>)}</div></div>
 <div className="cats">{cs.slice(0, 8).map(c => {
            const p = ps.find(p => p.cat === c.id);
            return <button key={c.id} onClick={() => go("cat/" + c.id)}>{p && <img src={photo(p)} alt="" />}{name(c)}</button>;
          })}</div>
 {promo.end > Date.now() && section("deals")}{section("best")}
 <button className="season" onClick={() => go("cat/10")}>{t("Сезонът на подаръците", "Gift season")} <I n="arrow" /><img loading="lazy" src="/15.webp" alt="" /></button>
 {section("new")}<div className="brands">{brands.slice(0, 7).map(b => link("brand/" + b, b))}</div>{section("picks")}{recent.length > 0 && section("recent")}</> : <>
 <p>{link("", t("Начало", "Home"))} / {heading || info[page]?.[0] || "E-GATI"}</p>
 {list ? <Catalog key={page} {...{
          list,
          sidebar: kind === "cat",
          heading,
          gallery,
          t
        }} /> : kind === "p" && product(+key) ? <Detail key={key} ctx={ctx} p={product(+key)} gallery={gallery} /> : page === "account" ? d.staticOnly ? <p>{t("Профилите изискват връзка със сървъра.", "Accounts require the store server.")}</p> : <Account ctx={ctx} /> : (page === "admin" || page === "admin/orders") && d.admin ? <Admin ctx={ctx} orders={page === "admin/orders"} /> : page === "cart" ? <Checkout ctx={ctx} /> : <div className="panel"><h1>{info[page]?.[0] || 404}</h1>{info[page]?.[1]}{page === "cookies" && <p><button className="primary" onClick={() => {
              persist("recent", null);
              view([]);
              persist("noHistory", "1");
              alert("OK");
            }}>{t("Изключи и изчисти историята", "Disable and clear history")}</button><button onClick={() => {
              persist("noHistory", null);
              alert("OK");
            }}>{t("Включи историята", "Enable history")}</button></p>}</div>}</>}
 </main>
 <aside className="wrap brands">{["delivery", "returns", "contact"].map(k => link(k, info[k][0]))}</aside>
 <footer><div className="wrap"><div className="row">{logo}{!d.staticOnly && <><b>{t("Новини и оферти · демо", "Offers · demo")}</b><form className="row" onSubmit={e => {
            e.preventDefault();
            save((e.nativeEvent as SubmitEvent).submitter!.id, fields(e.currentTarget));
          }}><input required type="email" placeholder="Email" name="email" /><button className="lime" id="subscribe">{t("Абонирай ме", "Subscribe")}</button><button id="unsubscribe">{t("Отписване", "Unsubscribe")}</button></form></>}</div><div className="foot">{Object.keys(info).map(k => link(k, info[k][0]))}{link("account", t("Моите поръчки", "Orders"))}{link("all")}</div><small>© 2026 E-GATI MAGAZINA · {t("Демо магазин с примерни продукти", "Demo store with sample products")}</small></div></footer>
 {toast && <div role="status">{toast}</div>}</div>;
}
function Card({
  p,
  ctx
}: any) {
  const {
    t,
    title,
    d,
    likes,
    like,
    add
  } = ctx;
  const ratings = d.reviews.filter((r: any) => r.pid === p.id);
  return <article><button aria-label="Favorite" className={likes.includes(p.id) ? "liked" : ""} onClick={() => like(p)}><I n="heart" /></button>
<a href={"/p/" + p.id}>{p.old > p.price && <small>−{Math.round(100 - p.price * 100 / p.old)}%</small>}<img loading="lazy" src={photo(p)} alt={p.model} /><em>{p.brand}</em><Stock stock={p.stock} t={t} /><h3>{title(p)}</h3></a>
{ratings.length > 0 && <span>★ {(ratings.reduce((s: number, r: any) => s + r.stars, 0) / ratings.length).toFixed(1)} ({ratings.length})</span>}
<div className="row"><strong>{p.old > p.price && <del>{money(p.old)}</del>}{money(p.price)}</strong><button className="primary" aria-label="Add" disabled={!p.stock} onClick={() => add(p)}>{p.stock ? <I n="cart" /> : t("Изчерпан", "Sold out")}</button></div></article>;
}
function Catalog({
  sidebar,
  list,
  heading,
  gallery,
  t
}: any) {
  const [sort, order] = useState(""),
    [brand, filter] = useState(""),
    [max, cap] = useState(""),
    [available, tick] = useState(false);
  const [group, choose] = useState("");
  const groups = Array.from(new Set<string>(list.map(subgroup)));
  const filtered = list.filter((p: any) => (!group || subgroup(p) === group) && (!brand || p.brand === brand) && (!max || p.price <= +max * 100) && (!available || p.stock));
  if (sort) filtered.sort((a: any, b: any) => sort === "new" ? b.id - a.id : (a.price - b.price) * +sort);
  return <><h1>{heading} ({filtered.length})</h1><div className={sidebar ? "department" : ""}>
  {sidebar && <aside><h3>{t("Подкатегории","Subcategories")}</h3>
    {["", ...groups].map(g => {
      const [bg, en] = g.split("|");
      return <button key={g} aria-pressed={group===g} onClick={() => choose(g)}>
        {g ? t(bg,en || bg) : t("Всички","All")} <span>{g ? list.filter((p:any)=>subgroup(p)===g).length : list.length}</span>
      </button>;
    })}</aside>}
  <div><div className="row filters"><select aria-label="Brand" onChange={e => filter(e.target.value)}><option value="">{t("Всички марки", "All brands")}</option>{Array.from(new Set<string>(list.map((p: any) => p.brand))).map(b => <option key={b}>{b}</option>)}</select><input placeholder={t("Цена до €", "Max €")} type="number" min="0" onChange={e => cap(e.target.value)} /><label><input type="checkbox" onChange={() => tick(!available)} />{t("В наличност", "In stock")}</label><select aria-label="Sort" onChange={e => order(e.target.value)}><option value="">{t("Подреди", "Sort")}</option><option value="1">€ ↑</option><option value="-1">€ ↓</option><option value="new">{t("Най-нови", "Newest")}</option></select></div>{gallery(filtered)}{!filtered.length && t("Няма продукти", "No products")}</div></div></>;
}
function Detail({
  ctx,
  p,
  gallery
}: any) {
  const {
    t,
    d,
    title,
    save,
    add,
    like
  } = ctx;
  const [variant, select] = useState(p.variants.split(",")[0]),
    [zoom, set] = useState(false),
    [angle, switchTo] = useState("");
  const reviews = d.reviews.filter((r: any) => r.pid === p.id);
  return <><div className="panel detail"><div><button className={"photo " + (zoom ? "zoom" : "")} onClick={() => set(!zoom)}><img src={photo(p, angle)} alt={title(p)} /></button>{!p.photo && ["", "alt"].map((a, i) => <button key={i} aria-pressed={a === angle} onClick={() => {
          switchTo(a);
          set(false);
        }}><img width="58" src={photo(p, a)} alt={t("Снимка ", "Image ") + (i + 1)} /></button>)}</div><div><em>{t("Примерен продукт", "Sample product")}</em><h1>{title(p)}</h1><p>{p.spec}</p><p>{t("Наличност", "Stock")} · {p.stock} <Stock stock={p.stock} t={t} /></p><strong>{money(p.price)}</strong><select aria-label="Variant" onChange={e => select(e.target.value)}>{p.variants.split(",").map((v: string) => <option key={v}>{v}</option>)}</select><div className="row"><button disabled={!p.stock} className="primary" onClick={() => add(p, variant)}><I n="cart" />{t("Добави в количката", "Add to cart")}</button><button aria-label="Favorite" onClick={() => like(p)}><I n="heart" /></button></div></div></div>
<h2>{t("Отзиви", "Reviews")} ({reviews.length})</h2>{reviews.map((r: any, i: number) => <p key={i}>{"★".repeat(r.stars)} {r.body}</p>)}
{d.email ? <form className="row filters" onSubmit={e => {
      e.preventDefault();
      const f = fields(e.currentTarget);
      save("review", {
        pid: p.id,
        body: f.body,
        stars: +f.stars
      });
    }}><select name="stars">{[5, 4, 3, 2, 1].map(v => <option key={v}>{v}</option>)}</select><input name="body" placeholder={t("Твоето мнение", "Your review")} required /><button>{t("Публикувай", "Publish")}</button></form> : <a href="#account">{t("Влез, за да оцениш", "Sign in to review")}</a>}
<h2>{t("Още предложения", "Related products")}</h2>{gallery(d.ps.filter((x: any) => x.id !== p.id).sort((a: any, b: any) => +(b.cat === p.cat) - +(a.cat === p.cat)).slice(0, 5))}</>;
}
class StoreBoundary extends React.Component<React.PropsWithChildren> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error("Store render failed", error); }
  render() {
    return this.state.failed
      ? <main className="wrap"><h1>E-GATI MAGAZINA</h1><p role="alert">Страницата не се зареди. / Page unavailable.</p><a href="/">Начало / Home</a></main>
      : this.props.children;
  }
}
createRoot(document.getElementById("root")!).render(<StoreBoundary><App /></StoreBoundary>);