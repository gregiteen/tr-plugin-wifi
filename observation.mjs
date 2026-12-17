// Only explicit observation requests enter the canonical SSSS event service.
import path from "node:path";
import { pathToFileURL } from "node:url";
import { diagnoseStatus } from "./capability/diagnose.mjs";
import { WifiError } from "./capability/validate.mjs";

export function observationPayload(status) {
  if (status?.ok !== true || !["darwin", "linux"].includes(status.platform) ||
      typeof status.observedAt !== "string" || !Number.isFinite(Date.parse(status.observedAt))) {
    throw new WifiError("OBSERVATION_INVALID", "A successful timestamped native Wi-Fi observation is required.");
  }
  const assessment = diagnoseStatus(status);
  const layers = Object.fromEntries(Object.entries(assessment.layers).map(([key, layer]) => [key, layer.state]));
  const signal = assessment.rf.rssiDbm;
  return {
    schema: "wifi.observation.v1",
    observedAt: new Date(status.observedAt).toISOString(),
    platform: status.platform,
    scope: "passive",
    layers,
    signal: signal === null || signal > 0 || signal < -120 ? "unknown" :
      signal >= -60 ? "strong" : signal >= -75 ? "moderate" : "weak",
  };
}

// Resolve the host's actual package, never a separate signing implementation.
async function hostCore(name) {
  const root = process.env.TR_PACKAGE_ROOT;
  if (!root) return import(`total-recall-brain/src/core/${name}.mjs`);
  if (!path.isAbsolute(root)) throw new Error("Invalid Total Recall host root");
  return import(pathToFileURL(path.join(root, "src", "core", name + ".mjs")).href);
}

async function resolveWriter() {
  const { ssssEventSigningPolicy } = await hostCore("ssss-event-signing");
  if (!ssssEventSigningPolicy()) throw new WifiError("SIGNING_REQUIRED", "Strict SSSS signing must be configured before persisting Wi-Fi evidence.");
  const { appendVfsEvent } = await hostCore("ssss-operation-service");
  const { globalBrainDir } = await hostCore("local-config");
  const vaultRoot = path.join(globalBrainDir, "config", "wifi", "evidence");
  return (payload) => appendVfsEvent("events/wifi-observation.json", payload, {
    vaultRoot, workspaceId: "wifi", actorRole: "system",
    principal: { id: "plugin:wifi", kind: "service", workspaceIds: ["wifi"],
      capabilities: ["write:event"], authentication: { provider: "native-plugin-host", assurance: "verified" } },
    intent: "Explicit local passive Wi-Fi observation",
  });
}

export async function recordObservation(status, { writerFactory = resolveWriter } = {}) {
  const payload = observationPayload(status);
  try {
    const write = await writerFactory();
    const receipt = await write(payload);
    if (receipt?.success !== true || receipt.dry_run !== false || typeof receipt.event_id !== "string" ||
        !receipt.event_id || receipt.type !== "event" ||
        typeof receipt.committed_at !== "string" || !Number.isFinite(Date.parse(receipt.committed_at))) {
      throw new WifiError("OBSERVATION_UNVERIFIED", "SSSS did not return a committed event receipt.");
    }
    return { ok: true, observation: payload, eventId: receipt.event_id, committedAt: receipt.committed_at };
  } catch (error) {
    if (error instanceof WifiError) throw error;
    throw new WifiError("OBSERVATION_WRITE_FAILED", "Canonical signed Wi-Fi observation could not be committed.");
  }
}
