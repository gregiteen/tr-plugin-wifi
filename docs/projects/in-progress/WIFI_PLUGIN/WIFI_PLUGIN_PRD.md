# WIFI_PLUGIN — Product Requirements
> **Project Prefix**: WIFI_PLUGIN
> **Kanban State**: In Progress
> Derived from WIFI_PLUGIN_AUDIT.md, W01–W12.
## Mission
Bundle an OS-level wireless connectivity intelligence plugin for every Total Recall installation, usable by humans and agents without a separate daemon or database. Detect host capability and unsupported platforms without breaking the bundle.
## P0 safety
- R1 (W01–W05): Explicit operator authority for remote disconnecting actions; approval is scoped to action, node and interface, never inferred by an agent. Secret-safe local native association; no passphrase in argv, env, logs, persistent reports or model inputs. No silent insecure fallback.
- R2 (W12): Preview disruption risk, verify resulting association/radio state, preserve independent recovery where possible. Refuse remote disconnecting changes lacking verified recovery or an authorized local operator. Report uncertainty instead of success.
## P1 functionality
- R3 (W02,W06–W08): Discover actual Wi-Fi interfaces, distinguish profiles from SSID, reject non-Wi-Fi profile removal and ambiguity, display unknown/redacted/unsupported distinctly.
- R4 (W11): Fleet health per Mesh node; bounded concurrency, freshness, structured errors, no fabricated offline classification.
- R5 (W07–W12): Diagnose association, IP, gateway, DNS, internet and mesh layers separately. Passive RF data first; explicit authorized probe policy; no active scanning of arbitrary networks. RSSI/SNR, rate, channel, loss, latency, traffic and interference evidence with units; PHY rate is not throughput.
- R6 (W09): Bundled lifecycle, compatible SSSS and TR declarations, project brain, quality gates, private origin, verified distribution.
## P2 experience
- R7 (W10): Responsive Home with node/interface selector, RF charts, structured scan table, profile manager, diagnostic timeline, scoped policies, accessible controls and meaningful empty/error states. Support VibeBrain Remote and Eddie through same capabilities.
- R8 (W10,W11): Permissioned health signals, opt-in history retention, stable SSSS events, alerts only on meaningful state transitions; no location or household-presence inference by default.
## Acceptance
Fixture tests for all safety branches, real read-only Mac and Linux status, native credential-path verification on isolated test hardware, browser/touch tests, full quality gates and bundled install/upgrade checks. No auto-remediation or external deployment before approved and verified.

### CLI acceptance increment
Expose `wifi diagnose [--interface DEV] [--node NODE] [--json]` through Plugin Manager as read-only. Distinguish radio, association, IP configuration and gateway evidence; DNS/internet/mesh reachability remain untested. SSID redaction is not failure. Return a privacy-minimized diagnosis with timestamp, typed findings and recommended next checks. Never imply success from PHY rate.

## W05/W06 secure adapter increment
Secure association increment: never forward credentials as argv or env. For Linux, use an unambiguous existing personal Wi-Fi profile matched on actual SSID and interface binding, then activate UUID with a credential pipe; explicitly refuse unsupported/new secured profiles until provisioning is implemented. For macOS use a packaged native CoreWLAN helper, stdin only, no insecure fallback. Profile deletion must reject ambiguity and active profiles.

## W12 radio verification and scope
A radio power change succeeds only after OS readback matches the requested state. Linux global radio operations reject interface-scoped requests. Unknown observations remain unknown. UI must disclose actual scope and reject unverified responses.

## W11 fleet coverage and W12 remote safety
Fleet shall bound parallel observations, distinguish transport failure from status failure and unconfigured access, expose coverage, and never infer offline from a failed command. Missing target options must fail closed. Disruptive remote operations remain unavailable until independent recovery is verified; operator confirmation is necessary but insufficient.

## W-EVENTS signed evidence increment
Add explicit local signed observation operation; record only whitelisted diagnosis states and coarse RF measurements, exclude SSID/BSSID/IP/interface/host names, credentials and arbitrary messages. Require configured strict signing policy and successful canonical event receipt; ordinary reads remain nonpersisting.

Observation success requires a committed SSSS event receipt (event ID and valid commit timestamp). Ordinary readings never persist; strict signing policy is mandatory, remote writes are rejected.

## Signed chain acceptance and optional coverage alerts
Coverage alerts are explicitly opt-in, informational, sustained and deduplicated, with no automatic network repair. Unobserved or inconsistent coverage cannot clear a prior incident. Positive signed fixture evidence does not certify live Auth configuration.

## Home and retention review
Home must show structured scan, profile, fleet and diagnosis data, explicitly label stale/unknown readings, require fresh scope-bound confirmation, and expose explicit observation persistence separately from reads.

Power-off confirmation expires after ten seconds and is bound to the observed platform, interface and timestamp; refresh invalidates confirmation. Readings older than sixty seconds are stale. Signed observation recording is a separate explicit action.

