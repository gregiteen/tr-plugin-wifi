# WIFI_PLUGIN — Audit
> **Project Prefix**: WIFI_PLUGIN
> **Kanban State**: In Progress
> **Date**: 2026-12-16
> **Audit Status**: Complete
> **Audited commit**: 13e700dd5cb9a4b78946c894f8739ec304092958 + disclosed working-tree changes; source and lifecycle audit, not release certification.

## Process and scope
Preflight 48374dd7e705e50c passed; Project Manager returned one repository and zero projects; MetaHarness disabled. Reviewed manifest, README, DESIGN, CLI, macOS/Linux adapters, validation, CLI tests and Home UI. Initial safety changes preceded creation of this audit because no tracker existed; record this deviation rather than invent a pre-change test baseline.

## Findings
| ID | Severity | Finding / evidence | Disposition |
|---|---|---|---|
| W01 | P0 | cli.mjs remote dispatch lacked operator confirmation | Added explicit --confirm-remote for disconnecting operations; fixture tested |
| W02 | P1 | Adapter interface resolution accepted non-Wi-Fi or nonexistent interfaces | Reject invalid targets; fixture tested |
| W03 | P1 | Remote ok:false could exit 0; remote connect ignored stdin | Fail nonzero; require target Auth key; fixture tested |
| W04 | P1 | Home radio off single click; stale reading allowed writes | Two-step confirmation and disable stale controls; browser verification outstanding |
| W05 | P0 | OS connect adapters put plaintext passphrase in subprocess argv despite skill claim | Replace with native secret-safe adapter, validate no argv/log disclosure; not repaired |
| W06 | P1 | Linux forget deletes by profile name, not verified Wi-Fi UUID/SSID | Resolve Wi-Fi profile explicitly and refuse ambiguity |
| W07 | P1 | Linux status may confuse connection profile name with SSID | Distinguish actual SSID from profile; return unknown when absent |
| W08 | P1 | macOS malformed profiler output becomes empty scan and failed summary becomes disconnected | Explicit unknown/error states, no fabricated absence |
| W09 | P1 | No registered project docs/brain visible; dependencies and configured quality gates not established | Finish lifecycle audit and initialize via Total Recall |
| W10 | P2 | Home detail actions render raw JSON, config interface not established as applied | Structured accessible dashboard, node selector and policy controls |
| W11 | P2 | Fleet uses unbounded concurrent calls and conflates adapter failures with unreachable nodes | Bounded concurrency and differentiated error states |
| W12 | P1 | Linux radio power globally scoped; no post-write state verification or remote rollback | Scope clearly, verify action and design independent recovery |

## Architecture direction
Wi-Fi owns host radio, association and RF observations. Mesh owns transport and topology; Auth owns credentials; System Monitor owns resource telemetry; SSSS owns event contracts; VFS owns durable artifacts. Eddie and VibeBrain Remote consume permissioned health observations, not raw BSSID histories or network secrets. No presence inference from passive network observations without explicit consent.

## Verification and remaining work
Post-change local fixture suite: npm test, 16 passed, 0 failed, including four new regression tests. No live radio mutation, Linux hardware test, UI browser test, release, deployment or full quality gate verified. Original baseline was not executed before edits. Complete audit with repository identity, dependency and manifest checks, safe read-only live status, OS-specific credential research, and existing owner skill conventions before marking complete and deriving remaining four project documents.

## Bundled lifecycle evidence — second pass
Plugin Manager list/info confirms global live checkout, valid manifest, v0.1.0, not shared. audit-lifecycle returned five failed checks: missing package declarations (@gregiteen/ssss-cli 0.17.0 and total-recall-brain 3.52.27), missing project brain/SSSS, incomplete prefix-named docs, no origin, dirty worktree. Code Quality plugin-check passed; gate-status said no project brain/gates. Live read-only Mac status succeeded (WPA3, 802.11ax, channel 52, RSSI -66 dBm, noise -92 dBm, 432 Mbps PHY rate, redacted SSID); no private identifiers retained here. OpenWiki all-vault search located Mesh and fleet quality documentation. Reviewed installed CLI help for Mesh, Auth, System Monitor, SSSS, Automations, Decision, Composable CLI and Code Quality. No claim of working integrations beyond existing Mesh/Auth paths. VFS is a proposed platform surface, not a confirmed standalone plugin from inventory. System Monitor owns default-interface traffic and host capacity; Wi-Fi must not equate PHY rate with throughput. Automations owns scheduled collection; no jobs created; cloud-only placement. Decision is optional for explanations, never required for deterministic safety or authorization. Security and Signing are installed; review specific APIs before using. Media Player and VibeBrain Remote are consumers, not transport owners.

