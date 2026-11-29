// Operator-only. No dotenv, API route, plaintext dump file or automatic approval.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const cp=require('node:child_process'),{createInterface}=require('node:readline'),{Writable}=require('node:stream');
const fixture=require('./fourBlockersEnvironment.cjs');
const ROOT=path.resolve(__dirname,'..'),REPO=path.resolve(ROOT,'..');
const MAGIC=Buffer.from('KNXBAK01'),MAX_SQL=64*1024*1024,MAX_META=8*1024*1024;
const IMAGE='sha256:a81d043930e51745522bd5c430961cf8286f0a23f0a9a2a6e0108f7ea71b0902';
const KDF={N:131072,r:8,p:1,maxmem:256*1024*1024};
function check(ok,code='CHECK_FAILED'){if(!ok)throw Object.assign(new Error(code),{safeCode:code});}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function derive(pass,salt){check(typeof pass==='string'&&pass.length>=20&&pass.length<=1024,'RECOVERY_PASSPHRASE_TOO_SHORT_OR_LONG');return crypto.scryptSync(pass,salt,32,KDF);}
function decode(s,n){check(typeof s==='string','INVALID_KEY_FILE');const b=Buffer.from(s,'base64');check(b.length===n&&b.toString('base64')===s,'INVALID_KEY_FILE');return b;}
function createKey(pass){
 const key={id:crypto.randomBytes(16).toString('hex'),bytes:crypto.randomBytes(32)},salt=crypto.randomBytes(16),iv=crypto.randomBytes(12),wrapKey=derive(pass,salt);
 try{const c=crypto.createCipheriv('aes-256-gcm',wrapKey,iv,{authTagLength:16});c.setAAD(Buffer.from('knoxite-key-v1:'+key.id));const encrypted=Buffer.concat([c.update(key.bytes),c.final()]);
 return {key,wrapped:{format:1,algorithm:'AES-256-GCM',kdf:'scrypt',N:KDF.N,r:KDF.r,p:KDF.p,id:key.id,salt:salt.toString('base64'),iv:iv.toString('base64'),encrypted:encrypted.toString('base64'),tag:c.getAuthTag().toString('base64')}};
 }finally{wrapKey.fill(0);}
}
function unlockKey(w,pass){
 check(w?.format===1&&w.algorithm==='AES-256-GCM'&&w.kdf==='scrypt'&&w.N===KDF.N&&w.r===KDF.r&&w.p===KDF.p&&/^[a-f0-9]{32}$/.test(w.id),'INVALID_KEY_FILE');
 const k=derive(pass,decode(w.salt,16));let part;
 try{const d=crypto.createDecipheriv('aes-256-gcm',k,decode(w.iv,12),{authTagLength:16});d.setAAD(Buffer.from('knoxite-key-v1:'+w.id));d.setAuthTag(decode(w.tag,16));part=d.update(decode(w.encrypted,32));const bytes=Buffer.concat([part,d.final()]);check(bytes.length===32);return {id:w.id,bytes};}
 catch{check(false,'KEY_AUTHENTICATION_FAILED');}finally{k.fill(0);part?.fill(0);}
}
function seal(sql,metadata,key){
 check(Buffer.isBuffer(sql)&&sql.length>0&&sql.length<=MAX_SQL,'SQL_SIZE_LIMIT');
 const meta=Buffer.from(JSON.stringify({...metadata,format:1,exportComplete:true,sqlBytes:sql.length,sqlSha256:sha(sql)}));check(meta.length<=MAX_META,'METADATA_SIZE_LIMIT');
 const length=Buffer.alloc(4);length.writeUInt32BE(meta.length);const plain=Buffer.concat([length,meta,sql]);
 const header=Buffer.concat([MAGIC,Buffer.from(key.id,'hex'),crypto.randomBytes(12)]);
 try{const c=crypto.createCipheriv('aes-256-gcm',key.bytes,header.subarray(24),{authTagLength:16});c.setAAD(header);return Buffer.concat([header,c.update(plain),c.final(),c.getAuthTag()]);}finally{plain.fill(0);}
}
function unseal(file,key){
 check(Buffer.isBuffer(file)&&file.length>56&&file.length<=MAX_SQL+MAX_META+56,'BACKUP_SIZE_LIMIT');
 check(file.subarray(0,8).equals(MAGIC)&&file.subarray(8,24).toString('hex')===key.id,'WRONG_BACKUP_OR_KEY');
 let part,plain;
 try{const d=crypto.createDecipheriv('aes-256-gcm',key.bytes,file.subarray(24,36),{authTagLength:16});d.setAAD(file.subarray(0,36));d.setAuthTag(file.subarray(-16));part=d.update(file.subarray(36,-16));plain=Buffer.concat([part,d.final()]);
  // No plaintext is released to any importer before final() authenticates ALL bytes.
  const length=plain.readUInt32BE(0);check(length>0&&length<=MAX_META&&4+length<plain.length,'INVALID_BACKUP_PAYLOAD');
  const metadata=JSON.parse(plain.subarray(4,4+length).toString('utf8')),sql=Buffer.from(plain.subarray(4+length));
  check(metadata.format===1&&metadata.exportComplete===true&&metadata.sqlBytes===sql.length&&metadata.sqlSha256===sha(sql),'BACKUP_INTEGRITY_FAILED');return {metadata,sql};
 }catch{check(false,'BACKUP_AUTHENTICATION_OR_INTEGRITY_FAILED');}finally{part?.fill(0);plain?.fill(0);}
}
function outsideRepo(file){check(path.isAbsolute(file),'ABSOLUTE_PRIVATE_PATH_REQUIRED');const rel=path.relative(REPO,path.resolve(file));check(rel.startsWith('..'+path.sep)||path.isAbsolute(rel),'REPOSITORY_OUTPUT_REFUSED');return path.resolve(file);}
function separate(keyFile,backupFile){const a=path.dirname(outsideRepo(keyFile)),b=path.dirname(outsideRepo(backupFile));const inside=(x,y)=>{const r=path.relative(x,y);return r===''||(!r.startsWith('..'+path.sep)&&!path.isAbsolute(r));};check(!inside(a,b)&&!inside(b,a),'KEEP_WRAPPED_KEY_SEPARATE_FROM_BACKUPS');}
function privateDir(dir){
 outsideRepo(dir);
 if(!fs.existsSync(dir)){fs.mkdirSync(dir,{recursive:true});if(process.platform==='win32')cp.execFileSync('icacls',[dir,'/inheritance:r','/grant:r',`${process.env.USERDOMAIN}\\${process.env.USERNAME}:(OI)(CI)F`],{stdio:'pipe',windowsHide:true});else fs.chmodSync(dir,0o700);}
 if(process.platform==='win32'){
  const script='[Console]::InputEncoding=[Text.UTF8Encoding]::new($false); $a=[IO.Directory]::GetAccessControl([Console]::In.ReadToEnd()); $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User.Value; foreach($rule in $a.Access){if($rule.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -ne $sid -and $rule.AccessControlType -eq "Allow"){exit 1}}; if(!$a.AreAccessRulesProtected){exit 1}';
  const r=cp.spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{input:dir,windowsHide:true,stdio:['pipe','pipe','pipe']});check(r.status===0,'USER_ONLY_DIRECTORY_ACL_REQUIRED');
 }else check((fs.statSync(dir).mode&0o077)===0,'USER_ONLY_DIRECTORY_ACL_REQUIRED');
}
function publish(file,data){
 outsideRepo(file);check(!fs.existsSync(file)&&!fs.existsSync(file+'.sha256'),'OUTPUT_ALREADY_EXISTS');privateDir(path.dirname(file));
 const partial=file+'.'+crypto.randomUUID()+'.partial';let linked=false;
 try{const fd=fs.openSync(partial,'wx',0o600);try{fs.writeFileSync(fd,data);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}fs.linkSync(partial,file);linked=true;fs.writeFileSync(file+'.sha256',sha(data)+'\n',{flag:'wx',mode:0o600});}
 catch(e){if(linked){fs.rmSync(file,{force:true});}throw e;}finally{fs.rmSync(partial,{force:true});}
}
function readBackup(file){outsideRepo(file);check(fs.statSync(file).size<=MAX_SQL+MAX_META+56,'BACKUP_SIZE_LIMIT');const bytes=fs.readFileSync(file),expected=fs.readFileSync(file+'.sha256','utf8').trim();check(/^[a-f0-9]{64}$/.test(expected)&&sha(bytes)===expected,'ENCRYPTED_FILE_SHA256_MISMATCH');return bytes;}
function imageCheck(){const id=cp.execFileSync('docker',['image','inspect','mysql:8.4','--format','{{.Id}}'],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe']}).trim();check(id===IMAGE,'MYSQL_IMAGE_REVIEW_REQUIRED');}
const quote=s=>'"'+String(s).replaceAll('\\','\\\\').replaceAll('"','\\"').replaceAll('\r','\\r').replaceAll('\n','\\n')+'"';
function privacyCheck(m){
 fixture.verify(m);const c=JSON.parse(cp.execFileSync('docker',['inspect',m.containerId],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe']}))[0];
 check(c.HostConfig.LogConfig.Type==='none'&&c.HostConfig.ReadonlyRootfs&&c.HostConfig.Memory>0&&c.HostConfig.MemorySwap===c.HostConfig.Memory&&Object.hasOwn(c.HostConfig.Tmpfs||{},'/tmp')&&['/run/mysqld','/var/run/mysqld'].some(p=>Object.hasOwn(c.HostConfig.Tmpfs||{},p)),'RAM_ONLY_RESTORE_CONFIGURATION_REQUIRED');
 const memoryFilesystems=cp.execFileSync('docker',['exec',m.containerId,'stat','-f','-c','%T','/tmp','/var/run/mysqld','/var/lib/mysql'],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe']}).trim().split(/\r?\n/);
 check(memoryFilesystems.length===3&&memoryFilesystems.every(x=>x==='tmpfs'),'RAM_ONLY_RESTORE_FILESYSTEM_CHECK_FAILED');
}
function client({target,tool='mysql',query,sql,maxBuffer=MAX_SQL}){
 imageCheck();const config=Buffer.from('[client]\nuser='+target.user+'\npassword='+quote(target.password)+'\n').toString('base64')+'\n';
 let args,cfg,script,clientOwner,clientName;
 if(target.fixture){privacyCheck(target.fixture);cfg='/var/lib/mysql/.knoxite-client-'+crypto.randomUUID()+'.cnf';args=['exec','-i',target.fixture.containerId];}
 else {clientOwner=crypto.randomUUID();clientName='knoxite-backup-client-'+clientOwner;cfg='/run/operator/client.cnf';args=['run','--rm','--pull=never','-i','--name',clientName,'--label','knoxite.backup-client='+clientOwner,'--log-driver=none','--read-only','--memory=256m','--memory-swap=256m','--tmpfs','/run/operator:rw,noexec,nosuid,nodev,mode=0700','--tmpfs','/tmp:rw,noexec,nosuid,nodev,mode=1777','--mount',`type=bind,source=${target.caFile},target=/trust/ca.pem,readonly`,'mysql:8.4'];}
 script=`umask 077; IFS= read -r cfg || exit 70; printf '%s' "$cfg" | base64 -d > '${cfg}' || exit 71; trap 'rm -f "${cfg}"' EXIT; "$@"`;
 const options=['--defaults-file='+cfg,'--default-character-set=utf8mb4'];
 if(!target.fixture)options.push('--host='+target.host,'--port='+target.port,'--protocol=TCP','--ssl-mode=VERIFY_IDENTITY','--ssl-ca=/trust/ca.pem','--connect-timeout=15');
 if(tool==='mysqldump')options.push('--single-transaction','--quick','--no-tablespaces','--skip-lock-tables','--skip-add-locks','--set-gtid-purged=OFF','--column-statistics=0','--skip-triggers','--skip-routines','--skip-events','--skip-add-drop-table','--skip-comments','--hex-blob','--order-by-primary',target.database);
 else {options.push('--batch','--skip-column-names','--database='+target.database);if(query)options.push('--execute='+query);}
 const input=sql?Buffer.concat([Buffer.from(config),sql]):Buffer.from(config);
 let result;try{result=cp.spawnSync('docker',[...args,'sh','-c',script,'operator',tool,...options],{input,windowsHide:true,timeout:120000,maxBuffer});}
 finally{input.fill(0);if(clientName){const r=cp.spawnSync('docker',['inspect',clientName],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','pipe']});if(r.status===0){const c=JSON.parse(r.stdout)[0];check(c.Config.Labels['knoxite.backup-client']===clientOwner&&c.Image===IMAGE&&c.HostConfig.LogConfig.Type==='none'&&c.HostConfig.ReadonlyRootfs,'CLIENT_CLEANUP_REQUIRES_REVIEW');cp.execFileSync('docker',['rm','--force',c.Id],{windowsHide:true,stdio:'pipe'});}}}
 check(result.status===0&&!result.error,'MYSQL_CLIENT_FAILED_OR_EXPORT_INTERRUPTED');return result.stdout;
}
function lines(target,query){return client({target,query,maxBuffer:MAX_META}).toString('utf8').trim().split(/\r?\n/).filter(Boolean);}
function snapshot(target){
 const fields=lines(target,"SELECT c.TABLE_NAME,c.COLUMN_NAME FROM information_schema.columns c JOIN information_schema.tables t ON t.TABLE_SCHEMA=c.TABLE_SCHEMA AND t.TABLE_NAME=c.TABLE_NAME WHERE c.TABLE_SCHEMA=DATABASE() AND t.TABLE_TYPE='BASE TABLE' ORDER BY c.TABLE_NAME,c.ORDINAL_POSITION");
 const tables=new Map();for(const field of fields){const [table,column]=field.split('\t');check(/^[A-Za-z0-9_]+$/.test(table)&&/^[A-Za-z0-9_]+$/.test(column),'UNEXPECTED_IDENTIFIER');if(!tables.has(table))tables.set(table,[]);tables.get(table).push(column);}
 const query=['START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY'];
 for(const [table,columns] of tables){const expression=columns.map(c=>`IF(\`${c}\` IS NULL,NULL,HEX(CAST(\`${c}\` AS BINARY)))`).join(',');query.push(`SELECT 'KNX_BEGIN','${table}'`,`SELECT SHA2(CAST(JSON_ARRAY(${expression}) AS CHAR CHARACTER SET utf8mb4),256) AS h FROM \`${table}\` ORDER BY h`,`SHOW CREATE TABLE \`${table}\``,`SELECT 'KNX_END','${table}'`);}
 query.push('ROLLBACK');const output=lines(target,query.join(';')+';'),result={};let at=0;
 for(const [table] of tables){check(output[at++]==='KNX_BEGIN\t'+table,'SNAPSHOT_FRAME_FAILED');const hashes=[];while(at<output.length&&/^[a-f0-9]{64}$/.test(output[at]))hashes.push(output[at++]);const ddl=output[at++];check(ddl?.startsWith(table+'\tCREATE TABLE ')&&output[at++]==='KNX_END\t'+table,'SNAPSHOT_SCHEMA_FRAME_FAILED');result[table]={count:hashes.length,rowsSha256:sha(hashes.join('\n')),schemaSha256:sha(ddl)};}
 check(at===output.length,'SNAPSHOT_TRAILING_DATA');return result;
}
function sameSnapshot(a,b){return JSON.stringify(a)===JSON.stringify(b);}
async function exportBackup({target,key,output,source,capture=()=>snapshot(target),exportSql=()=>client({target,tool:'mysqldump'})}){
 const before=capture();let sql;
 try{sql=exportSql();check(sql.length>0&&sql.length<=MAX_SQL,'SQL_SIZE_LIMIT');const after=capture();check(sameSnapshot(before,after),'SOURCE_CHANGED_DURING_EXPORT');const encrypted=seal(sql,{source,snapshot:before,createdAt:new Date().toISOString()},key);publish(output,encrypted);return {encryptedBackupCreated:true,tables:Object.keys(before).length,encryptedSha256:sha(encrypted)};}finally{sql?.fill(0);}
}
function safeSql(sql){check(!/^\s*(?:CREATE|DROP|ALTER)\s+DATABASE\b|^\s*USE\b|^\s*(?:CREATE|ALTER)\s+USER\b|^\s*(?:GRANT|INSTALL|LOAD\s+DATA)\b/gmi.test(sql.toString('utf8')),'DUMP_SCOPE_REJECTED');}
async function restoreVerified(payload){
 check(payload.metadata?.snapshot&&Object.keys(payload.metadata.snapshot).length>0,'MISSING_SOURCE_SNAPSHOT');safeSql(payload.sql);imageCheck();
 let m;try{m=fixture.open(await fixture.create({privacy:true}));privacyCheck(m);const target={fixture:m,database:new URL(m.url).pathname.slice(1),user:'root',password:m.password};
  const schemas=lines(target,"SELECT SCHEMA_NAME FROM information_schema.schemata WHERE SCHEMA_NAME NOT IN ('mysql','sys','information_schema','performance_schema') ORDER BY SCHEMA_NAME");
  check(schemas.length===2&&schemas.includes(target.database)&&schemas.includes(new URL(m.legacyUrl).pathname.slice(1)),'RESTORE_TARGET_NOT_PRISTINE');
  check(lines(target,"SELECT COUNT(*) FROM information_schema.tables WHERE TABLE_SCHEMA NOT IN ('mysql','sys','information_schema','performance_schema')")[0]==='0','RESTORE_TARGET_NOT_EMPTY');
  check(lines(target,"SELECT @@general_log,@@slow_query_log")[0]==='0\t0','RESTORE_QUERY_LOGGING_REFUSED');
  client({target,sql:payload.sql,maxBuffer:MAX_META});privacyCheck(m);const actual=snapshot(target);check(sameSnapshot(payload.metadata.snapshot,actual),'RESTORE_SNAPSHOT_MISMATCH');return {authenticatedDecryption:true,restoreVerified:true,tables:Object.keys(actual).length,historicalCounts:Object.fromEntries(['Swap','SwapSession','SessionConfirmation','Review'].filter(t=>actual[t]).map(t=>[t,actual[t].count])),disposableOnly:true};
 }finally{if(m)fixture.remove(m);payload.sql.fill(0);}
}
async function password(label){check(process.stdin.isTTY&&process.stdout.isTTY,'INTERACTIVE_PRIVATE_TERMINAL_REQUIRED');return new Promise((resolve,reject)=>{let mute=false;const out=new Writable({write(c,e,done){if(!mute)process.stdout.write(c);done();}});const rl=createInterface({input:process.stdin,output:out,terminal:true,historySize:0});rl.question(label,value=>{mute=false;rl.close();process.stdout.write('\n');resolve(value);});mute=true;rl.once('SIGINT',()=>{mute=false;rl.close();reject(Error('Cancelled'));});});}
function options(args){const allowed=new Set(['--key','--backup','--approval']);const out={};for(let i=0;i<args.length;i+=2){check(allowed.has(args[i])&&args[i+1]&&!out[args[i]],'PATH_OPTIONS_ONLY');out[args[i]]=outsideRepo(args[i+1]);}return out;}
async function approvedStaging(approvalFile){
 check(process.env.KNOXITE_STAGING_BACKUP_APPROVED==='true'&&approvalFile,'REAL_BACKUP_NOT_AUTHORIZED');
 const a=JSON.parse(fs.readFileSync(approvalFile,'utf8')),now=Date.now(),reviewed=x=>x&&x.confirmed===true&&typeof x.reviewer==='string'&&x.reviewer.length>=2&&typeof x.evidence==='string'&&x.evidence.length>=10&&Number.isFinite(Date.parse(x.reviewedAt))&&Date.parse(x.reviewedAt)<=now&&now-Date.parse(x.reviewedAt)<=86400000;
 check(a.scope==='knoxite-railway-staging-backup'&&a.database==='railway'&&Number.isFinite(Date.parse(a.expiresAt))&&Date.parse(a.expiresAt)>now&&Date.parse(a.expiresAt)<=now+86400000&&reviewed(a.objects)&&reviewed(a.writers)&&a.objects.completeVisibility===true&&a.objects.triggers===0&&a.objects.routines===0&&a.objects.events===0&&a.writers.suspended===true&&Array.isArray(a.writers.inventory)&&a.writers.inventory.length>0,'INCOMPLETE_OWNER_INVENTORY_OR_WRITE_FENCE');
 check(reviewed(a.authorization),'EXPLICIT_BACKUP_AUTHORIZATION_REQUIRED');
 check(now-Date.parse(a.writers.reviewedAt)<=30*60000,'WRITE_FENCE_RECONFIRMATION_REQUIRED');
 const admin=require('../dist/scripts/staging-admin.js'),tls=require('./railwayTlsCheck.cjs'),guard=require('../dist/scripts/staging-preflight.js');
 const c=JSON.parse(fs.readFileSync(path.join(process.env.LOCALAPPDATA,'Knoxite/staging-admin/target.private.json'),'utf8'));admin.validateConfig(c);
 const p=JSON.parse(fs.readFileSync(c.ownerProfilePath,'utf8'));admin.validateOwner(p);check(a.serverUuid===p.serverUuid&&a.caSha256===p.caSha256&&a.leafSha256===p.leafSha256,'APPROVAL_TARGET_MISMATCH');
 const ca=fs.readFileSync(p.caFile),leaf=fs.readFileSync(p.leafFile),v=tls.offline(p,ca,leaf);check(v.ownerCertificateHostnameMatches&&v.ownerCertificateWithinDates&&v.caWithinDates,'CERTIFICATE_REVIEW_REQUIRED');await tls.preauth(p,ca,leaf);
 const cred=JSON.parse(fs.readFileSync(c.credentialsPath,'utf8'));check(cred.applicationUser==='knoxite_staging_app'&&typeof cred.applicationPassword==='string'&&cred.applicationPassword.length>=20,'RESTRICTED_ACCOUNT_REQUIRED');
 const target={database:'railway',user:cred.applicationUser,password:cred.applicationPassword,host:p.host,port:p.port,caFile:p.caFile};
 const id=JSON.parse(lines(target,"SELECT JSON_OBJECT('database',DATABASE(),'uuid',@@server_uuid,'account',CURRENT_USER(),'version',VERSION())")[0]);check(id.database==='railway'&&id.uuid===p.serverUuid&&id.account===c.expectedCurrentUser&&id.version==='8.4.13','STAGING_IDENTITY_CHANGED');
 guard.validateStagingGrants(lines(target,'SHOW GRANTS'),{database:'railway',role:'application'});
 const history=lines(target,'SELECT migration_name,checksum,IF(finished_at IS NULL,0,1),IF(rolled_back_at IS NULL,0,1) FROM _prisma_migrations ORDER BY migration_name');
 const baseline=sha(fs.readFileSync(path.join(ROOT,'prisma/release/migrations/20261117000000_current_release/migration.sql')));check(history.length===1&&history[0]===`20261117000000_current_release\t${baseline}\t1\t0`,'MIGRATION_HISTORY_CHANGED');
 check(lines(target,"SELECT (SELECT COUNT(*) FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Swap' AND COLUMN_NAME='duration' AND IS_NULLABLE='NO' AND COLUMN_DEFAULT='1'),(SELECT COUNT(*) FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='SwapSession' AND COLUMN_NAME='endsAt'),(SELECT COUNT(*) FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='AuthSession' AND COLUMN_NAME='lastInteractiveAt' AND IS_NULLABLE='YES'),(SELECT COUNT(*) FROM information_schema.columns WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='RegistrationConsent' AND COLUMN_NAME IN ('id','userId','noticeVersion','acceptedAt') AND IS_NULLABLE='NO')")[0]==='1\t0\t1\t4','SCHEMA_REVIEW_REQUIRED');
 const bad=lines(target,"SELECT (SELECT COUNT(*) FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND (TABLE_TYPE<>'BASE TABLE' OR ENGINE<>'InnoDB'))+(SELECT COUNT(*) FROM information_schema.triggers WHERE TRIGGER_SCHEMA=DATABASE())+(SELECT COUNT(*) FROM information_schema.routines WHERE ROUTINE_SCHEMA=DATABASE())+(SELECT COUNT(*) FROM information_schema.events WHERE EVENT_SCHEMA=DATABASE())")[0];check(bad==='0','UNSUPPORTED_DATABASE_OBJECTS');
 check(lines(target,"SELECT COUNT(*) FROM information_schema.key_column_usage WHERE TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_SCHEMA IS NOT NULL AND REFERENCED_TABLE_SCHEMA<>DATABASE()")[0]==='0','CROSS_SCHEMA_REFERENCE_REVIEW_REQUIRED');
 return {target,source:{kind:'railway-staging',database:'railway',serverUuid:p.serverUuid,migration:history[0],ownerEvidenceSha256:sha(JSON.stringify(a))}};
}
async function main(){
 const command=process.argv[2],o=options(process.argv.slice(3));check(['key-create','verify','restore','backup'].includes(command),'USE_KEY_CREATE_VERIFY_RESTORE_OR_BACKUP');
 if(command==='backup')check(process.env.KNOXITE_STAGING_BACKUP_APPROVED==='true'&&o['--approval'],'REAL_BACKUP_NOT_AUTHORIZED');
 if(command==='restore')check(process.env.KNOXITE_STAGING_RESTORE_APPROVED==='true','REAL_DATA_RESTORE_NOT_AUTHORIZED');
 check(o['--key'],'WRAPPED_KEY_PATH_REQUIRED');
 if(command==='key-create'){check(!o['--backup']&&!o['--approval']&&!fs.existsSync(o['--key']),'KEY_OUTPUT_EXISTS_OR_EXTRA_OPTIONS');privateDir(path.dirname(o['--key']));const pass=await password('Recovery passphrase (20+ characters, hidden): '),again=await password('Repeat recovery passphrase: ');check(pass===again,'PASSPHRASES_DIFFER');const made=createKey(pass);try{fs.writeFileSync(o['--key'],JSON.stringify(made.wrapped)+'\n',{flag:'wx',mode:0o600});console.log(JSON.stringify({wrappedKeyCreated:true,retainSeparately:true}));}finally{made.key.bytes.fill(0);}return;}
 check(o['--backup'],'BACKUP_PATH_REQUIRED');separate(o['--key'],o['--backup']);const wrapped=JSON.parse(fs.readFileSync(o['--key'],'utf8')),key=unlockKey(wrapped,await password('Recovery passphrase (hidden): '));
 try{if(command==='backup'){const {target,source}=await approvedStaging(o['--approval']);console.log(JSON.stringify(await exportBackup({target,source,key,output:o['--backup']})));}
 else{const data=unseal(readBackup(o['--backup']),key);if(command==='restore')console.log(JSON.stringify(await restoreVerified(data)));else{data.sql.fill(0);console.log(JSON.stringify({encryptedSha256Verified:true,authenticatedDecryption:true,completeExport:true}));}}}finally{key.bytes.fill(0);}
}
module.exports={createKey,unlockKey,seal,unseal,publish,readBackup,exportBackup,restoreVerified,snapshot,client,privacyCheck,separate,approvedStaging,sha,MAX_SQL};
if(require.main===module)main().catch(e=>{console.error(JSON.stringify({success:false,reason:e.safeCode||'OPERATION_FAILED_PRIVATE_DETAILS_SUPPRESSED',realBackupRequiresExplicitApproval:true}));process.exitCode=1;});
