import test from "node:test";
import assert from "node:assert/strict";
import { nativeHelperFixture } from "./helper-fixture.mjs";
import {
  WifiError,
  connectNetwork,
  forgetNetwork,
  getStatus,
  listPreferred,
  parseMacAirPortData,
  parseMacHardwarePorts,
  parseMacIpconfigSummary,
  parseMacPreferredNetworks,
  parseNmcliConnections,
  parseNmcliDeviceStatus,
  parseNmcliWifiList,
  redactSecret,
  scanNetworks,
  setPower,
  validateInterfaceName,
  validateSsid,
} from "../capability/index.mjs";

const SAMPLE_HW_PORTS = `
Hardware Port: Ethernet
Device: en0
Ethernet Address: 00:11:22:33:44:55

Hardware Port: Wi-Fi
Device: en1
Ethernet Address: aa:bb:cc:dd:ee:ff
`;

const SAMPLE_IPCONFIG_REDACTED = `
<dictionary> {
  BSSID : <redacted>
  IPv4 : <array> {
    0 : <dictionary> {
      Addresses : <array> {
        0 : 10.0.0.42
      }
      DHCP : <dictionary> {
        siaddr = 10.0.0.1
      }
    }
  }
  InterfaceType : WiFi
  LinkStatusActive : TRUE
  SSID : <redacted>
  Security : WPA3_SAE
}
`;

const SAMPLE_AIRPORT_JSON = JSON.stringify({
  SPAirPortDataType: [
    {
      spairport_airport_interfaces: [
        {
          _name: "en1",
          spairport_current_network_information: {
            _name: "<redacted>",
            spairport_network_channel: "149 (5GHz, 80MHz)",
            spairport_network_phymode: "802.11ax",
            spairport_security_mode: "spairport_security_mode_wpa3_personal",
            spairport_signal_noise: "-52 dBm / -91 dBm",
            spairport_network_rate: 866,
          },
          spairport_airport_other_local_wireless_networks: [
            {
              _name: "<redacted>",
              spairport_network_channel: "11 (2GHz, 20MHz)",
              spairport_network_phymode: "802.11g/n/ax",
              spairport_security_mode: "pairport_security_mode_wpa3_transition",
            },
            {
              _name: "LabNet-5G",
              spairport_network_channel: "36 (5GHz, 80MHz)",
              spairport_network_phymode: "802.11a/n/ac/ax",
              spairport_security_mode: "spairport_security_mode_wpa2_personal",
            },
          ],
        },
      ],
    },
  ],
});

test("A-003: input validation rejects shell metacharacters and control bytes", () => {
  assert.equal(validateInterfaceName("en1"), "en1");
  assert.equal(validateInterfaceName("wlan0"), "wlan0");
  assert.throws(() => validateInterfaceName("en1; rm -rf /"), WifiError);
  assert.throws(() => validateInterfaceName("$(whoami)"), WifiError);

  assert.equal(validateSsid("Office Wi-Fi 5G"), "Office Wi-Fi 5G");
  assert.throws(() => validateSsid(""), WifiError);
  assert.throws(() => validateSsid("bad\nssid"), WifiError);
  assert.throws(() => validateSsid("a".repeat(33)), WifiError);
});

test("A-002: redactSecret scrubs passphrase from error strings", () => {
  const secret = "s3cr3t-passphrase!";
  const cleaned = redactSecret(`networksetup failed with ${secret} on en1`, secret);
  assert.equal(cleaned.includes(secret), false);
  assert.equal(cleaned.includes("[REDACTED]"), true);
});