## Native adapter research
Apple CoreWLAN https://developer.apple.com/documentation/corewlan/cwinterface/associate%28to%3Apassword%3A%29 supports association via native method with password in memory, possibly requiring administrator permission. A signed helper reading credentials over stdin is preferred; no permission prompt or live connection test authorized in this pass. NetworkManager https://networkmanager.dev/docs/api/latest/nmcli.html and https://www.networkmanager.dev/docs/api/latest/nmcli-examples.html document --ask and connection up passwd-file, plus device checkpoint; verify unattended stdin, permissions, security type and rollback behavior on Linux before release. Never use process argv for secrets. Do not assume --ask supports headless execution without testing.

## Scope boundaries and release blockers
Source audit complete for available files and lifecycle inventory; no pre-change baseline, hardware Linux, native association, browser or release proof. Remote creation/push/deploy require approval and private repository identity; no origin configured. Project brain init started; verify actual completion. No new services, database, scheduler, model or credentials needed. Public telemetry is opt-in and scoped. No active traffic probes to arbitrary hosts, router changes or connection mutations without policy. Remaining findings tracked in subsequent documents. Audit completion describes findings, not their remediation.

## Remediation evidence — second pass completion
Project brain initialized using total-recall init --project --yes. Lifecycle audit confirmed package (shared peer declarations), brainAndSsss, projectDocs, skills and homeUi all pass; origin and dirty checkout remain. Linux SSID is now distinct from profile (W07); malformed profiler JSON, missing interface and missing nearby array fail explicitly (partial W08). 19/19 fixture tests pass. Full configured Code Quality run 8702dd39-2e47-4f7e-8cfe-c83a446a9215 exited 0, both gates passed, cleanSource:false. Credential-safe native association, profile-safe forget, macOS link-state unknown, browser and release verification remain open. No real network mutation or remote publication occurred.

## CLI extension scope
Plugin Manager library confirms existing wifi namespace and seven operational subcommands. SSSS project status reports engine 0.17.0, spec 0.9 and healthy skill/scaffold. Extend existing manifest/handler instead of creating duplicate repository or CLI. Passive diagnostic command is missing (W-DIAG); avoid active network probes or mutation in this increment.

## CLI verification
Plugin Manager refresh succeeded, library now declares diagnose [read], global live link valid. Live `total-recall wifi diagnose --json` exited 0: association/address observed, gateway reported, DNS/internet/mesh untested, 25 dB SNR; no raw SSID/IP retained. Full quality receipt 1528739d-d2a4-41ef-8d1e-774e3a3b07df: both configured gates passed, no findings, working tree not clean. SSSS engine 0.17.0/spec 0.9, installed skill and managed scaffold both healthy. Global skill audit 66/67 compliant (unrelated pi missing); Wi-Fi skill passes lifecycle audit. New CLI is an in-place extension of existing manifest, not a newly scaffolded duplicate. Active probes, event persistence, native credential safety, browser and distribution remain pending.

