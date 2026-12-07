# tr-plugin-wifi

Total Recall plugin for inspecting and managing OS-level Wi-Fi interfaces, scans, saved profiles, and connections on macOS and Linux hosts, locally and across reachable mesh nodes.

## CLI Usage

```bash
total-recall wifi status --json
total-recall wifi scan --json
total-recall wifi preferred --json
total-recall wifi fleet --json
total-recall wifi power --state on --json
total-recall wifi connect --ssid "OfficeNet" --secret-key WIFI_PSK_OFFICE --json
total-recall wifi forget --ssid "OldGuest" --json
```

## Standalone Capability Usage

`capability/index.mjs` runs with Total Recall absent:

```js
import { getStatus, scanNetworks, listPreferred } from "./capability/index.mjs";

const status = await getStatus();
console.log(status);
```

## Reused Owners

- **Credentials:** `total-recall auth secret` (`tr-plugin-auth`)
- **Fleet transport:** `total-recall mesh nodes`, `total-recall mesh exec` (`tr-plugin-mesh`)
