/* Amigo secreto v1.7.3 — datos en SQLite (sql.js) guardados en este dispositivo */
{
const $ = id => document.getElementById(id);
const enc = new TextEncoder(), dec = new TextDecoder();
const SEP = "\u001f";
const BASE = location.origin + location.pathname;
const hex = b => [...b].map(x => x.toString(16).padStart(2, "0")).join("");
const unhex = s => new Uint8Array(s.match(/../g).map(h => parseInt(h, 16)));
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rand = n => crypto.getRandomValues(new Uint8Array(n));

const svg = d => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  money: svg('<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v.01M18 14.5v.01"/>'),
  cal: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  users: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c2 .8 3.2 2.5 3.5 5.2"/>'),
  ban: svg('<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/>')
};
/* ---------- enlaces ---------- */
function encode(parts) {
  const data = enc.encode(parts.join(SEP));
  const key = rand(data.length);
  return "s" + hex(key) + hex(data.map((b, i) => b ^ key[i]));
}
function decode(full) {
  const code = full.split(".")[0];
  if (!/^s([0-9a-f]{2})+$/.test(code)) return null;
  const all = unhex(code.slice(1));
  if (all.length % 2) return null;
  const n = all.length / 2, key = all.slice(0, n), c = all.slice(n);
  try {
    const p = dec.decode(c.map((b, i) => b ^ key[i]), { fatal: true }).split(SEP);
    return p.length >= 4 && p[0] && p[1] ? p : null;
  } catch { return null; }
}
const linkFor = code => BASE + "#" + code;
const MIME = { j: "jpeg", p: "png", w: "webp" };
const logoOf = full => {
  let l = full.split(".")[1]; if (!l) return null;
  let t = "j"; const m = l.match(/^([jpw])~(.*)$/); if (m) { t = m[1]; l = m[2]; }
  if (!/^[A-Za-z0-9_-]+$/.test(l)) return null;
  return { src: `data:image/${MIME[t]};base64,` + l.replace(/-/g, "+").replace(/_/g, "/"), clear: t !== "j" };
};

/* ---------- vistas ---------- */
const VIEWS = ["lock", "home", "edit", "detail", "rev", "loading"];
function show(v) { VIEWS.forEach(x => $(x).hidden = x !== v); scrollTo(0, 0); }
document.addEventListener("click", e => { const g = e.target.closest("[data-go]"); if (g) { if (g.dataset.go === "home") renderHome(); show(g.dataset.go); } });

/* ---------- modo participante ---------- */
let opened = false;
function reveal(code) {
  show("rev");
  const p = decode(code);
  if (!p) { $("bad").hidden = false; $("gift").hidden = true; $("tap").hidden = true; return; }
  const [giver, receiver, budget, date, logo, where = "gt"] = p;
  const inLink = logoOf(code);
  if (inLink || (logo && /^[a-z0-9-]+$/.test(logo))) {
    const src = inLink ? inLink.src : `logos/${logo}.png`, clear = inLink ? inLink.clear : true;
    if (where.includes("g")) { $("badge").src = src; $("badge").hidden = false; $("badge").classList.toggle("clear", clear); }
    if (where.includes("t")) { $("toplogo").src = src; $("toplogo").hidden = false; $("toplogo").classList.toggle("clear", clear); }
    if (where.includes("b")) { $("wm").style.backgroundImage = `url("${src}")`; $("wm").hidden = false; }
    $("badge").onerror = $("toplogo").onerror = e => e.target.hidden = true;
  }
  document.title = "Amigo secreto de " + giver;
  $("hi").textContent = `¡Hola, ${giver}!`;
  $("who").textContent = receiver;
  $("info").innerHTML = [budget && `${IC.money}${esc(budget)}`, date && `${IC.cal}${esc(date)}`].filter(Boolean).map(s => `<span>${s}</span>`).join("");
}
function burstLines(svgEl, cx, cy, r1, r2, n) {
  const NS = "http://www.w3.org/2000/svg", cols = ["var(--red)", "var(--ink)", "var(--gold)"];
  svgEl.innerHTML = "";
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 - Math.PI / 2 + (k % 2 ? .12 : 0), l = document.createElementNS(NS, "line");
    const rr = k % 2 ? r2 * .8 : r2;
    l.setAttribute("x1", cx + Math.cos(a) * r1); l.setAttribute("y1", cy + Math.sin(a) * r1);
    l.setAttribute("x2", cx + Math.cos(a) * rr); l.setAttribute("y2", cy + Math.sin(a) * rr);
    l.setAttribute("pathLength", 100); l.setAttribute("stroke", cols[k % 3]);
    l.style.animationDelay = (k % 3) * 60 + "ms";
    svgEl.appendChild(l);
  }
  svgEl.classList.remove("go"); svgEl.getBoundingClientRect(); svgEl.classList.add("go");
}
$("gift").addEventListener("click", () => {
  if (opened) return;
  opened = true;
  const g = $("gift");
  g.classList.remove("idle"); g.classList.add("tug");
  $("tap").hidden = true;
  setTimeout(() => {
    g.classList.remove("tug"); g.classList.add("open");
    const st = g.parentElement.getBoundingClientRect(), b = $("burst");
    b.setAttribute("viewBox", `0 0 ${st.width} ${st.height}`);
    const gw = g.getBoundingClientRect().width; burstLines(b, st.width / 2, st.height / 2, gw * .45, gw * .82, 16);
    $("nm").classList.add("show");
    $("info").hidden = false; $("hideBtn").hidden = false;
    $("sub").textContent = "Haz una captura de pantalla para guardar el nombre de tu amigo secreto.";
    setTimeout(() => { $("rev").classList.add("done"); setTimeout(centerRev, 950); }, 1150);
  }, 320);
});
/* centra verticalmente el resultado en la pantalla */
function centerRev() {
  const r = $("rev"); if (!r.classList.contains("done")) return;
  const top = r.getBoundingClientRect().top + scrollY;
  const pad = parseFloat(r.style.paddingTop) || 14, rt = r.getBoundingClientRect().top;
  const bottom = Math.max(...[...r.children].filter(c => !c.hidden && c.offsetParent !== null).map(c => c.getBoundingClientRect().bottom));
  const h = bottom - (rt + pad);
  r.style.paddingTop = Math.max(14, (innerHeight - h) / 2 - top) + "px";
}
addEventListener("resize", () => centerRev());
$("hideBtn").addEventListener("click", () => {
  const vis = $("nm").classList.toggle("show");
  $("hideBtn").textContent = vis ? "Ocultar el nombre" : "Mostrar el nombre";
});