## W05/W06 secure adapter increment
W05/W06 implementation review: upstream NetworkManager nmcli manual (https://networkmanager.dev/docs/api/latest/nmcli.html) documents UUID activation/deletion and passwd-file with setting.property:value format; use stdin pipe as the password-file source, requiring real Linux verification. Apple documents CWInterface.associate(to:password:) and directed scanning through CoreWLAN (https://developer.apple.com/documentation/corewlan/cwinterface/associate%28to%3Apassword%3A%29); OS administrator/location requirements may block association. No OS permission prompts or live mutations in this pass.

## W05/W06 implementation evidence
Replaced both plaintext argv paths: CoreWLAN Swift helper accepts stdin JSON, restricts exact SSID and compatible security, emits only verified association or failure; Linux Python helper forwards credential to NetworkManager passwd-file via anonymous pipe, no temp file or argv secret. macOS compiler build exited 0 with installed CommandLineTools. Linux matches actual SSID, Wi-Fi UUID and interface binding, rejects active/ambiguous forget, verifies active UUID and deletion absence; tests include failure-output secret suppression and missing helper. `npm test`: 29/29, full Code Quality run b61bdfda-78fb-43d2-80d4-c8602955a5e3 exit 0, 2/2 gates, dirty source. No actual radio or profile mutation. W05/W06 source changes are fixture-verified, but real Linux NM pipe, macOS association/permissions, native packaging and new profile provisioning still need hardware/release evidence. No signing or rollback claims. Python helper has fixed internal 20s deadline; tune timeout propagation and independent recovery in W12. No duplicate plugin or dependency install.

## W12 radio verification and scope
W12: radio mutations previously returned requested state without OS readback; Linux accepted interface-specific requests for a host-wide NetworkManager operation. Both fixed at adapter source; 31/31 fixtures passed. Home now requires verified radio receipt and labels Linux all-radio scope; native hardware and browser tests pending.

## W11 fleet coverage and W12 remote safety
W11/W12: unbounded Promise.all, indiscriminate unreachable labels, remote error envelopes lost on nonzero exit, and missing --node value falling back to local execution were corrected. No verified independent recovery mechanism exists; disruptive remote operations are now blocked rather than treated as safe after confirmation. 34/34 tests passed, including ten-node concurrency/error fixture and no-mutation rejection tests.

## W-EVENTS signed evidence increment
W-EVENTS source inspection: Core ssss-operation-service.appendVfsEvent routes through processOperationAsync and Auth-backed ssss-event-signing; native plugin-state-store rejects required PQ signing and the agreement Signing plugin is not a telemetry signer. Use canonical event service, no unsigned fallback. No live event persistence yet.

Implemented explicit wifi observe --json via the canonical Core event service, strict signing policy, fixed owner workspace/subject and allowlisted passive payload. 38/38 tests pass with TR_WIFI_CORE_ROOT targeting actual Core; real host rejects an unconfigured signer, success-receipt behavior is fixture-tested, no live signed event was written.

## Signed chain acceptance and optional coverage alerts
Actual SSSS engine verified two ML-DSA-87 signatures and replayed both minimized Wi-Fi observations from an isolated temporary event store. Uses ephemeral test key and injected engine writer, not live Auth credentials. Full Wi-Fi suite 39/39. Operator Alerts optional wifi domain uses fleet coverage and existing state machine; owner watch suite 14/14.

## Home and retention review
Home still rendered scan/profile/fleet replies as raw JSON; stale last-good readings could appear healthy, confirmations survived refresh, and arbitrary parsed objects were accepted. Storage owner CLI exposes placement/backup drills, not chain-preserving event pruning. SSSS rotates archival segments and replays all records; do not remove segments manually.

Home structured displays, stale-state handling and serialized controls implemented. 40/40 suite including DOM passed (PID 30736); actual isolated Chromium click acceptance at 390px viewport and DOM suite 2/2 passed (PID 32382 exit 0). Browser used mocked host, not live hardware.

## W12 recovery readiness
W12 inspected actual Mesh CLI and NetworkManager official checkpoint API (https://networkmanager.dev/docs/api/latest/nmcli and https://networkmanager.dev/docs/libnm/latest/NMClient.html). Per-device checkpoint rollback timeout is supported, but not proof of host-wide radio recovery. Added read-only recovery assessment. 44/44 tests including actual headless Chrome and real SSSS fixture passed PID 50770. Live Mac recovery CLI PID 50991 exit 0 reported no verified independent provider; no mutation.

## Release smoke test — Mesh transport
Cloud peer install of 0.1.0 verified by SHA-256 despite 30-second wrapper timeout. Live remote diagnostic exposed a Mesh --json flag collision; cloud-to-Mac transport itself succeeded. Patch preserves the remote flag in a quoted command, validates the Mesh envelope, and uses structured roster access/self metadata. Source-only cloud snapshot manifest ef43533f847d4ae8761180938af12f8431eb27e1aa448c6415b6c1317e794006; both gates passed, live diagnostic succeeded. Cloud has no nmcli; hardware and signed-event live acceptance remain open.

## W-BUNDLE distribution privacy audit
2026-12-17: Cloud 0.1.1 peer installation contains all five internal project documents. Core candidate 3.52.28 originally enumerated 36 Wi-Fi files despite the owner allowlist. The corrected source CLI enumerates 22 files, 108551 bytes, SHA-256 f005c297896c41d083c8dc47f1541b17d97547118c947a992a5daf4ed0c6045b. Bundle/scaffold 35/35 and withdrawal/share/install 5/5 passed. Public and Mesh sharing and local Store deployment flags are false; lock is preserved. Hosted Store catalog request returns HTTP 404; hosted catalog withdrawal is not proven. Previously delivered copies are not recalled. Release remains pending.

## W05 native helper provenance
Prior builds emitted an executable without a source-bound build receipt. Explicit provisioning now compiles staged source using the installed Apple toolchain, records SHA-256 of source and executable and compiler identity, and verifies native Mach-O architecture and permissions before credential-bearing execution. Mac mini arm64 build and verification succeeded with Apple Swift 6.2.3. Nine focused tests passed; full owner run reported 45 passed, four environment-dependent skips. No live association. The prior 22-file release hash is superseded by the next candidate; new inventory includes mac-helper.mjs but not its generated binary or receipt.

## W12 rollback-only recovery drill
Official NetworkManager D-Bus documentation confirms CheckpointCreate(ao,u,u), CheckpointRollback(o) returning a{su}, and automatic timeout rollback. The new target-local adapter creates a checkpoint for one named Wi-Fi device with a 90-second native timeout and zero flags; it pins the current NetworkManager unique bus owner. A drill requires a distinct connected baseline profile and verifies the target and restored profile UUIDs. Six transaction tests and the full 55/55 suite passed on Mac mini using simulated native NetworkManager replies; no actual Linux hardware or daemon-loss drill was performed. Remote mutation authorization remains false.

## W-EVENTS and W-ALERTS production readiness
Installed Total Recall 3.52.27 lacks the required signing-host contract; the 3.52.28 source candidate provides the contract but reports missing strict signing policy. Added read-only evidence-status and typed failures. Live installed-host and source-candidate commands independently reproduced those states. The command does not retrieve private keys, write events or attest signing. Full owner suite: 57/57, no skips. Live Wi-Fi coverage alert dry-run returned pending, requiring two consecutive hits; no alert or repair was dispatched. Cloud Operator Alerts 1.1.18 has a selected-node watch task but reports last run 2026-12-10T00:00; cloud Automations 1.4.14 is inactive in the inspected scope and its list command fails. No schedule was enabled. Storage exposes no verified chain-retention operation in its current CLI; preserve the ledger.

## W-COMPOSE / W-CONSUMERS health surface
Added versioned wifi.health.v1 projection and registered read-only health operation in the plugin manifest. Live Mac mini reports fresh link-observed, moderate signal, untested reachability, no presence inference or mutation authority. Composable CLI library reports valid callable wifi health. Cloud health fails closed with HEALTH_UNVERIFIED; Eddie CLI absent on inspected host. Consumer app adoption is not verified. Four new fixture tests; full suite 61/61 zero skips; Code Quality 2/2 after fixing fixture dependency on inherited TR executable path.

## Native provisioning and final owner Home increment
Target-local helper readiness and explicit provisioning are now available through the owner CLI. Live Mac mini helper-status and helper-build both verified arm64 source and binary hashes, without association. Full suite 62/62, no skips; Home click and isolated Chromium tests included. Canonical master is the only local and remote branch; one worktree. Full Code Quality request refused because an active machine-wide lock exists. Physical association and independent recovery are not verified.

## Fleet applicability and coverage correction
Live cloud kernel inventory has an empty ieee80211 class and visible Ethernet/virtual interfaces; no reason to install NetworkManager there. New Linux status fallback requires readable stable sysfs inventory and reports WIFI_NOT_APPLICABLE only when no registered wireless devices are observed. Current Mac mini fleet run sees both Macs connected, Chromebook offline, iPhone unsupported-platform, old Mac inventory-only unobserved, cloud still NMCLI_MISSING because its installed plugin predates this fix. No records removed.

## macOS profile removal verification
macOS preferred-network removal previously returned success on command completion alone; parser silently accepted malformed output and trimmed significant SSID spaces. Corrected exact interface-bound inventory, active/unknown association refusal and absence readback. 67/67 tests passed; live preferred listing on Mac mini confirms ten entries without exposing names. No actual deletion.

## Fleet freshness and published host dependency
Fleet previously accepted incomplete and stale receipts as current observations. Added strict interface, platform, radio, link and timestamp validation and completion-time freshness. Live fleet accepts both Macs; other records remain explicitly unresolved. Registry Core 3.52.28 published at 940dece9b9f97a8c74fbacfe0b6265f2e16f6160; installed Mac mini/cloud 3.52.27, MacBook 3.52.25. WiFi scaffold check shows README and macOS source drift even before this correction.

## Qualified 0.1.2 owner distribution and installed peer verification
Core 3.52.28 is installed on Mac mini, cloud and MacBook. Corrected generated npm lock metadata (orphan gcp-metadata@7.0.1) and normal preflight succeeded. Qualified commit 31134c893bc4321edf3b2c32d87c9e69473d2878; full gates 2/2 clean. Plugin Manager published and locked 0.1.2; Mesh catalog returns HTTP 500 from Mac mini. Both peers successfully installed the commit-pinned private Git source, independently verified matching 26-file digest 70db9159b7afaf34aff749b55a869b10b98dc8d2ac08203781e2fc44f050d701. Cloud command timed out but installed state verified. No hosted Store or successful peer transport claim.

## Home target-scope acceptance increment
Home currently only inspects the execution host and cannot select a Mesh node/interface despite R7. Add explicitly applied read-only scope and clear all prior evidence/confirmations on change.

## Diagnostic receipt integrity
Remote diagnose accepted successful but stale, future-dated, malformed or mismatched interface receipts. Require fresh passive typed evidence before presenting diagnosis as current.


## Remote health panel acceptance (2026-12-17)
Remote serves only host-required elements; existing management Home is not eligible and includes local mutation controls.


## WiFi release reconciliation — 2026-12-17
Reconciled source history through 85cc206: ca1ff70 native credentials/diagnostics/recovery/Home; f578ce5 Mesh JSON and roster access; 414dae1 portable inventory; b1c225f helper/recovery/consumer health; 32f37ae applicability; 2e46c7a exact profile removal; 0e7d30e freshness; 31134c8 dependency lock; 309e4fb scoped Home; 1d06332 passive receipt validation; 85cc206 Remote panel. Earlier commits and findings remain in the Action Log. Latest release 0.1.5 has 71/71 tests and clean 2/2 gate receipt 398b0e35-3eaf-4371-bd7e-af11acb9bcea. All reachable installed hashes match d63db75bc095916ef402ba4030a326b12d6f998c85756a818e02c28adf8ca92c. Native peer transport, production signing and hardware drills remain open.


## Zero-terminal local connection — 2026-12-17
Physical MacBook en0 power-cycle and independent Mesh reconnection verified; native stdin-only secure association succeeded at 23:18:27Z. Owner Home lacked secure connect and helper provisioning despite backend readiness. Core plugin-frame.ts supports host.run(subcommand,args,{stdin}) and PluginPanel.tsx deliberately strips secret output; route requires config:write and validates a declared stdin secret. Local execution host is not necessarily the user's browser device.


## Upgrade readiness — 2026-12-17
A live pinned upgrade removed the derived native helper from MacBook. Rebuilt successfully through Mesh without altering radio state. Cloud health incorrectly flattened verified device absence to unknown; fleet correctly reports not-applicable. Chromebook is offline and the cloud lacks a Wi-Fi radio.
