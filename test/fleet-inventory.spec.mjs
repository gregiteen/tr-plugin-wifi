import test from "node:test";
import assert from "node:assert/strict";
import { linuxWirelessInventory, getLinuxStatus } from "../capability/linux.mjs";
import { runFleet } from "../cli.mjs";

const root = "/fixture";
const inventory = (overrides = {}) => ({ root, io: { async readdir(p) {
  const rows = { "/fixture/net": ["lo", "eth0"], "/fixture/ieee80211": [], "/fixture/net/lo": ["type"], "/fixture/net/eth0": ["type"], ...overrides };
  if (!Object.hasOwn(rows,p) || rows[p] instanceof Error) throw new Error("unavailable");
  return [...rows[p]];
}}});
const missing = async () => { throw Object.assign(new Error("missing"), {code:"ENOENT"}); };
test("Linux inventory distinguishes registered wireless, absent and unreadable kernel evidence", async () => {
  assert.equal(await linuxWirelessInventory(inventory()),"not-observed");
  assert.equal(await linuxWirelessInventory(inventory({"/fixture/ieee80211":["phy0"]})),"present");
  assert.equal(await linuxWirelessInventory(inventory({"/fixture/net/eth0":["wireless"]})),"present");
  assert.equal(await linuxWirelessInventory(inventory({"/fixture/net/eth0":new Error()})),"unknown");
  assert.equal(await linuxWirelessInventory(inventory({"/fixture/net":[]})),"unknown");
  assert.equal(await linuxWirelessInventory(inventory({"/fixture/ieee80211":new Error()})),"unknown");
  await assert.rejects(getLinuxStatus({runner:missing,wirelessInventory:inventory()}), {code:"WIFI_NOT_APPLICABLE"});
  await assert.rejects(getLinuxStatus({runner:missing,wirelessInventory:inventory({"/fixture/ieee80211":["phy0"]})}), {code:"NMCLI_MISSING"});
  await assert.rejects(getLinuxStatus({runner:missing,interface:"wlan0",wirelessInventory:inventory()}), {code:"NMCLI_MISSING"});
});
test("fleet retains unobserved devices, skips non-live inventory rows, and separates verified non-applicable hosts",async()=>{
 const nodes=[
  {hostname:"mac",ip:"100.64.0.2",access_state:"configured",network_state:"online"},
  {hostname:"cloud",ip:"100.64.0.1",access_state:"configured",network_state:"online"},
  {hostname:"laptop",ip:"100.64.0.4",access_state:"not-configured",network_state:"offline"},
  {hostname:"phone",ip:"100.64.0.7",os:"iOS",access_state:"not-configured",network_state:"online"},
  {hostname:"old",vault_only:true,access_state:"configured",network_state:"unobserved"},
  {hostname:"denied",login:"stale-login",access_state:"not-configured",network_state:"online"}
 ];
 const calls=[];
 const runner=async(cmd,args)=>{
  if(args[1]==="nodes")return {stdout:JSON.stringify({nodes})};
  calls.push(args[2]);
  return {stdout:JSON.stringify(args[2]==="cloud" ? {ok:false,error:{code:"WIFI_NOT_APPLICABLE"}} : {ok:true,platform:"darwin",power:"on",interface:"en1",connected:true,observedAt:new Date().toISOString()})};
 };
 const report=await runFleet({}, {runner,networkInterfaces:()=>({})});
 assert.deepEqual(calls,["mac","cloud"]);
 assert.deepEqual(report.nodes.map(n=>n.state),["ok","not-applicable","offline","unsupported-platform","unobserved","unconfigured"]);
 assert.equal(report.total,6);
 assert.equal(report.eligibleCount,5);
 assert.equal(report.notApplicableCount,1);
 assert.equal(report.failedCount,4);
 assert.equal(report.okCount,1);
 assert.equal(report.coverage,"degraded");
 nodes.splice(2);
 assert.equal((await runFleet({}, {runner,networkInterfaces:()=>({})})).coverage,"complete");
 nodes.shift();
 assert.equal((await runFleet({}, {runner,networkInterfaces:()=>({})})).coverage,"not-applicable");
});

test("fleet never counts expired, future-dated or malformed observations as current", async () => {
  const names = ["fresh", "expired", "future", "missing", "invalid-link"];
  const runner = async (cmd,args) => {
    if (args[1] === "nodes") return { stdout: JSON.stringify(names.map(name => ({name,login:"fixture"}))) };
    const status = {ok:true,platform:"darwin",power:"on",interface:"en1",connected:true,observedAt:new Date().toISOString()};
    if (args[2] === "expired") status.observedAt = new Date(Date.now()-61000).toISOString();
    if (args[2] === "future") status.observedAt = new Date(Date.now()+60000).toISOString();
    if (args[2] === "missing") delete status.observedAt;
    if (args[2] === "invalid-link") status.connected = "true";
    return {stdout:JSON.stringify(status)};
  };
  const report = await runFleet({}, {runner,networkInterfaces:()=>({})});
  assert.equal(report.okCount,1);
  assert.equal(report.failedCount,4);
  assert.deepEqual(report.nodes.map(n=>n.state),["ok","stale","status-error","status-error","status-error"]);
  for (const row of report.nodes.slice(1)) assert.equal(row.status,undefined);
});
