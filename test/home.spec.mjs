import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs/promises";

test("Home browser DOM: structured rendering, freshness, confirmation and serialized commands", { skip: !process.env.TR_WIFI_CORE_ROOT }, async t => {
  const require = createRequire(path.join(process.env.TR_WIFI_CORE_ROOT, "package.json"));
  const { JSDOM } = require("jsdom");
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "outside-only" });
  t.after(() => dom.window.close());
  dom.window.TextEncoder = TextEncoder;
  dom.window.eval(await fs.readFile(new URL("../ui/home.js", import.meta.url), "utf8"));
  const home = dom.window.document.createElement("tr-wifi-home");
  const status = () => ({ ok: true, platform: "darwin", interface: "en1", power: "on", connected: true, observedAt: new Date().toISOString() });
  let reading = status(), calls = [], next = null;
  home.host = { run: async (command,args) => {
    calls.push([command,...args]);
    if (command === "status") return reading;
    if (command === "power") return { ok: true, verification: "radio-readback", power: "off" };
    if (next) return next;
    return { ok: true, networks: [{ ssid: "<img src=x onerror=alert(1)>", channel: 6, signalPercent: 0, security: "WPA2" }] };
  }};
  dom.window.document.body.append(home);
  await new Promise(r => setTimeout(r, 0));
  const $ = selector => home.shadowRoot.querySelector(selector);
  assert.equal($("#state").textContent, "Connected");
  await home.runDetail("scan", "Scan");
  assert.equal($("#detail-output").querySelectorAll("table").length, 1);
  assert.equal($("#detail-output").querySelector("img"), null);
  assert.match($("#detail-output").textContent, /0%/);
  // The real sandbox strips credential-operation output. Test that contract.
  const originalRun = home.host.run;
  const joins = [];
  const helperCalls = [];
  let helperReadiness = "missing";
  home.host.run = async (command,args,options) => {
    if (command === "connect") {
      joins.push({args,options});
      reading = {...status(),ssid:"Fixture"};
      return {ok:true};
    }
    if (command === "helper-status") { helperCalls.push(command); return {ok:true,readiness:helperReadiness}; }
    if (command === "helper-build") { helperCalls.push(command); helperReadiness = "verified"; return {ok:true,readiness:"verified"}; }
    return originalRun(command,args);
  };
  $("#join-ssid").value = "Fixture";
  $("#join-password").value = "fixture-only-password";
  await home.joinNetwork();
  assert.equal(joins.length,0);
  $("#join-confirm").checked = true;
  await home.joinNetwork();
  assert.deepEqual(JSON.parse(JSON.stringify(joins[0])), {args:["--ssid","Fixture","--interface","en1","--json"],options:{stdin:"fixture-only-password"}});
  assert.equal($("#join-password").value,"");
  assert.deepEqual(helperCalls,["helper-status","helper-build"]);
  assert.match($("#join-result").textContent,/Fresh link status verified/);
  helperReadiness = "unverified";
  $("#join-password").value = "fixture-only-password";
  $("#join-confirm").checked = true;
  await home.joinNetwork();
  assert.equal(joins.length,1);
  assert.equal($("#join-password").value,"");
  assert.deepEqual(helperCalls,["helper-status","helper-build","helper-status"]);
  assert.match($("#join-result").textContent,/could not be verified/);
  await home.prepareHelper();
  assert.match($("#join-result").textContent,/helper ready/);
  home.host.run = originalRun;
  await home.togglePower();
  assert.equal(calls.filter(c => c[0] === "power").length, 0);
  await home.readStatus(); // invalidates previous approval
  await home.togglePower();
  assert.equal(calls.filter(c => c[0] === "power").length, 0);
  await home.togglePower();
  assert.deepEqual(calls.filter(c => c[0] === "power")[0], ["power","--state","off","--interface","en1","--json"]);
  reading = { ...status(), observedAt: "2000-01-01T00:00:00Z" };
  await home.readStatus();
  assert.match($("#state").textContent, /Stale/);
  assert.equal($("#toggle-power").disabled, true);
  reading = status();
  await home.readStatus();
  next = { ok: true, coverage: "degraded", total: 2, okCount: 1, nodes: [{ node: "example", state: "transport-error" }] };
  await home.runDetail("fleet", "Fleet");
  assert.match($("#detail-output").textContent, /do not establish an outage/);
  for (const [selector,command,report,expected] of [
    ["#btn-health","health",{ok:true,schema:"wifi.health.v1",state:"link-observed",signal:"moderate",freshness:"fresh"},/reachability are untested/],
    ["#btn-evidence","evidence-status",{ok:true,scope:"read-only-policy",policy:"missing",writer:"available"},/Signing policy: missing/],
    ["#btn-helper","helper-status",{ok:true,readiness:"verified"},/Association is not verified/],
  ]) {
    next = report;
    $(selector).click();
    await new Promise(r => setTimeout(r,0));
    assert.deepEqual(calls.at(-1),[command,"--json"]);
    assert.match($("#detail-output").textContent,expected);
  }
  next = { ok: true, eventId: "event-fixture", committedAt: new Date().toISOString() };
  await home.runDetail("observe", "Observe");
  assert.match($("#detail-output").textContent, /Signed observation committed/);
  next = { missing: true };
  await home.runDetail("scan", "Scan");
  assert.match($("#detail-output").textContent, /failed/);
  assert.equal(home.busy, false);
  reading = status();
  await home.readStatus();
  await home.togglePower(); // pending local confirmation
  $("#target-node").value = "remote.example";
  $("#target-interface").value = "en1";
  await home.applyTarget();
  assert.deepEqual(calls.at(-1), ["status","--node","remote.example","--interface","en1","--json"]);
  assert.equal(home.confirmPowerOff, null);
  assert.equal($("#toggle-power").disabled, true);
  assert.equal($("#btn-observe").disabled, true);
  assert.equal($("#btn-helper").disabled, true);
  assert.equal($("#join-submit").disabled, true);
  assert.equal($("#join-password").disabled, true);
  assert.equal($("#join-ssid").value, "");
  await home.joinNetwork();
  assert.equal(joins.length, 1);
  assert.equal($("#detail-output").textContent, "");
  const count = calls.length;
  await home.togglePower();
  await assert.rejects(home.runCommand("observe"), /local host/);
  assert.equal(calls.length, count);
  next = {ok:true,networks:[]};
  await home.runDetail("scan","Scan");
  assert.deepEqual(calls.at(-1), ["scan","--node","remote.example","--interface","en1","--json"]);
  $("#target-interface").value = "bad;name";
  await home.applyTarget();
  assert.match($("#target-error").textContent, /Invalid/);
  assert.equal(home.target.interface, "en1");
  $("#target-node").value = "";
  $("#target-interface").value = "";
  await home.applyTarget();
  assert.deepEqual(calls.at(-1), ["status","--json"]);
  assert.equal($("#toggle-power").disabled, false);
  home.remove();
  assert.equal(home.timer, null);
});

