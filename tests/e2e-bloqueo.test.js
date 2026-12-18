/* Pruebas del bloqueo de la app: PIN, "olvidé mi PIN", cambiar el bloqueo y huella/Face ID simulados. */
const test = require("node:test");
const assert = require("node:assert/strict");
const { setup, visible, titles, until, create } = require("./helpers");

const env = setup();

async function firstRun() {
  const o = await env.page();
  await o.page.waitForSelector("#lockSetup:not([hidden])", { timeout: 10000 });
  return o;
}
async function submitPin(page, pin, pin2) {
  await page.$eval("#pin", e => e.value = "");
  await page.type("#pin", pin);
  if (pin2 !== undefined) { await page.$eval("#pin2", e => e.value = ""); await page.type("#pin2", pin2); }
  await page.$eval("#pinForm", f => f.requestSubmit());
}
const pinError = page => page.$eval("#pinErr", e => e.hidden ? "" : e.textContent);
async function reloadToLock(page) {
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#lock:not([hidden])", { timeout: 10000 });
}
async function createPin(page, pin = "4821") {
  await page.click("#usePin");
  await page.waitForSelector("#pinForm:not([hidden])");
  await submitPin(page, pin, pin);
  await page.waitForSelector("#home:not([hidden])", { timeout: 10000 });
}

test("crear un PIN, cerrar y volver a entrar con él", async () => {
  const { page, errors, close } = await firstRun();
  await createPin(page, "4821");
  await create(page, "Oficina");
  await reloadToLock(page);
  assert.ok(await visible(page, "#pinForm"), "pide el PIN");
  assert.ok(!(await visible(page, "#home")), "no se ven los sorteos");
  assert.ok(!(await visible(page, "#pin2")), "al desbloquear no pide repetirlo");
  await submitPin(page, "4821");
  await page.waitForSelector("#home:not([hidden])", { timeout: 10000 });
  assert.deepEqual(await titles(page), ["Oficina"]);
  assert.deepEqual(errors, []);
  await close();
});

test("un PIN incorrecto no deja entrar", async () => {
  const { page, close } = await firstRun();
  await createPin(page, "4821");
  await create(page, "Oficina");
  await reloadToLock(page);
  for (const wrong of ["1234", "48210", "0000"]) {
    await submitPin(page, wrong);
    await until(page, () => !document.getElementById("pinErr").hidden);
    assert.equal(await pinError(page), "PIN incorrecto.");
    assert.ok(!(await visible(page, "#home")));
    assert.equal(await page.$eval("#pin", e => e.value), "", "borra lo escrito");
  }
  await submitPin(page, "4821");
  await page.waitForSelector("#home:not([hidden])", { timeout: 10000 });
  await close();
});

test("al crear el PIN se validan largo, números y que coincidan", async () => {
  const { page, errors, close } = await firstRun();
  await page.click("#usePin");
  await page.waitForSelector("#pinForm:not([hidden])");
  const cases = [["12", "12", /de 4 a 8 números/], ["12ab", "12ab", /de 4 a 8 números/], ["123456789", "123456789", null], ["4821", "4822", /no coinciden/]];
  for (const [a, b, msg] of cases) {
    await submitPin(page, a, b);
    if (msg) {
      await until(page, () => !document.getElementById("pinErr").hidden);
      assert.match(await pinError(page), msg, `PIN "${a}" / "${b}"`);
    } else {
      assert.ok((await page.$eval("#pin", e => e.value)).length <= 8, "el campo no acepta más de 8");
    }
    assert.ok(!(await visible(page, "#home")), `no entra con "${a}" / "${b}"`);
  }
  assert.deepEqual(errors, []);
  await close();
});

test("olvidé mi PIN: cancelar no borra; confirmar borra todo y deja empezar de cero", async () => {
  const { page, errors, close } = await firstRun();
  await createPin(page);
  await create(page, "Oficina");
  await reloadToLock(page);
  await page.click("#forgot");
  await page.waitForSelector("#wipeBox:not([hidden])");
  await page.click("#wipeNo");
  await page.waitForSelector("#pinForm:not([hidden])");
  await submitPin(page, "4821");
  await page.waitForSelector("#home:not([hidden])");
  assert.deepEqual(await titles(page), ["Oficina"], "cancelar no borró nada");

  await reloadToLock(page);
  await page.click("#forgot");
  await page.waitForSelector("#wipeBox:not([hidden])");
  await page.click("#wipeYes");
  await page.waitForSelector("#lockSetup:not([hidden])", { timeout: 10000 });
  await page.click("#useNone");
  await page.waitForSelector("#home:not([hidden])");
  assert.deepEqual(await titles(page), [], "se borraron los sorteos");
  assert.deepEqual(errors, []);
  await close();
});