## W12 recovery readiness
Recovery assessment exposes candidate, denied, authorization-required, unknown or unsupported checkpoint prerequisites, not authorization to mutate. Independent recovery proof remains mandatory for disruptive remote actions.

## Mesh acceptance refinement
Remote read operations must preserve remote JSON arguments and correctly distinguish transport status from Wi-Fi receipt status. Fleet must recognize configured access and self from the actual structured Mesh roster.

## W-BUNDLE distribution acceptance
Every portable release must use the explicit package file inventory, exclude project documentation, credentials, private brain state, tests and undeclared generated binaries, and preserve approved native source. The advertised digest must match received bytes. Withdrawal must disable public/Mesh offers and Store deployment state without unlocking or uninstalling. Hosted catalog availability and exact-hash peer upgrade require separate live proof.

## W05 helper acceptance
Require explicit local build and independent verification before macOS association. Reject missing, symlinked, writable-by-others, stale or wrong-architecture artifacts before passing credentials. Never use a receipt-provided executable path. Keep generated native artifacts out of portable bundles; live isolated network association remains required.

## W12 rollback drill acceptance
A local laboratory rollback drill must require an explicit Linux Wi-Fi device, distinct active baseline and uniquely resolved saved target profile. It must create a timed device-only checkpoint before activation, verify target association, request rollback on every subsequent path and independently read back the baseline. Failure, daemon restart, timeout and ambiguous evidence must not grant authority. No global radio-off or deletion is covered; CLI/Home/Mesh exposure remains blocked pending native hardware qualification.

## Evidence readiness acceptance
Expose a local read-only command distinguishing unsupported signing host, missing or invalid policy and configured policy. Never disclose key references, public pins, paths or credential material. A configured policy is not proof of key custody or persistence; both remain false until actual verified evidence exists. Coverage alert evaluation must remain opt-in; no automatic repair or schedule activation without the owner contracts and verified cloud placement.

## Consumer health acceptance
Expose privacy-minimized passive Wi-Fi health with schema, observation time, freshness, coarse signal and allowlisted layer states; no network/device identifiers, presence inference, reachability assertion or mutation authorization. Stale and future-dated evidence cannot indicate current link health. Remote callers must use Mesh and revalidate output. Consumer adoption requires independently verified authorized Eddie/VibeBrain execution.

## Native provisioning and final owner Home increment
Expose read-only health, signing policy and native helper readiness in Home. Provide explicit local-only helper-build, classified as a write, with no automatic compilation or radio mutation. Helper readiness is not hardware association evidence.

## Fleet applicability and coverage correction
Exclude only positively established non-applicable nodes from coverage denominator; keep offline, unsupported and inaccessible records visible and unresolved. Kernel absence is namespace-scoped evidence, not proof of physical hardware absence.

## macOS profile removal verification
Require exact saved network identity, no ambiguity or active association, and verified absence after macOS removal. Refuse when active SSID is redacted or unknown; preserve significant SSID spaces. Do not treat command completion as verified deletion.

## Fleet freshness and published host dependency
A fleet success must contain a valid observation timestamp and typed link/radio/platform/interface values. At report completion, exclude observations older than 60 seconds or more than five seconds future-dated from current coverage. Never display their historical connected state as live.

## Qualified 0.1.2 owner distribution and installed peer verification
Release acceptance distinguishes owner publication, private Git installation and Mesh bundle delivery. Exact digest and immutable commit must be verified independently after remote execution, including transport timeout. Do not mark peer delivery complete from Store flags or a Git installation.

## Home target-scope acceptance increment
Home shall accept a selected node and optional interface for read-only inspection. Remote selection disables radio changes and local-only observation/helper/signing actions. Scope changes require a new live reading, never reuse previous confirmation.

## Diagnostic receipt integrity
Diagnosis must validate timestamp, platform, exact requested interface and passive layer states on both local and remote reads. Reject stale or malformed receipts without claiming connectivity.


## Remote health panel acceptance (2026-12-17)
Provide a separate read-only Remote health panel, with no device override or write controls, and discard stale evidence and responses from former scopes.


## WiFi release reconciliation — 2026-12-17
Release acceptance is satisfied for private origin, locked Store and exact pinned installations on mini, MacBook and cloud. Do not conflate these with native peer delivery, production signed evidence, physical recovery or an authenticated live Eddie voice turn. Remote 0.2.5 restricts WiFi to passive health on the resolved device.


## Zero-terminal local connection — 2026-12-17
Users must not need a terminal. Local WiFi Home shall accept scanned or manually entered SSID, masked one-time password, existing Auth credential name, or explicit open-network mode; require affirmative confirmation; offer native helper preparation; show only evidence-supported result. Linux existing saved-profile requirement and remote read-only restriction remain. No automatic credential storage or plaintext persistence; saved credential creation remains with Auth.


## Upgrade readiness — 2026-12-17
An explicitly approved local graphical connect must prepare a missing verified-source helper without requiring terminal setup; tampered or unverified helpers must require explicit repair. Non-wireless hosts must report not-applicable distinctly.