const cv = $("cf"), cx = cv.getContext("2d");
let bits = [], raf = 0;
function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const d = devicePixelRatio;
  cv.width = innerWidth * d; cv.height = innerHeight * d;
  const cols = ["#C41E3A", "#D9A441", "#2E5E4E", "#1F1B17", "#F2B8B5"];
  bits = Array.from({ length: 160 }, () => ({
    x: cv.width / 2, y: cv.height * .45, vx: (Math.random() - .5) * 22 * d, vy: (-Math.random() * 20 - 6) * d,
    r: Math.random() * Math.PI, vr: (Math.random() - .5) * .4, w: (6 + Math.random() * 6) * d, c: cols[Math.random() * cols.length | 0]
  }));
  cancelAnimationFrame(raf);
  const step = () => {
    cx.clearRect(0, 0, cv.width, cv.height);
    for (const p of bits) {
      p.vy += .55 * d; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.r); cx.fillStyle = p.c; cx.fillRect(-p.w / 2, -p.w / 4, p.w, p.w / 2); cx.restore();
    }
    bits = bits.filter(p => p.y < cv.height + 40);
    if (bits.length) raf = requestAnimationFrame(step); else cx.clearRect(0, 0, cv.width, cv.height);
  };
  step();
}

/* ---------- almacenamiento (IndexedDB guarda el archivo SQLite) ---------- */
const idb = (mode, fn) => new Promise((res, rej) => {
  const r = indexedDB.open("amigo-secreto", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("kv");
  r.onerror = () => rej(r.error);
  r.onsuccess = () => {
    const tx = r.result.transaction("kv", mode), st = tx.objectStore("kv");
    const q = fn(st);
    tx.oncomplete = () => res(q?.result); tx.onerror = () => rej(tx.error);
  };
});
const loadBytes = () => idb("readonly", s => s.get("db"));
const saveBytes = b => idb("readwrite", s => s.put(b, "db"));
const wipeBytes = () => idb("readwrite", s => s.delete("db"));

let SQL, db;
const SCHEMA = `
CREATE TABLE IF NOT EXISTS draws(id INTEGER PRIMARY KEY, title TEXT, budget TEXT, date TEXT, me TEXT, logo TEXT, created_at TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS participants(id INTEGER PRIMARY KEY, draw_id INTEGER REFERENCES draws(id) ON DELETE CASCADE, name TEXT, code TEXT, sent INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS couples(draw_id INTEGER REFERENCES draws(id) ON DELETE CASCADE, a TEXT, b TEXT);
CREATE TABLE IF NOT EXISTS exceptions(draw_id INTEGER REFERENCES draws(id) ON DELETE CASCADE, a TEXT, b TEXT, both INTEGER DEFAULT 1);`;
function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
async function openDb(bytes) {
  if (!SQL) { await loadScript("lib/sql-wasm.js"); SQL = await initSqlJs({ locateFile: f => "lib/" + f }); }
  const d = new SQL.Database(bytes || undefined);
  d.run("PRAGMA foreign_keys=ON;"); d.run(SCHEMA);
  try { d.run("ALTER TABLE draws ADD COLUMN redone INTEGER DEFAULT 0"); } catch {}
  d.run(CLEAN);
  return d;
}
const all = (sql, p = []) => { const st = db.prepare(sql); st.bind(p); const out = []; while (st.step()) out.push(st.getAsObject()); st.free(); return out; };
async function persist() { const b = db.export(); db.run("PRAGMA foreign_keys=ON;"); await saveBytes(b); }
const CLEAN = `DELETE FROM participants WHERE draw_id NOT IN (SELECT id FROM draws);
DELETE FROM couples WHERE draw_id NOT IN (SELECT id FROM draws);
DELETE FROM exceptions WHERE draw_id NOT IN (SELECT id FROM draws);`;
function removeDraw(id) {
  db.run("BEGIN");
  if (wasSent) db.run("UPDATE draws SET redone=1 WHERE id=?", [id]);
  ["participants", "couples", "exceptions"].forEach(t => db.run(`DELETE FROM ${t} WHERE draw_id=?`, [id]));
  db.run("DELETE FROM draws WHERE id=?", [id]);
  db.run("COMMIT");
}

/* migra el sorteo de la versión anterior (sin base de datos) */
function migrateOld() {
  try {
    const old = JSON.parse(localStorage.getItem("as-draw") || "null");
    if (!old?.list?.length) return false;
    db.run("INSERT INTO draws(title,me) VALUES(?,?)", ["Sorteo anterior", old.me || ""]);
    const id = all("SELECT last_insert_rowid() id")[0].id;
    old.list.forEach(x => db.run("INSERT INTO participants(draw_id,name,code,sent) VALUES(?,?,?,?)", [id, x.name, x.code, x.sent ? 1 : 0]));
    localStorage.removeItem("as-draw");
    return true;
  } catch { return false; }
}

/* ---------- bloqueo ---------- */
const lockCfg = { get() { try { return JSON.parse(localStorage.getItem("as-lock") || "null"); } catch { return null; } }, set(v) { localStorage.setItem("as-lock", JSON.stringify(v)); } };
function lockPane(id) { ["lockSetup", "pinForm", "keyBox", "wipeBox"].forEach(x => $(x).hidden = x !== id); show("lock"); }
let pinMode = "unlock";
async function pinHash(pin, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
  return b64(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 150000 }, k, 256));
}
async function startLock() {
  const cfg = lockCfg.get();
  if (!cfg) {
    const can = window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false);
    $("useKey").hidden = !can;
    return lockPane("lockSetup");
  }
  if (cfg.type === "none") return enterApp();
  if (cfg.type === "pin") { pinMode = "unlock"; $("pinLabel").textContent = "Escribe tu PIN"; $("pin2").hidden = true; $("forgot").hidden = false; $("pin").value = ""; lockPane("pinForm"); return; }
  lockPane("keyBox");
}
async function lockSettings() {
  const cfg = lockCfg.get(), now = { pin: "PIN", key: "huella o Face ID" }[cfg?.type] || "ninguno";
  const can = window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable?.().catch(() => false);
  $("useKey").hidden = !can; $("setupCancel").hidden = false;
  $("lockMsg").textContent = `Bloqueo actual: ${now}.`;
  lockPane("lockSetup");
}
$("setupCancel").onclick = () => { $("setupCancel").hidden = true; $("lockMsg").textContent = "Tus sorteos se guardan solo en este dispositivo."; if (db) { renderHome(); show("home"); } else enterApp(); };
$("lockBtn").onclick = lockSettings;
$("usePin").onclick = () => { pinMode = "new"; $("pinLabel").textContent = "Crea un PIN de 4 a 8 números"; $("pin2").hidden = false; $("forgot").hidden = true; lockPane("pinForm"); $("pin").focus(); };
$("useNone").onclick = () => { lockCfg.set({ type: "none" }); enterApp(); };
$("useKey").onclick = async () => {
  try {
    const c = await navigator.credentials.create({ publicKey: {
      challenge: rand(32), rp: { name: "Amigo secreto" },
      user: { id: rand(16), name: "organizador", displayName: "Organizador del sorteo" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" }, timeout: 60000 } });
    lockCfg.set({ type: "key", id: b64(c.rawId) });
    enterApp();
  } catch { $("useKey").textContent = "No se pudo activar. Prueba con un PIN"; }
};
$("pinForm").addEventListener("submit", async e => {
  e.preventDefault();
  const pin = $("pin").value.trim(), err = $("pinErr"); err.hidden = true;
  if (!/^\d{4,8}$/.test(pin)) { err.textContent = "El PIN debe tener de 4 a 8 números."; err.hidden = false; return; }
  if (pinMode === "new") {
    if (pin !== $("pin2").value.trim()) { err.textContent = "Los dos PIN no coinciden."; err.hidden = false; return; }
    const salt = rand(16);
    lockCfg.set({ type: "pin", salt: b64(salt), hash: await pinHash(pin, salt) });
    return enterApp();
  }
  const cfg = lockCfg.get();
  if (await pinHash(pin, unb64(cfg.salt)) === cfg.hash) enterApp();
  else { err.textContent = "PIN incorrecto."; err.hidden = false; $("pin").value = ""; }
});
$("keyGo").onclick = async () => {
  $("keyErr").hidden = true;
  try {
    await navigator.credentials.get({ publicKey: { challenge: rand(32), allowCredentials: [{ type: "public-key", id: unb64(lockCfg.get().id) }], userVerification: "required", timeout: 60000 } });
    enterApp();
  } catch { $("keyErr").textContent = "No se pudo verificar. Inténtalo de nuevo."; $("keyErr").hidden = false; }
};
$("forgot").onclick = $("forgot2").onclick = () => lockPane("wipeBox");
$("wipeNo").onclick = () => startLock();
$("wipeYes").onclick = async () => { await wipeBytes(); localStorage.removeItem("as-lock"); db = null; startLock(); };

/* ---------- app del organizador ---------- */
async function enterApp() {
  $("setupCancel").hidden = true; $("lockMsg").textContent = "Tus sorteos se guardan solo en este dispositivo.";
  show("loading");
  try {
    db = await openDb(await loadBytes());
    if (migrateOld()) await persist();
    navigator.storage?.persist?.().catch(() => {});
  } catch (e) {
    $("loading").textContent = "No se pudieron abrir tus sorteos en este navegador.";
    return;
  }
  renderHome(); show("home");
}

const TRASH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>';
function renderHome() {
  const rows = all(`SELECT d.*, COUNT(p.id) n, SUM(p.sent) s FROM draws d LEFT JOIN participants p ON p.draw_id=d.id GROUP BY d.id ORDER BY d.id DESC`);
  $("empty").hidden = rows.length > 0;
  $("listHint").hidden = !rows.length;
  $("draws").innerHTML = rows.map(r => { const t = esc(r.title || "Sorteo sin nombre"); return `<li class="sw">
    <button class="del" type="button" data-del="${r.id}" aria-label="Eliminar ${t}" tabindex="-1">${TRASH}<span>Eliminar</span></button>
    <div class="row"><button class="item" type="button" data-open="${r.id}">
      ${r.logo ? `<img class="logo" src="${esc(r.logo)}" alt="">` : `<span class="ph"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="9" width="18" height="12" rx="2"/><path d="M2 9h20M12 9v12M12 9c-1.5-4-6-5-6-2.5S10 9 12 9zm0 0c1.5-4 6-5 6-2.5S14 9 12 9z"/></svg></span>`}
      <span class="txt"><b>${t}</b><small>${r.n} participantes · ${r.s || 0} enviados${r.date ? " · " + esc(r.date) : ""}</small></span></button>
      <button class="trash" type="button" data-del="${r.id}" aria-label="Eliminar ${t}">${TRASH}</button></div></li>`; }).join("");
}
/* deslizar a la izquierda para mostrar "Eliminar" */
let swRow = null, swX = 0, swDx = 0, swMoved = false;
const closeSwipes = except => document.querySelectorAll("#draws .row.open").forEach(r => { if (r !== except) { r.classList.remove("open"); r.style.transform = ""; setTimeout(() => { if (!r.classList.contains("open")) r.parentElement.classList.remove("act"); }, 380); } });
$("draws").addEventListener("pointerdown", e => {
  const r = e.target.closest(".row"); if (!r || e.target.closest(".trash")) return;
  swRow = r; swX = e.clientX; swDx = 0; swMoved = false; r.style.transition = "none";
});
addEventListener("pointermove", e => {
  if (!swRow) return;
  swDx = e.clientX - swX + (swRow.classList.contains("open") ? -96 : 0);
  if (Math.abs(e.clientX - swX) > 8) swMoved = true;
  if (swMoved) { swRow.parentElement.classList.add("act"); swRow.style.transform = `translateX(${Math.max(-120, Math.min(0, swDx))}px)`; }
});
addEventListener("pointerup", () => {
  if (!swRow) return;
  const r = swRow; swRow = null; r.style.transition = "";
  if (!swMoved) return;
  const open = swDx < -48; r.classList.toggle("open", open); r.style.transform = open ? "translateX(-96px)" : "";
  if (!open) setTimeout(() => { if (!r.classList.contains("open")) r.parentElement.classList.remove("act"); }, 380);
  if (open) closeSwipes(r);
  r.dataset.justSwiped = "1"; setTimeout(() => delete r.dataset.justSwiped, 50);
});
addEventListener("pointercancel", () => { if (swRow) { swRow.style.transition = ""; swRow.style.transform = swRow.classList.contains("open") ? "translateX(-96px)" : ""; swRow = null; } });
$("draws").addEventListener("click", async e => {
  const row = e.target.closest(".row");
  if (row?.dataset.justSwiped) return;
  const del = e.target.closest("[data-del]");
  if (del) {
    const id = +del.dataset.del, t = all("SELECT title FROM draws WHERE id=?", [id])[0]?.title || "este sorteo";
    if (await ask(`Se eliminará “${t}”. Los enlaces que ya enviaste seguirán funcionando.`)) { removeDraw(id); await persist(); renderHome(); }
    else closeSwipes();
    return;
  }
  if (row?.classList.contains("open")) { closeSwipes(); return; }
  const b = e.target.closest("[data-open]"); if (b) openDetail(+b.dataset.open);
});

/* nuevo sorteo */
let logoData = "", LOGOS = [];
async function loadLogos() {
  try { LOGOS = (await (await fetch("logos/logos.json", { cache: "no-cache" })).json()).filter(l => /^[a-z0-9-]+$/.test(l.id)); } catch { LOGOS = []; }
  $("logoField").hidden = !LOGOS.length;
  $("logoSel").innerHTML = '<option value="">Sin logo</option>' + LOGOS.map(l => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join("");
}
let uploaded = "", linkLogo = "";
const b64url = d => d.split(",")[1].replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function hasAlpha(img) {
  const c = document.createElement("canvas"), k = Math.min(1, 64 / Math.max(img.width, img.height));
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext("2d"); g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
  return false;
}
function trimBox(img, alpha) {
  const c = document.createElement("canvas"), k = Math.min(1, 512 / Math.max(img.width, img.height));
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext("2d"); g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height).data, W = c.width, H = c.height;
  const r0 = d[0], g0 = d[1], b0 = d[2];
  const fg = i => alpha ? d[i + 3] > 12 : Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) > 48;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (fg((y * W + x) * 4)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { sx: 0, sy: 0, sw: img.width, sh: img.height };
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * .04);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
  return { sx: x0 / k, sy: y0 / k, sw: (x1 - x0 + 1) / k, sh: (y1 - y0 + 1) / k };
}
function tiny(img, px, q, alpha, box) {
  box = box || { sx: 0, sy: 0, sw: img.width, sh: img.height };
  const k = Math.min(1, px / Math.max(box.sw, box.sh)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(box.sw * k)); c.height = Math.max(1, Math.round(box.sh * k));
  const g = c.getContext("2d"); g.imageSmoothingQuality = "high";
  if (!alpha) { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
  g.drawImage(img, box.sx, box.sy, box.sw, box.sh, 0, 0, c.width, c.height);
  if (!alpha) return "j~" + b64url(c.toDataURL("image/jpeg", q));
  const w = c.toDataURL("image/webp", q);
  return w.startsWith("data:image/webp") ? "w~" + b64url(w) : "p~" + b64url(c.toDataURL("image/png"));
}
function showLogo() { $("logoWhere").hidden = !(uploaded || $("logoSel").value); const src = uploaded || ($("logoSel").value ? `logos/${$("logoSel").value}.png` : ""); logoData = src; $("logoPrev").src = src; $("logoPrev").hidden = !src; $("logoPh").hidden = !!src; $("logoDel").hidden = !src; }
$("logoDel").onclick = () => { uploaded = ""; linkLogo = ""; $("logo").value = ""; $("logoSel").value = ""; showLogo(); };
$("logoSel").addEventListener("change", showLogo);
$("logo").addEventListener("change", () => {
  const file = $("logo").files[0]; if (!file) { uploaded = ""; linkLogo = ""; $("logoWhere").hidden = !$("logoSel").value; return showLogo(); }
  const img = new Image();
  img.onload = () => {
    const a = hasAlpha(img), box = trimBox(img, a), max = a ? 20000 : 15000;
    const k = Math.min(1, 256 / Math.max(box.sw, box.sh)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(box.sw * k)); c.height = Math.max(1, Math.round(box.sh * k));
    c.getContext("2d").drawImage(img, box.sx, box.sy, box.sw, box.sh, 0, 0, c.width, c.height);
    uploaded = c.toDataURL("image/png");
    for (const [px, q] of [[288, .75], [256, .72], [224, .7], [192, .65], [160, .6], [128, .6], [96, .6], [64, .5]]) { linkLogo = tiny(img, px, q, a, box); if (linkLogo.length <= max) break; }
    $("logoWhere").hidden = false;
    URL.revokeObjectURL(img.src); showLogo();
  };
  img.src = URL.createObjectURL(file);
});
const readNames = () => $("names").value.split("\n").map(s => s.trim()).filter(Boolean);
function fillMe() {
  const cur = $("me").value;
  $("me").innerHTML = '<option value="">Elige tu nombre</option>' + readNames().map(n => `<option${n === cur ? " selected" : ""}>${esc(n)}</option>`).join("");
}
let EXC = [];
function fillEx() {
  const names = readNames(), opts = names.map(n => `<option>${esc(n)}</option>`).join("");
  const a = $("exA").value, b = $("exB").value;
  $("exA").innerHTML = opts; $("exB").innerHTML = opts;
  if (names.includes(a)) $("exA").value = a;
  if (names.includes(b) && b !== $("exA").value) $("exB").value = b; else if (names.length > 1) $("exB").value = names.find(n => n !== $("exA").value);
  $("exField").hidden = names.length < 2;
  EXC = EXC.filter(x => names.includes(x.a) && names.includes(x.b));
  drawEx();
}
function drawEx() {
  $("exList").innerHTML = EXC.map((x, i) => `<li>${esc(x.a)} ${x.both ? "⇄" : "→"} ${esc(x.b)}<button type="button" data-rm="${i}" aria-label="Quitar excepción">×</button></li>`).join("");
}
$("exAdd").onclick = () => {
  const a = $("exA").value, b = $("exB").value, both = $("exBoth").checked, e = $("exErr");
  e.hidden = true;
  if (!a || !b || a === b) { e.textContent = "Elige dos personas distintas."; e.hidden = false; return; }
  if (EXC.some(x => (x.a === a && x.b === b) || (x.both && x.a === b && x.b === a))) { e.textContent = "Esa excepción ya está agregada."; e.hidden = false; return; }
  EXC.push({ a, b, both }); drawEx();
};
$("exList").addEventListener("click", e => { const b = e.target.closest("[data-rm]"); if (b) { EXC.splice(+b.dataset.rm, 1); drawEx(); } });
$("names").addEventListener("input", () => { fillMe(); fillEx(); });
$("iam").addEventListener("change", () => { $("meBox").hidden = !$("iam").checked; fillMe(); });
let editId = 0, editLimited = false;
function setEditMode(id, limited) {
  editId = id; editLimited = limited;
  $("editT").textContent = id ? "Editar sorteo" : "Nuevo sorteo";
  $("fs").disabled = limited; $("lockNote").hidden = !limited;
  $("saveBtn").textContent = !id ? "Sortear" : limited ? "Guardar" : "Guardar y volver a sortear";
}
$("editBack").onclick = () => editId ? openDetail(editId) : (renderHome(), show("home"));
$("newBtn").onclick = () => {
  setEditMode(0, false);
  $("f").reset(); logoData = ""; uploaded = ""; linkLogo = ""; $("logoWhere").hidden = true; $("logoPrev").hidden = true; $("logoPh").hidden = false; $("logoDel").hidden = true; $("meBox").hidden = true; $("err").hidden = true;
  EXC = []; fillEx(); loadLogos(); show("edit");
};
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/* Una sola cadena: A → B → C → … → A. Nadie se regala a sí mismo ni hay parejas cerradas. */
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
  /* Si las excepciones impiden una sola cadena: varias cadenas, pero sin parejas cerradas. */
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

$("f").addEventListener("submit", async e => {
  e.preventDefault();
  const err = $("err"), fail = m => { err.textContent = m; err.hidden = false; err.scrollIntoView({ block: "center" }); };
  err.hidden = true;
  if (editId && editLimited) {
    db.run("UPDATE draws SET title=? WHERE id=?", [$("title").value.trim(), editId]);
    await persist(); return openDetail(editId);
  }
  const names = readNames(), seen = new Set();
  const dup = names.find(n => { const k = n.toLowerCase(); if (seen.has(k)) return true; seen.add(k); });
  if (names.length < 3) return fail("Necesitas al menos 3 participantes.");
  if (dup) return fail(`“${dup}” está repetido. Agrega una inicial para diferenciarlos.`);
  const banned = new Set(), have = new Set(names);
  for (const x of EXC) {
    if (!have.has(x.a) || !have.has(x.b)) continue;
    banned.add(x.a + SEP + x.b); if (x.both) banned.add(x.b + SEP + x.a);
  }
  const me = $("iam").checked ? $("me").value : "";
  if ($("iam").checked && !me) return fail("Elige cuál de los participantes eres tú.");
  const res = assign(names, banned);
  if (!res) return fail("Con esas excepciones no hay forma de sortear. Agrega participantes o quita alguna excepción.");
  const title = $("title").value.trim(), budget = $("budget").value.trim(), date = $("date").value.trim();
  const where = ["g", "t", "b"].filter(k => $("lw_" + k).checked).join("") || "-";
  const wasSent = editId ? all("SELECT COUNT(*) n FROM participants WHERE draw_id=? AND sent=1", [editId])[0].n > 0 : false;
  db.run("BEGIN");
  let id = editId;
  if (id) db.run("UPDATE draws SET title=?,budget=?,date=?,me=?,logo=? WHERE id=?", [title, budget, date, me, logoData, id]);
  else { db.run("INSERT INTO draws(title,budget,date,me,logo) VALUES(?,?,?,?,?)", [title, budget, date, me, logoData]); id = all("SELECT last_insert_rowid() id")[0].id; }
  if (wasSent) db.run("UPDATE draws SET redone=1 WHERE id=?", [id]);
  ["participants", "couples", "exceptions"].forEach(t => db.run(`DELETE FROM ${t} WHERE draw_id=?`, [id]));
  names.forEach(n => db.run("INSERT INTO participants(draw_id,name,code) VALUES(?,?,?)", [id, n, encode([n, res.get(n), budget, date, $("logoSel").value, where]) + (linkLogo ? "." + linkLogo : "")]));
  EXC.filter(x => have.has(x.a) && have.has(x.b)).forEach(x => db.run("INSERT INTO exceptions(draw_id,a,b,both) VALUES(?,?,?,?)", [id, x.a, x.b, x.both ? 1 : 0]));
  db.run("COMMIT");
  await persist();
  setEditMode(0, false);
  await drawShow(names);
  openDetail(id);
});

/* editar un sorteo */
async function openEdit(id) {
  const d = all("SELECT * FROM draws WHERE id=?", [id])[0];
  const ps = all("SELECT name,code,sent FROM participants WHERE draw_id=? ORDER BY id", [id]);
  const sent = ps.filter(p => p.sent).length;
  $("f").reset(); $("err").hidden = true;
  $("title").value = d.title || ""; $("budget").value = d.budget || ""; $("date").value = d.date || "";
  $("names").value = ps.map(p => p.name).join("\n");
  EXC = all("SELECT a,b,both FROM exceptions WHERE draw_id=?", [id]).map(x => ({ a: x.a, b: x.b, both: !!x.both }))
    .concat(all("SELECT a,b FROM couples WHERE draw_id=?", [id]).map(x => ({ a: x.a, b: x.b, both: true })));
  fillMe(); fillEx();
  $("iam").checked = !!d.me; $("meBox").hidden = !d.me; if (d.me) $("me").value = d.me;
  await loadLogos();
  const first = ps[0]?.code || "", fp = decode(first) || [];
  linkLogo = first.split(".")[1] || "";
  uploaded = (d.logo || "").startsWith("data:") ? d.logo : "";
  if (fp[4] && LOGOS.some(l => l.id === fp[4])) $("logoSel").value = fp[4];
  const where = fp[5] || "gt";
  ["g", "t", "b"].forEach(k => $("lw_" + k).checked = where.includes(k));
  showLogo(); $("logoWhere").hidden = !(linkLogo || $("logoSel").value);
  $("lockTxt").textContent = `Ya enviaste ${sent} enlace${sent === 1 ? "" : "s"}. Puedes cambiar el nombre del sorteo, que solo ves tú. Para cambiar lo demás hay que rehacer el sorteo y enviar enlaces nuevos a todos; los anteriores seguirán abriéndose con el resultado viejo.`;
  setEditMode(id, sent > 0);
  show("edit");
}
$("editBtn").onclick = () => openEdit(cur);
$("remake").onclick = async () => {
  if (!await ask("Se hará un sorteo nuevo con enlaces nuevos para todos. Los enlaces que ya enviaste seguirán abriéndose con el resultado anterior, así que avisa a todos que solo vale el nuevo. El mensaje de WhatsApp lo dirá.", "Sí, rehacer")) return;
  setEditMode(editId, false);
};

/* animación del sorteo */
const wait = ms => new Promise(r => setTimeout(r, ms));
async function drawShow(names) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const box = $("drawShow"), chips = $("chips"), sv = $("showSvg"), T = $("showT"), P = $("showP");
  let skip = false; box.onclick = () => skip = true;
  const W = innerWidth, H = innerHeight, cx = W / 2, cy = H * .42, R = Math.min(W * .34, H * .24, 210);
  const say = async (t, p = "") => { T.classList.add("swap"); await wait(220); T.textContent = t; P.textContent = p; T.classList.remove("swap"); };
  sv.setAttribute("viewBox", `0 0 ${W} ${H}`);
  sv.innerHTML = `<circle class="track" cx="${cx}" cy="${cy}" r="${R}" pathLength="100" transform="rotate(-90 ${cx} ${cy})"/>
    <circle class="run" cx="${cx}" cy="${cy}" r="${R}" pathLength="100" transform="rotate(-90 ${cx} ${cy})"/>
    <g class="art" transform="translate(${cx - 70} ${cy - 66}) scale(.7)">
      <g class="body"><rect class="d red" x="34" y="84" width="132" height="98" rx="10" pathLength="100"/><rect class="d pap" x="89" y="84" width="22" height="98" pathLength="100"/></g>
      <g class="lidg"><rect class="d red" x="22" y="56" width="156" height="32" rx="8" pathLength="100"/><rect class="d pap" x="89" y="56" width="22" height="32" pathLength="100"/>
      <path class="d pap" pathLength="100" d="M100 55c-9-20-36-26-39-12s25 13 39 12z"/><path class="d pap" pathLength="100" d="M100 55c9-20 36-26 39-12s-25 13-39 12z"/></g>
    </g><g class="burst2"></g>`;
  const track = sv.querySelector(".track"), run = sv.querySelector(".run"), art = sv.querySelector(".art"), b2 = sv.querySelector(".burst2");
  chips.innerHTML = names.map(n => `<span class="chip">${esc(n)}</span>`).join("");
  const els = [...chips.children];
  els.forEach((el, k) => { const a = (k / els.length) * Math.PI * 2 - Math.PI / 2; el.style.left = cx + Math.cos(a) * R + "px"; el.style.top = cy + Math.sin(a) * R + "px"; });
  T.textContent = "Mezclando nombres…"; P.textContent = "";
  box.hidden = false; box.getBoundingClientRect(); box.classList.add("on");
  track.classList.add("on");
  els.forEach((el, k) => setTimeout(() => el.classList.add("in"), 200 + k * 90));
  if (!skip) await wait(400 + els.length * 90 + 400);
  /* se reacomodan en otro orden alrededor del círculo */
  els.forEach(el => el.classList.add("mv"));
  const order = shuffle(els.map((_, k) => k));
  els.forEach((el, k) => { const a = (order[k] / els.length) * Math.PI * 2 - Math.PI / 2; el.style.left = cx + Math.cos(a) * R + "px"; el.style.top = cy + Math.sin(a) * R + "px"; });
  if (!skip) await wait(1000);
  await say("Formando la cadena…", "Cada persona le regala a la siguiente.");
  run.classList.add("on");
  if (!skip) await wait(3000);
  await say("Guardando cada secreto…");
  els.forEach((el, k) => { el.style.left = cx + "px"; el.style.top = cy + "px"; setTimeout(() => el.classList.add("go"), k * 40); });
  track.classList.add("fade"); run.classList.add("fade");
  if (!skip) await wait(700);
  art.classList.add("on");
  if (!skip) await wait(1500);
  art.classList.add("pop");
  burstLines(b2, cx, cy - 6, 80, 150, 16);
  await say("¡Sorteo listo!", "Ahora envía a cada persona su enlace.");
  await wait(skip ? 900 : 1900);
  box.classList.remove("on"); await wait(400);
  box.hidden = true; box.onclick = null;
}

/* detalle */
let cur = 0;
function openDetail(id) {
  cur = id;
  const d = all("SELECT * FROM draws WHERE id=?", [id])[0];
  const ps = all("SELECT * FROM participants WHERE draw_id=? ORDER BY id", [id]);
  const nEx = all("SELECT (SELECT COUNT(*) FROM couples WHERE draw_id=?)+(SELECT COUNT(*) FROM exceptions WHERE draw_id=?) n", [id, id])[0].n;
  $("dHead").innerHTML = `${d.logo ? `<img class="logo" src="${esc(d.logo)}" alt="">` : ""}<div><h2>${esc(d.title || "Sorteo sin nombre")}</h2>
    <div class="meta">${[d.budget && IC.money + esc(d.budget), d.date && IC.cal + esc(d.date), `${IC.users}${ps.length}`, nEx && `${IC.ban}${nEx} excepci${nEx > 1 ? "ones" : "ón"}`].filter(Boolean).map(s => `<span>${s}</span>`).join("")}</div></div>`;
  const others = ps.filter(p => p.name !== d.me), sent = others.filter(p => p.sent).length;
  $("dProg").style.width = (others.length ? sent / others.length * 100 : 0) + "%";
  $("dCount").textContent = `${sent} de ${others.length} enlaces enviados`;
  const anySent = ps.some(p => p.sent);
  $("redoBtn").hidden = anySent; $("redoHint").hidden = anySent;
  const mine = ps.find(p => p.name === d.me);
  $("dMine").hidden = !mine;
  if (mine) $("dMine").innerHTML = `<b>Tu enlace, ${esc(mine.name)}</b><br><span class="hint" style="color:inherit">Solo muestra tu resultado.</span><br><a href="${esc(linkFor(mine.code))}" target="_blank" rel="noopener">Ver mi amigo secreto</a>`;
  $("dLinks").innerHTML = others.map(p => {
    const msg = d.redone
      ? `🎁 ¡Hola ${p.name}! Rehicimos el sorteo, así que este es tu nuevo amigo secreto. Olvida el enlace anterior: ya no vale. Ábrelo cuando nadie te vea:\n${linkFor(p.code)}`
      : `🎁 ¡Hola ${p.name}! Este es tu amigo secreto. Ábrelo cuando nadie te vea:\n${linkFor(p.code)}`;
    return `<li><b>${esc(p.name)}</b>
      <button type="button" data-copy="${p.id}">Copiar enlace</button>
      <a href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener" data-wa="${p.id}">WhatsApp</a>
      ${p.sent ? '<span class="ok">✓ Enviado</span>' : ""}</li>`;
  }).join("");
  show("detail");
}
$("dLinks").addEventListener("click", async e => {
  const b = e.target.closest("[data-copy],[data-wa]"); if (!b) return;
  const pid = +(b.dataset.copy ?? b.dataset.wa);
  if (b.dataset.copy != null) {
    const p = all("SELECT code FROM participants WHERE id=?", [pid])[0];
    try { await navigator.clipboard.writeText(linkFor(p.code)); b.textContent = "¡Copiado!"; } catch { b.textContent = "No se pudo copiar"; }
  }
  db.run("UPDATE participants SET sent=1 WHERE id=?", [pid]);
  await persist();
  const dId = cur; setTimeout(() => { if (!$("detail").hidden && cur === dId) openDetail(dId); }, b.dataset.copy != null ? 900 : 300);
});
$("delBtn").onclick = async () => {
  const t = all("SELECT title FROM draws WHERE id=?", [cur])[0]?.title || "este sorteo";
  if (!await ask(`Se eliminará “${t}”. Los enlaces que ya enviaste seguirán funcionando.`)) return;
  removeDraw(cur);
  await persist(); renderHome(); show("home");
};

/* volver a sortear: mismos participantes, excepciones, monto, fecha y logo */
$("redoBtn").onclick = async () => {
  const id = cur, d = all("SELECT * FROM draws WHERE id=?", [id])[0];
  const ps = all("SELECT id,name,code,sent FROM participants WHERE draw_id=? ORDER BY id", [id]);
  if (!ps.length || ps.some(p => p.sent)) return;
  const banned = new Set();
  all("SELECT a,b,both FROM exceptions WHERE draw_id=?", [id]).forEach(x => { banned.add(x.a + SEP + x.b); if (x.both) banned.add(x.b + SEP + x.a); });
  all("SELECT a,b FROM couples WHERE draw_id=?", [id]).forEach(x => { banned.add(x.a + SEP + x.b); banned.add(x.b + SEP + x.a); });
  const names = ps.map(p => p.name), res = assign(names, banned);
  if (!res) return;
  const first = ps[0].code, logoPart = first.split(".")[1] || "", fp = decode(first) || [], siteLogo = fp[4] || "", where = fp[5] || "gt";
  db.run("BEGIN");
  ps.forEach(p => db.run("UPDATE participants SET code=? WHERE id=?", [encode([p.name, res.get(p.name), d.budget || "", d.date || "", siteLogo, where]) + (logoPart ? "." + logoPart : ""), p.id]));
  db.run("COMMIT");
  await persist();
  await drawShow(names);
  openDetail(id);
};

function ask(msg, yes = "Sí, eliminar") {
  return new Promise(ok => {
    $("dlgM").textContent = msg; $("dlgYes").textContent = yes; $("dlg").hidden = false; $("dlgNo").focus();
    const done = v => { $("dlg").hidden = true; $("dlgYes").onclick = $("dlgNo").onclick = null; ok(v); };
    $("dlgYes").onclick = () => done(true); $("dlgNo").onclick = () => done(false);
  });
}
$("allBtn").onclick = async () => {
  if (!await ask("Se borrarán todos tus sorteos de este dispositivo. Los enlaces que ya enviaste seguirán funcionando.")) return;
  db.run("BEGIN"); ["participants", "couples", "exceptions", "draws"].forEach(t => db.run(`DELETE FROM ${t}`)); db.run("COMMIT");
  await persist(); renderHome();
  $("bakMsg").textContent = "Se borraron todos los sorteos.";
};

/* respaldo */
$("expBtn").onclick = () => {
  const blob = new Blob([db.export()], { type: "application/x-sqlite3" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `amigo-secreto-respaldo-${new Date().toLocaleDateString("sv")}.sqlite`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  $("bakMsg").textContent = "Respaldo creado. Guárdalo en Archivos, Drive o envíatelo.";
};
$("impBtn").onclick = () => $("impFile").click();
$("impFile").addEventListener("change", async () => {
  const f = $("impFile").files[0]; if (!f) return;
  try {
    const bytes = new Uint8Array(await f.arrayBuffer());
    const test = await openDb(bytes);
    test.exec("SELECT COUNT(*) FROM draws");
    db = test; await persist(); renderHome();
    $("bakMsg").textContent = "Respaldo restaurado.";
  } catch { $("bakMsg").textContent = "Ese archivo no es un respaldo válido de Amigo secreto."; }
  $("impFile").value = "";
});

/* ---------- modo claro / oscuro ---------- */
const APP_VERSION = "1.7.3";
const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const isDark = () => (document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark";
function paintTheme() {
  const d = isDark();
  $("themeBtn").innerHTML = d ? SUN : MOON;
  $("themeBtn").setAttribute("aria-label", d ? "Cambiar a modo claro" : "Cambiar a modo oscuro");
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.content = d ? "#1C1917" : "#F4EFE6");
}
$("themeBtn").onclick = () => {
  const t = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("as-theme", t); } catch {}
  paintTheme();
};
matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", paintTheme);
paintTheme();

/* ---------- aviso de nueva versión ---------- */
const newer = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
async function checkUpdate() {
  try {
    const v = await (await fetch("version.json?t=" + Date.now(), { cache: "no-store" })).json();
    if (!v?.version || !newer(String(v.version), APP_VERSION)) return;
    $("updV").textContent = "Versión " + v.version;
    $("updN").textContent = v.notes || "";
    $("upd").hidden = false;
  } catch {}
}
$("updGo").onclick = async () => {
  $("updGo").textContent = "Actualizando…";
  try { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } catch {}
  try { const r = await navigator.serviceWorker?.getRegistration(); await r?.update(); } catch {}
  location.replace(location.pathname + "?u=" + Date.now() + location.hash);
};
$("updLater").onclick = () => $("upd").hidden = true;
checkUpdate();
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkUpdate(); });

/* ---------- instalar (iPhone, Android y computadora) ---------- */
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const UA = navigator.userAgent;
const isIOS = /iphone|ipad|ipod/i.test(UA) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = /android/i.test(UA);
const isMacSafari = !isIOS && /Macintosh/.test(UA) && /Safari/.test(UA) && !/Chrome|Edg|Firefox/.test(UA);
const SHARE = '<span class="k"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1"/></svg></span>';
const DOTS = '<span class="k" style="color:inherit"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg></span>';
const PLUSMON = '<span class="k" style="color:inherit"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4M12 8v5M9.5 10.5h5"/></svg></span>';
function guide() {
  if (isIOS) return ["Instálala en tu iPhone o iPad", [`Abre esta página en <b>Safari</b>.`, `Toca ${SHARE} <b>Compartir</b>.`, `Desliza y elige <b>Agregar a inicio</b>, luego <b>Agregar</b>.`], "Apple no permite instalar una página web con un botón; solo desde Compartir."];
  if (isAndroid) return ["Instálala en tu Android", [`Abre esta página en <b>Chrome</b>.`, `Toca el menú ${DOTS} arriba a la derecha.`, `Elige <b>Instalar app</b> o <b>Agregar a pantalla principal</b>.`], ""];
  if (isMacSafari) return ["Instálala en tu Mac", [`En Safari, abre el menú <b>Archivo</b>.`, `Elige <b>Agregar al Dock</b>.`], ""];
  return ["Instálala en tu computadora", [`Abre esta página en <b>Chrome</b> o <b>Edge</b>.`, `Haz clic en ${PLUSMON} <b>Instalar</b> en la barra de direcciones, o en el menú ${DOTS}.`, `Elige <b>Instalar Amigo secreto</b>.`], ""];
}
let deferredPrompt = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredPrompt = e; });
if (!standalone) $("instBtn").hidden = false;
$("instBtn").onclick = async () => {
  if (deferredPrompt) { deferredPrompt.prompt(); const c = await deferredPrompt.userChoice.catch(() => ({})); deferredPrompt = null; if (c.outcome === "accepted") $("instBtn").hidden = true; return; }
  const [t, steps, note] = guide();
  $("iosT").textContent = t;
  $("iosSteps").innerHTML = steps.map(x => `<li><span>${x}</span></li>`).join("");
  $("iosNote").textContent = note; $("iosNote").hidden = !note;
  $("iosGuide").hidden = false;
};
$("iosClose").onclick = () => $("iosGuide").hidden = true;
addEventListener("appinstalled", () => $("instBtn").hidden = true);

/* ---------- inicio ---------- */
const code = location.hash.slice(1);
if (code.startsWith("s")) reveal(code);
else startLock();
addEventListener("hashchange", () => location.reload());
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