test("A-001: macOS parsers report active link honestly when SSID is redacted", () => {
  const ports = parseMacHardwarePorts(SAMPLE_HW_PORTS);
  assert.equal(ports.length, 2);
  assert.equal(ports[1].device, "en1");

  const summary = parseMacIpconfigSummary(SAMPLE_IPCONFIG_REDACTED);
  assert.equal(summary.connected, true);
  assert.equal(summary.ssid, null);
  assert.equal(summary.ssidRedacted, true);
  assert.equal(summary.ipv4, "10.0.0.42");
  assert.equal(summary.router, "10.0.0.1");
  assert.equal(summary.security, "WPA3_SAE");

  const airport = parseMacAirPortData(SAMPLE_AIRPORT_JSON, "en1");
  assert.equal(airport.current.channel, 149);
  assert.equal(airport.current.band, "5GHz");
  assert.equal(airport.current.rssiDbm, -52);
  assert.equal(airport.nearby.length, 2);
  assert.equal(airport.nearby[0].redacted, true);
  assert.equal(airport.nearby[1].ssid, "LabNet-5G");
});

test("macOS adapter getStatus, scanNetworks, listPreferred, setPower, connect, forget", async t => {
  const nativeHelper = await nativeHelperFixture(t);
  const calls = [];
  let radio = "On", saved = ["StudioNet", "GuestNet"];
  const runner = async (cmd, args, options) => {
    calls.push([cmd, args]);
    if (cmd === "networksetup" && args[0] === "-listallhardwareports") {
      return { stdout: SAMPLE_HW_PORTS, stderr: "" };
    }
    if (cmd === "networksetup" && args[0] === "-getairportpower") {
      return { stdout: `Wi-Fi Power (en1): ${radio}\n`, stderr: "" };
    }
    if (cmd === "ipconfig" && args[0] === "getsummary") {
      return { stdout: SAMPLE_IPCONFIG_REDACTED, stderr: "" };
    }
    if (cmd === "system_profiler") {
      return { stdout: SAMPLE_AIRPORT_JSON, stderr: "" };
    }
    if (cmd === "networksetup" && args[0] === "-listpreferredwirelessnetworks") {
      return { stdout: "Preferred networks on en1:\n" + saved.map(name => "\t" + name + "\n").join(""), stderr: "" };
    }
    if (cmd === "networksetup" && args[0] === "-setairportpower") {
      radio = args[2] === "on" ? "On" : "Off";
      return { stdout: "", stderr: "" };
    }
    if (cmd.endsWith("/wifi-associate")) {
      assert.deepEqual(args, ["en1"]);
      assert.deepEqual(JSON.parse(options.input), { ssid: "StudioNet", passphrase: "topsecret" });
      return { stdout: "ASSOCIATED\n", stderr: "" };
    }
    if (cmd === "networksetup" && args[0] === "-removepreferredwirelessnetwork") {
      saved = saved.filter(name => name !== args[2]);
      return { stdout: "", stderr: "" };
    }
    throw new Error(`Unexpected command: ${cmd} ${args.join(" ")}`);
  };

  const status = await getStatus({ platform: "darwin", runner });
  assert.equal(status.ok, true);
  assert.equal(status.interface, "en1");
  assert.equal(status.connected, true);
  assert.equal(status.ssidRedacted, true);
  assert.equal(status.ipv4, "10.0.0.42");
  assert.equal(status.channel, 149);

  const scan = await scanNetworks({ platform: "darwin", runner });
  assert.equal(scan.count, 2);
  assert.equal(scan.redactedCount, 1);

  const pref = await listPreferred({ platform: "darwin", runner });
  assert.deepEqual(pref.preferred, ["StudioNet", "GuestNet"]);

  const pwr = await setPower("off", { platform: "darwin", runner });
  assert.equal(pwr.power, "off");
  assert.equal(pwr.verification, "radio-readback");

  const conn = await connectNetwork("StudioNet", "topsecret", { platform: "darwin", runner, nativeHelper });
  assert.equal(conn.ssid, "StudioNet");

  const forg = await forgetNetwork("GuestNet", { platform: "darwin", runner });
  assert.equal(forg.action, "forget");
  assert.ok(calls.length > 0);
});

