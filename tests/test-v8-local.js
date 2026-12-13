const {chromium}=require('playwright');
const fs=require('node:fs'), assert=require('node:assert/strict');
const dir='_dev/phis-simulator/';
const pad='('+fs.readFileSync(dir+'pad-v8.js','utf8')+')()';
const data=fs.readFileSync(dir+'synthetic.json','utf8');
assert.equal(data,require('../'+dir+'v8'));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VHM_CHROMIUM||'/usr/bin/chromium'});
 try {
 const p=await browser.newPage();
 const base='http://127.0.0.1:8787/phis-simulator';
 const run=async(code,count,script=pad)=>{
   const result=JSON.parse(await p.evaluate(script));
   assert.equal(result.status,code);
   assert.equal(await p.evaluate(()=>PHIS_SIMULATOR.listRecords().length),count);
   assert.equal(result.ok,code==='INTEGRATION_VERIFIED');
   assert(!JSON.stringify(result).includes('TEST_WORKOS'));
   console.log(new Date().toISOString(),'PASS',code,'stored',count,'created',result.created,'resumed',result.resumed);
   return result;
 };
 await p.goto(base);
 await run('WRONG_ENVIRONMENT',0);
 await p.goto(base+'/v8');
 await run('FILE_REQUIRED',0,'VHM_V8.run()');
 const upload=async(raw,status)=>{
   await p.setInputFiles('#batch-file',{name:'batch.json',mimeType:'application/json',buffer:Buffer.from(raw)});
   await p.waitForFunction(s=>document.querySelector('#audit-v8').textContent.trim().endsWith(s),status,{timeout:3000});
   console.log('PASS upload',status);
 };
 await upload(data,'READY');
 await upload('{','INVALID_JSON');
 await run('FILE_REQUIRED',0);
 for(const bad of [data.replace('상담','편집'),data.replace('김테스트','이가상'),data.replace('{','{"jobs":[],'),data.replace('"memo"','"missing"')]){
   await upload(bad,'BATCH_INTEGRITY_FAILED');
   await run('FILE_REQUIRED',0);
 }
 await upload(data,'READY');
 await p.selectOption('#simulation-scenario','duplicate');
 await run('TARGET_UNCONFIRMED',0);
 await p.selectOption('#simulation-scenario','normal');
 await p.selectOption('#simulation-save-mode','fail');
 await run('SAVE_FAILED',0);
 await p.selectOption('#simulation-save-mode','readback-mismatch');
 await run('READBACK_FAILED',1);
 await p.selectOption('#simulation-save-mode','normal');
 assert.equal((await run('INTEGRATION_VERIFIED',3)).resumed,1);
 assert.equal((await run('INTEGRATION_VERIFIED',3)).resumed,3);
 for(const [field,value,status] of [['visit-memo','TEST_OTHER','JOB_CONFLICT'],['job-id','sim-job-other','POSSIBLE_DUPLICATE']]){
   await p.reload();
   await p.evaluate(([field,value])=>{
     document.getElementById('btn-save-visit').addEventListener('click',()=>{
       document.getElementById(field).value=value;
     },{capture:true,once:true});
   },[field,value]);
   await run('READBACK_FAILED',1);
   await run(status,1);
 }
 await p.reload();
 assert.equal((await run('INTEGRATION_VERIFIED',3)).created,3);
 assert.deepEqual(await p.evaluate(()=>PHIS_SIMULATOR.listRecords().map(x=>x.memo)),JSON.parse(data).jobs.map(x=>x.memo));
 assert(!(await p.textContent('#audit-v8')).includes('TEST_WORKOS'));
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
