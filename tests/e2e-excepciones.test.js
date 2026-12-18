/* Pruebas de excepciones: "A no le toca a B" significa que a A no le sale B (A no le regala a B). */
const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, until } = require("./helpers");

const env = setup();

/* Crea un sorteo con excepciones elegidas en la pantalla, como lo haría una persona. */
async function drawWith(page, names, exc) {
  await page.click("#newBtn");
  await page.waitForSelector("#edit:not([hidden])");
  await page.type("#title", "Excepciones");
  await page.type("#names", names.join("\n"));
  await page.waitForSelector("#exField:not([hidden])");
  for (const [a, b, both] of exc) {
    await page.select("#exA", a);
    await page.select("#exB", b);
    if ((await page.$eval("#exBoth", c => c.checked)) !== both) await page.click("#exBoth");
    await page.click("#exAdd");
  }
  await page.click("#saveBtn");
  await page.waitForSelector("#detail:not([hidden])", { timeout: 15000 });
}
/* Lee el resultado real abriendo cada enlace como participante: { quien: aQuienLeRegala } */
async function results(page) {
  const links = await page.$$eval("[data-wa]", as => as.map(a => decodeURIComponent(a.href).match(/#(s[^\s]+)/)[1]));
  const out = {};
  for (const h of links) {
    const o = await env.page(env.base + "#" + h);
    await o.page.waitForSelector("#rev:not([hidden])");
    const giver = (await o.page.$eval("#hi", e => e.textContent)).replace(/^¡Hola, |!$/g, "");
    out[giver] = await o.page.$eval("#who", e => e.textContent);
    await o.close();
  }
  return out;
}
async function redo(page) {
  await page.click("#redoBtn");
  await until(page, () => !document.getElementById("detail").hidden);
  await new Promise(r => setTimeout(r, 300));
}

test("la lista muestra la excepción como se eligió", async () => {
  const { page, close } = await env.open();
  await drawWith(page, ["Ana", "Luis", "Montse"], []);
  await page.click("#editBtn");
  await page.waitForSelector("#edit:not([hidden])");
  await page.select("#exA", "Ana"); await page.select("#exB", "Luis");
  assert.equal(await page.$eval("#exBothTxt", e => e.textContent), "Tampoco a Luis le puede salir Ana", "la casilla explica el otro sentido");
  await page.click("#exBoth");                       /* un solo sentido */
  await page.click("#exAdd");
  assert.match(await page.$eval("#exList", e => e.textContent), /A Ana no le sale Luis/);
  await page.select("#exA", "Montse"); await page.select("#exB", "Ana");
  await page.click("#exBoth");                       /* ambos sentidos */
  await page.click("#exAdd");
  assert.match(await page.$eval("#exList", e => e.textContent), /Montse y Ana no se tocan entre sí/);
  await close();
});

test("un sentido: 'Ana no le toca a Luis' → a Ana nunca le sale Luis, a Luis sí puede salirle Ana", async () => {
  const { page, errors, close } = await env.open();
  await drawWith(page, ["Ana", "Luis", "Montse"], [["Ana", "Luis", false]]);
  for (let i = 0; i < 4; i++) {
    const r = await results(page);
    /* con 3 personas y esa excepción solo existe una cadena posible */
    assert.deepEqual(r, { Ana: "Montse", Montse: "Luis", Luis: "Ana" }, `vuelta ${i + 1}: ${JSON.stringify(r)}`);
    await redo(page);
  }
  assert.deepEqual(errors, []);
  await close();
});

test("un sentido al revés: 'Luis no le toca a Ana' → a Luis nunca le sale Ana", async () => {
  const { page, close } = await env.open();
  await drawWith(page, ["Ana", "Luis", "Montse"], [["Luis", "Ana", false]]);
  const r = await results(page);
  assert.deepEqual(r, { Luis: "Montse", Montse: "Ana", Ana: "Luis" }, JSON.stringify(r));
  await close();
});

test("ambos sentidos: ni a Ana le sale Luis ni a Luis le sale Ana", async () => {
  const { page, close } = await env.open();
  await drawWith(page, ["Ana", "Luis", "Montse", "Pedro"], [["Ana", "Luis", true]]);
  for (let i = 0; i < 5; i++) {
    const r = await results(page);
    assert.notEqual(r.Ana, "Luis", JSON.stringify(r));
    assert.notEqual(r.Luis, "Ana", JSON.stringify(r));
    await redo(page);
  }
  await close();
});

test("las excepciones se respetan al editar y volver a sortear", async () => {
  const { page, close } = await env.open();
  await drawWith(page, ["Ana", "Luis", "Montse"], [["Ana", "Luis", false]]);
  await page.click("#editBtn");
  await page.waitForSelector("#edit:not([hidden])");
  assert.match(await page.$eval("#exList", e => e.textContent), /A Ana no le sale Luis/, "al editar se conserva la excepción tal cual");
  await page.click("#saveBtn");
  await page.waitForSelector("#detail:not([hidden])", { timeout: 15000 });
  assert.deepEqual(await results(page), { Ana: "Montse", Montse: "Luis", Luis: "Ana" });
  await close();
});

/* ---------- explicación visual ---------- */
const say = page => page.$eval("#exPrev .say", e => e.textContent.trim());
const rowsOf = (page, sel) => page.$$eval(`${sel} .ln`, ls => ls.map(l => ({ ok: l.classList.contains("ok"), txt: [...l.querySelectorAll(".pp")].map(p => p.textContent).join(">") })));

test("al elegir una excepción se explica en palabras y con el gráfico, y cambia con la casilla", async () => {
  const { page, errors, close } = await env.open();
  await page.click("#newBtn");
  await page.waitForSelector("#edit:not([hidden])");
  await page.type("#names", "Ana\nLuis\nMontse");
  await page.waitForSelector("#exField:not([hidden])");
  await page.select("#exA", "Ana"); await page.select("#exB", "Luis");
  assert.ok(await page.$eval("#exBoth", c => c.checked), "por defecto en ambos sentidos");
  assert.equal(await say(page), "A Ana no le puede salir Luis, y a Luis tampoco le puede salir Ana.");
  assert.deepEqual(await rowsOf(page, "#exPrev"), [{ ok: false, txt: "Ana>Luis" }, { ok: false, txt: "Luis>Ana" }]);
  await page.click("#exBoth");
  assert.equal(await say(page), "A Ana no le puede salir Luis. A Luis sí le puede salir Ana.");
  assert.deepEqual(await rowsOf(page, "#exPrev"), [{ ok: false, txt: "Ana>Luis" }, { ok: true, txt: "Luis>Ana" }]);
  await page.select("#exA", "Montse");
  assert.equal(await say(page), "A Montse no le puede salir Luis. A Luis sí le puede salir Montse.", "se actualiza al cambiar la persona");
  assert.deepEqual(errors, []);
  await close();
});

test("en el resumen, tocar 'excepciones' abre la explicación de cada una y se puede cerrar", async () => {
  const { page, errors, close } = await env.open();
  await drawWith(page, ["Ana", "Luis", "Montse", "Pedro"], [["Ana", "Luis", false], ["Montse", "Pedro", true]]);
  assert.match(await page.$eval("#exInfoBtn", b => b.textContent), /2 excepciones/);
  assert.equal(await page.$eval("#exInfoBtn", b => b.innerText.includes("?")), false, "sin signo de pregunta");
  assert.ok(await page.$eval("#exInfoBtn .q svg", s => s.getBoundingClientRect().width > 0), "muestra el ícono de información");
  await page.click("#exInfoBtn");
  await page.waitForSelector("#exDlg:not([hidden])");
  assert.equal(await page.$eval("#exDlgT", e => e.textContent), "Las 2 excepciones de este sorteo");
  const says = await page.$$eval("#exDlgList .say", ss => ss.map(s => s.textContent.trim()));
  assert.deepEqual(says, [
    "A Ana no le puede salir Luis. A Luis sí le puede salir Ana.",
    "A Montse no le puede salir Pedro, y a Pedro tampoco le puede salir Montse.",
  ]);
  assert.deepEqual(await rowsOf(page, "#exDlgList .exViz:first-child"), [{ ok: false, txt: "Ana>Luis" }, { ok: true, txt: "Luis>Ana" }]);
  await page.click("#exDlgOk");
  await until(page, () => document.getElementById("exDlg").hidden);
  await page.click("#exInfoBtn");
  await page.waitForSelector("#exDlg:not([hidden])");
  await page.keyboard.press("Escape");
  await until(page, () => document.getElementById("exDlg").hidden);
  assert.deepEqual(errors, []);
  await close();
});

test("sin excepciones no aparece el botón de explicación, y el participante nunca lo ve", async () => {
  const { page, close } = await env.open();
  await drawWith(page, ["Ana", "Luis", "Montse", "Pedro"], [["Ana", "Luis", true]]);   /* con 3 personas, Ana⇄Luis no tiene solución */
  const h = await page.$eval("[data-wa]", a => decodeURIComponent(a.href).match(/#(s[^\s]+)/)[1]);
  await page.click("#editBtn"); await page.waitForSelector("#edit:not([hidden])");
  await page.click("#exList [data-rm]");
  await page.click("#saveBtn"); await page.waitForSelector("#detail:not([hidden])", { timeout: 15000 });
  assert.equal(await page.$("#exInfoBtn"), null);
  await close();
  const o = await env.page(env.base + "#" + h);
  await o.page.waitForSelector("#rev:not([hidden])");
  const body = await o.page.$eval("body", b => b.innerText);
  assert.ok(!/excepci|no le puede salir/i.test(body));
  await o.close();
});
