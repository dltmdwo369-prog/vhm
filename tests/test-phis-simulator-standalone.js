// Real file:// navigation, one file with no sibling assets. Synthetic information only.
const {chromium} = require('playwright');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {pathToFileURL} = require('node:url'), assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const root = path.join(__dirname,'..');
let checks = 0;
const check = (name, ok) => { assert.ok(ok,name); console.log('PASS standalone '+name); checks++; };
const artifact = path.join(root,'_dev/phis-simulator/phis-simulator-standalone.html');
const html = fs.readFileSync(artifact,'utf8');
check('generated file matches current original sources',spawnSync(process.execPath,[path.join(root,'_dev/build_phis_standalone.cjs'),'--check']).status===0);
const folder = fs.mkdtempSync(path.join(os.tmpdir(),'vhm standalone 한글 '));
const file = path.join(folder,'phis-simulator-standalone.html');fs.copyFileSync(artifact,file);
(async()=>{
 let browser;
 try {
  browser = await chromium.launch({executablePath:process.env.VHM_STANDALONE_BROWSER||process.env.VHM_CHROMIUM||'/usr/bin/chromium'});
  const context = await browser.newContext({viewport:{width:1440,height:1000}});
  const page = await context.newPage(), errors=[], requests=[], dialogs=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs.push(d.message());d.dismiss();});
  await page.route('**/*',r=>{if(r.request().url()===pathToFileURL(file).href)r.continue();else{requests.push(r.request().url());r.abort();}});
  await page.addInitScript(()=>{
   window.forbiddenCalls=0;
   for(const name of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(window,name,{configurable:true,get(){window.forbiddenCalls++;throw Error('Forbidden persistence');}});
   for(const name of ['fetch','XMLHttpRequest','WebSocket','EventSource'])Object.defineProperty(window,name,{configurable:true,value:()=>{window.forbiddenCalls++;throw Error('Forbidden transport');}});
   navigator.sendBeacon=()=>{window.forbiddenCalls++;return false;};
   window.cspErrors=[];document.addEventListener('securitypolicyviolation',e=>window.cspErrors.push(e.violatedDirective));
  });
  await page.goto(pathToFileURL(file).href);
  const state = ()=>page.locator('#automation-status').textContent();
  const count = ()=>page.evaluate(()=>PHIS_SIMULATOR.listRecords().length);
  const pad = ()=>page.evaluate(()=>eval(document.querySelector('#pad-javascript-example').value+'\nExecuteScript();')).then(JSON.parse);
  const search = async(name='김테스트',birth='1955-03-12')=>{await page.fill('#search-name',name);await page.fill('#search-birth',birth);await page.click('#btn-search');};
  const open = async(native=false)=>{await page.locator('#search-results [data-patient-id]').click();if(native)await page.click('#patient-detail',{button:'right'});else await page.locator('#patient-detail').dispatchEvent('contextmenu');await page.click('#menu-visit-service');};
  const draft = async(memo,id)=>page.evaluate(({memo,id})=>{for(const [key,value] of [['visit-memo',memo],['job-id',id]]){const el=document.getElementById(key);el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}}, {memo,id});
  check('file directly opens and enables virtual controls',await state()==='READY'&&await page.locator('#simulator-controls').isEnabled());
  check('fixed automation IDs occur once',await page.evaluate(()=>['tab-patients','search-name','search-birth','btn-search','search-results','patient-detail','menu-visit-service','visit-memo','btn-save-visit','automation-status'].every(id=>document.querySelectorAll('#'+id).length===1)));
  check('all resources inline and nothing else loaded',await page.locator('script[src],link[href],iframe,img,object').count()===0&&await page.evaluate(()=>performance.getEntriesByType('resource').length===0));
  check('CSP blocks network and permits only hashed scripts/styles',await page.evaluate(()=>{const c=document.querySelector('[http-equiv="Content-Security-Policy"]').content;return c.includes("connect-src 'none'")&&c.includes("script-src 'sha256-")&&!c.includes('unsafe-inline');}));
  check('embedded PAD example exactly matches shared example',await page.locator('#pad-javascript-example').inputValue()===fs.readFileSync(path.join(root,'_dev/phis-simulator/pad-example.js'),'utf8'));
  await page.locator('#pad-javascript-example').evaluate(el=>el.closest('details').open=true);await page.click('#btn-select-pad-example');
  check('code can be selected without clipboard permissions',await page.locator('#pad-javascript-example').evaluate(el=>el.selectionStart===0&&el.selectionEnd===el.value.length));
  await search();check('exact synthetic target is found',await page.locator('#search-results [data-patient-id]').count()===1&&await state()==='MATCH_FOUND');
  await open(true);check('native right click opens visit form',await page.locator('#visit-panel').isVisible());
  const memo='혈압 측정 및 복약 상태 확인. 저염식 교육 실시.\n<img src=x onerror=alert(1)>';
  await draft(memo,'sim-job-standalone-001');await page.click('#btn-save-visit');
  check('value/input/change produce verified save with literal original text',await state()==='SAVED'&&await page.locator('#saved-visit-memo').textContent()===memo&&await page.locator('#record-readback').getAttribute('data-verified')==='true'&&await page.locator('img').count()===0);
  const first=await page.evaluate(()=>PHIS_SIMULATOR.getRecord('sim-job-standalone-001'));
  await page.fill('#lookup-job-id',first.jobId);await page.click('#btn-readback');
  check('job lookup returns same virtual record',await state()==='READBACK_OK'&&await page.locator('#saved-record-id').textContent()===first.id);
  await page.click('#btn-save-visit');check('duplicate save reuses record',await count()===1&&await page.locator('#automation-status').getAttribute('data-idempotent')==='true');
  await draft('가상 변경',first.jobId);await page.click('#btn-save-visit');check('conflicting duplicate cannot overwrite original',await state()==='JOB_CONFLICT'&&await page.evaluate(id=>PHIS_SIMULATOR.getRecord(id).memo,first.jobId)===memo);
  await search('김테스트','1960-05-20');check('wrong birth never matches',await state()==='NO_MATCH');
  await page.selectOption('#simulation-scenario','same-name');await search('김테스트','1960-05-20');check('same-name targets distinguished by exact birth',await page.locator('#search-results [data-patient-id]').getAttribute('data-patient-id')==='sim-patient-002');
  await page.selectOption('#simulation-scenario','duplicate');await search();check('multiple exact identities block selection/save',await state()==='AMBIGUOUS_MATCH'&&await page.locator('#search-results button:disabled').count()===2&&await page.locator('#btn-save-visit').isDisabled());
  let result=await pad();check('PAD script stops on ambiguity',!result.ok&&result.status==='AMBIGUOUS_MATCH');
  await page.click('#btn-reset-simulator');result=await pad();check('embedded DOM-only PAD flow verifies save and duplicate safety',result.ok&&result.readbackVerified&&result.duplicateSafe&&await count()===1);
  const repeated=await pad();check('repeating full PAD flow preserves one record',repeated.ok&&repeated.recordId===result.recordId&&await count()===1);
  await page.click('#btn-reset-simulator');await page.selectOption('#simulation-save-mode','fail');result=await pad();check('failed write never reports success',!result.ok&&result.status==='SAVE_FAILED'&&await count()===0);
  await page.selectOption('#simulation-save-mode','readback-mismatch');result=await pad();check('mismatched readback never reports success',!result.ok&&result.status==='READBACK_FAILED');
  await page.selectOption('#simulation-save-mode','normal');result=await pad();check('retry verifies stored record without duplication',result.ok&&await count()===1);
  for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:900});await page.locator('#patient-detail').scrollIntoViewIfNeeded();await page.click('#patient-detail',{button:'right'});
   check('layout and context menu fit '+width+'px',await page.evaluate(()=>{const r=document.querySelector('#patient-context-menu').getBoundingClientRect();return document.documentElement.scrollWidth<=innerWidth&&r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;}));await page.keyboard.press('Escape');
  }
  await page.screenshot({path:'/tmp/vhm-phis-standalone.png',fullPage:true});
  check('no transport, persistence, external requests, dialogs, errors or CSP violations',await page.evaluate(()=>forbiddenCalls===0&&cspErrors.length===0)&&requests.length===0&&errors.length===0&&dialogs.length===0);
  await page.reload();check('refresh discards virtual records',await count()===0);
  const fallback = await context.newPage();await fallback.addInitScript(()=>{window.structuredClone=undefined;Object.defineProperty(crypto,'randomUUID',{value:undefined,configurable:true});});await fallback.goto(pathToFileURL(file).href);await fallback.evaluate(()=>document.getElementById('btn-new-job').click());
  const fallbackResult=JSON.parse(await fallback.evaluate(fs.readFileSync(path.join(root,'_dev/phis-simulator/pad-example.js'),'utf8')+'\nExecuteScript();'));
  check('file works without randomUUID or structuredClone APIs',fallbackResult.ok&&await fallback.locator('#job-id').inputValue()==='sim-job-pad-kim-001');await fallback.close();
  const blocked = await context.newPage();await blocked.route('http://127.0.0.1:9876/standalone',r=>r.fulfill({contentType:'text/html',body:html}));await blocked.goto('http://127.0.0.1:9876/standalone');
  check('standalone cannot be enabled by serving it over HTTP',await blocked.locator('#simulator-controls').evaluate(el=>el.disabled)&&await blocked.locator('#automation-status').textContent()==='DEVELOPMENT_ONLY');
  check('PAD refuses HTTP copy of standalone',JSON.parse(await blocked.evaluate(fs.readFileSync(path.join(root,'_dev/phis-simulator/pad-example.js'),'utf8')+'\nExecuteScript();')).status==='WRONG_ENVIRONMENT');await blocked.close();
  check('folder contains only the portable HTML file',fs.readdirSync(folder).length===1);
  console.log('TOTAL '+checks+' standalone assertions passed');
 }finally{if(browser)await browser.close();fs.rmSync(folder,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
