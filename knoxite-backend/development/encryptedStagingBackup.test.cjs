const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const backup=require('./encryptedStagingBackup.cjs'),fixture=require('./fourBlockersEnvironment.cjs');
const pass='SYNTHETIC ONLY recovery passphrase for offline tests';
const dummyMeta={source:{kind:'synthetic-fixture'},snapshot:{Synthetic:{count:1,rowsSha256:'synthetic',schemaSha256:'synthetic'}}};
const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'knoxite-encrypted-backup-tests-'));

test('AES-256-GCM backup and separately wrapped random key authenticate a complete round trip',()=>{
 const made=backup.createKey(pass),sql=Buffer.from('SYNTHETIC ONLY — not real student data');
 const key=backup.unlockKey(made.wrapped,pass);
 try{assert.equal(key.bytes.length,32);const encrypted=backup.seal(sql,dummyMeta,key);assert.equal(encrypted.includes(sql),false);const opened=backup.unseal(encrypted,key);assert.deepEqual(opened.sql,sql);assert.equal(opened.metadata.sqlSha256,backup.sha(sql));opened.sql.fill(0);}finally{made.key.bytes.fill(0);key.bytes.fill(0);}
});
test('wrong passphrase, changed wrapped key and excessive KDF parameters fail closed',()=>{
 const made=backup.createKey(pass);
 try{assert.throws(()=>backup.unlockKey(made.wrapped,'Incorrect synthetic recovery passphrase'),/KEY_AUTHENTICATION_FAILED/);assert.throws(()=>backup.unlockKey({...made.wrapped,tag:Buffer.alloc(16).toString('base64')},pass));assert.throws(()=>backup.unlockKey({...made.wrapped,N:2**30},pass),/INVALID_KEY_FILE/);}finally{made.key.bytes.fill(0);}
});
test('wrong data key, changed ciphertext/tag/header and truncated files release no payload',()=>{
 const made=backup.createKey(pass),other=backup.createKey(pass),sql=Buffer.from('SYNTHETIC payload');
 try{const encrypted=backup.seal(sql,dummyMeta,made.key);assert.throws(()=>backup.unseal(encrypted,other.key));const sameIdWrongKey={id:made.key.id,bytes:other.key.bytes};assert.throws(()=>backup.unseal(encrypted,sameIdWrongKey));for(const offset of [0,25,40,encrypted.length-1]){const bad=Buffer.from(encrypted);bad[offset]^=1;assert.throws(()=>backup.unseal(bad,made.key));}assert.throws(()=>backup.unseal(encrypted.subarray(0,-1),made.key));}finally{made.key.bytes.fill(0);other.key.bytes.fill(0);}
});
test('published artifacts contain ciphertext only; SHA-256, no-overwrite and key separation are enforced',()=>{
 const made=backup.createKey(pass),file=path.join(temporary,'encrypted-only','test.knoxite.enc'),plaintext=Buffer.from('SYNTHETIC_SQL_MARKER_718_91');
 try{const encrypted=backup.seal(plaintext,dummyMeta,made.key);backup.publish(file,encrypted);assert.deepEqual(backup.readBackup(file),encrypted);assert.equal(fs.readFileSync(file).includes(plaintext),false);assert.equal(fs.readdirSync(path.dirname(file)).some(n=>n.endsWith('.sql')||n.endsWith('.partial')),false);assert.throws(()=>backup.publish(file,encrypted),/OUTPUT_ALREADY_EXISTS/);assert.throws(()=>backup.separate(path.join(path.dirname(file),'key.json'),file));fs.appendFileSync(file,Buffer.from('corruption'));assert.throws(()=>backup.readBackup(file),/SHA256_MISMATCH/);}finally{made.key.bytes.fill(0);}
});
test('interrupted export, empty export and source changes never publish a final backup',async()=>{
 const made=backup.createKey(pass),dir=path.join(temporary,'failed-exports');
 try{
  for(const [name,exportSql] of [['interrupted',()=>{throw Error('synthetic interrupted process');}],['empty',()=>Buffer.alloc(0)]]){const output=path.join(dir,name+'.knoxite.enc');await assert.rejects(()=>backup.exportBackup({key:made.key,output,source:dummyMeta.source,capture:()=>dummyMeta.snapshot,exportSql}));assert.equal(fs.existsSync(output),false);}
  let calls=0;const output=path.join(dir,'changed.knoxite.enc');await assert.rejects(()=>backup.exportBackup({key:made.key,output,source:dummyMeta.source,capture:()=>({count:++calls}),exportSql:()=>Buffer.from('SYNTHETIC')}),/SOURCE_CHANGED/);assert.equal(fs.existsSync(output),false);
 }finally{made.key.bytes.fill(0);}
});
test('real-backup command is disabled by default and accepts path arguments only',()=>{
 const env={...process.env};delete env.KNOXITE_STAGING_BACKUP_APPROVED;
 const run=args=>cp.spawnSync(process.execPath,[path.join(__dirname,'encryptedStagingBackup.cjs'),...args],{env,encoding:'utf8',windowsHide:true});
 const rejected=run(['backup']);assert.notEqual(rejected.status,0);assert.match(rejected.stderr,/REAL_BACKUP_NOT_AUTHORIZED/);assert.equal(rejected.stderr.includes('mysql://'),false);
 const restore=run(['restore']);assert.notEqual(restore.status,0);assert.match(restore.stderr,/REAL_DATA_RESTORE_NOT_AUTHORIZED/);
 assert.notEqual(run(['backup','--password','do-not-accept-secrets-in-argv']).status,0);
});
test('real data gate refuses incomplete/fabricated inventory before connecting',async()=>{
 const old=process.env.KNOXITE_STAGING_BACKUP_APPROVED;process.env.KNOXITE_STAGING_BACKUP_APPROVED='true';
 const file=path.join(temporary,'unreviewed.private.json');fs.writeFileSync(file,JSON.stringify({scope:'knoxite-railway-staging-backup',database:'railway',expiresAt:new Date(Date.now()+60000).toISOString(),objects:{confirmed:false},writers:{suspended:false}}));
 try{
  await assert.rejects(()=>backup.approvedStaging(file),/INCOMPLETE_OWNER_INVENTORY/);
  const reviewed={confirmed:true,reviewer:'SYNTHETIC fixture',reviewedAt:new Date().toISOString(),evidence:'Synthetic test evidence only, not an actual approval'};
  fs.writeFileSync(file,JSON.stringify({scope:'knoxite-railway-staging-backup',database:'railway',expiresAt:new Date(Date.now()+60000).toISOString(),objects:{...reviewed,completeVisibility:true,events:0,triggers:0,routines:0},writers:{...reviewed,suspended:true,inventory:['synthetic writer']}}));
  await assert.rejects(()=>backup.approvedStaging(file),/EXPLICIT_BACKUP_AUTHORIZATION_REQUIRED/);
 }finally{if(old===undefined)delete process.env.KNOXITE_STAGING_BACKUP_APPROVED;else process.env.KNOXITE_STAGING_BACKUP_APPROVED=old;}
});

