# WIFI_PLUGIN — Architecture
> **Project Prefix**: WIFI_PLUGIN
> Derived from audit and PRD R1–R8.
## Layers
Home and semantic CLI → typed Wi-Fi capabilities → policy/authorization boundary → native OS adapter. Read-only status/scan/preferred/diagnose separate from mutating plan/apply/verify. All returned readings include source, observedAt, interface, node, capability and state; absent values remain null with reason.
## Reuse matrix
| Owner | Contract discovered | Integration / boundary |
|---|---|---|
| Mesh | nodes, exec, doctor, ping, access | Node identity, transport, reachability; no parallel SSH inventory |
| Auth | secret, key roles, session | Credentials and scoped authorization; never copy plaintext into event state |
| System Monitor | traffic, sample, fleet | Default-interface traffic and host telemetry; correlate with Wi-Fi association, no duplicate host monitor |
| SSSS / Signing | SSSS managed install, event contracts to verify | Signed permissioned semantic events, reuse canonical signing; no parallel event bus |
| Automations | schedule/place/status | Cloud daemon schedules opt-in read-only collection; target nodes execute individual probes |
| Operator Alerts | installed; command contract to inspect | Deduplicated transition alerts; no local alert sender |
| Decision | run/sets/log | Optional constrained advice, no authority, deterministic checks first |
| Composable CLI | library/create/test | Natural-language workflows over typed operations, no bypass of approval |
| Security | installed; audit API to inspect | Secret leakage/permission tests and release checks |
| Storage / VFS | storage installed; VFS contract to verify | Retention-managed reports/history; avoid raw private identifiers by default |
| Design / VibeBrain Remote | installed | Native reusable Home blocks, accessibility and touch layout |
| Project Manager / Plugin Manager / Code Quality / OpenWiki / Deploy | lifecycle audit, verify, plugin-check, search | Ownership, documentation, regression gates, approved deployment |
## Native credentials and recovery
macOS: signed CoreWLAN helper receiving one structured stdin request, no secret argv; verify location/admin prerequisites without requesting permission automatically. Linux: NetworkManager D-Bus secret agent or tested noninteractive stdin path; use connection UUIDs and checkpoint rollback where supported. Reject unsupported secured association rather than fall back to password argv. Do not assume a checkpoint covers radio power. Remote plan binds node/interface, action, expiration and independent recovery evidence; signed approval consumed once. No custom scheduler. No automated write based solely on RF readings.
## Evidence model
Separate association from internet and mesh reachability; per-layer unknown/error codes. Record RF RSSI/noise/SNR/channel and PHY separately from measured throughput; sample via existing owners. Hysteresis and cooldown for alerts, avoid persistent BSSID, SSID, IP, credentials unless scoped opt-in. Explicit capability discovery on Windows/unsupported and wired-only nodes.

### CLI increment
`diagnoseStatus(status)` is a pure capability reused by `wifi diagnose` over existing getStatus and Mesh dispatch. Manifest declares operation and capability; no new service or state store. SSSS event persistence remains a distinct future integration. Assessment contains only state and numeric RF metrics, not raw identifiers or secrets.

## W05/W06 secure adapter increment
Credential boundary: OS adapter accepts password only in process stdin; error output from credential-bearing subprocesses is not returned verbatim. Native macOS helper source belongs to Wi-Fi capability, compiled as a separate release artifact; no automatic toolchain installation or permission escalation. Linux enumerates typed Wi-Fi UUIDs and reads nonsecret SSID, interface binding and key-management fields; activation and removal use UUID only.

## W12 radio verification and scope
Adapter-owned readback returns verification: radio-readback and explicit scope. Linux scope is all-wifi-radios; macOS is interface-specific. Home uses the actual receipt and serializes mutation against status refresh. No independent Mesh recovery implementation or live mutation in this pass.

## W11 fleet coverage and W12 remote safety
Wi-Fi reuses Mesh CLI as transport, four concurrent observations with preserved input order, boolean receipt parsing, typed per-node failures and coverage. No new remote execution or scheduler; remote disruptive requests are denied at CLI boundary until owner-backed recovery exists. Local operations remain supported.

## W-EVENTS signed evidence increment
Use Core appendVfsEvent with a dedicated Wi-Fi evidence vault inside the host's private global brain configuration, workspace wifi, fixed event subject and explicit service principal; strict PQ signing remains owned by Core and Auth. No independent signing keys or local JSONL store.

observation.mjs resolves the installed host's event operation service and signing policy; the host retains key custody and event-chain validation. No direct ledger writes, custom signature scheme or alert sender. Evidence payload contains only timestamp, platform, states and coarse signal.

## Signed chain acceptance and optional coverage alerts
Operator Alerts owns notification dispatch and incident state; wifi supplies existing fleet read contract. Signed evidence fixture uses actual installed SSSS engine with restricted service principal and ephemeral PQ key. No parallel alert engine, scheduler or signing implementation.

## Home and retention review
Keep Home command host boundary; render escaped field allowlists and serialized interaction state. Preserve SSSS chain; retention remains an owner-backed policy requirement rather than deleting event archives.

Native Home uses escaped structured tables, validated response envelopes, shared busy state and existing host commands. SSSS evidence remains append-only; no manual chain deletion or automatic recording.

## W12 recovery readiness
capability/recovery.mjs uses read-only native nmcli version/permissions on Linux, and reports unsupported on macOS. Existing Mesh dispatch and Home expose the same assessment; no alternate SSH or rollback daemon. Linux checkpoint candidate does not cover global radio-off or profile removal without proven native behavior.

## Mesh JSON transport contract
Wi-Fi sends a shell-quoted single remote command through Mesh with a separate outer --json flag, validates the nested remote receipt against the transport exit status, and reads structured node roster access and self metadata. No new transport or scheduler.
