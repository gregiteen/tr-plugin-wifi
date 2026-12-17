import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildMacHelper } from "../capability/mac-helper.mjs";

export async function nativeHelperFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wifi-helper-fixture-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "wifi-associate.swift"), "// fixture source");
  const runner = async (cmd, args) => {
    if (cmd !== "/usr/bin/swiftc") throw new Error("unexpected fixture command");
    if (args[0] === "--version") return { stdout: "Fixture compiler" };
    const bytes = Buffer.alloc(64);
    bytes.writeUInt32LE(0xfeedfacf, 0);
    bytes.writeUInt32LE(0x0100000c, 4);
    bytes.writeUInt32LE(2, 12);
    fs.writeFileSync(args[2], bytes);
    return { stdout: "" };
  };
  await buildMacHelper({ root, platform: "darwin", arch: "arm64", runner });
  return { root, arch: "arm64" };
}