test("Linux nmcli parsers and fail-closed missing nmcli", async () => {
  const devs = parseNmcliDeviceStatus("wlan0:wifi:connected:OfficeNet\neth0:ethernet:disconnected:--\n");
  assert.equal(devs[0].device, "wlan0");
  assert.equal(devs[0].connection, "OfficeNet");

  const list = parseNmcliWifiList("*:OfficeNet:AA\\:BB\\:CC:36:5180 MHz:866 Mbit/s:82:WPA2\n");
  assert.equal(list[0].inUse, true);
  assert.equal(list[0].bssid, "AA:BB:CC");
  assert.equal(list[0].band, "5GHz");
  assert.equal(list[0].signalPercent, 82);

  const conns = parseNmcliConnections("OfficeNet:802-11-wireless\nWired 1:802-3-ethernet\n");
  assert.deepEqual(conns, ["OfficeNet"]);

  const missingRunner = async () => {
    const err = new Error("spawn nmcli ENOENT");
    err.code = "ENOENT";
    throw err;
  };
  await assert.rejects(
    () => getStatus({ platform: "linux", runner: missingRunner, wirelessInventory: { io: { readdir: async () => { throw new Error("unavailable"); } } } }),
    (err) => err instanceof WifiError && err.code === "NMCLI_MISSING"
  );
});

test("Unsupported platform fails closed", async () => {
  await assert.rejects(
    () => getStatus({ platform: "win32" }),
    (err) => err instanceof WifiError && err.code === "UNSUPPORTED_PLATFORM"
  );
});

test("parseMacPreferredNetworks handles empty state", () => {
  assert.deepEqual(parseMacPreferredNetworks("There are no preferred networks on en1.\n"), []);
});

test("Linux profile names are not assumed to be SSIDs", async () => {
  const runner = async (cmd, args) => {
    if (args[0] === "radio") return { stdout: "enabled", stderr: "" };
    if (args.includes("status")) return { stdout: "wlan0:wifi:connected:My Office Profile", stderr: "" };
    throw new Error("Optional observation unavailable");
  };
  const status = await getStatus({ platform: "linux", runner });
  assert.equal(status.connected, true);
  assert.equal(status.ssid, null);
  assert.equal(status.connectionProfile, "My Office Profile");
});

test("macOS invalid profiler and missing interface are not empty scans", () => {
  assert.throws(() => parseMacAirPortData("invalid", "en1"), { code: "PROFILER_INVALID_OUTPUT" });
  assert.throws(() => parseMacAirPortData(SAMPLE_AIRPORT_JSON, "en7"), { code: "PROFILER_INTERFACE_MISSING" });
});

test("macOS missing scan observations are not reported as zero networks", async () => {
  const runner = async (cmd) => {
    if (cmd === "networksetup") return { stdout: SAMPLE_HW_PORTS, stderr: "" };
    return { stdout: JSON.stringify({ SPAirPortDataType: [{ spairport_airport_interfaces: [{ _name: "en1" }] }] }), stderr: "" };
  };
  await assert.rejects(() => scanNetworks({ platform: "darwin", runner }), { code: "SCAN_UNAVAILABLE" });
});


test("radio power requires observed target state on both platforms", async () => {
  const mac = async (cmd, args) => ({
    stdout: args[0] === "-listallhardwareports" ? SAMPLE_HW_PORTS :
      args[0] === "-getairportpower" ? "Wi-Fi Power (en1): On" : "",
    stderr: "",
  });
  await assert.rejects(() => setPower("off", { platform: "darwin", runner: mac }), { code: "POWER_UNVERIFIED" });
  for (const stdout of ["enabled", "unavailable"]) {
    const runner = async (cmd, args) => ({ stdout: args.length === 2 ? stdout : "", stderr: "" });
    await assert.rejects(() => setPower("off", { platform: "linux", runner }), { code: "POWER_UNVERIFIED" });
  }
  const result = await setPower("off", { platform: "linux", runner: async (cmd, args) => ({ stdout: args.length === 2 ? "disabled" : "", stderr: "" }) });
  assert.equal(result.scope, "all-wifi-radios");
  assert.equal(result.interface, null);
  assert.equal(result.verification, "radio-readback");
});

test("Linux interface-scoped radio requests fail before changing any radio", async () => {
  await assert.rejects(() => setPower("off", { platform: "linux", interface: "wlan0", runner: async () => assert.fail("unexpected mutation") }), { code: "RADIO_SCOPE_MISMATCH" });
});
