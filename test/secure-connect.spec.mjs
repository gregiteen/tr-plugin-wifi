import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { connectNetwork, forgetNetwork } from "../capability/index.mjs";

const first = "11111111-1111-1111-1111-111111111111";
const second = "22222222-2222-2222-2222-222222222222";
const wired = "33333333-3333-3333-3333-333333333333";
const secret = "fixture-secret:only-stdin";

function linuxFixture({ ambiguous = false, active = false, fail = false, unchanged = false, binding = "wlan0" } = {}) {
  let removed = false, associated = active;
  const writes = [];
  const runner = async (cmd, args, opts = {}) => {
    assert.ok(!JSON.stringify(args).includes(secret));
    assert.equal(opts.env, undefined);
    if (cmd === "python3") {
      writes.push("activate");
      assert.ok(args[0].endsWith("/nmcli-activate.py"));
      assert.deepEqual(args.slice(1), [first, "wlan0"]);
      assert.equal(opts.input, secret);
      if (fail) throw Object.assign(new Error(secret), { stderr: secret });
      if (!unchanged) associated = true;
      return { stdout: "" };
    }
    assert.equal(cmd, "nmcli");
    if (args.includes("DEVICE,TYPE,STATE,CONNECTION")) return { stdout: "wlan0:wifi:disconnected:--\n" };
    if (args.includes("UUID,TYPE,DEVICE")) return { stdout: [
      ...(!removed ? [first + ":802-11-wireless:" + (associated ? "wlan0" : "--")] : []),
      ...(ambiguous ? [second + ":802-11-wireless:--"] : []),
      wired + ":802-3-ethernet:eth0"
    ].join("\n") };
    if (args.includes("--get-values")) {
      assert.ok([first, second].includes(args.at(-1)));
      return { stdout: "Lab:Network\n" + binding + "\nwpa-psk\n" };
    }
    if (args[1] === "delete") {
      writes.push("delete");
      assert.deepEqual(args, ["connection", "delete", "uuid", first]);
      if (!unchanged) removed = true;
      return { stdout: "" };
    }
    assert.fail("Unexpected command: " + args.join(" "));
  };
  return { runner, writes };
}

test("Linux personal credentials use only stdin and verified active UUID", async () => {
  const { runner, writes } = linuxFixture();
  const result = await connectNetwork("Lab:Network", secret, { platform: "linux", runner });
  assert.equal(result.verification, "active-profile");
  assert.deepEqual(writes, ["activate"]);
});

test("Linux activation suppresses secret-bearing child errors and refuses unverified results", async () => {
  for (const [fixture, code] of [[{ fail: true }, "CONNECT_FAILED"], [{ unchanged: true }, "CONNECT_UNVERIFIED"]]) {
    await assert.rejects(() => connectNetwork("Lab:Network", secret, { platform: "linux", runner: linuxFixture(fixture).runner }),
      err => err.code === code && !err.message.includes(secret));
  }
});

test("Linux forget removes only an exact inactive wireless UUID and verifies absence", async () => {
  const { runner, writes } = linuxFixture();
  const result = await forgetNetwork("Lab:Network", { platform: "linux", runner });
  assert.equal(result.verification, "profile-absent");
  assert.deepEqual(writes, ["delete"]);
});

test("Linux refuses ambiguous, active, or differently bound profiles", async () => {
  for (const [fixture, code] of [[{ ambiguous: true }, "PROFILE_AMBIGUOUS"], [{ active: true }, "PROFILE_ACTIVE"], [{ binding: "wlan1" }, "PROFILE_NOT_FOUND"]]) {
    const { runner, writes } = linuxFixture(fixture);
    await assert.rejects(() => forgetNetwork("Lab:Network", { platform: "linux", runner }), { code });
    assert.deepEqual(writes, []);
  }
});

test("Linux reports unverified deletion and rejects multiline credentials", async () => {
  await assert.rejects(() => forgetNetwork("Lab:Network", { platform: "linux", runner: linuxFixture({ unchanged: true }).runner }), { code: "FORGET_UNVERIFIED" });
  const { runner, writes } = linuxFixture();
  await assert.rejects(() => connectNetwork("Lab:Network", "bad\nsecret", { platform: "linux", runner }), { code: "UNSUPPORTED_CREDENTIAL" });
  assert.deepEqual(writes, []);
});

test("macOS secure helper absence fails closed without legacy command fallback", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wifi-helper-missing-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  let calls = 0;
  const runner = async (cmd, args) => {
    calls++;
    if (cmd === "networksetup" && args[0] === "-listallhardwareports") return { stdout: "Hardware Port: Wi-Fi\nDevice: en1\n" };
    assert.ok(cmd.endsWith("/wifi-associate"));
    assert.deepEqual(args, ["en1"]);
    throw Object.assign(new Error(secret), { code: "ENOENT" });
  };
  await assert.rejects(() => connectNetwork("Lab:Network", secret, { platform: "darwin", runner, nativeHelper: { root } }),
    err => err.code === "NATIVE_HELPER_MISSING" && !err.message.includes(secret));
  assert.equal(calls, 1);
});
