// Operator-only diagnostics. No dotenv, application startup, migrations or DB writes.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),net=require("node:net"),tls=require("node:tls");
const {createInterface}=require("node:readline"),{Writable}=require("node:stream"),{execFileSync}=require("node:child_process");
const directory=()=>path.join(process.env.LOCALAPPDATA||path.join(require("node:os").homedir(),".local/share"),"Knoxite/railway-staging-readonly");
const filename=()=>path.join(directory(),"profile.private.json");
function fail(code){throw Object.assign(new Error(code),{safeCode:code});}
const check=(ok,code)=>{if(!ok)fail(code);};
const sha=buffer=>crypto.createHash("sha256").update(buffer).digest("hex");
function privateAccess(file){if(process.platform==="win32")execFileSync("icacls",[file,"/inheritance:r","/grant:r",process.env.USERDOMAIN+"\\"+process.env.USERNAME+":F"],{stdio:"pipe",windowsHide:true});else fs.chmodSync(file,0o600);}
function parseConnection(value){
  const u=new URL(value);
  check(u.protocol==="mysql:"&&decodeURIComponent(u.pathname)==="/railway"&&u.username&&u.password&&!u.search&&!u.hash,"INVALID_PRIVATE_CONNECTION");
  check(!net.isIP(u.hostname)&&/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(u.hostname)&&u.hostname.includes(".")&&!u.hostname.endsWith(".internal")&&!u.hostname.endsWith(".localhost")&&u.hostname!=="localhost","NON_PUBLIC_PROXY_HOST");
  const port=Number(u.port||3306);check(Number.isInteger(port)&&port>0&&port<=65535,"INVALID_PROXY_PORT");
  return {host:u.hostname.toLowerCase(),port,database:"railway",username:decodeURIComponent(u.username)}; // Discard password/URL.
}
function serverUuid(text){const found=[...text.matchAll(/^server-uuid\s*=\s*([a-f0-9-]{36})\s*$/gmi)];check(found.length===1&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(found[0][1]),"INVALID_OWNER_SERVER_UUID");return found[0][1].toLowerCase();}
function certificate(pem){check(!/PRIVATE KEY/.test(pem),"PRIVATE_KEY_REFUSED");try{return new crypto.X509Certificate(pem);}catch{fail("INVALID_CERTIFICATE_FILE");}}
function offline(profile,ca,leaf){
  const now=Date.now(),trusted=certificate(ca),server=certificate(leaf);
  check(sha(ca)===profile.caSha256&&sha(leaf)===profile.leafSha256,"LOCAL_CERTIFICATE_CHANGED");
  check(trusted.ca,"CA_CERTIFICATE_REQUIRED");
  return {ownerCertificateHostnameMatches:!!server.checkHost(profile.host),ownerCertificateWithinDates:now>=Date.parse(server.validFrom)&&now<=Date.parse(server.validTo),caWithinDates:now>=Date.parse(trusted.validFrom)&&now<=Date.parse(trusted.validTo)};
}
function load(){
  check(fs.existsSync(filename()),"PRIVATE_PROFILE_NOT_CREATED_RUN_SETUP");
  const p=JSON.parse(fs.readFileSync(filename(),"utf8"));
  check(p.format===1&&p.scope==="knoxite-staging-readonly"&&p.database==="railway"&&!Object.hasOwn(p,"password")&&!Object.hasOwn(p,"url"),"INVALID_PRIVATE_PROFILE");
  const parsed=parseConnection(`mysql://${encodeURIComponent(p.username)}:unused@${p.host}:${p.port}/railway`);
  check(parsed.host===p.host&&parsed.port===p.port&&/^[a-f0-9-]{36}$/.test(p.serverUuid),"INVALID_PRIVATE_PROFILE");
  check(p.caFile===path.join(directory(),"ca.pem")&&p.leafFile===path.join(directory(),"server-cert.pem"),"INVALID_PRIVATE_CERTIFICATE_PATH");
  const ca=fs.readFileSync(p.caFile),leaf=fs.readFileSync(p.leafFile);return {p,ca,leaf,summary:offline(p,ca,leaf)};
}
function prompt(label,hidden=false){
  check(process.stdin.isTTY&&process.stdout.isTTY,"INTERACTIVE_TERMINAL_REQUIRED");
  return new Promise((resolve,reject)=>{
    let muted=false;const output=new Writable({write(chunk,encoding,done){if(!muted)process.stdout.write(chunk);done();}});
    const rl=createInterface({input:process.stdin,output,terminal:true});
    rl.question(label,value=>{muted=false;rl.close();if(hidden)process.stdout.write("\n");resolve(hidden?value:value.trim());});muted=hidden;
    rl.once("SIGINT",()=>{muted=false;rl.close();reject(Object.assign(new Error("Cancelled"),{safeCode:"CANCELLED"}));});
  });
}
// Opt-in Windows clipboard input avoids terminal paste issues while keeping URL out of argv/logs.
// Copy the URL AFTER starting setup-clipboard, when prompted. Never print or persist it.
function readPrivateClipboard(){
  check(process.platform==="win32","WINDOWS_CLIPBOARD_ONLY");
  const value=execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","[Console]::Out.Write((Get-Clipboard -Raw))"],
    {encoding:"utf8",stdio:["ignore","pipe","pipe"],windowsHide:true,timeout:10000,maxBuffer:8192});
  return value.trim();
}
function clearPrivateClipboard(){
  try{
    execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command","Set-Clipboard -Value ' '"],
      {stdio:"ignore",windowsHide:true,timeout:10000});
  }catch{
    console.error("WARNING_CLIPBOARD_CLEAR_FAILED_CLEAR_IT_MANUALLY");
  }
}
async function setup(fromClipboard=false){
  check(!fs.existsSync(filename()),"PROFILE_ALREADY_EXISTS_NO_OVERWRITE");
  console.log("Use only owner-authenticated read-only downloads from knoxite-staging. Never select ca-key.pem/server-key.pem. No connection occurs during setup.");
  let urlInput;
  if(fromClipboard){
    await prompt("Now copy MYSQL_PUBLIC_URL from Railway, then return here and press Enter (do not paste): ");
    try{urlInput=readPrivateClipboard();}finally{clearPrivateClipboard();}
  }else{
    urlInput=await prompt("Paste MYSQL_PUBLIC_URL here privately (hidden; password will NOT be saved): ",true);
  }
  check(urlInput.trim().startsWith("mysql://"),"INVALID_PRIVATE_URL_INPUT");
  const connection=parseConnection(urlInput.trim());
  urlInput="";
  const inputPath=value=>{const v=value.startsWith('"')&&value.endsWith('"')?value.slice(1,-1):value;check(path.isAbsolute(v),"ABSOLUTE_OWNER_FILE_PATH_REQUIRED");return v;};
  const caSource=inputPath(await prompt("Trusted downloaded ca.pem local path: ")),leafSource=inputPath(await prompt("Trusted downloaded server-cert.pem local path: ")),identitySource=inputPath(await prompt("Trusted downloaded auto.cnf local path: "));
  const confirmed=await prompt("Were these files downloaded from the verified staging service through authenticated Railway access (yes/no)? ");check(confirmed==="yes","TRUSTED_OWNER_DOWNLOAD_REQUIRED");
  const ca=fs.readFileSync(caSource),leaf=fs.readFileSync(leafSource),identity=fs.readFileSync(identitySource,"utf8");
  check(ca.length<100000&&leaf.length<100000&&identity.length<4096,"UNEXPECTED_OWNER_FILE_SIZE");certificate(ca);certificate(leaf);
  const p={format:1,scope:"knoxite-staging-readonly",...connection,serverUuid:serverUuid(identity),caFile:path.join(directory(),"ca.pem"),leafFile:path.join(directory(),"server-cert.pem"),caSha256:sha(ca),leafSha256:sha(leaf),source:"OWNER_ASSERTED_AUTHENTICATED_RAILWAY_DOWNLOAD",createdAt:new Date().toISOString()};
  const summary=offline(p,ca,leaf);
  fs.mkdirSync(directory(),{recursive:true,mode:0o700});
  for(const [file,value] of [[p.caFile,ca],[p.leafFile,leaf],[filename(),JSON.stringify(p,null,2)+"\n"]]){fs.writeFileSync(file,value,{flag:"wx",mode:0o600});privateAccess(file);}
  console.log(JSON.stringify({profileCreated:true,passwordStored:false,...summary}));console.log("Private profile path: "+filename());
}
function sslRequest(packet){
  check(packet.length>=5&&packet[3]===0&&packet[4]===10,"NOT_A_MYSQL_10_GREETING");
  const length=packet.readUIntLE(0,3);check(length===packet.length-4,"INCOMPLETE_MYSQL_GREETING");
  const payload=packet.subarray(4),end=payload.indexOf(0,1),offset=end+1+4+8+1;
  check(end>1&&offset+7<=payload.length,"MALFORMED_MYSQL_GREETING");
  const caps=payload.readUInt16LE(offset);check((caps&0x0800)!==0,"MYSQL_TLS_NOT_ADVERTISED");check((caps&0x0200)!==0,"MYSQL_PROTOCOL_UNSUPPORTED");
  const request=Buffer.alloc(36);request.writeUIntLE(32,0,3);request[3]=1;request.writeUInt32LE(0x00000a00,4);request.writeUInt32LE(16777216,8);request[12]=45;return request;
}
function classify(error){
  if(error?.safeCode)return error.safeCode;
  const code=String(error?.code||"");
  if(code==="ERR_TLS_CERT_ALTNAME_INVALID")return "CERTIFICATE_HOSTNAME_MISMATCH";
  if(["SELF_SIGNED_CERT_IN_CHAIN","DEPTH_ZERO_SELF_SIGNED_CERT","UNABLE_TO_VERIFY_LEAF_SIGNATURE","UNABLE_TO_GET_ISSUER_CERT_LOCALLY"].includes(code))return "CERTIFICATE_TRUST_CHAIN_FAILED";
  if(code==="CERT_HAS_EXPIRED")return "CERTIFICATE_EXPIRED";
  if(code==="CERT_NOT_YET_VALID")return "CERTIFICATE_NOT_YET_VALID";
  if(code==="ENOTFOUND")return "PROXY_DNS_FAILED";
  if(["ECONNREFUSED","ECONNRESET","ETIMEDOUT"].includes(code))return "PROXY_CONNECTION_FAILED";
  if(code==="P1000")return "PRISMA_CREDENTIALS_REJECTED";
  if(code==="P1011")return "PRISMA_TLS_FAILED";
  if(code==="P1001")return "PRISMA_PROXY_UNREACHABLE";
  return "CHECK_FAILED_NO_PRIVATE_DETAILS_LOGGED";
}
async function preauth(p,ca,leaf){
  const raw=net.connect({host:p.host,port:p.port});let secure;
  raw.on("error",()=>{});raw.setTimeout(10000,()=>raw.destroy(Object.assign(new Error("Timeout"),{code:"ETIMEDOUT"})));
  try{
    const packet=await new Promise((resolve,reject)=>{
      let bytes=Buffer.alloc(0);
      const finish=()=>{raw.removeListener("data",read);raw.removeListener("error",reject);raw.removeListener("end",ended);};
      const ended=()=>{finish();reject(Object.assign(new Error("Ended"),{safeCode:"MYSQL_GREETING_ENDED"}));};
      const read=chunk=>{bytes=Buffer.concat([bytes,chunk]);if(bytes.length>=4){const n=bytes.readUIntLE(0,3);if(n>100000){finish();reject(Object.assign(new Error("Invalid"),{safeCode:"INVALID_MYSQL_GREETING_SIZE"}));}else if(bytes.length>=n+4){finish();resolve(bytes.subarray(0,n+4));}}};
      raw.on("data",read);raw.once("error",reject);raw.once("end",ended);
    });
    raw.write(sslRequest(packet));
    secure=tls.connect({socket:raw,servername:p.host,ca,rejectUnauthorized:true,minVersion:"TLSv1.2",checkServerIdentity:(_name,cert)=>tls.checkServerIdentity(p.host,cert)});
    await new Promise((resolve,reject)=>{secure.once("secureConnect",resolve);secure.once("error",reject);secure.setTimeout(10000,()=>secure.destroy(Object.assign(new Error("Timeout"),{code:"ETIMEDOUT"})));});
    check(secure.authorized,"TLS_NOT_AUTHORIZED");check(["TLSv1.2","TLSv1.3"].includes(secure.getProtocol()),"TLS_VERSION_REFUSED");
    check(sha(secure.getPeerCertificate().raw)===sha(certificate(leaf).raw),"LIVE_CERTIFICATE_DIFFERS_FROM_OWNER_COPY");
    return {tlsAuthorized:true,hostnameVerified:true,ownerLeafMatches:true,tlsVersion:secure.getProtocol(),databaseCredentialsSent:false};
  }finally{secure?.destroy();raw.destroy();}
}
function prismaUrl(p,password){
  const u=new URL(`mysql://${p.host}:${p.port}/railway`);u.username=p.username;u.password=password;
  for(const [key,value] of Object.entries({sslcert:p.caFile,sslaccept:"strict",connection_limit:"1",connect_timeout:"10",socket_timeout:"10"}))u.searchParams.set(key,value);
  return u.toString();
}
async function inspectAuthenticated(db,p){
  const [row]=await db.$queryRaw`SELECT DATABASE() AS schemaName, @@server_uuid AS serverId, VERSION() AS version`;
  check(row.schemaName==="railway"&&String(row.serverId).toLowerCase()===p.serverUuid,"AUTHENTICATED_DATABASE_IDENTITY_MISMATCH");check(/^8\.4\./.test(row.version),"MYSQL_VERSION_MISMATCH");
  const status=await db.$queryRawUnsafe("SHOW SESSION STATUS WHERE Variable_name IN ('Ssl_cipher','Ssl_version')");
  check(status.some(s=>s.Variable_name==="Ssl_cipher"&&s.Value)&&status.some(s=>s.Variable_name==="Ssl_version"&&["TLSv1.2","TLSv1.3"].includes(s.Value)),"PRISMA_SESSION_TLS_NOT_CONFIRMED");
  const variables=await db.$queryRawUnsafe("SHOW GLOBAL VARIABLES WHERE Variable_name = 'require_secure_transport'");
  const transport=variables.find(v=>v.Variable_name==="require_secure_transport");
  return {prismaVersion:"6.19.3",credentialAccepted:true,databaseMatches:true,serverIdentityMatches:true,mysql84:true,strictTls:true,readOnlyQueries:true,serverRequiresSecureTransport:transport?transport.Value.toUpperCase()==="ON":null};
}
async function verify(){
  const {p,ca,leaf,summary}=load(),result=await preauth(p,ca,leaf);console.log(JSON.stringify({...summary,...result}));
  const password=await prompt("Database password for read-only Prisma checks (hidden; NOT stored): ",true);check(password,"PASSWORD_REQUIRED");
  const {PrismaClient}=require("../node_modules/@prisma/client");check(require("../node_modules/@prisma/client/package.json").version==="6.19.3","PINNED_PRISMA_VERSION_REQUIRED");
  const db=new PrismaClient({datasources:{db:{url:prismaUrl(p,password)}}});
  try{
    console.log(JSON.stringify(await inspectAuthenticated(db,p)));
  }finally{await db.$disconnect();}
}
module.exports={parseConnection,serverUuid,sslRequest,classify,prismaUrl,offline,preauth,inspectAuthenticated};
if(require.main===module){
  void (async()=>{check(process.argv.length===3,"NO_CREDENTIAL_ARGUMENTS_ALLOWED");const cmd=process.argv[2];if(cmd==="setup")await setup();else if(cmd==="setup-clipboard")await setup(true);else if(cmd==="inspect"){const {summary}=load();console.log(JSON.stringify(summary));}else if(cmd==="tls"){const {p,ca,leaf,summary}=load();console.log(JSON.stringify({...summary,...await preauth(p,ca,leaf)}));}else if(cmd==="verify")await verify();else fail("USE_SETUP_CLIPBOARD_INSPECT_TLS_OR_VERIFY");})().catch(error=>{const nativeCode=/^[A-Z0-9_]{2,80}$/.test(String(error?.code||""))?error.code:undefined;console.error(JSON.stringify({success:false,reason:classify(error),nativeCode,databaseWritesAttempted:false,credentialsLogged:false}));process.exitCode=1;});
}