test("cambiar de PIN a sin bloqueo desde Bloqueo de la app", async () => {
  const { page, close } = await firstRun();
  await createPin(page);
  await create(page, "Oficina");
  await page.click("#lockBtn");
  await page.waitForSelector("#lockSetup:not([hidden])");
  assert.match(await page.$eval("#lockMsg", e => e.textContent), /Bloqueo actual: PIN/);
  await page.click("#setupCancel");
  await page.waitForSelector("#home:not([hidden])");
  await reloadToLock(page);
  assert.ok(await visible(page, "#pinForm"), "cancelar dejó el PIN");
  await submitPin(page, "4821");
  await page.waitForSelector("#home:not([hidden])");
  await page.click("#lockBtn");
  await page.waitForSelector("#lockSetup:not([hidden])");
  await page.click("#useNone");
  await page.waitForSelector("#home:not([hidden])");
  await page.reload({ waitUntil: "load" });
  await page.waitForSelector("#home:not([hidden])", { timeout: 10000 });
  assert.deepEqual(await titles(page), ["Oficina"], "entra directo y conserva los sorteos");
  await close();
});

test("con PIN puesto, un enlace de participante se abre sin pedir el PIN", async () => {
  const { page, close } = await firstRun();
  await createPin(page);
  await create(page, "Oficina", ["Ana", "Luis", "Montse"], { stay: true });
  const h = await page.$eval("[data-wa]", a => decodeURIComponent(a.href).match(/#(s[^\s]+)/)[1]);
  await page.goto(env.base + "?x=1#" + h, { waitUntil: "load" });
  await page.waitForSelector("#rev:not([hidden])", { timeout: 10000 });
  assert.ok(!(await visible(page, "#lock")));
  assert.ok(!(await visible(page, "#home")), "no se ven los sorteos");
  await close();
});

/* Huella / Face ID: Chrome permite simular un lector biométrico. */
async function fakeBiometric(page, verified = true) {
  const cdp = await page.createCDPSession();
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", { options: {
    protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true,
    isUserVerified: verified, automaticPresenceSimulation: true } });
  return { set: v => cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified: v }) };
}

test("huella o Face ID (simulado): activar, entrar y rechazar si no se verifica", async () => {
  const { page, errors, close } = await env.page("about:blank");
  const bio = await fakeBiometric(page);
  await page.goto(env.base, { waitUntil: "load" });
  await page.waitForSelector("#lockSetup:not([hidden])", { timeout: 10000 });
  await page.waitForSelector("#useKey:not([hidden])", { timeout: 5000 });
  await page.click("#useKey");
  await page.waitForSelector("#home:not([hidden])", { timeout: 10000 });
  await create(page, "Oficina");

  await reloadToLock(page);
  assert.ok(await visible(page, "#keyBox"), "pide huella o Face ID");
  await page.click("#keyGo");
  await page.waitForSelector("#home:not([hidden])", { timeout: 10000 });
  assert.deepEqual(await titles(page), ["Oficina"]);

  await reloadToLock(page);
  await bio.set(false);
  await page.click("#keyGo");
  await until(page, () => !document.getElementById("keyErr").hidden);
  assert.ok(!(await visible(page, "#home")), "sin verificación no entra");
  assert.deepEqual(errors, []);
  await close();
});

test("la versión se ve en la pantalla de bloqueo y en Mis sorteos", async () => {
  const v = require("../version.json").version;
  const { page, close } = await firstRun();
  assert.equal(await page.$eval("#lock [data-ver]", e => e.textContent), `Amigo secreto v${v}`, "en la configuración inicial");
  await createPin(page);
  assert.equal(await page.$eval("#home [data-ver]", e => e.textContent), `Amigo secreto v${v}`, "en Mis sorteos");
  await reloadToLock(page);
  assert.ok(await visible(page, "#lock [data-ver]"), "visible al pedir el PIN");
  assert.equal(await page.$eval("#lock [data-ver]", e => e.textContent), `Amigo secreto v${v}`);
  await close();
});
