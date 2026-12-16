import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { parseMeshNodesOutput, runCli } from "../cli.mjs";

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

test("A-002: connect resolves passphrase from total-recall auth secret or stdin, never argv", async () => {
  const io = makeCapture();
  const seen = [];
  const runner = async (cmd, args) => {
    seen.push([cmd, args]);
    if (args[0] === "auth" && args[1] === "secret") {
      return { stdout: "vault-secret-123\n", stderr: "" };
    }
    if (cmd === "networksetup" && args[0] === "-listallhardwareports") {
      return { stdout: "Hardware Port: Wi-Fi\nDevice: en1\nEthernet Address: aa:bb:cc:dd:ee:ff\n", stderr: "" };
    }
    if (cmd === "networksetup" && args[0] === "-setairportnetwork") {
      return { stdout: "", stderr: "" };
    }
    throw new Error(`Unexpected: ${cmd} ${args.join(" ")}`);
  };

  const code = await runCli(
    ["connect", "--ssid", "LabNet", "--secret-key", "WIFI_PSK_LAB", "--json"],
    { stdout: io.stdout, stderr: io.stderr, platform: "darwin", runner, trBin: "total-recall" }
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
    { stdout: io2.stdout, stderr: io2.stderr, platform: "darwin", runner, stdin }
  );
  assert.equal(code2, 0);
});

test("A-004: fleet reports ok, unconfigured, and unreachable mesh nodes honestly", async () => {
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
        stdout: JSON.stringify({ ok: true, interface: "en1", connected: true, ipv4: "10.0.0.5" }),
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
  assert.equal(payload.nodes.find((n) => n.node === "offline-box").state, "unreachable");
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
