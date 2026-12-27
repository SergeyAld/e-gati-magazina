import { chromium } from "playwright";
import assert from "node:assert/strict";
const url = "http://localhost:4257",
  email = "staff@example.invalid",
  password = crypto.randomUUID();
Object.assign(process.env, {
  PORT: "4257",
  DB_PATH: ":memory:",
  ADMIN_EMAIL: "",
  NODE_ENV: "test"
});
const {
  server
} = await import("./server.ts");
const {
  Readable
} = await import("node:stream");
async function request(path, method, headers, body) {
  const req = Object.assign(Readable.from([body || ""]), {
    url: path,
    method,
    headers,
    socket: {
      remoteAddress: "local"
    }
  });
  let out = {};
  return new Promise(resolve => server.emit("request", req, {
    statusCode: 200,
    setHeader(k, v) {
      out[k] = v;
    },
    writeHead(s) {
      this.statusCode = s;
      return this;
    },
    end(body) {
      resolve({
        status: this.statusCode,
        headers: out,
        body
      });
    }
  }));
}
let browser;
try {
  browser = await chromium.launch({
    channel: "chrome"
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route("**/*", async route => {
    const r = route.request();
    await route.fulfill(await request(new URL(r.url()).pathname + new URL(r.url()).search, r.method(), await r.allHeaders(), r.postData()));
  });
  await page.goto(url);
  await page.waitForSelector(".hero");
  for (const width of [1440, 820, 390, 320]) {
    await page.setViewportSize({
      width,
      height: 960
    });
    await page.screenshot({
      path: "test-" + width + ".png"
    });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
  const click = s => page.locator(s).first().click(),
    fill = (s, v) => page.locator(s).first().fill(v);
  await click("[aria-label=account]");
  await click(".panel button[type=button]");
  await fill("[name=email]", email);
  await fill("[name=password]", password);
  await click(".panel .primary");
  await page.waitForSelector(".panel details");
  process.env.ADMIN_EMAIL = email;
  await page.reload();
  await page.getByText("Admin", {
    exact: true
  }).click();
  await page.waitForSelector("summary");
  await click(".edit summary");
  const editor = page.locator(".edit").first();
  for (const [k,v] of Object.entries({name:"New pad",brand:"Sample",model:"TestPad",price:"29.90",stock:"10",spec:"USB",sub:"Controllers"}))
    await editor.locator("[name="+k+"]").fill(v);
  await editor.locator("[name=picture]").setInputFiles("public/logo.jpg");
  await editor.locator(".primary").click();
  await page.getByText(/New pad · TestPad/).first().waitFor();
  await page.evaluate(()=>location.hash="cat/1");
  await page.waitForSelector(".department");
  await page.locator(".department aside button").filter({hasText:"Клавиатури"}).click();
  assert.equal(await page.locator("article").count(),1);
  await page.locator(".department aside button").filter({hasText:"Всички"}).click();
  assert.equal(await page.locator("article").count(),4);

  assert.match(await page.locator("article .low").first().innerText(),/10/);
  await page.locator("article img[src^='/api']").evaluate(img=>img.decode());
  await fill("input[type=search]", "nova");
  await click(".suggest button");
  await click(".detail [aria-pressed=false]");
  await page.waitForSelector(".photo img[src='/alt1.webp']");
  await fill("[name=body]", "Excellent");
  await click(".filters button");
  await page.getByText(/★★★★★ Excellent/).waitFor();
  await click(".detail [aria-label=Favorite]");
  await page.waitForTimeout(150);
  await click("[aria-label=likes]");
  await page.waitForSelector("article");
  await click("article a");
await page.waitForURL("**/p/1");
  await click(".detail .primary");
  await click("[aria-label=cart]");
  await fill("[name=code]", "GATI10");
  await click(".panel form button");
  await page.getByText(/116,10/).first().waitFor();
  await click(".panel .primary");
  for (const [k, v] of Object.entries({
    name: "Test",
    city: "Sofia",
    phone: "0888000000",
    street: "Office 1",
    zip: "1000"
  })) await fill("[name=" + k + "]", v);
  await click(".panel .primary");
  await click("input[type=checkbox]");
  await click(".panel .primary");
  await page.getByText(/Приета демо/).waitFor();
  await click("[aria-label=account]");
  await page.waitForSelector("summary");
  await page.getByText("Admin", {
    exact: true
  }).click();
  await click("[data-orders]");
  await click("details summary");
  await page.locator("[aria-label=Status]").selectOption("3");
  await page.getByText(/Delivered · 116/).waitFor();
  await click("nav button");
  await click(".mega a");
  await page.locator("[aria-label=Sort]").selectOption("1");
  await fill("input[type=number]", "20");
  await page.waitForSelector("article");
  assert.equal(await page.locator("article").count(), 1);
  const post = async (action, body = {}) => {
    let response = await request("/api", "POST", {
      origin: url,
      "content-type": "application/json"
    }, JSON.stringify({
      action,
      ...body
    }));
    return {
      ...response,
      json: () => JSON.parse(response.body)
    };
  };
  assert.equal((await post("products")).status, 400);
  const load = await (await post("load")).json();
  assert.equal(load.ps[0].stock, 11);
  assert.equal(load.orders.length, 0);
  assert.equal((await post("quote", {
    items: [{
      id: 1,
      q: 12,
      variant: "Standard"
    }]
  })).status, 400);
  assert.deepEqual(errors, []);
  console.log("Passed");
} finally {
  await browser?.close();
}