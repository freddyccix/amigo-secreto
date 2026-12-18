/* Pruebas de la lógica: base de datos y sorteo (sin navegador). */
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const Core = require("../core.js");
const initSqlJs = require("../lib/sql-wasm.js");

let SQL;
test.before(async () => { SQL = await initSqlJs({ locateFile: f => path.join(__dirname, "..", "lib", f) }); });

const fresh = () => Core.prepare(new SQL.Database());
const count = (db, t, where = "1") => Core.rows(db, `SELECT COUNT(*) n FROM ${t} WHERE ${where}`)[0].n;
const reload = db => Core.prepare(new SQL.Database(db.export()));
const list = names => names.map(n => ({ name: n, code: "code-" + n }));

function seed(db, title, names, exc = []) {
  return Core.saveDraw(db, { title, budget: "$20", date: "24 dic", me: "", logo: "", list: list(names), exc });
}

/* ---------- eliminar ---------- */
test("eliminar un sorteo borra sus participantes y excepciones", () => {
  const db = fresh();
  const id = seed(db, "Oficina", ["Ana", "Luis", "Montse"], [{ a: "Ana", b: "Luis", both: true }]);
  Core.removeDraw(db, id);
  assert.equal(count(db, "draws"), 0);
  assert.equal(count(db, "participants"), 0);
  assert.equal(count(db, "exceptions"), 0);
});

test("eliminar un sorteo no toca los demás", () => {
  const db = fresh();
  const a = seed(db, "A", ["Ana", "Luis", "Montse"]);
  const b = seed(db, "B", ["Pedro", "Sofía", "Juan", "Rosa"]);
  Core.removeDraw(db, a);
  assert.deepEqual(Core.rows(db, "SELECT id FROM draws").map(r => r.id), [b]);
  assert.equal(count(db, "participants", `draw_id=${b}`), 4);
  assert.equal(count(db, "participants"), 4);
});

test("lo eliminado sigue eliminado después de guardar y volver a abrir", () => {
  let db = fresh();
  const a = seed(db, "A", ["Ana", "Luis", "Montse"]);
  seed(db, "B", ["Pedro", "Sofía", "Juan"]);
  Core.removeDraw(db, a);
  db = reload(db);
  assert.equal(count(db, "draws"), 1);
  assert.equal(count(db, "participants"), 3);
});

test("se puede eliminar varias veces seguidas (la base no queda trabada)", () => {
  const db = fresh();
  const ids = [1, 2, 3, 4].map(i => seed(db, "S" + i, ["Ana", "Luis", "Montse"]));
  ids.forEach(id => Core.removeDraw(db, id));
  assert.equal(count(db, "draws"), 0);
  seed(db, "Nuevo", ["Ana", "Luis", "Montse"]);
  assert.equal(count(db, "draws"), 1);
});

test("eliminar un sorteo que no existe no rompe nada", () => {
  const db = fresh();
  seed(db, "A", ["Ana", "Luis", "Montse"]);
  Core.removeDraw(db, 999);
  assert.equal(count(db, "draws"), 1);
});

test("un id reutilizado no hereda participantes de un sorteo borrado", () => {
  let db = fresh();
  const a = seed(db, "A", ["Ana", "Luis", "Montse"]);
  Core.removeDraw(db, a);
  db = reload(db);
  const b = seed(db, "B", ["Pedro", "Sofía", "Juan"]);
  assert.deepEqual(Core.rows(db, "SELECT name FROM participants WHERE draw_id=? ORDER BY id", [b]).map(r => r.name), ["Pedro", "Sofía", "Juan"]);
});

test("eliminar todos deja la base vacía y usable", () => {
  let db = fresh();
  seed(db, "A", ["Ana", "Luis", "Montse"]);
  seed(db, "B", ["Pedro", "Sofía", "Juan"], [{ a: "Pedro", b: "Juan", both: false }]);
  Core.wipeAll(db);
  db = reload(db);
  for (const t of ["draws", "participants", "exceptions", "couples"]) assert.equal(count(db, t), 0, t);
  seed(db, "C", ["Ana", "Luis", "Montse"]);
  assert.equal(count(db, "draws"), 1);
});

/* ---------- transacciones ---------- */
test("si algo falla dentro de una transacción se deshace y la base sigue usable", () => {
  const db = fresh();
  seed(db, "A", ["Ana", "Luis", "Montse"]);
  assert.throws(() => Core.tx(db, () => { db.run("DELETE FROM draws"); throw new Error("falla"); }));
  assert.equal(count(db, "draws"), 1, "el borrado se deshizo");
  Core.removeDraw(db, 1);
  assert.equal(count(db, "draws"), 0, "después de la falla se puede seguir eliminando");
});

