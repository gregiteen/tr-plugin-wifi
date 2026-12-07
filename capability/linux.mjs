import {
  WifiError,
  defaultRunner,
  redactSecret,
  validateInterfaceName,
  validateSsid,
} from "./validate.mjs";

function splitNmcliTerseLine(line) {
  const fields = [];
  let current = "";
  let escaped = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (escaped) {
      current += ch;
      escaped = false;
    } else if (ch === "\\") {
      escaped = true;
    } else if (ch === ":") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

export function parseNmcliDeviceStatus(output) {
  const devices = [];
  for (const line of String(output || "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [device, type, state, connection] = splitNmcliTerseLine(line);
    devices.push({
      device,
      type,
      state,
      connection: connection && connection !== "--" ? connection : null,
    });
  }
  return devices;
}

export function parseNmcliWifiList(output) {
  const networks = [];
  for (const line of String(output || "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [inUse, ssid, bssid, chan, freq, rate, signal, security] = splitNmcliTerseLine(line);
    const freqNum = freq ? Number(String(freq).replace(/[^0-9.]/g, "")) : null;
    const band = freqNum ? (freqNum >= 5925 ? "6GHz" : freqNum >= 4900 ? "5GHz" : "2GHz") : null;
    networks.push({
      inUse: inUse === "*",
      ssid: ssid || null,
      redacted: false,
      bssid: bssid || null,
      channel: chan ? Number(chan) : null,
      band,
      width: null,
      phyMode: null,
      transmitRateMbps: rate ? Number(String(rate).replace(/[^0-9.]/g, "")) : null,
      signalPercent: signal ? Number(signal) : null,
      security: security && security !== "--" ? security : "OPEN",
    });
  }
  return networks;
}

export function parseNmcliConnections(output) {
  const saved = [];
  for (const line of String(output || "").split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [name, type] = splitNmcliTerseLine(line);
    if (type === "802-11-wireless" && name) {
      saved.push(name);
    }
  }
  return saved;
}

async function runNmcli(args, runner, options = {}) {
  try {
    return await runner("nmcli", args, options);
  } catch (err) {
    if (err.code === "ENOENT") {
      throw new WifiError(
        "NMCLI_MISSING",
        "nmcli is not installed on this Linux host. Install NetworkManager to manage Wi-Fi."
      );
    }
    throw err;
  }
}

async function resolveLinuxInterface(requested, runner) {
  const validated = validateInterfaceName(requested);
  const res = await runNmcli(["-t", "-f", "DEVICE,TYPE,STATE,CONNECTION", "device", "status"], runner);
  const devices = parseNmcliDeviceStatus(res.stdout);
  if (validated) {
    return devices.find((d) => d.device === validated) || {
      device: validated,
      type: "wifi",
      state: "unknown",
      connection: null,
    };
  }
  const wifi = devices.find((d) => d.type === "wifi");
  if (!wifi) {
    throw new WifiError("NO_WIFI_INTERFACE", "No Wi-Fi interface found via nmcli.");
  }
  return wifi;
}

export async function getLinuxStatus(options = {}) {
  const runner = options.runner || defaultRunner;
  const observedAt = new Date().toISOString();
  const radioRes = await runNmcli(["radio", "wifi"], runner);
  const power = radioRes.stdout.trim().toLowerCase() === "enabled" ? "on" : "off";
  const iface = await resolveLinuxInterface(options.interface, runner);
  const connected = iface.state === "connected";

  let ipv4 = null;
  let router = null;
  let macAddress = null;
  try {
    const showRes = await runNmcli(
      ["-t", "-f", "GENERAL.HWADDR,IP4.ADDRESS,IP4.GATEWAY", "device", "show", iface.device],
      runner
    );
    for (const line of showRes.stdout.split(/\r?\n/)) {
      const [key, ...rest] = splitNmcliTerseLine(line);
      const val = rest.join(":").trim();
      if (key === "GENERAL.HWADDR" && val) macAddress = val;
      if (key?.startsWith("IP4.ADDRESS") && val && !ipv4) ipv4 = val.split("/")[0];
      if (key === "IP4.GATEWAY" && val && val !== "--") router = val;
    }
  } catch {
    // Non-fatal if interface has no IP yet.
  }

  let activeNet = null;
  if (connected) {
    try {
      const listRes = await runNmcli(
        [
          "-t",
          "-f",
          "IN-USE,SSID,BSSID,CHAN,FREQ,RATE,SIGNAL,SECURITY",
          "device",
          "wifi",
          "list",
          "ifname",
          iface.device,
          "--rescan",
          "no",
        ],
        runner
      );
      activeNet = parseNmcliWifiList(listRes.stdout).find((n) => n.inUse) || null;
    } catch {
      // Optional enrichment.
    }
  }

  return {
    ok: true,
    platform: "linux",
    interface: iface.device,
    hardwarePort: "Wi-Fi",
    macAddress,
    power,
    connected,
    ssid: activeNet?.ssid ?? iface.connection ?? null,
    ssidRedacted: false,
    bssid: activeNet?.bssid ?? null,
    bssidRedacted: false,
    security: activeNet?.security ?? null,
    channel: activeNet?.channel ?? null,
    band: activeNet?.band ?? null,
    width: null,
    phyMode: null,
    rssiDbm: null,
    signalPercent: activeNet?.signalPercent ?? null,
    noiseDbm: null,
    transmitRateMbps: activeNet?.transmitRateMbps ?? null,
    ipv4,
    router,
    ipv6: null,
    privacyNote: null,
    observedAt,
  };
}

export async function scanLinuxNetworks(options = {}) {
  const runner = options.runner || defaultRunner;
  const observedAt = new Date().toISOString();
  const iface = await resolveLinuxInterface(options.interface, runner);
  const listRes = await runNmcli(
    [
      "-t",
      "-f",
      "IN-USE,SSID,BSSID,CHAN,FREQ,RATE,SIGNAL,SECURITY",
      "device",
      "wifi",
      "list",
      "ifname",
      iface.device,
      "--rescan",
      "yes",
    ],
    runner,
    { timeoutMs: options.timeoutMs ?? 25000 }
  );
  const networks = parseNmcliWifiList(listRes.stdout);
  return {
    ok: true,
    platform: "linux",
    interface: iface.device,
    count: networks.length,
    redactedCount: 0,
    networks,
    privacyNote: null,
    observedAt,
  };
}

export async function listLinuxPreferred(options = {}) {
  const runner = options.runner || defaultRunner;
  const observedAt = new Date().toISOString();
  const iface = await resolveLinuxInterface(options.interface, runner);
  const res = await runNmcli(["-t", "-f", "NAME,TYPE", "connection", "show"], runner);
  const preferred = parseNmcliConnections(res.stdout);
  return {
    ok: true,
    platform: "linux",
    interface: iface.device,
    count: preferred.length,
    preferred,
    observedAt,
  };
}

export async function setLinuxPower(state, options = {}) {
  if (state !== "on" && state !== "off") {
    throw new WifiError("INVALID_STATE", `Power state must be "on" or "off", got "${state}".`);
  }
  const runner = options.runner || defaultRunner;
  await runNmcli(["radio", "wifi", state], runner);
  return {
    ok: true,
    platform: "linux",
    interface: options.interface || "wifi",
    power: state,
    observedAt: new Date().toISOString(),
  };
}

export async function connectLinuxNetwork(ssid, passphrase, options = {}) {
  const safeSsid = validateSsid(ssid);
  const runner = options.runner || defaultRunner;
  const iface = await resolveLinuxInterface(options.interface, runner);
  const args = ["device", "wifi", "connect", safeSsid, "ifname", iface.device];
  if (passphrase) {
    args.push("password", passphrase);
  }
  try {
    await runNmcli(args, runner, { timeoutMs: options.timeoutMs ?? 25000 });
  } catch (err) {
    if (err instanceof WifiError) throw err;
    const raw = err.stderr || err.stdout || err.message || "Failed to connect to Wi-Fi network.";
    throw new WifiError("CONNECT_FAILED", redactSecret(raw.trim(), passphrase));
  }
  return {
    ok: true,
    platform: "linux",
    interface: iface.device,
    ssid: safeSsid,
    action: "connect",
    observedAt: new Date().toISOString(),
  };
}

export async function forgetLinuxNetwork(ssid, options = {}) {
  const safeSsid = validateSsid(ssid);
  const runner = options.runner || defaultRunner;
  try {
    await runNmcli(["connection", "delete", "id", safeSsid], runner);
  } catch (err) {
    if (err instanceof WifiError) throw err;
    const raw = err.stderr || err.stdout || err.message || "Failed to delete Wi-Fi profile.";
    throw new WifiError("FORGET_FAILED", raw.trim());
  }
  return {
    ok: true,
    platform: "linux",
    interface: options.interface || "wifi",
    ssid: safeSsid,
    action: "forget",
    observedAt: new Date().toISOString(),
  };
}
