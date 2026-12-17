import test from "node:test";
import assert from "node:assert/strict";
import { runLinuxRollbackDrill } from "../capability/linux-checkpoint.mjs";
import { connectNetwork } from "../capability/index.mjs";

const before = "11111111-1111-1111-1111-111111111111";
const target = "22222222-2222-2222-2222-222222222222";
const device = "/org/freedesktop/NetworkManager/Devices/2";
const checkpoint = "/org/freedesktop/NetworkManager/Checkpoint/3";
function fixture({ createFails = false, activateFails = false, rollbackCode = 0, restored = true,
  baseline = before, changeOwner = false, malformed = false } = {}) {
  let active = baseline, ownerCalls = 0;
  const calls = [];
  const runner = async (cmd, args) => {
    assert.equal(cmd, "busctl");
    assert.deepEqual(args.slice(0, 4), ["--system", "--no-ask-password", "--timeout=5s", "call"]);
    const method = args[7];
    calls.push(method);
    if (method === "GetNameOwner") return { stdout: 's ":' + (changeOwner && ++ownerCalls > 1 ? "1.8" : "1.7") + '"' };
    assert.equal(args[4], ":1.7");
    if (method === "GetDeviceByIpIface") {
      assert.deepEqual(args.slice(8), ["s", "wlan0"]);
      return { stdout: 'o "' + device + '"' };
    }
    if (method === "CheckpointCreate") {
      assert.deepEqual(args.slice(8), ["aouu", "1", device, "90", "0"]);
      if (createFails) throw new Error("denied");
      return { stdout: malformed ? 'o "/"' : 'o "' + checkpoint + '"' };
    }
    assert.equal(method, "CheckpointRollback");
    assert.deepEqual(args.slice(8), ["o", checkpoint]);
    if (restored) active = baseline;
    return { stdout: 'a{su} 1 "' + device + '" ' + rollbackCode };
  };
  return { calls, runner, interface: "wlan0", expectedProfile: target, clock: () => 0, sleep: async () => {},
    observeProfile: async () => active,
    activate: async () => {
      calls.push("activate");
      active = target;
      if (activateFails) throw new Error("private credential");
    } };
}

test("scoped checkpoint precedes association and exact rollback and readback follow", async () => {
  const f = fixture();
  const receipt = await runLinuxRollbackDrill(f);
  assert.deepEqual(f.calls, ["GetNameOwner", "GetDeviceByIpIface", "CheckpointCreate", "GetNameOwner",
    "activate", "CheckpointRollback", "GetNameOwner"]);
  assert.equal(receipt.restored, true);
  assert.equal(receipt.remoteDisruptiveAllowed, false);
  assert.equal(await f.observeProfile(), before);
});

test("missing baseline, denied or malformed checkpoint never activates", async () => {
  for (const options of [{ baseline: null }, { baseline: target }, { createFails: true }, { malformed: true }]) {
    const f = fixture(options);
    await assert.rejects(runLinuxRollbackDrill(f), { code: "CHECKPOINT_UNAVAILABLE" });
    assert.ok(!f.calls.includes("activate"));
  }
});

test("failed activation rolls back and never reports success or leaks secrets", async () => {
  const f = fixture({ activateFails: true });
  await assert.rejects(runLinuxRollbackDrill(f), err => err.code === "DRILL_CHANGE_UNVERIFIED" && !err.message.includes("private credential"));
  assert.equal(await f.observeProfile(), before);
});

test("failed rollback code, missing baseline readback and changed daemon identity fail closed", async () => {
  for (const options of [{ rollbackCode: 3 }, { restored: false }, { changeOwner: true }]) {
    const f = fixture(options);
    await assert.rejects(runLinuxRollbackDrill(f), { code: "ROLLBACK_UNVERIFIED" });
    assert.ok(f.calls.includes("CheckpointRollback"));
    if (options.changeOwner) assert.ok(!f.calls.includes("activate"));
  }
});

test("drill cannot silently select a device or execute a macOS association", async () => {
  const runner = async () => assert.fail("unexpected native invocation");
  await assert.rejects(connectNetwork("Lab", null, { platform: "linux", recoveryDrill: true, runner }),
    { code: "RECOVERY_SCOPE_INVALID" });
  await assert.rejects(connectNetwork("Lab", null, { platform: "darwin", recoveryDrill: true, runner }),
    { code: "RECOVERY_UNSUPPORTED" });
});

test("Linux saved profile integration uses checkpoint before credential-bearing activation", async () => {
  const f = fixture();
  let active = before;
  const result = await connectNetwork("Lab", "fixture-secret", {
    platform: "linux", interface: "wlan0", recoveryDrill: true,
    runner: async (cmd, args, options) => {
      if (cmd === "busctl") {
        const result = await f.runner(cmd, args);
        if (args[7] === "CheckpointRollback") active = before;
        return result;
      }
      if (cmd === "python3") {
        assert.ok(f.calls.includes("CheckpointCreate"));
        assert.equal(options.input, "fixture-secret");
        assert.ok(!JSON.stringify(args).includes("fixture-secret"));
        active = target;
        return { stdout: "" };
      }
      if (args.includes("DEVICE,TYPE,STATE,CONNECTION")) return { stdout: "wlan0:wifi:connected:lab" };
      if (args.includes("UUID,TYPE,DEVICE")) return { stdout: [before, target].map(id =>
        id + ":802-11-wireless:" + (id === active ? "wlan0" : "--")).join("\n") };
      if (args.includes("--get-values")) return { stdout: (args.at(-1) === target ? "Lab" : "Baseline") + "\nwlan0\nwpa-psk\n" };
      assert.fail("Unexpected native command");
    }
  });
  assert.equal(result.action, "recovery-drill");
  assert.equal(active, before);
});
