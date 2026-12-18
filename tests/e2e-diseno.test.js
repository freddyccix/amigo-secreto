/* Pruebas de diseño: medidas reales de elementos en pantallas de distinto tamaño. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, create } = require("./helpers");

const env = setup();
const SIZES = { "iPhone SE": [320, 640], "iPhone": [390, 844], "Android grande": [430, 932], "tablet": [768, 1024], "computadora": [1280, 800] };

for (const [name, [w, h]] of Object.entries(SIZES)) {
  test(`botones de los enlaces alineados y del mismo tamaño en ${name} (${w}px)`, async () => {
    const { page, close } = await env.open();
    await page.setViewport({ width: w, height: h });
    await create(page, "Oficina", ["Ana", "Luis", "Maria Fernanda de los Ángeles", "Pepe"], { stay: true });
    const rows = await page.$$eval("#dLinks li", lis => lis.map(li => {
      const r = el => el.getBoundingClientRect(), c = r(li.querySelector("[data-copy]")), a = r(li.querySelector("[data-wa]")), box = r(li), n = r(li.querySelector("b"));
      return { c: { x: c.x, y: c.y, w: c.width, h: c.height }, a: { x: a.x, y: a.y, w: a.width, h: a.height }, box: { x: box.x, w: box.width }, name: { right: n.right }, docW: document.documentElement.scrollWidth, vw: innerWidth };
    }));
    for (const [i, r] of rows.entries()) {
      assert.ok(Math.abs(r.c.y - r.a.y) < 1, `fila ${i + 1}: los dos botones en la misma línea`);
      assert.ok(Math.abs(r.c.w - r.a.w) < 1, `fila ${i + 1}: mismo ancho (${r.c.w} vs ${r.a.w})`);
      assert.ok(Math.abs(r.c.h - r.a.h) < 1, `fila ${i + 1}: mismo alto`);
      assert.ok(r.c.x >= r.box.x && r.a.x + r.a.w <= r.box.x + r.box.w + 0.5, `fila ${i + 1}: los botones caben en la tarjeta`);
      assert.ok(r.docW <= r.vw, "la página no se sale de la pantalla a lo ancho");
    }
    const xs = rows.map(r => r.c.x);
    assert.ok(Math.max(...xs) - Math.min(...xs) < 1, "todas las filas tienen los botones en la misma columna");
    await close();
  });
}
