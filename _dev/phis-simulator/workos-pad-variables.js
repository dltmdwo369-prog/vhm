/* Synthetic-only PAD variable payload; no PHIS calls, file transfer, or .vhmx handling. */
'use strict';
const {validateSyntheticJob}=require('./workos-handoff-contract');
const {fromDecryptedSyntheticText,verifyMemoRoundTrip}=require('./workos-decrypted-text-adapter');
const crypto=require('node:crypto');
const fail=code=>{const e=new Error(code);e.code=code;throw e;};
const hash=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
const keys=Object.freeze(['environment','schemaVersion','jobId','registrationNumber','consultationDate','testMemo','memoSha256']);
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
function exportSyntheticPadVariables(input){
 const {job,memoSha256}=fromDecryptedSyntheticText(input);
 return Object.freeze({
  schemaVersion:1,environment:'PHIS_SIMULATOR_ONLY',
  jobId:job.jobId,registrationNumber:job.target.registrationNumber,
  consultationDate:job.consultationDate,
  testMemo:job.memo.text,memoSha256
 });
}
function importSyntheticPadVariables(payload){
 if(!isObject(payload)||Object.keys(payload).length!==keys.length||
    keys.some(k=>!Object.prototype.hasOwnProperty.call(payload,k)))fail('INVALID_PAD_VARIABLE_SCHEMA');
 if(payload.schemaVersion!==1||payload.environment!=='PHIS_SIMULATOR_ONLY')fail('WRONG_ENVIRONMENT');
 if(typeof payload.testMemo!=='string'||typeof payload.memoSha256!=='string'||
    !/^[a-f0-9]{64}$/.test(payload.memoSha256))fail('INVALID_PAD_VARIABLE_SCHEMA');
 const job=validateSyntheticJob({
  schemaVersion:payload.schemaVersion,environment:payload.environment,
  jobId:payload.jobId,target:{registrationNumber:payload.registrationNumber},
  consultationDate:payload.consultationDate,memo:{text:payload.testMemo}
 });
 if(hash(job.memo.text)!==payload.memoSha256)fail('MEMO_INTEGRITY_MISMATCH');
 return Object.freeze({job,memoSha256:payload.memoSha256});
}
/** Re-import JSON serialized as UTF-8 before using it as a PAD input. */
function verifyExportRoundTrip(original,payloadJSON){
 if(typeof payloadJSON!=='string')fail('INVALID_JSON');
 let data;
 try{data=JSON.parse(payloadJSON);}catch{fail('INVALID_JSON');}
 const result=importSyntheticPadVariables(data);
 verifyMemoRoundTrip(original,result.job);
 return result;
}
module.exports=Object.freeze({exportSyntheticPadVariables,importSyntheticPadVariables,verifyExportRoundTrip});
