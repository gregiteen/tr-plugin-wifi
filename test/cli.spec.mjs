import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { nativeHelperFixture } from "./helper-fixture.mjs";
import { parseMeshNodesOutput, runCli } from "../cli.mjs";
import { diagnoseStatus } from "../capability/diagnose.mjs";

function makeCapture() {
  let out = "";
  let err = "";
  return {
    stdout: { write: (s) => { out += s; } },
    stderr: { write: (s) => { err += s; } },
    getOut: () => out,
    getErr: () => err,
  };
}

test("cli --help exits 0 without touching OS or credentials", async () => {
  const io = makeCapture();
  const code = await runCli(["--help"], { stdout: io.stdout, stderr: io.stderr });
  assert.equal(code, 0);
  assert.match(io.getOut(), /total-recall wifi/);
});

test("cli unknown subcommand fails closed with structured JSON error", async () => {
  const io = makeCapture();
  const code = await runCli(["bogus", "--json"], { stdout: io.stdout, stderr: io.stderr });
  assert.equal(code, 1);
  const parsed = JSON.parse(io.getErr());
  assert.equal(parsed.ok, false);
  assert.equal(parsed.error.code, "UNKNOWN_SUBCOMMAND");
});

test("A-002: connect resolves passphrase from total-recall auth secret or stdin, never argv", async t => {
  const nativeHelper = await nativeHelperFixture(t);
  const io = makeCapture();
  const seen = [];
  const runner = async (cmd, args, options) => {
    seen.push([cmd, args]);
    assert.ok(!JSON.stringify(args).includes("vault-secret-123"));
    assert.ok(!JSON.stringify(args).includes("stdin-secret-456"));
    if (args[0] === "auth" && args[1] === "secret") {
      return { stdout: "vault-secret-123\n", stderr: "" };
    }
    if (cmd === "networksetup" && args[0] === "-listallhardwareports") {
      return { stdout: "Hardware Port: Wi-Fi\nDevice: en1\nEthernet Address: aa:bb:cc:dd:ee:ff\n", stderr: "" };
    }
    if (cmd.endsWith("/wifi-associate")) {
      assert.deepEqual(args, ["en1"]);
      assert.ok(["vault-secret-123", "stdin-secret-456"].includes(JSON.parse(options.input).passphrase));
      assert.equal(options.env, undefined);
      return { stdout: "ASSOCIATED\n", stderr: "" };
    }
    throw new Error(`Unexpected: ${cmd} ${args.join(" ")}`);
  };

  const code = await runCli(
    ["connect", "--ssid", "LabNet", "--secret-key", "WIFI_PSK_LAB", "--json"],
    { stdout: io.stdout, stderr: io.stderr, platform: "darwin", runner, nativeHelper, trBin: "total-recall" }
  );
  assert.equal(code, 0);
  const payload = JSON.parse(io.getOut());
  assert.equal(payload.ok, true);
  assert.equal(payload.ssid, "LabNet");
  assert.equal(seen[0][0], "total-recall");
  assert.deepEqual(seen[0][1].slice(0, 4), ["auth", "secret", "get", "WIFI_PSK_LAB"]);

  // Also test stdin passphrase path
  const io2 = makeCapture();
  const stdin = Readable.from(["stdin-secret-456\n"]);
  const code2 = await runCli(
    ["connect", "--ssid", "LabNet", "--json"],
    { stdout: io2.stdout, stderr: io2.stderr, platform: "darwin", runner, nativeHelper, stdin }
  );
  assert.equal(code2, 0);
});

