// Private local administrator procedure. No public route, mail delivery or dotenv.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import {execFileSync} from "node:child_process";
import {createInterface} from "node:readline/promises";
import {BACKEND,FRONTEND,openStagingAdminTarget,stagingAdministratorCredentials} from "./staging-admin";
import {AdminAuthority,PrivateStudentAudit,StudentReview,STAGING_BACKEND,requireStagingOperator,validateStudentReview,processStagingStudent} from "../services/stagingStudentVerification";

const folder=()=>path.join(process.env.LOCALAPPDATA||"","Knoxite/staging-admin");
const reviewPath=()=>path.join(folder(),"student-review.private.json"),auditPath=()=>path.join(folder(),"student-verification.audit.private.jsonl"),lockPath=()=>path.join(folder(),"student-verification.lock.private.json");
let studentActionMayHaveCommitted=false;
const check:(ok:unknown,reason:string)=>asserts ok=(ok,reason)=>{if(!ok)throw Object.assign(new Error(reason),{safeCode:reason});};
function protectFolder(){
  check(process.platform==="win32"&&process.env.LOCALAPPDATA,"WINDOWS_STAGING_OPERATOR_REQUIRED");
  fs.mkdirSync(folder(),{recursive:true});
  execFileSync("icacls",[folder(),"/inheritance:r","/grant:r",`${process.env.USERDOMAIN}\\${process.env.USERNAME}:(OI)(CI)F`],{stdio:"pipe",windowsHide:true});
}
async function prepare(){
  protectFolder();check(!fs.existsSync(reviewPath())&&!fs.existsSync(auditPath()),"PRIVATE_STUDENT_REVIEW_EXISTS_NO_OVERWRITE");
  const config=JSON.parse(fs.readFileSync(path.join(folder(),"target.private.json"),"utf8")),owner=JSON.parse(fs.readFileSync(config.ownerProfilePath,"utf8")),admin=JSON.parse(fs.readFileSync(path.join(folder(),"administrator.private.json"),"utf8"));
  check(config.backend===BACKEND&&config.frontend===FRONTEND&&admin.serverUuid===owner.serverUuid&&admin.scope==="RAILWAY_STAGING_INITIAL_ADMIN","PRIVATE_STAGING_SETUP_REQUIRED");
  const template={format:1,purpose:"TEMPORARY_STAGING_STUDENT_TEST_VERIFICATION",frontend:FRONTEND,backend:BACKEND,serverUuid:owner.serverUuid,approvedByAdminId:admin.userId,approvalReference:"",expiresAt:"",noticeVersion:"",auditKey:crypto.randomBytes(32).toString("base64url"),accounts:[]};
  fs.writeFileSync(reviewPath(),JSON.stringify(template,null,2)+"\n",{flag:"wx",mode:0o600});
  console.log("Private, incomplete student review template prepared; no connection, approvals, activation or account changes. Complete genuine review fields privately before use.");
}
export async function authenticateStagingAdministrator(user:{id:string;email:string},password:string,request:typeof fetch=fetch){
  let token:string|undefined;
  const call=async(method:string,route:string,body?:unknown)=>{
    const response=await request(STAGING_BACKEND+"/api"+route,{method,redirect:"error",signal:AbortSignal.timeout(20000),headers:{...(body?{"Content-Type":"application/json"}:{}),...(token?{Authorization:"Bearer "+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
    check(response.status===200,"NORMAL_STAGING_ADMIN_AUTHORIZATION_REQUIRED");return response.json();
  };
  const logout=async()=>{if(token){await call("POST","/auth/logout",{});token=undefined;}};
  try{
    const login=await call("POST","/auth/login",{email:user.email,password});token=login.token;
    check(typeof token==="string"&&login.user?.id===user.id&&login.user.role==="ADMIN","EXACT_STAGING_ADMIN_LOGIN_REQUIRED");
    const claims=jwt.decode(token);check(claims&&typeof claims!=="string"&&claims.sub===user.id&&typeof claims.jti==="string"&&Number.isInteger(claims.tokenVersion),"CURRENT_ADMIN_SESSION_REQUIRED");
    const authority:AdminAuthority={userId:user.id,sessionId:claims.jti,tokenVersion:claims.tokenVersion};
    const checkCurrent=async()=>{
      await call("GET","/admin/users?pageSize=1&role=USER");
      const timing=await call("GET","/auth/session-status");
      check(timing.enabled===true&&Number.isFinite(Date.parse(timing.serverNow))&&Date.parse(timing.idleExpiresAt)>Date.parse(timing.serverNow)&&Date.parse(timing.absoluteExpiresAt)>Date.parse(timing.serverNow)&&Date.parse(timing.idleExpiresAt)-Date.parse(timing.serverNow)<=15*60000&&Date.parse(timing.absoluteExpiresAt)-Date.parse(timing.serverNow)<=4*3600000,"APPROVED_ADMIN_SESSION_POLICY_REQUIRED");
    };
    await checkCurrent();
    const notice=async()=>{const options=await call("GET","/auth/academic-options");return {approved:options.registrationPolicy?.approved===true,version:options.registrationPolicy?.noticeVersion||""};};
    return {authority,checkCurrent,notice,logout};
  }catch(error){try{await logout();}catch{console.error("STAGING_ADMIN_LOGOUT_FAILED_REVIEW_OPERATOR_SESSION");}throw error;}
}
async function run(){
  const command=process.argv[2],id=process.argv[3];
  if(command==="prepare"){check(process.argv.length===3,"NO_CREDENTIAL_ARGUMENTS_ALLOWED");return prepare();}
  requireStagingOperator(process.env);
  check(["plan","verify","revoke"].includes(command)&&process.argv.length===4&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id||""),"USE_PLAN_VERIFY_OR_REVOKE_WITH_EXACT_STUDENT_UUID");
  check(process.stdin.isTTY&&process.stdout.isTTY,"USE_YOUR_OWN_INTERACTIVE_TERMINAL");protectFolder();
  const lock=JSON.stringify({pid:process.pid,nonce:crypto.randomUUID(),at:new Date().toISOString()});
  fs.writeFileSync(lockPath(),lock,{flag:"wx",mode:0o600});
  let target:Awaited<ReturnType<typeof openStagingAdminTarget>>|undefined,session:Awaited<ReturnType<typeof authenticateStagingAdministrator>>|undefined;
  try{
    target=await openStagingAdminTarget(); // All original identity, CA, leaf pin, grants, schema checks.
    const admin=await stagingAdministratorCredentials(target),review:StudentReview=JSON.parse(fs.readFileSync(reviewPath(),"utf8"));
    validateStudentReview(review,target.p.serverUuid,admin.user.id,command==="revoke");
    check(review.accounts.some(a=>a.userId===id),"STUDENT_NOT_EXPLICITLY_APPROVED");
    const audit=new PrivateStudentAudit(auditPath(),review.auditKey,review.serverUuid);
    session=await authenticateStagingAdministrator(admin.user,admin.password);
    const notice=await session.notice();
    if(command!=="plan"){
      console.log(JSON.stringify({stagingFrontend:FRONTEND,stagingBackend:BACKEND,operation:command,studentUserId:id,mailboxOwnershipNotProven:true}));
      const rl=createInterface({input:process.stdin,output:process.stdout});let answer:string;
      try{answer=await rl.question(`Type ${command.toUpperCase()} STAGING TEST STUDENT to confirm this exact approved account: `);}finally{rl.close();}
      check(answer===`${command.toUpperCase()} STAGING TEST STUDENT`,"STAGING_TEST_ACTION_NOT_CONFIRMED");
    }
    await session.checkCurrent();
    studentActionMayHaveCommitted=command!=="plan";
    const result=await processStagingStudent(target.db,review,id,session.authority,audit,command as "plan"|"verify"|"revoke",notice);
    console.log(JSON.stringify({...result,externalEmailSent:false,actualMailboxVerificationClaimed:false}));
  }finally{
    if(session){try{await session.logout();}catch{console.error("STAGING_ADMIN_LOGOUT_FAILED_REVIEW_OPERATOR_SESSION");process.exitCode=1;}}
    await target?.db.$disconnect();
    check(fs.readFileSync(lockPath(),"utf8")===lock,"OPERATOR_LOCK_CHANGED_REVIEW_REQUIRED");fs.unlinkSync(lockPath());
  }
}
if(require.main===module)void run().catch(error=>{
  const reason=String(error?.safeCode||"");console.error(JSON.stringify({success:false,reason:/^[A-Z0-9_]{2,100}$/.test(reason)?reason:"STAGING_STUDENT_VERIFICATION_STOPPED_REVIEW_PRIVATE_AUDIT",credentialsLogged:false,studentActionMayHaveCommitted,
    instruction:studentActionMayHaveCommitted?"Review signed intent/outcome and exact account state; never erase audit records, reset passwords or retry blindly.":"No student verification or cleanup was attempted. Keep disabled until separately authorized."}));process.exitCode=1;
});
