/* Utilidades compartidas por las pruebas de navegador. */
const test = require("node:test");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const puppeteer = require("puppeteer-core");

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png" };
const CHROME = process.env.CHROME_PATH || ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));

/* Levanta un servidor local con la app (o con otra carpeta) y un Chrome sin pantalla. */
function setup(root = path.join(__dirname, "..")) {
  const env = { base: "", browser: null };
  let server;
  test.before(async () => {
    server = http.createServer((req, res) => {
      const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
      const file = path.join(root, u === "/" ? "index.html" : u);
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    });
    await new Promise(ok => server.listen(0, "127.0.0.1", ok));
    env.base = `http://localhost:${server.address().port}/`;  /* localhost y no 127.0.0.1: la huella/Face ID no funciona con direcciones IP */
    env.browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--no-proxy-server", "--host-resolver-rules=MAP localhost 127.0.0.1"] });
  });
  test.after(async () => { await env.browser?.close(); server?.close(); });

  /* Página nueva con almacenamiento propio. Cualquier error de JS de la app queda en `errors`. */
  env.page = async (url = env.base) => {
    const ctx = await env.browser.createBrowserContext();
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error" && !/service ?worker|favicon|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
    page.on("requestfailed", r => { if (r.url().startsWith(env.base) && !r.url().includes("version.json")) errors.push("no cargó " + r.url()); });
    await page.setViewport({ width: 390, height: 844 });
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await page.goto(url, { waitUntil: "load" });
    return { page, ctx, errors, close: () => ctx.close() };
  };

  /* Abre la app de organizador sin bloqueo. */
  env.open = async () => {
    const o = await env.page();
    await o.page.waitForSelector("#useNone", { visible: true });
    await o.page.click("#useNone");
    await o.page.waitForSelector("#home:not([hidden])");
    return o;
  };
  return env;
}

const visible = (page, sel) => page.$eval(sel, el => !el.closest("[hidden]") && !el.hidden && el.getClientRects().length > 0).catch(() => false);
const titles = page => page.$$eval("#draws .item b", els => els.map(e => e.textContent));
const until = (page, fn, ...args) => page.waitForFunction(fn, { timeout: 8000 }, ...args);

async function create(page, title, names = ["Ana", "Luis", "Montse", "Pedro"], { stay = false } = {}) {
  await page.click("#newBtn");
  await page.waitForSelector("#edit:not([hidden])");
  await page.type("#title", title);
  await page.type("#names", names.join("\n"));
  await page.click("#saveBtn");
  await page.waitForSelector("#detail:not([hidden])", { timeout: 15000 });
  if (stay) return;
  await page.click('#detail [data-go="home"]');
  await page.waitForSelector("#home:not([hidden])");
}

async function confirm(page, yes = true) {
  await page.waitForSelector("#dlg:not([hidden])");
  await page.click(yes ? "#dlgYes" : "#dlgNo");
  await until(page, () => document.getElementById("dlg").hidden);
}

async function reloadHome(page) {
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#home:not([hidden])", { timeout: 15000 });
}

module.exports = { setup, visible, titles, until, create, confirm, reloadHome };
