import {photo} from "./catalog.ts"
// Public, non-personalized HTML for initial navigation and link previews.
const escapeHTML=(text:string)=>text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")
export function summary(template:string,path:string,products:any[]){
 const detail=path.startsWith("/p/")
 const list=detail?products.filter(p=>"/p/"+p.id===path):products
 const label=(p:any)=>escapeHTML([p.name,p.brand,p.model].join(" "))
 const title=detail&&list.length?label(list[0]):"E-GATI MAGAZINA"
 const cards=list.map(p=>`<article><a href="/p/${p.id}"><img width="180" height="180" loading="lazy" src="${photo(p)}" alt=""><h3>${label(p)}</h3></a><p>${escapeHTML(p.spec)}</p><strong>${(p.price/100).toFixed(2)} €</strong></article>`).join("")
 const body=`<main class="wrap"><a href="/">E-GATI MAGAZINA</a><h1>${title}</h1><p>Демонстрационен магазин · Примерен каталог</p><div class="grid">${cards}</div></main>`
 return template.replace("<head>", '<head><meta name="shop-api" content="/api">').replace("<title>",()=>"<title>"+(detail?title+" | ":"")).replace('<div id="root"></div>',()=>'<div id="root">'+body+'</div>')
}