/* ---------- guardar / editar ---------- */
test("editar reemplaza participantes sin duplicar", () => {
  const db = fresh();
  const id = seed(db, "A", ["Ana", "Luis", "Montse"]);
  Core.saveDraw(db, { id, title: "A2", budget: "", date: "", me: "", logo: "", list: list(["Ana", "Luis", "Montse", "Sofía"]) });
  assert.equal(count(db, "draws"), 1);
  assert.equal(count(db, "participants"), 4);
  assert.equal(Core.rows(db, "SELECT title FROM draws")[0].title, "A2");
});

test("rehacer un sorteo con enlaces enviados lo marca como rehecho", () => {
  const db = fresh();
  const id = seed(db, "A", ["Ana", "Luis", "Montse"]);
  assert.equal(Core.rows(db, "SELECT redone FROM draws")[0].redone, 0);
  db.run("UPDATE participants SET sent=1 WHERE name='Ana'");
  Core.saveDraw(db, { id, title: "A", budget: "", date: "", me: "", logo: "", list: list(["Ana", "Luis", "Montse"]) });
  assert.equal(Core.rows(db, "SELECT redone FROM draws")[0].redone, 1);
  assert.equal(count(db, "participants", "sent=1"), 0, "los enviados vuelven a cero");
});

test("abrir una base antigua agrega lo que falta y limpia huérfanos", () => {
  const old = new SQL.Database();
  old.run(Core.SCHEMA);
  old.run("INSERT INTO participants(draw_id,name,code) VALUES(42,'Huérfano','x')");
  const db = Core.prepare(new SQL.Database(old.export()));
  assert.ok(Core.rows(db, "PRAGMA table_info(draws)").some(c => c.name === "redone"));
  assert.equal(count(db, "participants"), 0);
  Core.prepare(db); /* preparar dos veces no falla */
});

/* ---------- sorteo ---------- */
const cycleLen = (res, start) => { let n = 0, x = start; do { x = res.get(x); n++; } while (x !== start && n <= res.size); return n; };

test("el sorteo forma una sola cadena y respeta las excepciones", () => {
  for (let k = 0; k < 400; k++) {
    const n = 3 + (k % 12), names = Array.from({ length: n }, (_, i) => "P" + i);
    const exc = [];
    for (let j = 0; j < (k % 4); j++) exc.push({ a: names[j], b: names[(j + 1) % n], both: j % 2 === 0 });
    const banned = Core.bannedSet(exc), res = Core.assign(names, banned);
    if (!res) continue;
    assert.equal(res.size, n);
    assert.equal(new Set(res.values()).size, n, "nadie recibe dos regalos");
    for (const [g, r] of res) {
      assert.notEqual(g, r, "nadie se regala a sí mismo");
      assert.ok(!banned.has(g + Core.SEP + r), "respeta excepciones");
      if (n > 2) assert.notEqual(res.get(r), g, "sin parejas cerradas A→B→A");
    }
    assert.equal(cycleLen(res, names[0]), n, "una sola cadena");
  }
});

test("el sorteo dice que no se puede cuando las excepciones lo impiden", () => {
  const names = ["Ana", "Luis", "Montse"];
  const exc = [{ a: "Ana", b: "Luis", both: true }, { a: "Ana", b: "Montse", both: true }];
  assert.equal(Core.assign(names, Core.bannedSet(exc)), null);
});

/* ---------- respaldo ---------- */
test("un respaldo real se reconoce; un archivo vacío, de texto o de otra app no", async () => {
  const db = fresh(); seed(db, "A", ["Ana", "Luis", "Montse"]);
  assert.equal(await Core.isBackup(db.export(), SQL), true);
  assert.equal(await Core.isBackup(new Uint8Array(0), SQL), false, "vacío");
  assert.equal(await Core.isBackup(new TextEncoder().encode("hola ".repeat(50)), SQL), false, "texto");
  const other = new SQL.Database(); other.run("CREATE TABLE fotos(id INTEGER)");
  assert.equal(await Core.isBackup(other.export(), SQL), false, "base de otra app");
  const cut = db.export().slice(0, 50);
  assert.equal(await Core.isBackup(cut, SQL), false, "cortado");
});

/* ---------- versión ---------- */
test("todos los archivos llevan el mismo número de versión y ninguno está vacío", () => {
  const fs = require("node:fs"), read = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  const v = JSON.parse(read("version.json")).version;
  assert.match(v, /^\d+\.\d+\.\d+$/);
  for (const f of ["index.html", "app.js", "core.js", "sw.js", "manifest.json"]) assert.ok(read(f).trim().length > 50, `${f} no está vacío`);
  assert.ok(read("app.js").includes(`APP_VERSION = "${v}"`), "app.js");
  assert.ok(read("index.html").includes(`app.js?v=${v}`) && read("index.html").includes(`core.js?v=${v}`), "index.html carga los archivos de esta versión");
  assert.ok(read("sw.js").includes(`amigo-secreto-v${v}`) && read("sw.js").includes(`app.js?v=${v}`) && read("sw.js").includes(`core.js?v=${v}`), "sw.js guarda los archivos de esta versión");
});
