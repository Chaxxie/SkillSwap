// Temporary operator-only mechanism. Never imported by application routes.
import crypto from "node:crypto";
import fs from "node:fs";
import {PrismaClient} from "@prisma/client";
import {studentEmailAllowed} from "../lib/config";
import {validateAcademicSelection} from "./academics";
import {lastInteraction, sessionDeadlines, SESSION_POLICY} from "./sessionPolicy";

const check:(ok:unknown,reason:string)=>asserts ok=(ok,reason)=>{if(!ok)throw Object.assign(new Error(reason),{safeCode:reason});};
const uuid=(value:unknown)=>typeof value==="string"&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
export const STAGING_FRONTEND="https://knoxite.vercel.app",STAGING_BACKEND="https://knoxite-backend-staging.onrender.com";
export interface StudentReview {
  format:1;purpose:"TEMPORARY_STAGING_STUDENT_TEST_VERIFICATION";
  frontend:string;backend:string;serverUuid:string;approvedByAdminId:string;
  approvalReference:string;expiresAt:string;noticeVersion:string;auditKey:string;
  accounts:Array<{userId:string;email:string;approvalReference:string}>;
}
export function requireStagingOperator(env:NodeJS.ProcessEnv){
  check(env.KNOXITE_STAGING_STUDENT_VERIFICATION_ENABLED==="true","STAGING_STUDENT_VERIFICATION_DISABLED");
  check(env.KNOXITE_OPERATOR_CONTEXT==="staging"&&env.NODE_ENV!=="production"&&!env.RENDER&&!env.VERCEL&&!env.KNOXITE_SYNTHETIC_SANDBOX&&!env.KNOXITE_LOCAL_OAUTH_PILOT,"STAGING_LOCAL_OPERATOR_CONTEXT_REQUIRED");
}
export function validateStudentReview(value:StudentReview,serverUuid:string,adminId:string,cleanup=false,now=new Date()){
  check(value?.format===1&&value.purpose==="TEMPORARY_STAGING_STUDENT_TEST_VERIFICATION"&&value.frontend===STAGING_FRONTEND&&value.backend===STAGING_BACKEND&&value.serverUuid===serverUuid&&uuid(value.serverUuid)&&uuid(adminId)&&value.approvedByAdminId===adminId,"STAGING_STUDENT_REVIEW_TARGET_MISMATCH");
  check(typeof value.approvalReference==="string"&&value.approvalReference.trim().length>=10&&value.approvalReference.length<=1000,"ACTUAL_STUDENT_REVIEW_REFERENCE_REQUIRED");
  check(typeof value.expiresAt==="string"&&Number.isFinite(Date.parse(value.expiresAt))&&(cleanup||Date.parse(value.expiresAt)>now.getTime()),"STAGING_STUDENT_REVIEW_EXPIRED");
  check(typeof value.noticeVersion==="string"&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,190}$/.test(value.noticeVersion)&&!/draft|placeholder|example/i.test(value.noticeVersion),"ACTUAL_APPROVED_NOTICE_VERSION_REQUIRED");
  check(typeof value.auditKey==="string"&&/^[A-Za-z0-9_-]{43}$/.test(value.auditKey)&&Buffer.from(value.auditKey,"base64url").length===32,"PRIVATE_AUDIT_KEY_REQUIRED");
  check(Array.isArray(value.accounts)&&value.accounts.length>0,"EXACT_STUDENT_APPROVALS_REQUIRED");
  const ids=new Set<string>(),emails=new Set<string>();
  for(const account of value.accounts){
    check(uuid(account.userId)&&typeof account.email==="string"&&account.email===account.email.trim().toLowerCase()&&studentEmailAllowed(account.email,{institutionDomains:["student.fatima.edu.ph"],campusEmailSuffix:"lag"})&&account.email.length<=191,"INVALID_STAGING_STUDENT_APPROVAL");
    check(typeof account.approvalReference==="string"&&account.approvalReference.trim().length>=10&&account.approvalReference.length<=1000,"INDIVIDUAL_STUDENT_APPROVAL_REQUIRED");
    check(!ids.has(account.userId)&&!emails.has(account.email),"DUPLICATE_STUDENT_APPROVAL");ids.add(account.userId);emails.add(account.email);
  }
}
export interface VerificationEvent {action:"VERIFY_INTENT"|"VERIFIED"|"REVOKE_INTENT"|"REVOKED";operationId:string;userId:string;adminId:string;verificationAt:string;reviewHash:string;}
export interface Audit {
  events:VerificationEvent[];
  append(event:VerificationEvent):void;
}
export class PrivateStudentAudit implements Audit {
  events:VerificationEvent[]=[];private last="0".repeat(64);private sequence=0;
  constructor(private filename:string,private key:string,private serverUuid:string){
    if(!fs.existsSync(filename))return;
    const bytes=fs.readFileSync(filename,"utf8");check(!bytes||bytes.endsWith("\n"),"STUDENT_AUDIT_TRUNCATED_STOP_FOR_REVIEW");
    for(const line of bytes.split("\n").filter(Boolean)){
      const record=JSON.parse(line),expected=this.sign(record.value);
      check(record.value.sequence===this.sequence+1&&record.value.previous===this.last&&record.value.serverUuid===serverUuid&&typeof record.mac==="string"&&record.mac.length===expected.length&&crypto.timingSafeEqual(Buffer.from(record.mac),Buffer.from(expected)),"STUDENT_AUDIT_INTEGRITY_FAILED");
      this.sequence++;this.last=record.mac;this.events.push(record.value.event);
    }
  }
  private sign(value:unknown){return crypto.createHmac("sha256",Buffer.from(this.key,"base64url")).update("knoxite-staging-student-audit-v1\n"+JSON.stringify(value)).digest("hex");}
  append(event:VerificationEvent){
    const value={sequence:this.sequence+1,previous:this.last,serverUuid:this.serverUuid,at:new Date().toISOString(),event},mac=this.sign(value);
    const fd=fs.openSync(this.filename,fs.constants.O_WRONLY|fs.constants.O_CREAT|fs.constants.O_APPEND,0o600);
    try{fs.writeFileSync(fd,JSON.stringify({value,mac})+"\n");fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    this.sequence++;this.last=mac;this.events.push(event);
  }
}
export function latestTestVerification(audit:Audit,userId:string){
  const records=audit.events.filter(e=>e.userId===userId),latest=[...records].reverse().find(e=>e.action==="VERIFIED"||e.action==="REVOKED");
  const intents=records.filter(e=>e.action==="VERIFY_INTENT"||e.action==="REVOKE_INTENT");
  check(intents.every(e=>records.some(done=>done.operationId===e.operationId&&(done.action==="VERIFIED"||done.action==="REVOKED"))),"STUDENT_AUDIT_PENDING_OPERATION_REQUIRES_RECONCILIATION");
  return latest?.action==="VERIFIED"?latest:null;
}
export function verificationReviewHash(review:StudentReview){
  const {auditKey,...publicReview}=review;
  return crypto.createHash("sha256").update(JSON.stringify(publicReview)).digest("hex");
}
export interface AdminAuthority {userId:string;sessionId:string;tokenVersion:number;}
export async function processStagingStudent(db:PrismaClient,review:StudentReview,userId:string,authority:AdminAuthority,audit:Audit,mode:"plan"|"verify"|"revoke",notice:{approved:boolean;version:string},now=new Date(),environment:NodeJS.ProcessEnv=process.env){
  requireStagingOperator(environment);
  const adminId=authority.userId;
  validateStudentReview(review,review.serverUuid,adminId,mode==="revoke",now);
  const approval=review.accounts.find(a=>a.userId===userId);check(approval,"STUDENT_NOT_EXPLICITLY_APPROVED");
  if(mode!=="revoke")check(notice.approved&&notice.version===review.noticeVersion,"STAGING_NOTICE_REVIEW_MISMATCH");
  const previous=latestTestVerification(audit,userId);
  const result=await db.$transaction(async tx=>{
    await tx.$queryRaw`SELECT id FROM User WHERE id IN (${adminId},${userId}) ORDER BY id FOR UPDATE`;
    const administrator=await tx.user.findUnique({where:{id:adminId}});
    check(administrator?.role==="ADMIN"&&!administrator.isSuspended&&administrator.emailVerifiedAt&&administrator.tokenVersion===authority.tokenVersion,"ACTIVE_VERIFIED_ADMIN_REQUIRED");
    const session=await tx.authSession.findUnique({where:{id:authority.sessionId}});
    check(session?.userId===adminId&&!session.revokedAt,"CURRENT_ADMIN_SESSION_REQUIRED");
    sessionDeadlines(session,"ADMIN",{sessionPolicy:SESSION_POLICY,sessionRole:"ADMIN"},await lastInteraction(tx,session.id),now);
    const user=await tx.user.findUnique({where:{id:userId}});
    check(user?.role==="USER"&&user.email===approval.email&&user.passwordHash&&studentEmailAllowed(user.email,{institutionDomains:["student.fatima.edu.ph"],campusEmailSuffix:"lag"}),"EXACT_PASSWORD_STUDENT_REQUIRED");
    check(await tx.externalIdentity.count({where:{userId}})===0,"GOOGLE_LINKED_ACCOUNT_REQUIRES_SEPARATE_REVIEW");
    if(mode==="revoke"){
      check(previous&&user.emailVerifiedAt?.toISOString()===previous.verificationAt,"VERIFICATION_CHANGED_OR_NOT_TEST_OWNED_REVIEW_REQUIRED");
    }else{
      check(!user.isSuspended,"SUSPENDED_STUDENT_REFUSED");
      check(user.programId&&user.yearLevelId,"STUDENT_ACADEMIC_SELECTION_REQUIRED");
      await validateAcademicSelection(tx,user.programId,user.yearLevelId);
      const consents=await tx.$queryRaw<Array<{acceptedAt:Date}>>`SELECT acceptedAt FROM RegistrationConsent WHERE userId=${userId} AND noticeVersion=${review.noticeVersion}`;
      check(consents.length===1&&consents[0].acceptedAt instanceof Date&&Number.isFinite(consents[0].acceptedAt.getTime())&&consents[0].acceptedAt<=now,"EXISTING_STUDENT_CONSENT_REQUIRED");
      if(user.emailVerifiedAt){check(previous&&user.emailVerifiedAt.toISOString()===previous.verificationAt,"ALREADY_VERIFIED_OUTSIDE_TEST_PROCEDURE");return {status:"ALREADY_TEST_VERIFIED",userId};}
      check(!previous,"STUDENT_VERIFICATION_CHANGED_REVIEW_REQUIRED");
    }
    if(mode==="plan")return {status:"ELIGIBLE_PENDING_ADMIN_ACTION",userId};
    const operationId=crypto.randomUUID(),verificationAt=mode==="revoke"?previous!.verificationAt:now.toISOString(),reviewHash=verificationReviewHash(review);
    audit.append({action:mode==="verify"?"VERIFY_INTENT":"REVOKE_INTENT",operationId,userId,adminId,verificationAt,reviewHash});
    if(mode==="verify")await tx.user.update({where:{id:userId},data:{emailVerifiedAt:now}});
    else{
      await tx.user.update({where:{id:userId},data:{emailVerifiedAt:null,tokenVersion:{increment:1}}});
      await tx.authSession.updateMany({where:{userId,revokedAt:null},data:{revokedAt:now}});
    }
    return {status:mode==="verify"?"TEST_VERIFIED":"TEST_VERIFICATION_REVOKED",userId,event:{action:mode==="verify"?"VERIFIED":"REVOKED",operationId,userId,adminId,verificationAt,reviewHash} as VerificationEvent};
  },{isolationLevel:"Serializable",timeout:30000});
  if("event" in result&&result.event)audit.append(result.event);
  return {status:result.status,userId:result.userId};
}
