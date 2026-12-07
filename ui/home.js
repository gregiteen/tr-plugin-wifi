/**
 * Wi-Fi — Native Home Panel (<tr-wifi-home>).
 *
 * Reads live OS Wi-Fi telemetry through `this.host.run(...)`:
 *   - status --json
 *   - scan --json
 *   - preferred --json
 *   - fleet --json
 *   - power --state on|off --json
 *
 * Every figure comes from a real host command. No placeholder values or fake badges.
 */

const DASH = "—";
const REFRESH_SECONDS = 30;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));
}

function asObject(value) {
  if (!value) return null;
  if (typeof value === "object") return value;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  return null;
}

class WifiHome extends HTMLElement {
  constructor() {
    super();
    this.host = null;
    this.reading = null;
    this.lastError = null;
    this.lastAttempt = null;
    this.busy = false;
    this.timer = null;
  }

  connectedCallback() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    this.render();
    this.timer = setInterval(() => void this.readStatus(), REFRESH_SECONDS * 1000);
    void this.readStatus();
  }

  disconnectedCallback() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async runCommand(subcommand, args = []) {
    if (!this.host || typeof this.host.run !== "function") {
      throw new Error("The host did not provide a command runner.");
    }
    const raw = await this.host.run(subcommand, [...args, "--json"]);
    const parsed = asObject(raw);
    if (!parsed || parsed.ok === false) {
      throw new Error(parsed?.error?.message || `Command "${subcommand}" failed.`);
    }
    return parsed;
  }

  async readStatus() {
    if (this.busy) return;
    this.busy = true;
    this.lastAttempt = new Date();
    this.paint();
    try {
      this.reading = await this.runCommand("status");
      this.lastError = null;
    } catch (err) {
      this.lastError = err?.message || String(err);
    } finally {
      this.busy = false;
      this.paint();
    }
  }

  async togglePower() {
    if (!this.reading) return;
    const nextState = this.reading.power === "on" ? "off" : "on";
    const output = this.shadowRoot.querySelector("#detail-output");
    if (output) output.textContent = `Setting Wi-Fi radio ${nextState}…`;
    try {
      await this.runCommand("power", ["--state", nextState]);
      await this.readStatus();
      if (output) output.textContent = `Wi-Fi radio is now ${nextState}.`;
    } catch (err) {
      if (output) output.textContent = `Power change failed: ${err?.message || String(err)}`;
    }
  }

  async runDetail(command, label) {
    const output = this.shadowRoot.querySelector("#detail-output");
    if (output) output.textContent = `${label}…`;
    try {
      const data = await this.runCommand(command);
      if (output) output.textContent = JSON.stringify(data, null, 2);
    } catch (err) {
      if (output) output.textContent = `${label} failed: ${err?.message || String(err)}`;
    }
  }

  paint() {
    const stateEl = this.shadowRoot?.querySelector("#state");
    const errEl = this.shadowRoot?.querySelector("#error");
    const bodyEl = this.shadowRoot?.querySelector("#body");
    const powerBtn = this.shadowRoot?.querySelector("#toggle-power");
    if (!stateEl || !errEl || !bodyEl) return;

    if (this.lastError) {
      errEl.hidden = false;
      const attempt = this.lastAttempt ? this.lastAttempt.toLocaleTimeString() : DASH;
      errEl.textContent = `${this.lastError} (attempted ${attempt})`;
    } else {
      errEl.hidden = true;
      errEl.textContent = "";
    }

    const r = this.reading;
    if (!r) {
      stateEl.dataset.state = this.lastError ? "error" : "idle";
      stateEl.textContent = this.lastError ? "Error" : "Not read";
      bodyEl.innerHTML = `<p class="empty">Waiting for a live Wi-Fi reading from this host.</p>`;
      if (powerBtn) powerBtn.disabled = true;
      return;
    }

    const badgeText =
      r.power === "off"
        ? "Radio Off"
        : r.connected
          ? "Connected"
          : "Disconnected";
    stateEl.dataset.state =
      r.power === "off" ? "warn" : r.connected ? "ok" : "warn";
    stateEl.textContent = badgeText;

    if (powerBtn) {
      powerBtn.disabled = this.busy;
      powerBtn.textContent = r.power === "on" ? "Turn Radio Off" : "Turn Radio On";
    }

    const ssidDisplay = r.ssid
      ? escapeHtml(r.ssid)
      : r.ssidRedacted
        ? "Redacted (macOS privacy)"
        : DASH;
    const channelDisplay = r.channel
      ? `${r.channel}${r.band ? ` · ${escapeHtml(r.band)}` : ""}${r.width ? ` · ${escapeHtml(r.width)}` : ""}`
      : DASH;

    bodyEl.innerHTML = `
      <dl class="facts">
        <div class="fact"><dt>Interface</dt><dd>${escapeHtml(r.interface || DASH)} (${escapeHtml(r.platform || DASH)})</dd></div>
        <div class="fact"><dt>Radio Power</dt><dd>${escapeHtml(r.power || DASH)}</dd></div>
        <div class="fact"><dt>SSID</dt><dd>${ssidDisplay}</dd></div>
        <div class="fact"><dt>Security</dt><dd>${escapeHtml(r.security || DASH)}</dd></div>
        <div class="fact"><dt>IPv4</dt><dd>${escapeHtml(r.ipv4 || DASH)}</dd></div>
        <div class="fact"><dt>Gateway</dt><dd>${escapeHtml(r.router || DASH)}</dd></div>
        <div class="fact"><dt>Channel</dt><dd>${channelDisplay}</dd></div>
        <div class="fact"><dt>Observed</dt><dd>${r.observedAt ? escapeHtml(new Date(r.observedAt).toLocaleTimeString()) : DASH}</dd></div>
      </dl>
      ${r.privacyNote ? `<p class="note">${escapeHtml(r.privacyNote)}</p>` : ""}
    `;
  }

  render() {
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          width: 100%;
          --w-primary: var(--color-primary, #0f766e);
          --w-ok: var(--color-ok, #047857);
          --w-warn: var(--color-warn, #b45309);
          --w-danger: var(--color-danger, #b91c1c);
          --w-text: var(--color-text, #0f172a);
          --w-muted: var(--color-muted, #475569);
          --w-line: var(--color-line, #cbd5e1);
          --w-surface: var(--color-surface, #f8fafc);
          --w-radius: var(--radius, 6px);
          --w-motion: var(--motion, 150ms ease-out);
          font-family: var(--font-body, system-ui, sans-serif);
          color: var(--w-text);
        }
        * { box-sizing: border-box; }
        .card { background: var(--w-surface); border: 1px solid var(--w-line); border-radius: var(--w-radius); padding: 14px; }
        .top { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 12px; }
        .ident { display: flex; align-items: center; gap: 10px; }
        h2 { margin: 0; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; }
        #state { font-size: 11px; font-weight: 700; padding: 3px 10px; border-radius: 999px; border: 1px solid var(--w-line); color: var(--w-muted); }
        #state[data-state="ok"] { color: var(--w-ok); border-color: var(--w-ok); }
        #state[data-state="warn"] { color: var(--w-warn); border-color: var(--w-warn); }
        #state[data-state="error"] { color: var(--w-danger); border-color: var(--w-danger); }
        .actions { display: flex; gap: 8px; flex-wrap: wrap; }
        button { min-height: 44px; padding: 8px 14px; font: inherit; font-size: 12px; font-weight: 600; border-radius: var(--w-radius); border: 1px solid var(--w-line); background: transparent; color: var(--w-text); cursor: pointer; transition: border-color var(--w-motion); }
        button:hover { border-color: var(--w-primary); }
        button:focus-visible { outline: 2px solid var(--w-primary); outline-offset: 1px; }
        button[disabled] { opacity: 0.5; cursor: not-allowed; }
        .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; margin: 0; }
        .fact { border-top: 1px solid var(--w-line); padding-top: 8px; }
        .fact dt { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--w-muted); margin-bottom: 3px; }
        .fact dd { margin: 0; font-family: var(--font-mono, monospace); font-size: 13px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
        .note { margin: 10px 0 0; font-size: 12px; color: var(--w-muted); }
        .error { margin: 0 0 10px; font-size: 12px; color: var(--w-danger); }
        .empty { margin: 0; font-size: 12px; color: var(--w-muted); }
        .detail { margin-top: 14px; }
        #detail-output { margin: 10px 0 0; padding: 10px; background: var(--w-surface); border: 1px solid var(--w-line); border-radius: var(--w-radius); font-family: var(--font-mono, monospace); font-size: 12px; max-height: 16rem; overflow: auto; white-space: pre-wrap; }
        @media (prefers-reduced-motion: reduce) { * { transition: none !important; } }
      </style>
      <section class="card" data-design-component="wifi-status-card" aria-labelledby="wifi-title">
        <div class="top">
          <div class="ident">
            <h2 id="wifi-title">Wi-Fi Link</h2>
            <span id="state" data-state="idle">Not read</span>
          </div>
          <div class="actions">
            <button type="button" id="refresh">Refresh</button>
            <button type="button" id="toggle-power" disabled>Toggle Radio</button>
          </div>
        </div>
        <p class="error" id="error" role="alert" hidden></p>
        <div id="body"></div>
      </section>
      <section class="detail" data-design-component="wifi-action-bar" aria-label="Wi-Fi inspection actions">
        <div class="actions">
          <button type="button" id="btn-scan">Scan Nearby Networks</button>
          <button type="button" id="btn-preferred">Saved Profiles</button>
          <button type="button" id="btn-fleet">Mesh Fleet Status</button>
        </div>
        <pre id="detail-output" role="status"></pre>
      </section>
    `;

    this.shadowRoot.querySelector("#refresh")?.addEventListener("click", () => void this.readStatus());
    this.shadowRoot.querySelector("#toggle-power")?.addEventListener("click", () => void this.togglePower());
    this.shadowRoot.querySelector("#btn-scan")?.addEventListener("click", () => void this.runDetail("scan", "Scanning nearby networks"));
    this.shadowRoot.querySelector("#btn-preferred")?.addEventListener("click", () => void this.runDetail("preferred", "Reading saved profiles"));
    this.shadowRoot.querySelector("#btn-fleet")?.addEventListener("click", () => void this.runDetail("fleet", "Checking mesh fleet Wi-Fi"));
    this.paint();
  }
}

if (!customElements.get("tr-wifi-home")) {
  customElements.define("tr-wifi-home", WifiHome);
}
