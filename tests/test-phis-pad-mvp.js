// Synthetic-only smoke test for site/dev/phis-automation-mvp.html
// Run: node tests/test-phis-pad-mvp.js
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
(async()=>{
 const html=fs.readFileSync(path.join(__dirname,'../site/dev/phis-automation-mvp.html'),'utf8');
 const match=html.match(/<script>([\s\S]*?)<\/script>/);
 assert(match,'inline script exists');
 new vm.Script(match[1],{filename:'phis-automation-mvp.js'});
 const idMatches=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 const nodes=new Map(idMatches.map(id=>[id,{value:'',textContent:'',innerHTML:'',disabled:false,files:[]}]));
 const $=id=>{assert(nodes.has(id),'DOM id '+id);return nodes.get(id);};
 const stored=new Map();let downloads=0;
 const browser={
  document:{getElementById:$,createElement:()=>({click(){downloads++;},href:'',download:''})},
  localStorage:{getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)},
  URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},
  Blob,Date,JSON,Error,Set,Map,Array,Boolean,Object,String,Number,RegExp,
  crypto:{randomUUID:()=> 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'},
  setTimeout(){},confirm(){return true;}
 };
 vm.runInNewContext(match[1],browser,{timeout:2000});
 const uuid='11111111-1111-4111-8111-111111111111';
 const names=[['김테스트','1955-03-12'],['이가상','1960-05-20'],['박연습','1958-09-15']];
 const jobs=names.map((p,i)=>({jobId:'sim-job-v7-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa'+i,patient:{name:p[0],birth:p[1]},memo:'TEST_V8_00'+(i+1)+'\n가상 테스트 메모'}));
 const batch={schemaVersion:1,environment:'PHIS_SIMULATOR_ONLY',batchVersion:7,batchId:'sim-batch-v7-'+uuid,jobs};
 const file=v=>({size:JSON.stringify(v).length,text:async()=>JSON.stringify(v)});
 $('job-file').files=[file(batch)];await $('job-file').onchange();
 assert.match($('job-status').textContent,/복원 완료/);
 const one={index:1,patient:'김테스트',jobId:jobs[0].jobId,ok:true,status:'INTEGRATION_VERIFIED',recordId:'sim-visit-000001'};
 const two={index:2,patient:'이가상',jobId:jobs[1].jobId,ok:false,status:'JOB_FAILED'};
 const stopped={test:'PHIS_SIM_V7_RESUME',ok:false,status:'BATCH_STOPPED',batchId:batch.batchId,total:3,passed:1,created:1,resumed:0,failed:1,remaining:1,halted:true,results:[one,two]};
 $('result-text').value=JSON.stringify(stopped);$('verify').onclick();
 assert.equal($('passed').textContent,1);
 assert.equal($('failed').textContent,1);
 assert.equal($('remaining').textContent,1);
 assert.equal($('retry').disabled,false);
 $('retry').onclick();assert(downloads>0,'retry JSON was downloaded');
 const retryBatch={...batch,batchId:'sim-batch-v7-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',jobs:jobs.slice(1)};
 $('retry-file').files=[file(retryBatch)];await $('retry-file').onchange();
 assert.match($('retry-status').textContent,/불러오기 완료/);
 const completed={test:'PHIS_SIM_V7_RESUME',ok:true,status:'BATCH_RESUMED_VERIFIED',batchId:retryBatch.batchId,total:2,passed:2,created:2,resumed:0,failed:0,remaining:0,halted:false,results:jobs.slice(1).map((j,i)=>({index:i+1,patient:j.patient.name,jobId:j.jobId,ok:true,status:'INTEGRATION_VERIFIED',recordId:'sim-visit-00000'+(i+2)}))};
 $('retry-result').value=JSON.stringify(completed);$('merge').onclick();
 assert.equal($('passed').textContent,3);
 assert.equal($('failed').textContent,0);
 assert.equal($('remaining').textContent,0);
 assert.equal($('retry').disabled,true);
 assert.match($('retry-status').textContent,/전체 3건 완료/);
 assert.equal(JSON.parse(stored.get('vhm-phis-synthetic-mvp-v1'))[0].kind,'재처리 병합');
 // Reject truncated JSON, mismatched batch, and real patient information
 $('result-text').value='{"test":';$('verify').onclick();
 assert.match($('status').textContent,/검증 실패/);
 const wrong={...batch,batchId:'sim-batch-v7-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'};
 $('job-file').files=[file(wrong)];await $('job-file').onchange();
 $('result-text').value=JSON.stringify(stopped);$('verify').onclick();
 assert.match($('status').textContent,/검증 실패/);
 const sensitive={...batch,jobs:[{...jobs[0],patient:{name:'실제대상자',birth:'1950-01-01'}}]};
 $('job-file').files=[file(sensitive)];await $('job-file').onchange();
 assert.match($('job-status').textContent,/오류/);
 console.log('PHIS synthetic-only MVP smoke: PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
