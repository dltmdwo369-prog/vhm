/* VHM WorkOS → PAD handoff contract: synthetic-only validation. No decryption, transfer, PHIS access or DOM actions. */
'use strict';
const FIXTURE_NUMBERS=Object.freeze(['00000001','00000002','00000003']);
const EXPECTED_KEYS=['consultationDate','environment','jobId','memo','schemaVersion','target'];
const fail=code=>{const e=new Error(code);e.code=code;throw e;};
const sortedKeys=o=>Object.keys(o).sort();
const exact=(o,keys)=>o && typeof o==='object' && !Array.isArray(o) && JSON.stringify(sortedKeys(o))===JSON.stringify([...keys].sort());
const validDate=s=>{
 if(typeof s!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s))return false;
 const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===s;
};
function validateSyntheticJob(job){
 if(!exact(job,EXPECTED_KEYS)||job.schemaVersion!==1||job.environment!=='PHIS_SIMULATOR_ONLY')fail('INVALID_SCHEMA');
 if(typeof job.jobId!=='string'||!/^sim-job-workos-[a-zA-Z0-9-]{1,32}$/.test(job.jobId))fail('INVALID_JOB_ID');
 if(!exact(job.target,['registrationNumber'])||!FIXTURE_NUMBERS.includes(job.target.registrationNumber))fail('SYNTHETIC_TARGET_ONLY');
 if(!validDate(job.consultationDate))fail('INVALID_DATE');
 if(!exact(job.memo,['text'])||typeof job.memo.text!=='string'||!job.memo.text.trim()||job.memo.text.length>100000||(!/^TEST_WORKOS_[0-9]{3}/.test(job.memo.text)||job.memo.text.length<=15))fail('SYNTHETIC_MEMO_ONLY');
 if(/\u0000/.test(job.memo.text)||/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(job.memo.text))fail('INVALID_MEMO_ENCODING');
 // Keep the memo byte-for-byte semantically unchanged: no trim, newline normalization or recoding.
 return Object.freeze({schemaVersion:1,environment:job.environment,jobId:job.jobId,
  target:Object.freeze({registrationNumber:job.target.registrationNumber}),
  consultationDate:job.consultationDate,memo:Object.freeze({text:job.memo.text})});
}
function planSyntheticJob(job,{matches=0,duplicate=false,uiMatch=false}={}){
 const accepted=validateSyntheticJob(job);
 if(!Number.isInteger(matches)||matches!==1||!uiMatch)return Object.freeze({status:'HALTED',reason:'TARGET_NOT_UNIQUELY_CONFIRMED',jobId:accepted.jobId});
 if(duplicate)return Object.freeze({status:'HALTED',reason:'POSSIBLE_DUPLICATE',jobId:accepted.jobId});
 return Object.freeze({status:'DRAFT_REVIEW',jobId:accepted.jobId,needsHumanApproval:true});
}
module.exports=Object.freeze({validateSyntheticJob,planSyntheticJob,FIXTURE_NUMBERS});