test("A-004: fleet reports ok, unconfigured, and transport errors honestly", async () => {
  const meshText = [
    "  1    macmini          100.64.0.2   gregoryiteen@100.64.0.2",
    "  2    penguin          100.64.0.4   (unknown user)@100.64.0.4",
    "  3    offline-box      100.64.0.9   root@100.64.0.9",
  ].join("\n");

  const parsedNodes = parseMeshNodesOutput(meshText);
  assert.equal(parsedNodes.length, 3);
  assert.equal(parsedNodes[1].hasLogin, false);

  const runner = async (cmd, args) => {
    if (args[0] === "mesh" && args[1] === "nodes") {
      return { stdout: meshText, stderr: "" };
    }
    if (args[0] === "mesh" && args[1] === "exec" && args[2] === "macmini") {
      return {
        stdout: JSON.stringify({ ok: true, platform: "darwin", power: "on", interface: "en1", connected: true, ipv4: "10.0.0.5", observedAt: new Date().toISOString() }),
        stderr: "",
      };
    }
    throw new Error("Connection timed out");
  };

  const io = makeCapture();
  const code = await runCli(["fleet", "--json"], {
    stdout: io.stdout,
    stderr: io.stderr,
    runner,
    trBin: "total-recall",
    networkInterfaces: () => ({}),
  });
  assert.equal(code, 0);
  const payload = JSON.parse(io.getOut());
  assert.equal(payload.total, 3);
  assert.equal(payload.okCount, 1);
  assert.equal(payload.failedCount, 2);
  assert.equal(payload.nodes.find((n) => n.node === "penguin").state, "unconfigured");
  assert.equal(payload.nodes.find((n) => n.node === "offline-box").state, "transport-error");
  assert.equal(payload.coverage, "degraded");
});


test("fleet reads exact local address without SSH or recorded login", async () => {
  const io = makeCapture();
  const runner = async (cmd, args) => {
    if (args[0] === "mesh" && args[1] === "nodes") return { stdout: "  1    self    100.64.0.2    (unknown user)@100.64.0.2", stderr: "" };
    if (cmd === "networksetup" && args[0] === "-listallhardwareports") return { stdout: "Hardware Port: Wi-Fi\nDevice: en1\nEthernet Address: aa:bb:cc:dd:ee:ff\n", stderr: "" };
    if (cmd === "networksetup" && args[0] === "-getairportpower") return { stdout: "Wi-Fi Power (en1): On", stderr: "" };
    throw new Error("No other command allowed in fixture");
  };
  assert.equal(await runCli(["fleet", "--json"], { stdout: io.stdout, stderr: io.stderr, runner, platform: "darwin", networkInterfaces: () => ({ mesh: [{ address: "100.64.0.2", internal: false }] }) }), 0);
  const result = JSON.parse(io.getOut());
  assert.equal(result.okCount, 1);
  assert.equal(result.nodes[0].status.platform, "darwin");
});

test("remote disconnecting operations require confirmation before mesh execution", async () => {
  for (const args of [
    ["power", "--state", "off"],
    ["connect", "--ssid", "LabNet", "--secret-key", "WIFI_PSK_LAB"],
    ["forget", "--ssid", "LabNet"],
  ]) {
    const io = makeCapture();
    const code = await runCli([...args, "--node", "remote", "--json"], {
      stdout: io.stdout, stderr: io.stderr,
      runner: async () => assert.fail("unexpected mesh call"),
    });
    assert.equal(code, 1);
    assert.equal(JSON.parse(io.getErr()).error.code, "REMOTE_CONFIRMATION_REQUIRED");
  }
});

test("remote power-on preserves structured failure and exits nonzero", async () => {
  const io = makeCapture();
  const code = await runCli(["power", "--state", "on", "--node", "remote", "--json"], {
    stdout: io.stdout, stderr: io.stderr,
    runner: async () => { const error = new Error("remote exit 1"); error.stderr = JSON.stringify({ ok: false, error: { code: "DENIED", message: "Denied" } }); throw error; },
  });
  assert.equal(code, 1);
  assert.equal(JSON.parse(io.getErr()).error.code, "DENIED");
});

test("remote connect cannot silently discard a stdin credential", async () => {
  const io = makeCapture();
  const code = await runCli(["connect", "--ssid", "LabNet", "--node", "remote", "--confirm-remote", "--json"], {
    stdout: io.stdout, stderr: io.stderr,
    runner: async () => assert.fail("unexpected mesh call"),
  });
  assert.equal(code, 1);
  assert.equal(JSON.parse(io.getErr()).error.code, "REMOTE_SECRET_REQUIRED");
});

test("explicit non-Wi-Fi interface is rejected on both platforms", async () => {
  for (const platform of ["darwin", "linux"]) {
    const io = makeCapture();
    const code = await runCli(["scan", "--interface", "eth0", "--json"], {
      platform, stdout: io.stdout, stderr: io.stderr,
      runner: async (cmd, args) => {
        if (cmd === "networksetup" && args[0] === "-listallhardwareports") return { stdout: "Hardware Port: Ethernet\nDevice: eth0\n", stderr: "" };
        if (cmd === "nmcli" && args.includes("status")) return { stdout: "eth0:ethernet:connected:Wired", stderr: "" };
        assert.fail("unexpected adapter call");
      },
    });
    assert.equal(code, 1);
    assert.equal(JSON.parse(io.getErr()).error.code, "NO_WIFI_INTERFACE");
  }
});

