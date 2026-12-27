import { chromium } from "playwright";
import { preview } from "vite";
import { Duplex, PassThrough } from "node:stream";
import { get } from "node:http";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";

const url = "http://127.0.0.1:4188";
const browser = await chromium.launch({channel: "chrome"});
// In restricted environments pass HTTP through in-memory sockets to Vite.
const vite = process.argv.includes("--memory")
  ? await preview({preview: {port: 4191, host: "127.0.0.1"}}) : null;

function request(path) {
  return new Promise((resolve, reject) => {
    get(url + path, {createConnection() {
      const incoming = new PassThrough(), outgoing = new PassThrough();
      const socket = Duplex.from({readable: incoming, writable: outgoing});
      vite.httpServer.emit("connection", socket);
      return Duplex.from({readable: outgoing, writable: incoming});
    }}, async response => {
      const chunks = [];
      for await (const chunk of response) chunks.push(chunk);
      resolve({status: response.statusCode, contentType: response.headers["content-type"], body: Buffer.concat(chunks)});
    }).on("error", reject);
  });
}

try {
  for (const mode of ["fresh", "corrupt", "blocked", "empty", "html", "broken"]) {
    const page = await browser.newPage();
    const errors = [], failures = [], responses = [], logs = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") logs.push(m.text()); });
    page.on("requestfailed", r => failures.push(r.url()));
    page.on("response", r => responses.push([new URL(r.url()).pathname, r.status(), r.headers()["content-type"]]));
    if (vite) await page.route("**/*", async route => {
      const path = new URL(route.request().url()).pathname;
      await route.fulfill(await request(path));
    });
    if (mode === "corrupt") await page.addInitScript(() => {
      localStorage.cart = "[null]";
      localStorage.likes = "[";
      localStorage.recent = "";
    });
    if (mode === "blocked") await page.addInitScript(() => {
      Object.defineProperty(window, "localStorage", {get() { throw Error("blocked"); }});
    });
    const degraded = ["empty", "html", "broken"].includes(mode);
    if (degraded) {
      await page.addInitScript(() => {
        const meta = document.createElement("meta");
        meta.name = "shop-api";
        meta.content = "/api";
        document.addEventListener("readystatechange", () => document.head.append(meta), {once: true});
      });
      await page.route("**/api", route => route.fulfill({contentType: mode === "html" ? "text/html" : "application/json",
        body: mode === "empty" ? "" : mode === "html" ? "<html>" : "{"}));
    }
    await page.goto(url);
    await page.waitForSelector(".hero h1", {timeout: 4000});
    if (mode === "fresh") {
      const images = readdirSync("public").filter(f => f.endsWith(".webp"));
      assert.equal(images.length, 33);
      await page.evaluate(files => Promise.all(files.map(file => {
        const img = new Image();
        img.src = "/" + file;
        return img.decode();
      })), images);
      await page.locator(".hero .lime").click();
      await page.locator(".detail .primary").click();
      await page.evaluate(() => location.hash = "cart");
      await page.waitForSelector(".line", {timeout: 4000});
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(failures, []);
    if (degraded) assert(logs.some(m => m.includes("/api")), logs.join());
    else {
      assert.deepEqual(logs, []);
      for (const [path, status, type] of responses) {
        assert.equal(status, 200, path);
        const mime = path === "/" ? /^text\/html/ : path.endsWith(".js") ? /javascript/ :
          path.endsWith(".css") ? /^text\/css/ : path.endsWith(".jpg") ? /^image\/jpeg/ : path.endsWith(".webp") ? /^image\/webp/ : null;
        assert(mime && mime.test(type), path + " " + type);
      }
    }
    console.log(mode, responses.length, "responses, no uncaught errors");
    await page.close();
  }
} finally {
  await browser.close();
  if (vite) await vite.close();
}
