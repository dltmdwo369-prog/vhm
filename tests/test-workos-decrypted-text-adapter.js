// Synthetic-only adapter tests. Never uses real .vhmx files or patient data.
'use strict';
const assert=require('node:assert/strict');
const {fromDecryptedSyntheticText,verifyMemoRoundTrip}=require('../_dev/phis-simulator/workos-decrypted-text-adapter');
const {createSyntheticWorkflow}=require('../_dev/phis-simulator/workos-review-readback');
const original='TEST_WORKOS_001\r\n가상 방문상담: 한글 가나다 · 특수문자 ① © € &<> \\ / ! \t\n이모지 😀\n끝\r\n';
const params={plainText:original,registrationNumber:'00000001',consultationDate:'2026-12-10',jobId:'sim-job-workos-0001'};
const mapped=fromDecryptedSyntheticText(params);
assert.equal(mapped.job.memo.text,original);
assert.equal(Buffer.compare(Buffer.from(mapped.job.memo.text,'utf8'),Buffer.from(original,'utf8')),0);
assert.equal(verifyMemoRoundTrip(original,mapped.job).memoSha256,mapped.memoSha256);
const store=new Map();const flow=createSyntheticWorkflow({store,job:mapped.job,matchCount:1,uiMatches:true});
const review=flow.preview();assert.equal(review.memoText,original);
assert.equal(flow.approve({confirmed:true,registrationNumber:review.registrationNumber,consultationDate:review.consultationDate,memoHash:review.memoHash}).status,'APPROVED_TO_SAVE');
assert.equal(store.size,0,'no save before explicit call');
assert.equal(flow.simulateSave().status,'SAVED_UNVERIFIED');
assert.equal(flow.verify(store.get(params.jobId)).status,'VERIFIED');
const bad=[
 [{...params,plainText:undefined},'PLAINTEXT_REQUIRED'],
 [{...params,registrationNumber:undefined},'IDENTITY_FIELDS_REQUIRED'],
 [{...params,consultationDate:undefined},'IDENTITY_FIELDS_REQUIRED'],
 [{...params,jobId:undefined},'IDENTITY_FIELDS_REQUIRED'],
 [{...params,registrationNumber:'12345678'},'SYNTHETIC_TARGET_ONLY'],
 [{...params,plainText:'실제 상담 메모'},'SYNTHETIC_MEMO_ONLY'],
 [{...params,plainText:original+'\u0000'},'INVALID_MEMO_ENCODING']
];
for(const [args,code] of bad)assert.throws(()=>fromDecryptedSyntheticText(args),{code});
for(const mutated of [original.replace('\r\n','\n'),original.normalize('NFKC'),original.slice(0,-2),original+' ']){
 assert.throws(()=>verifyMemoRoundTrip(original,{...mapped.job,memo:{text:mutated}}),{code:'MEMO_ROUNDTRIP_MISMATCH'});
}
assert.throws(()=>verifyMemoRoundTrip(original, {...mapped.job,target:{registrationNumber:'87654321'}}),{code:'SYNTHETIC_TARGET_ONLY'});
console.log('PASS synthetic decrypted-text adapter: exact CRLF/LF Unicode, separate metadata, handoff->review->mock save->readback, unsafe data rejected');
