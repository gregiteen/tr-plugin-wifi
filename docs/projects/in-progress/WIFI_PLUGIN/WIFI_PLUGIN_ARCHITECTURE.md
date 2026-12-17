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

## W-BUNDLE portable distribution contract
Core owns the shared release inventory based on npm pack --dry-run --json --ignore-scripts and existing private-path checks. The owner package files allowlist is authoritative for explicit packages. Bundle format v1 remains unchanged. Legacy installed hash inspection stays compatible; new distributions refuse known private paths. Public and Mesh withdrawal uses the existing SSSS-backed plugin record, retaining the lock; hosted Store is a separate owner and requires independent verification. The macOS helper source ships; a machine-specific executable does not.

## W05 helper build contract
capability/mac-helper.mjs stages a source snapshot and compiles with the target's Apple Swift compiler. It verifies a thin Mach-O executable for the Node architecture and emits a local digest receipt alongside the executable. Both generated artifacts are ignored by Git and the portable package. macos.mjs verifies the receipt and fixed executable path before launching association. This is local integrity evidence, not a signed supply-chain attestation or defense against a hostile same-user process.

## W12 native checkpoint adapter
capability/linux-checkpoint.mjs uses the system busctl client with no interactive authorization and a pinned NetworkManager unique name. GetDeviceByIpIface resolves one object path; CheckpointCreate uses one device, 90 seconds and flags 0. CheckpointRollback must report exactly that device with result 0; then the owner reads connected baseline UUID. It never destroys checkpoints, commits changes, or disables automatic timeout rollback. The standalone connectNetwork recoveryDrill option is an explicit local laboratory-only interface, not a CLI or Mesh operation. Normal connection behavior is unchanged except the secure nmcli helper now requests a bounded wait. Native timeout and loss-of-transport behavior require physical verification.

## Evidence readiness contract
observation.mjs now verifies required Core module exports and invokes the canonical signing policy reader before constructing the writer. evidence-status reports only typed policy and host compatibility states, never opens Auth key custody or writes ledger records. The existing recordObservation path uses the same validation. Operator Alerts owns the coverage state machine; Automations owns selected cloud execution. Storage and SSSS must provide an independently verified retention contract before any archival or pruning.

## Consumer health contract
capability/health.mjs projects the native observation into wifi.health.v1 and reprojects remote results, stripping unknown fields. The owner CLI declares health as read-only; Composable CLI discovers it through the manifest, avoiding duplicate workflows or schedulers. The response has no identity, exact RF, credential, or topology fields; freshness is recalculated at consumption. Existing host access and Mesh own authorization; this projection is not a separate access-control mechanism.

## Native provisioning and final owner Home increment
The owner CLI dispatches helper-status/helper-build to the existing verified native helper module, rejects remote and mutation flags, and returns only readiness and provenance metadata. Home uses read-only commands; the explicit build remains a CLI operation. CLI direct entry uses process.exitCode to permit output flushing.

## Fleet applicability and coverage correction
linuxWirelessInventory reads the kernel net and ieee80211 classes, checks per-interface wireless and phy80211 entries and verifies the inventory is stable. Failure to inspect returns unknown. Fleet respects authoritative access_state and differentiates inventory-only, offline and reported unsupported mobile OS before dispatch. eligibleCount plus notApplicableCount preserve total; failedCount counts unresolved eligible records.

## macOS profile removal verification
parseMacPreferredNetworks validates recognized interface-bound header/empty forms and tab-indented entries. forgetMacNetwork checks exact inventory, native status with no profiler fallback, blocks active or indistinguishable SSID, and verifies post-removal inventory. Errors are sanitized; native state may still change concurrently, so this does not establish independent recovery.

## Fleet freshness and published host dependency
Fleet validates typed status at receipt and recomputes freshness at aggregation completion, withholding stale or malformed status objects. Report startedAt and observedAt distinguish collection start and completion. Existing eligible and not-applicable semantics preserved.

## Qualified 0.1.2 owner distribution and installed peer verification
Owner exact host peers are Core 3.52.28 and SSSS 0.17.0, with validated npm lock. Plugin Manager transfers the portable 26-file inventory; private commit-pinned Git install uses the same inventory/hash contract and retains previous source. Normal owner preflight installed a local dependency tree; shared dependency migration is a separate unverified infrastructure operation. Mac mini's Mesh endpoint currently returns HTTP 500, so remote nodes use pinned Git source rather than unverified peer bundles.

## Home target-scope acceptance increment
Use existing owner CLI --node/--interface flags with no separate transport. Fleet stays fleet-wide; native helper and signing readiness stay execution-host scoped. Serialize target application with command execution.

## Diagnostic receipt integrity
Apply a shared diagnosis receipt validator at the CLI boundary; DNS/internet/Mesh remain untested. Retain the existing pure diagnosis projection for signed historical observations.


## Remote health panel acceptance (2026-12-17)
A standalone custom element opts into Remote's existing scoped host. It calls only health without target arguments, validates allowlisted fresh state and clears on scope changes. No new API, authentication or transport.


## WiFi release reconciliation — 2026-12-17
85cc206 adds ui/remote-health.js and manifest host-required opt-in, with expiry timer, scope generation guard, and allowlisted display; local ui/home.js is unchanged by this increment. Remote 554f72c enforces health-only and denies caller node/interface flags at scoped-bridge.mjs. Core a0876966 mirrors portable owner files and pins. SSSS owner repair restored generated 0.18.0 project skill/scaffold; package peer declarations remain as audited, not silently changed.


## Zero-terminal local connection — 2026-12-17
0.1.6 ui/home.js uses the existing Core sandbox host.run secret stdin contract, never includes password in argv or output, clears password and approval before dispatch, suppresses credential-operation errors, refreshes status after owner acknowledgement. Local target and fresh interface required; scope change clears form and scan suggestions. Direct Auth credential reference uses existing --secret-key; no new cross-plugin secret transport. Explicit helper-build invokes existing owner command. Remote panel unchanged.


## Upgrade readiness — 2026-12-17
0.1.7 local Home checks helper readiness, builds only if missing, revalidates the same fresh radio/interface before credential release, and aborts on unverified provenance or disconnected scope. CLI health preserves only canonical WIFI_NOT_APPLICABLE with a fixed sanitized message; other errors remain unverified.
