import {test,before,after} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,unlinkSync,rmdirSync,existsSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {execFileSync} from "node:child_process";
import {createServer,Socket} from "node:net";
import {TLSSocket,createSecureContext} from "node:tls";
import {once} from "node:events";
const check=require("../../development/railwayTlsCheck.cjs");
function greeting(ssl=true){const payload=Buffer.concat([Buffer.from([10]),Buffer.from("8.4.0\0"),Buffer.alloc(4),Buffer.alloc(8,1),Buffer.alloc(1),Buffer.from([0,ssl?0x0a:0x02]),Buffer.from([45,2,0,0,0]),Buffer.alloc(10),Buffer.alloc(13,1),Buffer.from("mysql_native_password\0")]);const h=Buffer.alloc(4);h.writeUIntLE(payload.length,0,3);return Buffer.concat([h,payload]);}
test("private URL parsing stores neither password nor connection URL and rejects other/local targets",()=>{
  const p=check.parseConnection("mysql://root:synthetic%20password@proxy.fixture.invalid:12345/railway");assert.deepEqual(p,{host:"proxy.fixture.invalid",port:12345,database:"railway",username:"root"});
  for(const value of ["mysql://root:p@127.0.0.1:3319/railway","mysql://root:p@[::ffff:127.0.0.1]:3319/railway","mysql://root:p@local.railway.internal:3306/railway","mysql://root:p@proxy.fixture.invalid:12345/knoxite","mysql://root:p@proxy.fixture.invalid:12345/railway?sslaccept=accept_invalid_certs"])assert.throws(()=>check.parseConnection(value));
});
test("owner UUID and MySQL SSLRequest are checked without constructing an authentication response",()=>{
  assert.equal(check.serverUuid("[auto]\nserver-uuid=11111111-2222-3333-4444-555555555555\n"),"11111111-2222-3333-4444-555555555555");
  assert.throws(()=>check.serverUuid("no identity"));assert.throws(()=>check.sslRequest(greeting(false)));
  const request=check.sslRequest(greeting());assert.equal(request.length,36);assert.equal(request.readUIntLE(0,3),32);assert.equal(request[3],1);assert.ok(request.readUInt32LE(4)&0x800);
});
test("Prisma diagnostic URL always uses strict TLS and correctly encodes an unstored password",()=>{
  const url=new URL(check.prismaUrl({host:"proxy.fixture.invalid",port:12345,username:"root",caFile:"C:/private/ca.pem"}," space:@/# "));
  assert.equal(decodeURIComponent(url.password)," space:@/# ");assert.equal(url.searchParams.get("sslaccept"),"strict");assert.equal(url.searchParams.get("connection_limit"),"1");assert.equal(url.pathname,"/railway");
  assert.equal(check.classify({code:"ERR_TLS_CERT_ALTNAME_INVALID",message:"PRIVATE_SENTINEL"}),"CERTIFICATE_HOSTNAME_MISMATCH");assert.equal(check.classify({message:"PRIVATE_SENTINEL"}),"CHECK_FAILED_NO_PRIVATE_DETAILS_LOGGED");
});
let directory:string;
before(()=>{
  directory=mkdtempSync(join(tmpdir(),"knoxite-ssl-fixture-"));
  const openssl=existsSync("C:/Program Files/Git/usr/bin/openssl.exe")?"C:/Program Files/Git/usr/bin/openssl.exe":"openssl";
  for(const [name,host] of [["good","localhost"],["wrong","wrong.fixture.invalid"]])execFileSync(openssl,["req","-x509","-newkey","rsa:2048","-nodes","-days","2","-subj","/CN="+host,"-addext","subjectAltName=DNS:"+host,"-addext","basicConstraints=critical,CA:TRUE","-keyout",join(directory,name+".key"),"-out",join(directory,name+".pem")],{stdio:"pipe",windowsHide:true});
});
after(()=>{if(directory){for(const name of ["good.key","good.pem","wrong.key","wrong.pem"])if(existsSync(join(directory,name)))unlinkSync(join(directory,name));rmdirSync(directory);}});
async function fixture(name:string){
  const sockets=new Set<Socket>();
  const context=createSecureContext({key:readFileSync(join(directory,name+".key")),cert:readFileSync(join(directory,name+".pem"))});
  const server=createServer(socket=>{
    sockets.add(socket);socket.on("error",()=>{});socket.on("close",()=>sockets.delete(socket));socket.write(greeting());
    let received=Buffer.alloc(0);const receive=(data:Buffer)=>{received=Buffer.concat([received,data]);if(received.length>=36){socket.pause();socket.removeListener("data",receive);assert.equal(received.readUIntLE(0,3),32);if(received.length>36)socket.unshift(received.subarray(36));const secured=new TLSSocket(socket,{isServer:true,secureContext:context});secured.on("error",()=>{});secured.resume();}};socket.on("data",receive);
  });server.listen(0,"127.0.0.1");await once(server,"listening");
  // DNS is not overridden. localhost is used only by this in-process synthetic
  // fixture; the actual operator profile rejects loopback and internal targets.
  return {p:{host:"localhost",port:(server.address() as any).port},leaf:readFileSync(join(directory,name+".pem")),async close(){for(const s of sockets)s.destroy();await new Promise<void>(r=>server.close(()=>r()));}};
}
test("synthetic MySQL pre-auth TLS verifies chain/hostname without sending credentials",async()=>{
  const f=await fixture("good");try{assert.deepEqual(await check.preauth(f.p,f.leaf,f.leaf),{tlsAuthorized:true,hostnameVerified:true,ownerLeafMatches:true,tlsVersion:"TLSv1.3",databaseCredentialsSent:false});}finally{await f.close();}
});
test("synthetic MySQL TLS rejects a trusted certificate for the wrong hostname",async()=>{
  const f=await fixture("wrong");try{await assert.rejects(()=>check.preauth(f.p,f.leaf,f.leaf),(e:any)=>check.classify(e)==="CERTIFICATE_HOSTNAME_MISMATCH");}finally{await f.close();}
});
test("synthetic MySQL TLS rejects an untrusted certificate chain",async()=>{
  const f=await fixture("good");try{await assert.rejects(()=>check.preauth(f.p,readFileSync(join(directory,"wrong.pem")),f.leaf),(e:any)=>check.classify(e)==="CERTIFICATE_TRUST_CHAIN_FAILED");}finally{await f.close();}
});
test("authenticated diagnostics use SELECT/SHOW only and refuse a different authenticated server",async()=>{
  const calls:string[]=[];const expected={serverUuid:"11111111-2222-3333-4444-555555555555"};let identity={schemaName:"railway",serverId:expected.serverUuid,version:"8.4.0"};
  const db={$queryRaw:async(sql:TemplateStringsArray)=>{calls.push(sql.join(""));return [identity];},$queryRawUnsafe:async(sql:string)=>{calls.push(sql);return sql.includes("GLOBAL")?[{Variable_name:"require_secure_transport",Value:"OFF"}]:[{Variable_name:"Ssl_cipher",Value:"SYNTHETIC"},{Variable_name:"Ssl_version",Value:"TLSv1.3"}];},$executeRaw:()=>{throw new Error("No writes permitted");}};
  const result=await check.inspectAuthenticated(db,expected);assert.equal(result.serverIdentityMatches,true);assert.equal(result.serverRequiresSecureTransport,false);assert.equal(calls.length,3);assert(calls.every(s=>/^(SELECT|SHOW) /.test(s)));
  identity={...identity,serverId:"different"};await assert.rejects(()=>check.inspectAuthenticated(db,expected),(e:any)=>e.safeCode==="AUTHENTICATED_DATABASE_IDENTITY_MISMATCH");
});
