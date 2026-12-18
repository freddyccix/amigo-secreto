/* Pruebas de punta a punta: abren la app en Chrome sin pantalla y la usan como una persona. */
const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const puppeteer = require("puppeteer-core");

const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png" };
const CHROME = process.env.CHROME_PATH || ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(p => fs.existsSync(p));

let server, base, browser;

test.before(async () => {
  server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const file = path.join(ROOT, u === "/" ? "index.html" : u);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox", "--no-proxy-server"] });
});
test.after(async () => { await browser?.close(); server?.close(); });

/* Página nueva y vacía (cada prueba con su propio almacenamiento). Cualquier error de JS hace fallar la prueba. */
async function open() {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" && !/service ?worker|favicon|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  page.on("requestfailed", r => { if (r.url().startsWith(base)) errors.push("no cargó " + r.url()); }); /* fuentes externas pueden fallar sin internet */
  await page.setViewport({ width: 390, height: 844 });
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.goto(base, { waitUntil: "load" });
  await page.waitForSelector("#useNone", { visible: true });
  await page.click("#useNone");
  await page.waitForSelector("#home:not([hidden])");
  return { page, errors, close: () => ctx.close() };
}

const visible = (page, sel) => page.$eval(sel, el => !el.closest("[hidden]") && el.getClientRects().length > 0);
const titles = page => page.$$eval("#draws .item b", els => els.map(e => e.textContent));
const until = (page, fn, ...args) => page.waitForFunction(fn, { timeout: 8000 }, ...args);

async function create(page, title, names = ["Ana", "Luis", "Montse", "Pedro"]) {
  await page.click("#newBtn");
  await page.waitForSelector("#edit:not([hidden])");
  await page.type("#title", title);
  await page.type("#names", names.join("\n"));
  await page.click("#saveBtn");
  await page.waitForSelector("#detail:not([hidden])", { timeout: 15000 });
  await page.click('#detail [data-go="home"]');
  await page.waitForSelector("#home:not([hidden])");
}

async function confirm(page, yes = true) {
  await page.waitForSelector("#dlg:not([hidden])");
  await page.click(yes ? "#dlgYes" : "#dlgNo");
  await until(page, () => document.getElementById("dlg").hidden);
}

/* Al recargar, la app debe seguir mostrando lo mismo (se guardó de verdad). */
async function reloadHome(page) {
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#home:not([hidden])", { timeout: 15000 });
}

test("crear dos sorteos", async () => {
  const { page, errors, close } = await open();
  await create(page, "Oficina");
  await create(page, "Familia");
  assert.deepEqual(await titles(page), ["Familia", "Oficina"]);
  assert.deepEqual(errors, []);
  await close();
});

test("eliminar con el ícono de la papelera", async () => {
  const { page, errors, close } = await open();
  await create(page, "Oficina"); await create(page, "Familia");
  await page.click('#draws .trash[aria-label="Eliminar Oficina"]');
  await confirm(page);
  await until(page, () => document.querySelectorAll("#draws .item").length === 1);
  assert.deepEqual(await titles(page), ["Familia"]);
  await reloadHome(page);
  assert.deepEqual(await titles(page), ["Familia"], "sigue eliminado después de recargar");
  assert.deepEqual(errors, []);
  await close();
});

test("cancelar no elimina", async () => {
  const { page, errors, close } = await open();
  await create(page, "Oficina");
  await page.click('#draws .trash[aria-label="Eliminar Oficina"]');
  await confirm(page, false);
  assert.deepEqual(await titles(page), ["Oficina"]);
  assert.deepEqual(errors, []);
  await close();
});

test("eliminar desde el detalle del sorteo", async () => {
  const { page, errors, close } = await open();
  await create(page, "Oficina"); await create(page, "Familia");
  await page.click('#draws [data-open]');           /* el primero: Familia */
  await page.waitForSelector("#detail:not([hidden])");
  await page.click("#delBtn");
  await confirm(page);
  await page.waitForSelector("#home:not([hidden])");
  assert.deepEqual(await titles(page), ["Oficina"]);
  await reloadHome(page);
  assert.deepEqual(await titles(page), ["Oficina"]);
  assert.deepEqual(errors, []);
  await close();
});

