import {test} from "node:test";
import assert from "node:assert/strict";
import {FRONTEND,BACKEND,validateConfig,validateOwner,requireEmptyAccounts,adminData,insertFirstAdmin,verifyApi} from "../scripts/staging-admin";

const owner={format:1,scope:"knoxite-staging-readonly",database:"railway",serverUuid:"11111111-2222-3333-4444-555555555555",host:"proxy.fixture.invalid",port:45001,caSha256:"a".repeat(64),leafSha256:"b".repeat(64)};
const config={format:1,frontend:FRONTEND,backend:BACKEND,ownerProfilePath:__filename,credentialsPath:__filename,expectedCurrentUser:"knoxite_staging_app@%",ownerReference:"SYNTHETIC OWNER REVIEW ONLY 2026-11-18"};
const data=()=>adminData("admin@fixture.invalid","Synthetic administrator","$2b$12$"+"x".repeat(53),new Date("2026-11-18T00:00:00Z"));
test("bootstrap binds to exact authorized staging web targets and owner-reviewed private paths",()=>{
  assert.doesNotThrow(()=>validateConfig(config));
  for(const change of [{frontend:"https://skill-swap-neon-beta.vercel.app"},{backend:"https://skillswap-50cf.onrender.com"},{expectedCurrentUser:"root@%"},{credentialsPath:"relative.json"},{ownerReference:""}])assert.throws(()=>validateConfig({...config,...change}));
});
test("owner identity rejects protected/local schemas, private endpoints, malformed UUIDs and protected ports",()=>{
  assert.doesNotThrow(()=>validateOwner(owner));
  for(const change of [{database:"knoxite"},{database:"knoxite_google_local_dev"},{host:"localhost"},{host:"127.0.0.1"},{host:"mysql.railway.internal"},{port:3319},{port:3311},{port:3306},{scope:"oauth-local"},{serverUuid:"invalid"},{caSha256:"bad"}])assert.throws(()=>validateOwner({...owner,...change}));
});
test("initial bootstrap refuses existing users, Google identities and sessions without modifying them",async()=>{
  const fixture=(counts:number[])=>({user:{count:async()=>counts[0]},externalIdentity:{count:async()=>counts[1]},authSession:{count:async()=>counts[2]}});
  await requireEmptyAccounts(fixture([0,0,0]));
  for(const counts of [[1,0,0],[0,1,0],[0,0,1],[2,3,4]])await assert.rejects(()=>requireEmptyAccounts(fixture(counts)),/POPULATED_TARGET/);
});
test("administrator uses existing role/hash architecture without fabricated student consent or Google identities",()=>{
  const value=data();assert.equal(value.role,"ADMIN");assert.equal(value.emailVerifiedAt.toISOString(),"2026-11-18T00:00:00.000Z");
  assert.deepEqual(Object.keys(value).sort(),["id","email","name","passwordHash","role","emailVerifiedAt"].sort());
  for(const args of [["invalid","Name","$2b$12$"],["Admin@fixture.invalid","Name","$2b$12$"],["admin@fixture.invalid","X","$2b$12$"],["admin@fixture.invalid","Name","plaintext"]])assert.throws(()=>adminData(args[0],args[1],args[2],new Date()));
});
test("creation rechecks identity/empty accounts inside serializable transaction and only inserts the new ADMIN",async()=>{
  const events:string[]=[],value=data();let writes=0;
  const tx={user:{count:async()=>0,create:async({data}:any)=>{events.push("insert");writes++;assert.equal(data,value);return {id:value.id,role:"ADMIN"};}},externalIdentity:{count:async()=>0},authSession:{count:async()=>0}};
  const db={$transaction:async(fn:any,options:any)=>{assert.equal(options.isolationLevel,"Serializable");return fn(tx);}};
  await insertFirstAdmin(db,value,async()=>{events.push("identity");});assert.deepEqual(events,["identity","insert"]);assert.equal(writes,1);
  await assert.rejects(()=>insertFirstAdmin(db,value,async()=>{throw Error("wrong server");}));assert.equal(writes,1);
  tx.user.count=async()=>1;await assert.rejects(()=>insertFirstAdmin(db,value,async()=>{}));assert.equal(writes,1);
});
function apiFixture(change:Record<string,any>={}){
  const routes:string[]=[];
  const request=async(url:any,options:any)=>{
    assert.ok(String(url).startsWith(BACKEND+"/api/"));assert.equal(options.redirect,"error");
    const route=String(url).slice((BACKEND+"/api").length);routes.push(route);
    let status=200,body:any={};
    if(route==="/auth/login")body={token:"SYNTHETIC_TOKEN",user:{id:"fixture-user",role:change.role||"ADMIN"}};
    if(route==="/auth/session-status")body={enabled:change.enabled??true,serverNow:"2026-11-18T00:00:00Z",idleExpiresAt:change.idle||"2026-11-18T00:15:00Z",absoluteExpiresAt:change.absolute||"2026-11-18T04:00:00Z"};
    if(route==="/admin/assessments"&&routes.includes("/auth/logout"))status=change.revokedStatus??401;
    if(route==="/admin/assessments"&&change.adminStatus&&!routes.includes("/auth/logout"))status=change.adminStatus;
    return new Response(JSON.stringify(body),{status});
  };
  return {routes,request:request as typeof fetch};
}
test("normal authentication verifies exact ADMIN, private assessment access, approved session limits and revoked token",async()=>{
  const f=apiFixture();await verifyApi("fixture-user","admin@fixture.invalid","SYNTHETIC_PASSWORD",f.request);
  assert.deepEqual(f.routes,["/auth/login","/admin/assessments","/auth/session-status","/auth/logout","/admin/assessments"]);
  assert.ok(!f.routes.some(r=>/initialize|publish|academic|register/.test(r)));
});
test("verification rejects student privilege, wrong API user and denied administrator access",async()=>{
  for(const change of [{role:"USER"},{adminStatus:403}]){const f=apiFixture(change);await assert.rejects(()=>verifyApi("fixture-user","admin@fixture.invalid","SYNTHETIC_PASSWORD",f.request));assert.ok(f.routes.includes("/auth/logout"));}
  const f=apiFixture();await assert.rejects(()=>verifyApi("other-user","admin@fixture.invalid","SYNTHETIC_PASSWORD",f.request));
});
test("verification rejects seven-day/disabled session policy and ineffective logout",async()=>{
  for(const change of [{enabled:false},{idle:"2026-11-18T00:30:00Z"},{absolute:"2026-11-25T00:00:00Z"},{revokedStatus:200}]){
    const f=apiFixture(change);await assert.rejects(()=>verifyApi("fixture-user","admin@fixture.invalid","SYNTHETIC_PASSWORD",f.request));
  }
});