test("missing remote target never falls back to local mutation", async () => {
  const io = makeCapture();
  assert.equal(await runCli(["power", "--state", "off", "--node", "--json"], { stdout: io.stdout, stderr: io.stderr, runner: async () => assert.fail("unexpected mutation") }), 1);
  assert.equal(JSON.parse(io.getErr()).error.code, "MISSING_OPTION_VALUE");
});

test("confirmation alone cannot authorize a disruptive remote operation without recovery", async () => {
  for (const args of [["power", "--state", "off"], ["connect", "--ssid", "Fixture", "--secret-key", "WIFI_PSK_FIXTURE"], ["forget", "--ssid", "Fixture"]]) {
    const io = makeCapture();
    assert.equal(await runCli([...args, "--node", "remote", "--confirm-remote", "--json"], { stdout: io.stdout, stderr: io.stderr, runner: async () => assert.fail("unexpected mesh mutation") }), 1);
    assert.equal(JSON.parse(io.getErr()).error.code, "REMOTE_RECOVERY_REQUIRED");
  }
});

test("fleet bounds simultaneous observations and distinguishes transport and status failures", async () => {
  let active = 0;
  let peak = 0;
  const nodes = Array.from({ length: 10 }, (_, i) => ({ name: "fixture-" + i, ip: "100.64.0." + (i + 1), login: "fixture" }));
  const io = makeCapture();
  const runner = async (cmd, args) => {
    if (args[1] === "nodes") return { stdout: JSON.stringify(nodes), stderr: "" };
    active++;
    peak = Math.max(active, peak);
    await new Promise(resolve => setTimeout(resolve, 5));
    active--;
    if (args[2] === "fixture-1") throw new Error("transport unknown");
    if (args[2] === "fixture-2") return { stdout: JSON.stringify({ ok: false, error: { code: "NO_WIFI_INTERFACE" } }), stderr: "" };
    if (args[2] === "fixture-3") return { stdout: '{"unexpected":true}', stderr: "" };
    return { stdout: JSON.stringify({ ok: true, platform: "darwin", power: "unknown", interface: "en1", connected: null, observedAt: new Date().toISOString() }), stderr: "" };
  };
  assert.equal(await runCli(["fleet", "--json"], { stdout: io.stdout, stderr: io.stderr, runner, networkInterfaces: () => ({}) }), 0);
  const report = JSON.parse(io.getOut());
  assert.equal(peak, 4);
  assert.equal(report.total, 10);
  assert.equal(report.okCount, 7);
  assert.equal(report.coverage, "degraded");
  assert.equal(report.nodes[1].state, "transport-error");
  assert.equal(report.nodes[2].state, "status-error");
  assert.equal(report.nodes[2].code, "NO_WIFI_INTERFACE");
  assert.equal(report.nodes[3].code, "REMOTE_INVALID_OUTPUT");
  assert.equal(report.nodes[0].status.connected, null);
});


test("live Mesh contract preserves remote JSON flag and unwraps receipt", async () => {
  const io = makeCapture();
  const runner = async (cmd, args) => {
    assert.deepEqual(args, ["mesh", "exec", "macmini", "--timeout", "20", "'total-recall' 'wifi' 'diagnose' '--json'", "--json"]);
    return { stdout: JSON.stringify({ success: true, exitCode: 0, stdout: JSON.stringify(diagnoseStatus({ platform: "darwin", interface: "en1", power: "on", connected: true, observedAt: new Date().toISOString() })), stderr: "" }), stderr: "" };
  };
  assert.equal(await runCli(["diagnose", "--node", "macmini", "--json"], { stdout: io.stdout, stderr: io.stderr, runner }), 0);
  assert.equal(JSON.parse(io.getOut()).node, "macmini");
});

test("Mesh roster reads access metadata and self", () => {
  const nodes = parseMeshNodesOutput(JSON.stringify({ nodes: [{ hostname: "macmini", ip: "100.64.0.2", access_state: "configured", access: { ssh_user: "operator" } }, { hostname: "cloud", self: true }] }));
  assert.equal(nodes[0].hasLogin, true);
  assert.equal(nodes[1].self, true);
});
