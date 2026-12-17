import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildMacHelper, verifyMacHelper } from "../capability/mac-helper.mjs";
import { connectNetwork } from "../capability/index.mjs";
import { runCli } from "../cli.mjs";

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wifi-native-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "wifi-associate.swift"), "// fixture source");
  const calls = [];
  const runner = async (cmd, args) => {
    calls.push([cmd, ...args]);
    assert.equal(cmd, "/usr/bin/swiftc");
    if (args[0] === "--version") return { stdout: "Swift fixture compiler" };
    const bytes = Buffer.alloc(64);
    bytes.writeUInt32LE(0xfeedfacf, 0);
    bytes.writeUInt32LE(0x0100000c, 4);
    bytes.writeUInt32LE(2, 12);
    fs.writeFileSync(args[2], bytes);
    return { stdout: "" };
  };
  return { root, calls, runner, platform: "darwin", arch: "arm64" };
}

test("explicit build emits source and binary provenance; verifies architecture and tampering", async t => {
  const f = fixture(t);
  assert.throws(() => verifyMacHelper(f), { code: "NATIVE_HELPER_MISSING" });
  const receipt = await buildMacHelper(f);
  assert.equal(f.calls.length, 2);
  assert.equal(receipt.arch, "arm64");
  assert.match(receipt.sourceSha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(verifyMacHelper(f), receipt);
  const receiptPath = path.join(f.root, "wifi-associate.build.json");
  const recorded = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
  fs.writeFileSync(receiptPath, JSON.stringify({ ...recorded, path: "/untrusted/executable" }));
  assert.equal(verifyMacHelper(f).path, receipt.path);
  assert.throws(() => verifyMacHelper({ ...f, arch: "x64" }), { code: "NATIVE_HELPER_UNVERIFIED" });
  fs.appendFileSync(receipt.path, "tampered");
  assert.throws(() => verifyMacHelper(f), { code: "NATIVE_HELPER_UNVERIFIED" });
});

test("source changes and unsafe modes fail closed; no association subprocess receives credentials", async t => {
  const f = fixture(t);
  const receipt = await buildMacHelper(f);
  fs.chmodSync(receipt.path, 0o777);
  assert.throws(() => verifyMacHelper(f), { code: "NATIVE_HELPER_UNVERIFIED" });
  fs.chmodSync(receipt.path, 0o700);
  fs.appendFileSync(path.join(f.root, "wifi-associate.swift"), "\nchanged");
  let calls = 0;
  const runner = async () => { calls++; return { stdout: "Hardware Port: Wi-Fi\nDevice: en1\n" }; };
  await assert.rejects(connectNetwork("Lab", "test-secret", { platform: "darwin", runner, nativeHelper: f }), { code: "NATIVE_HELPER_UNVERIFIED" });
  assert.equal(calls, 1);
});

test("verified helper receives credentials only over stdin; no implicit rebuild", async t => {
  const f = fixture(t);
  await buildMacHelper(f);
  const runner = async (cmd, args, options) => {
    if (cmd === "networksetup") return { stdout: "Hardware Port: Wi-Fi\nDevice: en1\n" };
    assert.equal(cmd, path.join(f.root, "wifi-associate"));
    assert.deepEqual(args, ["en1"]);
    assert.deepEqual(JSON.parse(options.input), { ssid: "Lab", passphrase: "test-secret" });
    assert.equal(options.env, undefined);
    return { stdout: "ASSOCIATED" };
  };
  const result = await connectNetwork("Lab", "test-secret", { platform: "darwin", runner, nativeHelper: f });
  assert.equal(result.verification, "native-association");
  assert.equal(f.calls.length, 2);
});

test("helper CLI is local-only, explicit, and reports readiness without claiming association", async t => {
  const f = fixture(t);
  const call = async (args, platform = "darwin") => {
    let out = "", err = "";
    const code = await runCli([...args, "--json"], {platform, nativeHelper:f, runner:f.runner,
      stdout:{write:s=>out+=s}, stderr:{write:s=>err+=s}});
    return {code, result:JSON.parse(out || err)};
  };
  assert.equal((await call(["helper-status"])).result.readiness, "missing");
  assert.equal(f.calls.length, 0);
  assert.equal((await call(["helper-build","--node","fixture"])).result.error.code, "HELPER_SCOPE");
  assert.equal((await call(["helper-build"],"linux")).result.error.code,"UNSUPPORTED_PLATFORM");
  assert.equal((await call(["helper-status"],"linux")).result.readiness,"not-required");
  assert.equal(f.calls.length, 0);
  const built = await call(["helper-build"]);
  assert.equal(built.code,0);
  assert.equal(built.result.readiness,"verified");
  assert.equal(built.result.associationVerified,false);
  assert.equal(built.result.path,undefined);
  assert.equal((await call(["helper-status"])).result.readiness,"verified");
  assert.equal(f.calls.length,2);
});
