---
name: wifi
description: Inspect and manage OS-level Wi-Fi interfaces, scans, saved profiles, and connections locally and across mesh nodes through Total Recall.
---

# Wi-Fi Plugin

Use `total-recall wifi` for all local and mesh-fleet Wi-Fi operations instead of invoking raw `networksetup` or `nmcli`.

## Operations

- `total-recall wifi status --json` — Read radio power, link state, SSID (or honest macOS redaction state), security mode, channel, IPv4, and gateway.
- `total-recall wifi scan --json` — Scan nearby wireless networks.
- `total-recall wifi preferred --json` — List saved preferred profiles.
- `total-recall wifi fleet --json` — Inspect Wi-Fi state across known mesh nodes via `total-recall mesh`.
- `total-recall wifi power --state on|off --json` — Toggle the Wi-Fi radio (`write`).
- `total-recall wifi connect --ssid "<name>" --secret-key <AUTH_KEY> --json` — Join a network using a passphrase stored in `total-recall auth secret` or piped via stdin (`write`).
- `total-recall wifi forget --ssid "<name>" --json` — Remove a saved profile (`destructive`).

## Safety rules

1. Never pass Wi-Fi passphrases in command-line arguments or environment variables. Store them with `total-recall auth secret set <KEY>` and reference `--secret-key <KEY>`, or pipe over stdin.
2. Confirm with the operator before running `power --state off`, `connect`, or `forget` on a remote mesh node so SSH connectivity is not severed unexpectedly.
3. On macOS without terminal Location Services permission, `ssidRedacted: true` is expected while `connected`, `ipv4`, `router`, and `security` remain live. Never treat a redacted SSID as a disconnected interface.
