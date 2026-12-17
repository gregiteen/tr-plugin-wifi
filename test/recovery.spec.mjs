import test from "node:test";
import assert from "node:assert/strict";
import { assessRecovery } from "../capability/index.mjs";
import { runCli } from "../cli.mjs";

test("Linux checkpoint eligibility is read-only and cannot authorize remote writes", async () => {
  for (const permission of ["yes","auth","no","unknown"]) {
    const commands = [];
    const result = await assessRecovery({ platform: "linux", interface: "wlan0" }, { runner: async (cmd,args) => {
      commands.push([cmd,...args]);
      return { stdout: args[0] === "--version" ? "nmcli tool, version 1.48.2" : "org.freedesktop.NetworkManager.checkpoint-rollback:" + permission };
    } });
    assert.deepEqual(commands, [["nmcli","--version"],["nmcli","-t","-f","PERMISSION,VALUE","general","permissions"]]);
    assert.equal(result.checkpoint.permission, permission);
    assert.equal(result.remoteDisruptiveAllowed, false);
    assert.equal(result.independentRecovery, "unverified");
    assert.equal(result.checkpoint.state, {yes:"candidate",auth:"authorization-required",no:"denied",unknown:"unknown"}[permission]);
  }
});
test("macOS and unavailable Linux checkpoint probes fail closed", async () => {
  const mac = await assessRecovery({ platform: "darwin", interface: "en1" }, { runner: async () => assert.fail("unexpected probe") });
  assert.equal(mac.checkpoint.state, "unsupported");
  assert.equal(mac.remoteDisruptiveAllowed, false);
  const linux = await assessRecovery({ platform: "linux", interface: "wlan0" }, { runner: async () => { throw new Error("private diagnostic"); } });
  assert.equal(linux.checkpoint.state, "unknown");
  assert.equal(linux.remoteDisruptiveAllowed, false);
  assert.doesNotMatch(JSON.stringify(linux), /private diagnostic/);
});
test("remote recovery readiness uses Mesh without performing a mutation", async () => {
  let out = "";
  const result = await runCli(["recovery","--node","fixture","--json"], {
    stdout: {write: s => out += s}, stderr: {write: s => assert.fail(s)},
    runner: async (cmd,args) => {
      assert.deepEqual(args, ["mesh","exec","fixture","--timeout","20","'total-recall' 'wifi' 'recovery' '--json'","--json"]);
      return {stdout: JSON.stringify({ok:true,independentRecovery:"unverified",remoteDisruptiveAllowed:false})};
    },
  });
  assert.equal(result,0);
  assert.equal(JSON.parse(out).remoteDisruptiveAllowed,false);
});
