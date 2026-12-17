import test from "node:test";
import assert from "node:assert/strict";
import { observationPayload, recordObservation, observationReadiness } from "../observation.mjs";
import { runCli } from "../cli.mjs";

const status = { ok: true, platform: "darwin", observedAt: "2026-12-17T00:00:00Z", power: "on", connected: true, interface: "private-device", ssid: "private-network", bssid: "private-bssid", ipv4: "private-address", router: "private-gateway", rssiDbm: -72, password: "private-secret", host: "private-host" };

test("observation emits only allowlisted passive states and coarse signal", () => {
  const payload = observationPayload(status);
  assert.equal(payload.signal, "moderate");
  assert.equal(payload.layers.gateway, "observed");
  assert.equal(payload.layers.internet, "untested");
  assert.equal(JSON.stringify(payload).includes("private-"), false);
  assert.throws(() => observationPayload({ ...status, observedAt: "private-time" }), { code: "OBSERVATION_INVALID" });
});

test("observation requires a committed canonical event receipt", async () => {
  for (const result of [{ success: true }, { success: true, dry_run: true, event_id: "fixture", type: "event" }, { success: false }]) {
    await assert.rejects(() => recordObservation(status, { writerFactory: async () => async () => result }), { code: "OBSERVATION_UNVERIFIED" });
  }
  const result = await recordObservation(status, { writerFactory: async () => async payload => {
    assert.equal(JSON.stringify(payload).includes("private-"), false);
    return { success: true, dry_run: false, type: "event", event_id: "fixture-event", committed_at: "2026-12-17T00:00:01Z" };
  } });
  assert.equal(result.eventId, "fixture-event");
});

test("writer failure hides sensitive error detail and remote observation is rejected before dispatch", async () => {
  await assert.rejects(() => recordObservation(status, { writerFactory: async () => { throw new Error("private-secret"); } }), { code: "OBSERVATION_WRITE_FAILED" });
  let stderr = "";
  const code = await runCli(["observe", "--node", "remote", "--json"], { stdout: { write: () => assert.fail("unexpected output") }, stderr: { write: value => stderr += value }, runner: async () => assert.fail("unexpected dispatch") });
  assert.equal(code, 1);
  assert.equal(JSON.parse(stderr).error.code, "REMOTE_OBSERVATION_UNSUPPORTED");
});

test("actual host signing policy refuses an unconfigured observation writer", { skip: !process.env.TR_WIFI_CORE_ROOT }, async (t) => {
  const names = ["TR_PACKAGE_ROOT", "TR_SSSS_PQ_MODE", "TR_SSSS_PQ_KEY_REF", "TR_SSSS_PQ_PUBLIC_KEY_SHA256"];
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  t.after(() => { for (const name of names) previous[name] === undefined ? delete process.env[name] : process.env[name] = previous[name]; });
  for (const name of names) delete process.env[name];
  process.env.TR_PACKAGE_ROOT = process.env.TR_WIFI_CORE_ROOT;
  await assert.rejects(() => recordObservation(status), { code: "SIGNING_REQUIRED" });
});

test("real SSSS engine commits and verifies PQ-signed minimized observation chain", { skip: !process.env.TR_WIFI_CORE_ROOT }, async t => {
  const { createRequire } = await import("node:module");
  const { pathToFileURL } = await import("node:url");
  const path = await import("node:path");
  const os = await import("node:os");
  const fs = await import("node:fs");
  const crypto = await import("node:crypto");
  const require = createRequire(path.join(process.env.TR_WIFI_CORE_ROOT, "package.json"));
  const load = name => import(pathToFileURL(require.resolve("@ssss/cli/" + name)).href);
  const { createEngine } = await load("engine");
  const { JsonlEventStore, postQuantumEventResolver } = await load("events");
  assert.equal(typeof postQuantumEventResolver, "function", "current SSSS PQ support required");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wifi-pq-observation-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ml-dsa-87");
  const keyId = "sha256:" + crypto.createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("hex");
  const principal = { id: "plugin:wifi", kind: "service", workspaceIds: ["wifi"], capabilities: ["write:event"], authentication: { provider: "fixture", assurance: "verified" } };
  const engine = createEngine({ strictPrincipal: true, verifyPrincipal: async () => principal, eventSigning: { keyId, privateKey }, requirePostQuantumEvents: true });
  const writerFactory = async () => payload => engine.processOperation({
    type: "event", workspace_id: "wifi", path: "events/wifi-observation.json",
    idempotency_key: crypto.randomUUID(), content: JSON.stringify(payload), actor: { role: "system" },
  }, root);
  const first = await recordObservation(status, { writerFactory });
  const second = await recordObservation({ ...status, connected: false, observedAt: "2026-12-17T00:00:02Z" }, { writerFactory });
  assert.notEqual(first.eventId, second.eventId);
  const store = new JsonlEventStore(path.join(root, ".events"));
  const resolveKey = postQuantumEventResolver(id => id === keyId ? publicKey : null);
  const report = await store.verify({ workspaceId: "wifi", resolveKey, requirePostQuantum: true });
  assert.equal(report.ok, true, JSON.stringify(report));
  assert.equal(report.signatures_verified, 2);
  const records = [];
  for await (const row of store.replay({ workspaceId: "wifi" })) records.push(row.event);
  assert.equal(records.length, 2);
  assert.equal(records[0].event_id, first.eventId);
  assert.equal(records[1].event_id, second.eventId);
  assert.equal(JSON.stringify(records).includes("private-"), false);
  assert.equal(records[1].payload.layers.association, "blocked");
});

test("signing readiness distinguishes host, policy and configuration without key reads or writes", async () => {
  const policy = state => async name => {
    if (name === "ssss-event-signing") {
      if (state === "unsupported") throw new Error("private module diagnostic");
      return { ssssEventSigningPolicy: () => {
        if (state === "invalid") throw new Error("private policy");
        return state === "configured" ? { ref: "private-ref", pin: "private-pin" } : null;
      } };
    }
    if (name === "ssss-operation-service") return { appendVfsEvent: () => assert.fail("unexpected write") };
    if (name === "local-config") return { globalBrainDir: "/private/vault" };
    assert.fail("unexpected host module");
  };
  for (const state of ["unsupported", "missing", "invalid", "configured"]) {
    const report = await observationReadiness({ load: policy(state) });
    assert.equal(report.policy, state === "unsupported" ? "unknown" : state);
    assert.equal(report.writer, state === "unsupported" ? "unsupported" : "available");
    assert.equal(report.signingVerified, false);
    assert.equal(report.persistenceVerified, false);
    assert.doesNotMatch(JSON.stringify(report), /private/);
    let output = "";
    assert.equal(await runCli(["evidence-status", "--json"], {
      observationHostLoader: policy(state), runner: () => assert.fail("unexpected native call"),
      stdout: { write: value => output += value }, stderr: { write: value => assert.fail(value) }
    }), 0);
    assert.deepEqual(JSON.parse(output), report);
  }
});

test("evidence status rejects remote and mutation options before host access", async () => {
  for (const args of [["--node", "fixture"], ["--secret-key", "WIFI_TEST"], ["--interface", "en1"]]) {
    let stderr = "";
    const result = await runCli(["evidence-status", ...args, "--json"], {
      observationHostLoader: () => assert.fail("unexpected host access"),
      stdout: { write: () => assert.fail("unexpected output") }, stderr: { write: value => stderr += value }
    });
    assert.equal(result, 1);
    assert.equal(JSON.parse(stderr).error.code, "EVIDENCE_STATUS_SCOPE");
  }
});
