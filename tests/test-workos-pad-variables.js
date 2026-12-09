// WorkOS → PAD flat variable JSON synthetic-only regression.
'use strict';
const assert=require('node:assert/strict');
const {exportSyntheticPadVariables,importSyntheticPadVariables,verifyExportRoundTrip}=require('../_dev/phis-simulator/workos-pad-variables');
const {createSyntheticWorkflow}=require('../_dev/phis-simulator/workos-review-readback');
const text='TEST_WORKOS_001\r\n가상 기록: 한글 ① 😀 \t!!\n둘째 줄 끝\r\n';
const input={plainText:text,registrationNumber:'00000001',consultationDate:'2026-12-10',jobId:'sim-job-workos-0001'};
const flat=exportSyntheticPadVariables(input);
assert.deepEqual(Object.keys(flat),['schemaVersion','environment','jobId','registrationNumber','consultationDate','testMemo','memoSha256']);
const json=JSON.stringify(flat);
const mapped=verifyExportRoundTrip(text,json);
assert.equal(mapped.job.memo.text,text);
assert.equal(importSyntheticPadVariables(JSON.parse(json)).memoSha256,flat.memoSha256);
assert.deepEqual(Buffer.from(mapped.job.memo.text,'utf8'),Buffer.from(text,'utf8'));
const workflow=createSyntheticWorkflow({store:new Map(),job:mapped.job,matchCount:1,uiMatches:true});
assert.equal(workflow.getState().status,'DRAFT_REVIEW');
assert.throws(()=>workflow.simulateSave(),{code:'NOT_APPROVED'});
assert.throws(()=>verifyExportRoundTrip(text+'!',json),{code:'MEMO_ROUNDTRIP_MISMATCH'});
for(const edited of [
 {...flat,testMemo:text.replace('\r\n','\n')},
 {...flat,testMemo:text+' '},
 {...flat,testMemo:text.normalize('NFKC')},
 {...flat,memoSha256:'0'.repeat(64)}
])assert.throws(()=>importSyntheticPadVariables(edited),{code:'MEMO_INTEGRITY_MISMATCH'});
for(const bad of [
 {...flat,environment:'PHIS_PRODUCTION'},
 {...flat,registrationNumber:'12345678'},
 {...flat,extra:'sensitive'},
 {...flat,registrationNumber:1},
])assert.throws(()=>importSyntheticPadVariables(bad));
for(const invalid of ['', '{', '[1,2]'])assert.throws(()=>verifyExportRoundTrip(text,invalid));
console.log('PASS synthetic PAD variables: strict import/export, UTF-8/LF/CRLF, integrity and environment gates, no auto-save');
