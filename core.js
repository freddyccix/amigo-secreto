/* Amigo secreto — lógica sin pantalla: base de datos y sorteo.
   Funciona en el navegador (window.Core) y en Node (pruebas). */
(function (root) {
  const SEP = "\u001f";

  const SCHEMA = `
CREATE TABLE IF NOT EXISTS draws(id INTEGER PRIMARY KEY, title TEXT, budget TEXT, date TEXT, me TEXT, logo TEXT, created_at TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS participants(id INTEGER PRIMARY KEY, draw_id INTEGER REFERENCES draws(id) ON DELETE CASCADE, name TEXT, code TEXT, sent INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS couples(draw_id INTEGER REFERENCES draws(id) ON DELETE CASCADE, a TEXT, b TEXT);
CREATE TABLE IF NOT EXISTS exceptions(draw_id INTEGER REFERENCES draws(id) ON DELETE CASCADE, a TEXT, b TEXT, both INTEGER DEFAULT 1);`;

  const CLEAN = `DELETE FROM participants WHERE draw_id NOT IN (SELECT id FROM draws);
DELETE FROM couples WHERE draw_id NOT IN (SELECT id FROM draws);
DELETE FROM exceptions WHERE draw_id NOT IN (SELECT id FROM draws);`;

  const CHILD = ["participants", "couples", "exceptions"];

  /* Deja la base lista: tablas, columnas nuevas y limpieza de huérfanos. */
  function prepare(db) {
    db.run("PRAGMA foreign_keys=ON;");
    db.run(SCHEMA);
    const cols = rows(db, "PRAGMA table_info(draws)").map(c => c.name);
    if (!cols.includes("redone")) db.run("ALTER TABLE draws ADD COLUMN redone INTEGER DEFAULT 0");
    db.run(CLEAN);
    return db;
  }

  function rows(db, sql, p = []) {
    const st = db.prepare(sql); st.bind(p);
    const out = []; while (st.step()) out.push(st.getAsObject());
    st.free(); return out;
  }

  /* Transacción segura: si algo falla se deshace y la base no queda trabada. */
  function tx(db, fn) {
    db.run("BEGIN");
    try { const r = fn(); db.run("COMMIT"); return r; }
    catch (e) { try { db.run("ROLLBACK"); } catch { } throw e; }
  }

  function removeDraw(db, id) {
    tx(db, () => {
      CHILD.forEach(t => db.run(`DELETE FROM ${t} WHERE draw_id=?`, [id]));
      db.run("DELETE FROM draws WHERE id=?", [id]);
    });
  }

  function wipeAll(db) {
    tx(db, () => [...CHILD, "draws"].forEach(t => db.run(`DELETE FROM ${t}`)));
  }

  /* Guarda un sorteo nuevo o reemplaza uno existente con un resultado nuevo.
     list: [{ name, code }], exc: [{ a, b, both }] */
  function saveDraw(db, { id, title, budget, date, me, logo, list, exc = [] }) {
    return tx(db, () => {
      let redone = false;
      if (id) {
        redone = rows(db, "SELECT COUNT(*) n FROM participants WHERE draw_id=? AND sent=1", [id])[0].n > 0;
        db.run("UPDATE draws SET title=?,budget=?,date=?,me=?,logo=? WHERE id=?", [title, budget, date, me, logo, id]);
        if (redone) db.run("UPDATE draws SET redone=1 WHERE id=?", [id]);
        CHILD.forEach(t => db.run(`DELETE FROM ${t} WHERE draw_id=?`, [id]));
      } else {
        db.run("INSERT INTO draws(title,budget,date,me,logo) VALUES(?,?,?,?,?)", [title, budget, date, me, logo]);
        id = rows(db, "SELECT last_insert_rowid() id")[0].id;
      }
      list.forEach(p => db.run("INSERT INTO participants(draw_id,name,code) VALUES(?,?,?)", [id, p.name, p.code]));
      exc.forEach(x => db.run("INSERT INTO exceptions(draw_id,a,b,both) VALUES(?,?,?,?)", [id, x.a, x.b, x.both ? 1 : 0]));
      return id;
    });
  }

  function randomInt(n) {
    const c = root.crypto || (typeof require === "function" ? require("crypto").webcrypto : null);
    return c.getRandomValues(new Uint32Array(1))[0] % n;
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /* Excepciones como conjunto "da\u001frecibe". */
  function bannedSet(exc) {
    const s = new Set();
    exc.forEach(x => { s.add(x.a + SEP + x.b); if (x.both) s.add(x.b + SEP + x.a); });
    return s;
  }

  /* Sorteo: una sola cadena que pasa por todos; si las excepciones no lo permiten,
     varias cadenas pero sin parejas cerradas (A→B→A). null si es imposible. */
  function assign(names, banned) {
    const ok = (g, r) => g !== r && !banned.has(g + SEP + r);
    const n = names.length;
    for (let t = 0; t < 200; t++) {
      const order = shuffle([...names]), path = [order[0]], used = new Set(path);
      let steps = 0;
      const go = () => {
        if (++steps > 20000) return false;
        if (path.length === n) return ok(path[n - 1], path[0]);
        for (const r of shuffle(order.filter(x => !used.has(x)))) {
          if (!ok(path[path.length - 1], r)) continue;
          path.push(r); used.add(r);
          if (go()) return true;
          path.pop(); used.delete(r);
        }
        return false;
      };
      if (go()) return new Map(path.map((g, i) => [g, path[(i + 1) % n]]));
    }
    for (let t = 0; t < 200; t++) {
      const givers = shuffle([...names]), used = new Set(), res = new Map();
      const go = i => {
        if (i === n) return true;
        const g = givers[i];
        for (const r of shuffle([...names])) {
          if (!ok(g, r) || used.has(r) || res.get(r) === g) continue;
          used.add(r); res.set(g, r);
          if (go(i + 1)) return true;
          used.delete(r); res.delete(g);
        }
        return false;
      };
      if (go(0)) return res;
    }
    return null;
  }

  /* ¿Son estos bytes un respaldo de Amigo secreto? Revisa la cabecera de SQLite y que existan las tablas,
     antes de reemplazar nada. Un archivo vacío o de otra app se rechaza. */
  const HEADER = "SQLite format 3\u0000";
  async function isBackup(bytes, SQLlib) {
    if (!bytes || bytes.length < 100) return false;
    for (let i = 0; i < HEADER.length; i++) if (bytes[i] !== HEADER.charCodeAt(i)) return false;
    let d;
    try {
      d = new SQLlib.Database(bytes);
      const t = rows(d, "SELECT name FROM sqlite_master WHERE type='table'").map(r => r.name);
      return t.includes("draws") && t.includes("participants");
    } catch { return false; } finally { d?.close(); }
  }

  const api = { isBackup, SEP, SCHEMA, CLEAN, prepare, rows, tx, removeDraw, wipeAll, saveDraw, shuffle, bannedSet, assign };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Core = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