test("isolated Chromium Home click acceptance at phone width", { skip: !process.env.TR_WIFI_CORE_ROOT || !process.env.TR_WIFI_BROWSER }, async t => {
  const require = createRequire(path.join(process.env.TR_WIFI_CORE_ROOT, "package.json"));
  const { chromium } = require("playwright");
  const browser = await chromium.launch({ executablePath: process.env.TR_WIFI_BROWSER, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.setContent("<!doctype html><body></body>");
  await page.addScriptTag({ content: await fs.readFile(new URL("../ui/home.js", import.meta.url), "utf8") });
  await page.evaluate(() => {
    window.fixtureCalls = [];
    const home = document.createElement("tr-wifi-home");
    home.host = { run: async (command,args,options) => {
      window.fixtureCalls.push([command,...args]);
      if (command === "connect") { window.joinStdin = options?.stdin === "fixture-only-password"; return {ok:true}; }
      if (command === "status") return { ok: true, platform: "linux", interface: "wlan0", power: "on", connected: null, observedAt: new Date().toISOString() };
      if (command === "power") return { ok: true, verification: "radio-readback", power: "off" };
      return { ok: true, networks: [{ ssid: "Fixture", signalPercent: 0, channel: 1 }] };
    }};
    document.body.append(home);
  });
  await page.getByText("Link Unknown", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Scan Nearby Networks" }).click();
  await page.getByRole("cell", { name: "Fixture" }).waitFor();
  await page.getByLabel("Network name").fill("Fixture");
  await page.getByLabel("Wi-Fi password").fill("fixture-only-password");
  await page.getByLabel("I approve connecting this host to the selected network.").check();
  await page.getByRole("button", {name:"Connect",exact:true}).click();
  await page.getByText("Connection accepted, but fresh link identity is not yet confirmed.").waitFor();
  assert.equal(await page.evaluate(() => window.joinStdin),true);
  assert.equal(await page.getByLabel("Wi-Fi password").inputValue(),"");
  assert.deepEqual(await page.evaluate(() => window.fixtureCalls.find(c=>c[0]==="connect")),["connect","--ssid","Fixture","--interface","wlan0","--json"]);
  await page.getByRole("button", { name: "Turn Off All Wi-Fi Radios" }).click();
  assert.equal(await page.evaluate(() => window.fixtureCalls.filter(c => c[0] === "power").length), 0);
  await page.getByRole("button", { name: "Confirm: turn off All Wi-Fi Radios" }).click();
  await page.getByText("Verified radio power: off.").waitFor();
  assert.deepEqual(await page.evaluate(() => window.fixtureCalls.find(c => c[0] === "power")), ["power","--state","off","--json"]);
  await page.getByLabel("Mesh node (blank = local)").fill("remote.example");
  await page.getByLabel("Interface (blank = automatic)").fill("wlan0");
  await page.getByRole("button", {name:"Inspect target"}).click();
  await page.getByText("Inspecting: remote.example · wlan0", {exact:true}).waitFor();
  await page.getByRole("button", {name:"Diagnose"}).waitFor();
  assert.equal(await page.getByRole("button", {name:"Turn Off All Wi-Fi Radios"}).isDisabled(), true);
  assert.equal(await page.getByRole("button", {name:"Record Signed Observation"}).isDisabled(), true);
  assert.deepEqual(await page.evaluate(() => window.fixtureCalls.at(-1)), ["status","--node","remote.example","--interface","wlan0","--json"]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
});
