/* Synthetic-only WorkOS review → simulated save → independent readback.
 * Not a PHIS connector, not an authorization mechanism. No network, browser or filesystem I/O. */
'use strict';
const crypto=require('node:crypto');
const {validateSyntheticJob,planSyntheticJob}=require('./workos-handoff-contract');
const sha=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
const stop=(code)=>{const e=new Error(code);e.code=code;throw e;};
const snapshot=r=>Object.freeze({jobId:r.jobId,registrationNumber:r.registrationNumber,consultationDate:r.consultationDate,memoHash:r.memoHash});
function createSyntheticWorkflow({store,job,matchCount,uiMatches,existingRecord=false}){
 if(!store||typeof store.get!=='function'||typeof store.set!=='function')stop('INVALID_SIMULATED_STORE');
 const accepted=validateSyntheticJob(job);
 const plan=planSyntheticJob(accepted,{matches:matchCount,uiMatch:uiMatches,duplicate:existingRecord||store.has(accepted.jobId)});
 let state=plan.status,reason=plan.reason||null;
 const fingerprint=sha(accepted.memo.text);
 const expected=Object.freeze({jobId:accepted.jobId,registrationNumber:accepted.target.registrationNumber,consultationDate:accepted.consultationDate,memoHash:fingerprint});
 let saveId=null;
 function halt(code){state='HALTED';reason=code;return getState();}
 function getState(){return Object.freeze({status:state,reason,jobId:accepted.jobId,needsHumanApproval:state==='DRAFT_REVIEW',savedRecordId:saveId});}
 function preview(){if(state!=='DRAFT_REVIEW')stop('NOT_READY_FOR_REVIEW');return Object.freeze({...expected, memoText:accepted.memo.text});}
 function approve(review){
  if(state!=='DRAFT_REVIEW')stop('NOT_READY_FOR_REVIEW');
  if(!review||review.confirmed!==true||review.registrationNumber!==expected.registrationNumber||review.consultationDate!==expected.consultationDate||review.memoHash!==expected.memoHash)return halt('REVIEW_MISMATCH');
  if(store.has(expected.jobId))return halt('POSSIBLE_DUPLICATE');
  state='APPROVED_TO_SAVE';return getState();
 }
 function simulateSave(){
  if(state!=='APPROVED_TO_SAVE')stop('NOT_APPROVED');
  if(store.has(expected.jobId))return halt('POSSIBLE_DUPLICATE');
  // This is a mock store only. Does not click buttons or create PHIS records.
  const syntheticRecord=Object.freeze({...expected,recordId:'sim-record-'+expected.jobId,memoText:accepted.memo.text});
  store.set(expected.jobId,syntheticRecord);
  saveId=syntheticRecord.recordId;state='SAVED_UNVERIFIED';return getState();
 }
 function verify(readback){
  if(state!=='SAVED_UNVERIFIED')stop('NOT_SAVED');
  // The caller supplies a separately read result. Don't trust a save acknowledgement.
  if(!readback||readback.recordId!==saveId||readback.jobId!==expected.jobId||
     readback.registrationNumber!==expected.registrationNumber||
     readback.consultationDate!==expected.consultationDate||
     typeof readback.memoText!=='string' ||sha(readback.memoText)!==expected.memoHash||
     readback.memoText!==accepted.memo.text)return halt('READBACK_MISMATCH');
  state='VERIFIED';return getState();
 }
 return Object.freeze({getState,preview,approve,simulateSave,verify});
}
module.exports=Object.freeze({createSyntheticWorkflow,snapshot,sha});
