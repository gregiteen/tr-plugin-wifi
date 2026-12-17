import test from "node:test";
import assert from "node:assert/strict";
import { diagnoseStatus, parseMacIpconfigSummary } from "../capability/index.mjs";
import { runCli } from "../cli.mjs";

test("passive diagnosis distinguishes observation from actual reachability and minimizes private identifiers", () => {
  const result = diagnoseStatus({ power: "on", connected: true, ssidRedacted: true,
    ipv4: "10.0.0.3", router: "10.0.0.1", rssiDbm: -66, noiseDbm: -92, transmitRateMbps: 432 });
  assert.equal(result.layers.association.state, "ok");
  assert.equal(result.layers.gateway.state, "observed");
  assert.equal(result.layers.internet.state, "untested");
  assert.equal(result.layers.dns.state, "untested");
  assert.equal(result.rf.snrDb, 26);
  assert.equal(result.rf.phyRateMbps, 432);
  assert.equal(result.findings[0].code, "SSID_REDACTED");
  assert.ok(!JSON.stringify(result).includes("10.0.0."));
});
test("unknown link state remains unknown; radio off is blocked", () => {
  assert.equal(parseMacIpconfigSummary("").connected, null);
  assert.equal(diagnoseStatus({ power: "on", connected: null }).layers.association.state, "unknown");
  assert.equal(diagnoseStatus({ power: "off", connected: false }).findings[0].code, "RADIO_OFF");
});
test("diagnose CLI routes to Mesh owner with no mutation", async () => {
  let output = "";
  const result = diagnoseStatus({ power: "on", connected: true, platform:"darwin", interface:"en1", observedAt:new Date().toISOString() });
  const code = await runCli(["diagnose", "--node", "lab", "--json"], {
    stdout: { write: (s) => { output += s; } },
    runner: async (cmd, args) => {
      assert.deepEqual(args.slice(0, 3), ["mesh", "exec", "lab"]);
      assert.deepEqual(args.slice(-2), ["'total-recall' 'wifi' 'diagnose' '--json'", "--json"]);
      return { stdout: JSON.stringify(result) };
    },
  });
  assert.equal(code, 0);
  assert.equal(JSON.parse(output).node, "lab");
});
test("diagnose CLI uses existing macOS status reader", async () => {
  let output = "";
  const code = await runCli(["diagnose", "--json"], {
    platform: "darwin", stdout: { write: (s) => { output += s; } },
    runner: async (cmd, args) => {
      if (cmd === "networksetup" && args[0] === "-listallhardwareports") return { stdout: "Hardware Port: Wi-Fi\nDevice: en1\n" };
      if (cmd === "networksetup" && args[0] === "-getairportpower") return { stdout: "Wi-Fi Power (en1): On" };
      if (cmd === "ipconfig") return { stdout: "LinkStatusActive : TRUE\nSSID : <redacted>" };
      if (cmd === "system_profiler") return { stdout: "{}" };
      assert.fail("unexpected probe: " + cmd);
    }
  });
  assert.equal(code, 0);
  assert.equal(JSON.parse(output).layers.association.state, "ok");
});

test("diagnose refuses stale, future, mismatched and invented passive receipts", async () => {
  for (const change of [
    r => { r.observedAt = new Date(Date.now()-61000).toISOString(); },
    r => { r.observedAt = new Date(Date.now()+60000).toISOString(); },
    r => { r.interface = "en2"; },
    r => { r.layers.internet = {state:"ok",reason:"REACHABLE"}; },
    r => { delete r.layers.association; },
    r => { r.layers.radio.reason = "unverified"; }
  ]) {
    const result = diagnoseStatus({power:"on",connected:true,platform:"darwin",interface:"en1",observedAt:new Date().toISOString()});
    change(result);
    let output = "";
    const code = await runCli(["diagnose","--node","lab","--interface","en1","--json"], {
      stdout:{write:s=>{output+=s;}},stderr:{write:s=>{output+=s;}},
      runner:async()=>({stdout:JSON.stringify(result)})
    });
    assert.notEqual(code,0);
    assert.match(output,/DIAGNOSIS_UNVERIFIED/);
    assert.doesNotMatch(output,/"layers":/);
  }
});
