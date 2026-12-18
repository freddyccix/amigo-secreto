/* Pruebas de punta a punta: crear, eliminar y rehacer sorteos usando la app como una persona. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, visible, titles, until, create, confirm, reloadHome } = require("./helpers");

const env = setup();
const open = () => env.open();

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
