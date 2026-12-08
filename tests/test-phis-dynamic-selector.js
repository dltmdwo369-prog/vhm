// Synthetic local-only DOM selector test. Never touches an actual PHIS page.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
(async()=>{
 const source=fs.readFileSync(path.resolve(__dirname,'../_dev/phis-simulator/dynamic-subwindow-fixture.html'),'utf8');
 const served=fs.readFileSync(path.resolve(__dirname,'../site/dev/dynamic-subwindow-fixture.html'),'utf8');
 assert.equal(source,served,'local and hosted fixture must stay identical');
 const browser=await chromium.launch({executablePath:process.env.VHM_CHROMIUM||'/usr/bin/chromium',headless:true});
 try{
  const page=await browser.newPage();const requests=[],errors=[];
  page.on('request',r=>{if(!r.url().startsWith('file:'))requests.push(r.url());});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('file://'+path.resolve(__dirname,'../_dev/phis-simulator/dynamic-subwindow-fixture.html'));
  for(const n of [1,2,3,1]){
   await page.locator('#switch-'+n).click();
   await page.locator('#run-check').click();
   const result=await page.evaluate(()=>window.SYNTHETIC_SELECTOR_FIXTURE.test());
   assert.equal(result.currentId,'mf_wdc_main_subWindow'+n+'_wframe_wfm_trprSrch_regNo');
   assert.equal(result.fixedSubWindow1,n===1,'fixed full ID must fail when subWindow changes');
   assert.equal(result.stableUnique,true,'prefix/suffix selector should match exactly once');
   assert.equal(result.stableCount,1);
   assert.equal(result.matchedId,result.currentId);
  }
  // Ambiguous matches must not be treated as unique. Never select an arbitrary match.
  const ambiguity=await page.evaluate(()=>{
   const el=document.querySelector('#input-holder input');
   const duplicate=el.cloneNode(true);duplicate.id=el.id.replace('subWindow1','subWindow2');
   document.querySelector('#input-holder').append(duplicate);
   return window.SYNTHETIC_SELECTOR_FIXTURE.test();
  });
  assert.equal(ambiguity.stableUnique,false);
  assert.equal(ambiguity.stableCount,2);
  assert.equal(ambiguity.matchedId,null);
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  console.log('PASS: fixed ID fails on changing windows, stable prefix/suffix uniquely finds 1/2/3; ambiguous matches rejected; no external requests');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
