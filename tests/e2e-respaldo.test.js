/* Pruebas de respaldo y restauración. */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setup, titles, until, create, reloadHome } = require("./helpers");

const env = setup();

async function downloadBackup(page) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "respaldo-"));
  const cdp = await page.createCDPSession();
  await cdp.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: dir });
  await page.click("#expBtn");
  for (let i = 0; i < 50; i++) {
    const f = fs.readdirSync(dir).find(n => n.endsWith(".sqlite"));
    if (f) { await new Promise(r => setTimeout(r, 200)); return path.join(dir, f); }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error("no se descargó el respaldo");
}
async function restore(page, file) {
  const input = await page.$("#impFile");
  await input.uploadFile(file);
  await until(page, () => /restaurado|no es un respaldo/.test(document.getElementById("bakMsg").textContent));
  return page.$eval("#bakMsg", e => e.textContent);
}
const links = page => page.$$eval("[data-wa]", as => as.map(a => decodeURIComponent(a.href).match(/#(s[^\s]+)/)[1]));

test("guardar un respaldo y restaurarlo en otro dispositivo trae todo igual", async () => {
  const a = await env.open();
  await create(a.page, "Oficina", ["Ana", "Luis", "Montse"]);
  await create(a.page, "Familia", ["Pedro", "Sofía", "Juan", "Rosa"], { stay: true });
  await a.page.click("[data-copy]");                      /* un enlace enviado */
  await until(a.page, () => document.getElementById("dCount").textContent.startsWith("1 de"));
  const before = await links(a.page);
  await a.page.click('#detail [data-go="home"]');
  await a.page.waitForSelector("#home:not([hidden])");
  const file = await downloadBackup(a.page);
  assert.ok(fs.statSync(file).size > 1000, "el respaldo tiene contenido");
  assert.match(await a.page.$eval("#bakMsg", e => e.textContent), /Respaldo creado/);
  assert.deepEqual(a.errors, []);
  await a.close();

  const b = await env.open();                              /* "otro teléfono", vacío */
  assert.deepEqual(await titles(b.page), []);
  assert.match(await restore(b.page, file), /Respaldo restaurado/);
  assert.deepEqual(await titles(b.page), ["Familia", "Oficina"]);
  await b.page.click("#draws [data-open]");
  await b.page.waitForSelector("#detail:not([hidden])");
  assert.deepEqual(await links(b.page), before, "los enlaces son los mismos");
  assert.match(await b.page.$eval("#dCount", e => e.textContent), /^1 de 4/, "recuerda qué enlaces se enviaron");
  await b.page.click('#detail [data-go="home"]');
  await reloadHome(b.page);
  assert.deepEqual(await titles(b.page), ["Familia", "Oficina"], "lo restaurado queda guardado");
  assert.deepEqual(b.errors, []);
  await b.close();
});

test("restaurar reemplaza los sorteos que había", async () => {
  const a = await env.open();
  await create(a.page, "Del respaldo");
  const file = await downloadBackup(a.page);
  await a.close();

  const b = await env.open();
  await create(b.page, "Que se reemplaza");
  await restore(b.page, file);
  assert.deepEqual(await titles(b.page), ["Del respaldo"]);
  await b.close();
});

test("un archivo que no es respaldo se rechaza sin tocar los sorteos", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "falso-"));
  const fake = path.join(dir, "foto.sqlite");
  fs.writeFileSync(fake, "esto no es una base de datos");
  const empty = path.join(dir, "vacio.sqlite");
  fs.writeFileSync(empty, "");
  const { page, errors, close } = await env.open();
  await create(page, "Oficina");
  for (const f of [fake, empty]) {
    assert.match(await restore(page, f), /no es un respaldo válido/, path.basename(f));
    assert.deepEqual(await titles(page), ["Oficina"]);
    await page.$eval("#bakMsg", e => e.textContent = "");
  }
  await reloadHome(page);
  assert.deepEqual(await titles(page), ["Oficina"], "los sorteos siguen después de recargar");
  assert.deepEqual(errors, []);
  await close();
});

test("se puede seguir usando la app después de restaurar", async () => {
  const a = await env.open();
  await create(a.page, "Viejo");
  const file = await downloadBackup(a.page);
  await a.close();
  const b = await env.open();
  await restore(b.page, file);
  await create(b.page, "Nuevo");
  await b.page.click('#draws .trash[aria-label="Eliminar Viejo"]');
  await b.page.waitForSelector("#dlg:not([hidden])"); await b.page.click("#dlgYes");
  await until(b.page, () => document.querySelectorAll("#draws .item").length === 1);
  await reloadHome(b.page);
  assert.deepEqual(await titles(b.page), ["Nuevo"]);
  assert.deepEqual(b.errors, []);
  await b.close();
});
