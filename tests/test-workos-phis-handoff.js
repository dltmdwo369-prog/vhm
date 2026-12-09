// Synthetic-only WorkOS → PAD handoff regression.
'use strict';
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {validateSyntheticJob,planSyntheticJob}=require('../_dev/phis-simulator/workos-handoff-contract');
const sha=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
const job={
 schemaVersion:1,environment:'PHIS_SIMULATOR_ONLY',jobId:'sim-job-workos-0001',
 target:{registrationNumber:'00000001'},consultationDate:'2026-12-10',
 memo:{text:'TEST_WORKOS_001\n혈압·복약 확인 / 가상 상담기록! @#$%\r\n한글과 특수문자: ① ❤️ 😀 \\ / \t 끝\n'}
};
const restored=validateSyntheticJob(job);
assert.equal(restored.memo.text,job.memo.text);
assert.equal(sha(restored.memo.text),sha(job.memo.text),'memo must remain UTF-8 hash identical');
assert.equal(Buffer.compare(Buffer.from(restored.memo.text),Buffer.from(job.memo.text)),0);
assert.equal(planSyntheticJob(job,{matches:1,duplicate:false,uiMatch:true}).status,'DRAFT_REVIEW');
assert.equal(planSyntheticJob(job,{matches:0,duplicate:false,uiMatch:true}).status,'HALTED');
assert.equal(planSyntheticJob(job,{matches:2,duplicate:false,uiMatch:true}).reason,'TARGET_NOT_UNIQUELY_CONFIRMED');
assert.equal(planSyntheticJob(job,{matches:1,duplicate:false,uiMatch:false}).status,'HALTED');
assert.equal(planSyntheticJob(job,{matches:1,duplicate:true,uiMatch:true}).reason,'POSSIBLE_DUPLICATE');
const invalid=[
 [{...job,environment:'PHIS_PRODUCTION'},'INVALID_SCHEMA'],
 [{...job,target:{registrationNumber:'12345678'}},'SYNTHETIC_TARGET_ONLY'],
 [{...job,target:{registrationNumber:'00000001',patientName:'아무개'}},'SYNTHETIC_TARGET_ONLY'],
 [{...job,consultationDate:'2026-02-30'},'INVALID_DATE'],
 [{...job,memo:{text:'실제 기록 테스트'}},'SYNTHETIC_MEMO_ONLY'],
 [{...job,memo:{text:'TEST_WORKOS_'}},'SYNTHETIC_MEMO_ONLY'],
 [{...job,jobId:'real-job-1'},'INVALID_JOB_ID'],
 [{...job,extra:'leak'},'INVALID_SCHEMA'],
 [{...job,memo:{text:'TEST_WORKOS_001\u0000'}},'INVALID_MEMO_ENCODING'],
 [{...job,memo:{text:'TEST_WORKOS_001\ud800'}},'INVALID_MEMO_ENCODING']
];
for(const [payload,code] of invalid)assert.throws(()=>validateSyntheticJob(payload),{code});
console.log('PASS: synthetic WorkOS handoff, UTF-8 memo preservation, duplicate/mismatch stops, schema and privacy gates');
