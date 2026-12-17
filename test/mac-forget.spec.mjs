import test from "node:test";
import assert from "node:assert/strict";
import { forgetMacNetwork, parseMacPreferredNetworks } from "../capability/macos.mjs";

function fixture({ profiles = ["Other", " Guest "], power = "On", link = "TRUE", ssid = "Other", retain = false, malformed = false } = {}) {
  let saved = [...profiles], deletes = [];
  const runner = async (cmd, args) => {
    if (args[0] === "-listallhardwareports") return { stdout: "Hardware Port: Wi-Fi\nDevice: en1\n" };
    if (args[0] === "-listpreferredwirelessnetworks") return { stdout: malformed ? "unknown output" : "Preferred networks on en1:\n" + saved.map(s => "\t" + s + "\n").join("") };
    if (args[0] === "-getairportpower") return { stdout: "Wi-Fi Power (en1): " + power };
    if (cmd === "ipconfig") return { stdout: "LinkStatusActive : " + link + "\nSSID : " + ssid + "\n" };
    if (args[0] === "-removepreferredwirelessnetwork") {
      deletes.push(args[2]);
      if (!retain) saved = saved.filter(s => s !== args[2]);
      return { stdout: "" };
    }
    throw new Error("Unexpected fixture call");
  };
  return { runner, deletes, saved: () => saved };
}

test("macOS removal preserves exact SSID spaces and verifies absence", async () => {
  const f = fixture();
  const receipt = await forgetMacNetwork(" Guest ", f);
  assert.equal(receipt.verification, "profile-absent");
  assert.deepEqual(f.deletes, [" Guest "]);
  assert.deepEqual(f.saved(), ["Other"]);
  assert.deepEqual(parseMacPreferredNetworks("Preferred networks on en1:\n\t Guest \n", "en1"), [" Guest "]);
});
test("macOS removal refuses active, unknown, ambiguous and unverified profiles before mutation", async () => {
  for (const [options, code] of [
    [{ssid:"Guest"}, "PROFILE_ACTIVE"],
    [{ssid:"<redacted>"}, "PROFILE_UNVERIFIED"],
    [{link:"unknown"}, "PROFILE_UNVERIFIED"],
    [{profiles:[" Guest "," Guest "]}, "PROFILE_AMBIGUOUS"],
    [{profiles:["Guest"]}, "PROFILE_NOT_FOUND"],
    [{malformed:true}, "PROFILE_UNVERIFIED"]
  ]) {
    const f = fixture(options);
    await assert.rejects(forgetMacNetwork(" Guest ", f), {code});
    assert.deepEqual(f.deletes, []);
  }
  assert.throws(() => parseMacPreferredNetworks("", "en1"), {code:"PROFILE_UNVERIFIED"});
  assert.throws(() => parseMacPreferredNetworks("Preferred networks on en2:\n", "en1"), {code:"PROFILE_UNVERIFIED"});
});
test("macOS deletion success without absence is rejected", async () => {
  const f = fixture({retain:true});
  await assert.rejects(forgetMacNetwork(" Guest ", f), {code:"FORGET_UNVERIFIED"});
  assert.deepEqual(f.deletes, [" Guest "]);
});