test("eliminar deslizando a la izquierda", async () => {
  const { page, errors, close } = await open();
  await create(page, "Oficina"); await create(page, "Familia");
  const row = await page.$("#draws li:nth-child(2) .row");
  const b = await row.boundingBox(), y = b.y + b.height / 2, x0 = b.x + b.width * 0.6; /* en el texto, no en la papelera */
  await page.mouse.move(x0, y);
  await page.mouse.down();
  for (let dx = 10; dx <= 140; dx += 10) await page.mouse.move(x0 - dx, y);
  await page.mouse.up();
  await page.waitForSelector("#draws li:nth-child(2) .row.open");
  await new Promise(r => setTimeout(r, 400));
  await page.click("#draws li:nth-child(2) .del");
  await confirm(page);
  await until(page, () => document.querySelectorAll("#draws .item").length === 1);
  assert.deepEqual(await titles(page), ["Familia"]);
  assert.deepEqual(errors, []);
  await close();
});

test("eliminar varios seguidos y luego crear otro", async () => {
  const { page, errors, close } = await open();
  for (const t of ["Uno", "Dos", "Tres"]) await create(page, t);
  for (const t of ["Dos", "Uno", "Tres"]) {
    await page.click(`#draws .trash[aria-label="Eliminar ${t}"]`);
    await confirm(page);
    await until(page, t => ![...document.querySelectorAll("#draws .item b")].some(b => b.textContent === t), t);
  }
  assert.deepEqual(await titles(page), []);
  assert.ok(await visible(page, "#empty"), "muestra la lista vacía");
  await create(page, "Cuatro");
  assert.deepEqual(await titles(page), ["Cuatro"]);
  await reloadHome(page);
  assert.deepEqual(await titles(page), ["Cuatro"]);
  assert.deepEqual(errors, []);
  await close();
});

test("eliminar todos los sorteos", async () => {
  const { page, errors, close } = await open();
  await create(page, "Oficina"); await create(page, "Familia");
  await page.click("#allBtn");
  await confirm(page);
  await until(page, () => document.querySelectorAll("#draws .item").length === 0);
  await reloadHome(page);
  assert.deepEqual(await titles(page), []);
  await create(page, "Nuevo");
  assert.deepEqual(await titles(page), ["Nuevo"]);
  assert.deepEqual(errors, []);
  await close();
});

test("un sorteo nuevo no mezcla participantes de uno eliminado", async () => {
  const { page, errors, close } = await open();
  await create(page, "Viejo", ["Ana", "Luis", "Montse"]);
  await page.click('#draws .trash[aria-label="Eliminar Viejo"]');
  await confirm(page);
  await reloadHome(page);
  await page.click("#newBtn");
  await page.waitForSelector("#edit:not([hidden])");
  await page.type("#title", "Nuevo");
  await page.type("#names", "Pedro\nSofía\nJuan");
  await page.click("#saveBtn");
  await page.waitForSelector("#detail:not([hidden])", { timeout: 15000 });
  const names = await page.$$eval("#dLinks li b", els => els.map(e => e.textContent));
  assert.deepEqual(names, ["Pedro", "Sofía", "Juan"]);
  assert.deepEqual(errors, []);
  await close();
});

test("rehacer un sorteo ya enviado avisa en el mensaje de WhatsApp", async () => {
  const { page, errors, close } = await open();
  await create(page, "Oficina", ["Ana", "Luis", "Montse"]);
  await page.click("#draws [data-open]");
  await page.waitForSelector("#detail:not([hidden])");
  await page.click("[data-copy]");                       /* marca a Ana como enviado */
  await until(page, () => document.getElementById("dCount").textContent.startsWith("1 de"));
  await page.click("#editBtn");
  await page.waitForSelector("#edit:not([hidden])");
  assert.ok(await page.$eval("#fs", f => f.disabled), "con enlaces enviados, los campos quedan bloqueados");
  await page.click("#remake");
  await confirm(page);
  assert.ok(!(await page.$eval("#fs", f => f.disabled)));
  await page.click("#saveBtn");
  await page.waitForSelector("#detail:not([hidden])", { timeout: 15000 });
  await until(page, () => document.getElementById("dCount").textContent.startsWith("0 de"));
  const wa = await page.$eval("[data-wa]", a => decodeURIComponent(a.href));
  assert.match(wa, /Rehicimos el sorteo/);
  assert.deepEqual(errors, []);
  await close();
});
