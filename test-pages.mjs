import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {onRequest} from "./functions/api.ts";
const sqlite=new DatabaseSync(":memory:");
const DB={
  prepare(sql){
    let args=[];
    return {
      bind(...values){args=values;return this;},
      first(){return sqlite.prepare(sql).get(...args);},
      all(){return {results:sqlite.prepare(sql).all(...args)};},
      run(){return {meta:sqlite.prepare(sql).run(...args)};}
    };
  },
  batch(queries){
    sqlite.exec("BEGIN");
    try {
      const result=queries.map(q=>q.run());
      sqlite.exec("COMMIT");
      return result;
    } catch(e){sqlite.exec("ROLLBACK");throw e;}
  }
};
const env={DB,ADMIN_EMAIL:"owner@example.invalid",ADMIN_PASSWORD:crypto.randomUUID()};
const origin="https://egatimagazina.pages.dev";
function session(){
  let cookie="";
  return async(action,data={},expected=200)=>{
    const request=new Request(origin+"/api",{method:"POST",headers:{origin,cookie,"content-type":"application/json"},body:JSON.stringify({...data,action})});
    const response=await onRequest({request,env});
    const result=await response.json();
    if(expected) assert.equal(response.status,expected,JSON.stringify(result).slice(0,120));
    if(response.headers.has("set-cookie")) cookie=response.headers.get("set-cookie").split(";")[0];
    return result;
  };
}
const admin=session(), customer=session(), guest=session();
const login={email:env.ADMIN_EMAIL,password:env.ADMIN_PASSWORD};
await guest("register",login,400);
await guest("login",{...login,password:crypto.randomUUID()},400);
await admin("login",login);
const user={email:"user@example.invalid",password:crypto.randomUUID()};
await customer("register",user);
await customer("profile",{name:"Test"});
await customer("logout");
await customer("login",user);
assert.equal((await customer("load")).profile.name,"Test");
await customer("products",{},400);
const picture=readFileSync("public/1.webp").toString("base64");
await admin("products",{name:"Pad",en:"Pad",brand:"A",model:"B",cat:1,sub:"Controllers",spec:"Test",variants:"Standard",stock:10,price:200,old:0,picture});
const p=(await guest("load")).ps.at(-1);
assert.equal(p.stock,10);
const img=await onRequest({env,request:new Request(origin+"/api?image="+p.photo)});
assert.equal(Buffer.from(await img.arrayBuffer()).toString("base64"),picture);
await admin("products",{...p,previousStock:10,stock:1,price:1000});
const order={items:[{id:p.id,q:1,variant:"Standard"}],office:true,courier:"Econt",email:user.email,phone:"0888000000",street:"Office",name:"Test",zip:"1000",city:"Sofia",accept:true};
const {total}=await customer("quote",order);
assert.equal(total,1350);
const results=await Promise.all([1,2].map(()=>customer("buy",{...order,total},0)));
assert.equal(results.filter(r=>r.id).length,1);
const mine=await customer("load");
assert.equal(mine.ps.at(-1).stock,0);
assert.equal(mine.orders.length,1);
assert.equal((await guest("load")).orders.length,0);
await admin("status",{id:mine.orders[0].id,status:3});
assert.equal((await customer("load")).orders[0].status,3);
await guest("buy",{...order,items:[{id:1,q:1,variant:"Standard"}],total:12900});
assert.equal((await admin("load")).orders.length,2);
assert.equal((await customer("load")).orders.length,1);
console.log("Pages API passed: accounts, roles, product image, price, stock race, guest orders and statuses");