test('synthetic MySQL export, authenticated restore, full row hashes and incomplete-restore failure',async t=>{
 let m;const made=backup.createKey(pass);
 try{
  m=fixture.open(await fixture.create({privacy:true}));backup.privacyCheck(m);
  const target={fixture:m,database:new URL(m.url).pathname.slice(1),user:'root',password:m.password};
  const setup=Buffer.from("CREATE TABLE SyntheticAccount(id INT PRIMARY KEY,name VARCHAR(100),rating DECIMAL(4,2),note TEXT); CREATE TABLE SyntheticSession(id INT PRIMARY KEY,accountId INT,minutes INT,FOREIGN KEY(accountId) REFERENCES SyntheticAccount(id)); INSERT INTO SyntheticAccount VALUES(1,'SYNTHETIC ONLY',4.25,'not a real student'),(2,'SYNTHETIC ONLY 2',NULL,'contains \\\\ and Unicode: 学生'); INSERT INTO SyntheticSession VALUES(1,1,20),(2,2,75);");
  backup.client({target,sql:setup});
  const before=backup.snapshot(target),file=path.join(temporary,'mysql-encrypted','synthetic.knoxite.enc');
  backup.client({target,sql:Buffer.from('UPDATE SyntheticAccount SET rating=4.50 WHERE id=1;')});const changed=backup.snapshot(target);
  assert.equal(changed.SyntheticAccount.count,before.SyntheticAccount.count);assert.equal(changed.SyntheticAccount.schemaSha256,before.SyntheticAccount.schemaSha256);assert.notEqual(changed.SyntheticAccount.rowsSha256,before.SyntheticAccount.rowsSha256);
  backup.client({target,sql:Buffer.from('UPDATE SyntheticAccount SET rating=4.25 WHERE id=1;')});assert.deepEqual(backup.snapshot(target),before);
  const result=await backup.exportBackup({target,key:made.key,output:file,source:{kind:'synthetic-owned-fixture'}});assert.equal(result.tables,2);assert.deepEqual(backup.snapshot(target),before);
  const opened=backup.unseal(backup.readBackup(file),made.key);assert.equal(opened.metadata.snapshot.SyntheticAccount.count,2);assert.equal(opened.metadata.snapshot.SyntheticSession.count,2);
  const restored=await backup.restoreVerified(opened);assert.equal(restored.restoreVerified,true);assert.equal(restored.tables,2);
  await t.test('validly encrypted but incomplete SQL cannot be marked restored',async()=>{
   const broken=backup.seal(Buffer.from('CREATE TABLE SyntheticAccount(id INT PRIMARY KEY);'),{source:{kind:'synthetic'},snapshot:before},made.key);
   await assert.rejects(()=>backup.restoreVerified(backup.unseal(broken,made.key)),/RESTORE_SNAPSHOT_MISMATCH/);
  });
  await t.test('SQL error destroys only the newly owned disposable restore',async()=>{
   const broken=backup.seal(Buffer.from('CREATE TABLE SyntheticAccount(id INT PRIMARY KEY); THIS IS INVALID SQL;'),{source:{kind:'synthetic'},snapshot:before},made.key);
   await assert.rejects(()=>backup.restoreVerified(backup.unseal(broken,made.key)),/MYSQL_CLIENT_FAILED/);
  });
  assert.deepEqual(backup.snapshot(target),before);
  const leftovers=cp.execFileSync('docker',['ps','-a','--filter','label=knoxite.four-blockers','--format','{{.ID}}'],{encoding:'utf8',windowsHide:true}).trim().split(/\r?\n/).filter(Boolean);
  assert.deepEqual(leftovers,[m.containerId.slice(0,12)]);
 }finally{made.key.bytes.fill(0);if(m)fixture.remove(m);}
});
