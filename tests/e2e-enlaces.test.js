/* Pruebas de los enlaces que reciben los participantes. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, visible, until, create } = require("./helpers");
const FIX = require("./fixtures/links.json").links;

const env = setup();

/* Abre un enlace como lo haría un participante en su teléfono (almacenamiento vacío). */
async function openLink(hash) {
  const o = await env.page(env.base + "#" + hash);
  await o.page.waitForSelector("#rev:not([hidden])", { timeout: 10000 });
  return o;
}
async function openGift(page) {
  await page.click("#gift");
  await page.waitForSelector("#nm.show", { timeout: 5000 });
}
const text = (page, sel) => page.$eval(sel, e => e.textContent.trim());
const imgOk = (page, sel) => page.$eval(sel, i => !i.hidden && i.complete && i.naturalWidth > 0);

/* ---------- enlaces nuevos: los que genera la app hoy ---------- */
test("cada participante ve su propio nombre y a quién le regala", async () => {
  const { page, errors, close } = await env.open();
  const names = ["Ana", "Luis", "Montse", "Pedro", "Sofía"];
  await create(page, "Oficina", names, { stay: true });
  const links = await page.$$eval("[data-wa]", as => as.map(a => decodeURIComponent(a.href).match(/#(s[^\s]+)/)[1]));
  assert.equal(links.length, names.length);
  assert.deepEqual(errors, []);
  await close();

  const seen = new Map();
  for (const h of links) {
    const o = await openLink(h);
    const hi = await text(o.page, "#hi"), giver = hi.replace(/^¡Hola, |!$/g, "");
    assert.ok(names.includes(giver), `saludo con un nombre del sorteo: ${hi}`);
    await openGift(o.page);
    const receiver = await text(o.page, "#who");
    assert.ok(names.includes(receiver));
    assert.notEqual(receiver, giver, "nadie se regala a sí mismo");
    assert.ok(!(await visible(o.page, "#lock")), "el participante no ve la pantalla de bloqueo");
    assert.ok(!(await visible(o.page, "#home")), "el participante no ve los sorteos del organizador");
    assert.deepEqual(o.errors, []);
    seen.set(giver, receiver);
    await o.close();
  }
  assert.equal(seen.size, names.length, "cada persona tiene su enlace");
  assert.equal(new Set(seen.values()).size, names.length, "cada persona recibe exactamente un regalo");
});

test("el enlace muestra monto y fecha, y no muestra el nombre del sorteo ni las excepciones", async () => {
  const { page, close } = await env.open();
  await page.click("#newBtn");
  await page.waitForSelector("#edit:not([hidden])");
  await page.type("#title", "Nombre secreto del sorteo");
  await page.type("#names", "Ana\nLuis\nMontse\nPedro");
  await page.type("#budget", "$25");
  await page.type("#date", "24 de diciembre");
  await page.click("#saveBtn");
  await page.waitForSelector("#detail:not([hidden])", { timeout: 15000 });
  const h = await page.$eval("[data-wa]", a => decodeURIComponent(a.href).match(/#(s[^\s]+)/)[1]);
  await close();

  const o = await openLink(h);
  await openGift(o.page);
  const info = await text(o.page, "#info");
  assert.match(info, /\$25/); assert.match(info, /24 de diciembre/);
  const body = await o.page.$eval("body", b => b.innerText);
  assert.ok(!body.includes("Nombre secreto del sorteo"), "el nombre del sorteo no aparece");
  assert.ok(!/excepci/i.test(body), "no se mencionan excepciones");
  assert.deepEqual(o.errors, []);
  await o.close();
});

/* ---------- enlaces enviados con versiones anteriores (congelados en fixtures/links.json) ---------- */
for (const f of FIX) {
  test(`enlace antiguo sigue abriendo: ${f.name} (desde v${f.since})`, async () => {
    const e = f.expect, o = await openLink(f.hash), p = o.page;
    assert.ok(!(await visible(p, "#bad")), "no lo marca como inválido");
    assert.equal(await text(p, "#hi"), `¡Hola, ${e.giver}!`);
    await openGift(p);
    assert.equal(await text(p, "#who"), e.receiver);
    const info = await text(p, "#info");
    if (e.budget) assert.ok(info.includes(e.budget), "muestra el monto");
    if (e.date) assert.ok(info.includes(e.date), "muestra la fecha");
    if (!e.budget && !e.date) assert.equal(info, "");
    assert.equal(await p.$eval("#badge", i => !i.hidden), e.badge, "logo en el regalo");
    assert.equal(await p.$eval("#toplogo", i => !i.hidden), e.top, "logo arriba");
    assert.equal(await p.$eval("#wm", d => !d.hidden), e.wm, "logo de fondo");
    if (e.top) assert.ok(await imgOk(p, "#toplogo"), "la imagen del logo carga");
    if (e.wm) assert.match(await p.$eval("#wm", d => d.style.backgroundImage), /data:image/);
    if (e.clear !== undefined) assert.equal(await p.$eval(e.top ? "#toplogo" : "#badge", i => i.classList.contains("clear")), e.clear, "transparencia");
    assert.deepEqual(o.errors, []);
    await o.close();
  });
}

/* ---------- enlaces dañados ---------- */
const good = FIX[0].hash;
const broken = {
  "cortado a la mitad": good.slice(0, Math.floor(good.length / 2)),
  "cortado por un carácter": good.slice(0, -1),
  "texto cualquiera": "hola",
  "solo la letra inicial": "s",
  "con letras que no son del código": "szzzz",
  "vacío por dentro": "s00",
};
for (const [name, h] of Object.entries(broken)) {
  test(`enlace dañado muestra el aviso: ${name}`, async () => {
    const o = await openLink(h), p = o.page;
    assert.ok(await visible(p, "#bad"), "muestra que el enlace no es válido");
    assert.ok(!(await visible(p, "#gift")), "no muestra el regalo");
    assert.match(await text(p, "#bad"), /no es válido/);
    assert.deepEqual(o.errors, []);
    await o.close();
  });
}

test("un logo dañado dentro del enlace no impide ver el resultado", async () => {
  const h = FIX[1].hash.split(".")[0] + ".j~@@@no-es-imagen";
  const o = await openLink(h), p = o.page;
  await openGift(p);
  assert.equal(await text(p, "#who"), FIX[1].expect.receiver);
  assert.ok(!(await visible(p, "#toplogo")), "sin logo roto en pantalla");
  await o.close();
});
