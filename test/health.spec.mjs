import test from "node:test";
import assert from "node:assert/strict";
import { projectHealth, sanitizeHealth } from "../capability/health.mjs";
import { runCli } from "../cli.mjs";
const now = Date.now();
const status = { ok:true, platform:"darwin", observedAt:new Date(now).toISOString(), power:"on", connected:true,
  ipv4:"private-ip", router:"private-gateway", interface:"private-device", ssid:"private-network",
  bssid:"private-bssid", rssiDbm:-72, host:"private-host", password:"private-secret" };
test("consumer health is an allowlist, not a reachability or presence claim", () => {
  const result = projectHealth(status, now);
  assert.equal(result.state,"link-observed");
  assert.equal(result.signal,"moderate");
  assert.equal(result.freshness,"fresh");
  assert.equal(result.presenceInferred,false);
  assert.equal(result.reachabilityVerified,false);
  assert.equal(result.mutationAuthorized,false);
  assert.doesNotMatch(JSON.stringify(result), /private/);
  assert.equal(result.layers.internet,"untested");
});
test("stale, future and unknown status cannot establish current health", () => {
  for (const offset of [-61000, 6000]) {
    const report = projectHealth({...status, observedAt:new Date(now+offset).toISOString()},now);
    assert.equal(report.state,"unknown");
  }
  assert.equal(projectHealth({...status, connected:null},now).state,"unknown");
  assert.equal(projectHealth({...status, power:"off",connected:false},now).state,"blocked");
  assert.equal(projectHealth({...status, rssiDbm:null,signalPercent:80},now).signal,"strong");
});
test("remote health response is reprojected and rejects invented reachability", () => {
  const report = projectHealth(status, now);
  const remote = sanitizeHealth({...report,node:"private-host",state:"healthy",presenceInferred:true,ssid:"private-network"},now);
  assert.equal(remote.presenceInferred,false);
  assert.equal(remote.state,"link-observed");
  assert.doesNotMatch(JSON.stringify(remote), /private/);
  assert.throws(()=>sanitizeHealth({...report,layers:{...report.layers,internet:"ok"}},now), {code:"HEALTH_UNVERIFIED"});
});
test("health CLI routes remote read via Mesh, strips identity and refuses mutation flags", async () => {
  let out="", err="", calls=0;
  const options={trBin:"total-recall",stdout:{write:s=>out+=s},stderr:{write:s=>err+=s},runner:async (cmd,args)=>{
    calls++;
    assert.equal(cmd,"total-recall");
    assert.deepEqual(args,["mesh","exec","fixture","--timeout","20","'total-recall' 'wifi' 'health' '--json'","--json"]);
    return {stdout:JSON.stringify({success:true,exitCode:0,stdout:JSON.stringify({...projectHealth(status,now),ssid:"private-network"})})};
  }};
  assert.equal(await runCli(["health","--node","fixture","--json"],options),0);
  assert.equal(calls,1);
  assert.equal(JSON.parse(out).schema,"wifi.health.v1");
  assert.doesNotMatch(out,/private|fixture/);
  assert.equal(await runCli(["health","--secret-key","WIFI_TEST","--json"],options),1);
  assert.equal(JSON.parse(err).error.code,"HEALTH_SCOPE");
  assert.equal(calls,1);
});

test("health preserves only verified non-wireless applicability without identity", async () => {
  let err = "";
  const opts = {trBin:"total-recall",stdout:{write:()=>assert.fail("unexpected success")},stderr:{write:s=>err+=s},
    runner:async()=>({stdout:JSON.stringify({ok:false,error:{code:"WIFI_NOT_APPLICABLE",message:"private-node"}})})};
  assert.equal(await runCli(["health","--node","fixture","--json"],opts),1);
  assert.equal(JSON.parse(err).error.code,"WIFI_NOT_APPLICABLE");
  assert.doesNotMatch(err,/private-node|fixture/);
});
