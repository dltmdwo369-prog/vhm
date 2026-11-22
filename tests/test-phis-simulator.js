// Actual loopback development server + real Chromium DOM. Synthetic fixtures only.
const {chromium} = require('playwright');
const {spawn, spawnSync} = require('node:child_process');
const http = require('node:http');
const path = require('node:path'), fs = require('node:fs'), assert = require('node:assert/strict');
const ROOT = path.join(__dirname,'..');
let checks = 0;
const check = (name, ok) => { assert.ok(ok,name); console.log('PASS '+name); checks++; };
const required = ['tab-patients','search-name','search-birth','btn-search','search-results','patient-detail','menu-visit-service','visit-memo','btn-save-visit','automation-status'];
const example = '혈압 측정 및 복약 상태 확인. 저염식 교육 실시.';
const python = process.env.VHM_PYTHON || 'python3';
const command = path.join(ROOT,'_dev/serve_phis_simulator.py');
const disabled = spawnSync(python,[command,'--port','0'],{encoding:'utf8'});
check('server refuses to start without an explicit development flag',disabled.status===2&&disabled.stderr.includes('--development'));
const server = spawn(python,[command,'--development','--port','0'],{cwd:ROOT,stdio:['ignore','pipe','pipe']});
let serverOutput = '', serverErrors = '';
server.stderr.on('data',d => serverErrors+=d);
const basePromise = new Promise((resolve,reject) => {
 const timer=setTimeout(()=>reject(new Error('Development server startup timed out')),10000);
 server.stdout.on('data',d=>{serverOutput+=d;const m=/PHIS_SIMULATOR_URL=(http:\/\/127\.0\.0\.1:\d+)\/phis-simulator/.exec(serverOutput);if(m){clearTimeout(timer);resolve(m[1]);}});
 server.once('error',e=>{clearTimeout(timer);reject(e);});
 server.once('exit',code=>{clearTimeout(timer);reject(new Error('Development server exited: '+code));});
});
(async()=>{
 let browser;
 try{
  const base=await basePromise, url=base+'/phis-simulator';
  const response=await fetch(url),html=await response.text(),csp=response.headers.get('content-security-policy')||'';
  check('development URL and trailing slash serve the simulator',response.ok&&(await fetch(url+'/')).ok&&html.includes('enabled-by-local-development-server'));
  check('server disables network connections, framing, caching and referrer disclosure',csp.includes("connect-src 'none'")&&csp.includes("frame-ancestors 'none'")&&response.headers.get('cache-control')==='no-store'&&response.headers.get('referrer-policy')==='no-referrer');
  check('development server never serves operational app, config or source modules',(await Promise.all(['/','/config.js','/index.html','/site/index.html','/src/gcal-api.js','/phis-simulator/../config.js','/phis-simulator?name=real'].map(p=>fetch(base+p)))).every(r=>r.status===404));
  check('write API methods are unavailable',(await fetch(url,{method:'POST',body:'fake'})).status===405);
  check('unexpected Host and cross-origin requests are denied',await new Promise((resolve,reject)=>{const r=http.get(url,{headers:{Host:'outside.example.test'}},s=>{s.resume();resolve(s.statusCode===403);});r.on('error',reject);})&&(await fetch(url,{headers:{Origin:'https://outside.example.test'}})).status===403);
  check('simulator sources are excluded from production and the production route is absent',fs.readFileSync(path.join(ROOT,'_config.yml'),'utf8').includes('- _dev')&&!fs.existsSync(path.join(ROOT,'site/phis-simulator'))&&!fs.existsSync(path.join(ROOT,'phis-simulator'))&&!fs.readFileSync(path.join(ROOT,'index.html'),'utf8').includes('/phis-simulator'));
  browser=await chromium.launch({executablePath:process.env.VHM_CHROMIUM||'/usr/bin/chromium'});
  const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[],dialogs=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs.push(d.message());d.dismiss();});
  await page.route('**/*',r=>{if(r.request().url().startsWith(base+'/'))r.continue();else{external.push(r.request().url());r.abort();}});
  await page.addInitScript(()=>{
    window.persistenceCalls=0;window.transportCalls=0;
    for(const k of ['localStorage','sessionStorage','indexedDB'])Object.defineProperty(window,k,{configurable:true,get(){window.persistenceCalls++;throw new Error('Persistence is forbidden in the simulator');}});
    for(const k of ['fetch','XMLHttpRequest','WebSocket'])Object.defineProperty(window,k,{configurable:true,value:()=>{window.transportCalls++;throw new Error('Application transport is forbidden');}});
    navigator.sendBeacon=()=>{window.transportCalls++;return false;};
  });
  await page.goto(url);
  await page.waitForFunction(()=>document.querySelector('#automation-status').textContent==='READY');
  check('all required automation IDs exist once',await page.evaluate(ids=>ids.every(id=>document.querySelectorAll('#'+id).length===1),required));
  check('simulator exposes no operational authentication, consultation or PHIS queue module',await page.evaluate(()=>!window.VHM_AUTH&&!window.SERVER&&!window.CONSULTATIONS&&!window.PHIS));
  async function search(name='김테스트',birth='1955-03-12'){
    await page.evaluate(({name,birth})=>{
      for(const [id,value]of [['search-name',name],['search-birth',birth]]){const el=document.querySelector('#'+id);el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}
      document.querySelector('#btn-search').click();
    },{name,birth});
  }
  async function selectAndOpen(native=false){
    await page.evaluate(()=>document.querySelector('#search-results [data-patient-id]').click());
    if(native)await page.locator('#patient-detail').click({button:'right'});
    else await page.evaluate(()=>document.querySelector('#patient-detail').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:0,clientY:0})));
    await page.evaluate(()=>document.querySelector('#menu-visit-service').click());
  }
  async function setDraft(memo=example,jobId='sim-job-pad-001'){
    await page.evaluate(({memo,jobId})=>{
      for(const [id,value]of [['visit-memo',memo],['job-id',jobId]]){const el=document.querySelector('#'+id);el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}
    },{memo,jobId});
  }
  const state=()=>page.locator('#automation-status').textContent();
  const count=()=>page.evaluate(()=>PHIS_SIMULATOR.listRecords().length);
  const save=()=>page.evaluate(()=>document.querySelector('#btn-save-visit').click());
  await search();
  check('exact name and date return one selectable synthetic identity',await page.locator('#search-results').getAttribute('data-match-count')==='1'&&await page.locator('#search-results [data-patient-id="sim-patient-001"]').getAttribute('data-name')==='김테스트'&&await page.locator('#search-results [data-patient-id]').getAttribute('data-birth')==='1955-03-12');
  await selectAndOpen();
  check('JavaScript contextmenu and click open the visit entry',await page.locator('#visit-panel').isVisible()&&await page.locator('#patient-detail').getAttribute('data-patient-id')==='sim-patient-001'&&await state()==='EDITING');
  await setDraft();check('input/change events update textarea state',await page.locator('#memo-state').textContent().then(t=>t.startsWith(example.length+'자')));
  await save();
  check('DOM-only PAD flow produces SAVED only after matching readback',await state()==='SAVED'&&await page.locator('#record-readback').getAttribute('data-verified')==='true'&&await page.locator('#saved-visit-memo').textContent()===example&&await page.locator('#saved-patient-name').textContent()==='김테스트'&&await page.locator('#saved-patient-birth').textContent()==='1955-03-12');
  await page.screenshot({path:'/tmp/vhm-phis-simulator-desktop.png',fullPage:true});
  const first=await page.evaluate(()=>PHIS_SIMULATOR.getRecord('sim-job-pad-001'));
  check('record has simulation-only identifiers and exact content',first.type==='simulated-visit-service'&&first.id.startsWith('sim-visit-')&&first.environment==='development'&&first.memo===example);
  await page.evaluate(()=>{document.querySelector('#lookup-job-id').value='sim-job-pad-001';document.querySelector('#btn-readback').click();});
  check('a new lookup confirms the same generated record',await state()==='READBACK_OK'&&await page.locator('#record-readback').getAttribute('data-record-id')===first.id&&await page.locator('#saved-visit-memo').textContent()===example);
  await page.evaluate(()=>{for(let i=0;i<5;i++)document.querySelector('#btn-save-visit').click();});
  check('repeated saves reuse one ID and never create duplicate records',await count()===1&&await state()==='SAVED'&&await page.locator('#automation-status').getAttribute('data-idempotent')==='true'&&await page.locator('#record-readback').getAttribute('data-record-id')===first.id);
  await setDraft('가상 수정 내용','sim-job-pad-001');await save();
  check('same job with changed content is a conflict without overwriting',await state()==='JOB_CONFLICT'&&await count()===1&&await page.evaluate(()=>PHIS_SIMULATOR.getRecord('sim-job-pad-001').memo)===example);
  check('read APIs return copies rather than exposing mutable stored records',await page.evaluate(()=>{const r=PHIS_SIMULATOR.getRecord('sim-job-pad-001');r.memo='not stored';return PHIS_SIMULATOR.getRecord('sim-job-pad-001').memo!=='not stored';}));
  await setDraft('   ','sim-job-pad-empty');await save();check('blank memo cannot create a record',await state()==='VALIDATION_ERROR'&&await count()===1);
  await setDraft(example,'phis_real_job');await save();check('operational-looking job IDs are rejected',await state()==='VALIDATION_ERROR'&&await count()===1);
  await setDraft('가'.repeat(5001),'sim-job-pad-large');await save();check('programmatically oversized memo is rejected',await state()==='VALIDATION_ERROR'&&await count()===1);
  await setDraft(example,'sim-job-pad-stale');await page.evaluate(()=>{document.querySelector('#search-birth').value='1960-05-20';document.querySelector('#btn-save-visit').click();});
  check('changed search values without events still block stale-target save',await state()==='WORKFLOW_BLOCKED'&&await count()===1&&await page.locator('#patient-detail').getAttribute('data-patient-id')==='');
  await search('김테스트','1960-05-20');check('birth mismatch returns no target',await state()==='NO_MATCH'&&await page.locator('#search-results').getAttribute('data-match-count')==='0');
  await search('김테','1955-03-12');check('partial names never match a patient',await state()==='NO_MATCH');
  await search('','');check('missing search fields produce a DOM validation error',await state()==='INVALID_SEARCH');
  await page.selectOption('#simulation-scenario','same-name');await search();check('same-name case selects only the exact date',await page.locator('#search-results [data-patient-id]').count()===1&&await page.locator('#search-results [data-patient-id]').getAttribute('data-patient-id')==='sim-patient-001');
  await search('김테스트','1960-05-20');check('same-name alternative date identifies the other fixture only',await page.locator('#search-results [data-patient-id]').getAttribute('data-patient-id')==='sim-patient-002');
  await page.selectOption('#simulation-scenario','duplicate');await search();
  check('duplicate exact matches stop automation and disable selection',await state()==='AMBIGUOUS_MATCH'&&await page.locator('#search-results').getAttribute('data-match-count')==='2'&&await page.locator('#search-results button:disabled').count()===2&&await page.locator('#btn-save-visit').isDisabled());
  await page.evaluate(()=>{document.querySelector('#search-results button').dispatchEvent(new MouseEvent('click',{bubbles:true}));document.querySelector('#patient-detail').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));document.querySelector('#visit-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
  check('forced ambiguous selection or form submit cannot save',await count()===1&&await page.locator('#patient-detail').getAttribute('data-patient-id')===''&&await state()!=='SAVED');
  await page.click('#btn-reset-simulator');await search('박연습','1958-09-15');await selectAndOpen(true);
  const nativeOpen=await page.locator('#visit-panel').isVisible()&&await page.locator('#patient-detail').getAttribute('data-name')==='박연습';
  await page.locator('#patient-detail').focus();await page.keyboard.press('Shift+F10');const keyboardMenu=await page.locator('#menu-visit-service').evaluate(el=>document.activeElement===el);await page.keyboard.press('Enter');
  check('native right click and keyboard menu follow the same workflow',nativeOpen&&keyboardMenu&&await page.locator('#visit-panel').isVisible()&&await state()==='EDITING');
  await setDraft(example,'sim-job-pad-failure');await page.selectOption('#simulation-save-mode','fail');await save();check('simulated save failure produces no record and no SAVED',await state()==='SAVE_FAILED'&&await count()===0);
  await page.selectOption('#simulation-save-mode','normal');await save();check('failed save can retry the same test job safely',await state()==='SAVED'&&await count()===1);
  await setDraft(example,'sim-job-pad-readback');await page.selectOption('#simulation-save-mode','readback-mismatch');await save();
  check('a mismatched readback never reports SAVED',await state()==='READBACK_FAILED'&&await page.locator('#record-readback').getAttribute('data-verified')==='false'&&await count()===2);
  await page.selectOption('#simulation-save-mode','normal');await save();check('readback retry verifies the original record without a duplicate',await state()==='SAVED'&&await count()===2&&await page.locator('#automation-status').getAttribute('data-idempotent')==='true');
  await setDraft('<img src=x onerror=alert(1)>','sim-job-pad-xss');await save();check('memo is literal text and cannot inject HTML or popups',await state()==='SAVED'&&await page.locator('#saved-visit-memo').textContent()==='<img src=x onerror=alert(1)>'&&await page.locator('img').count()===0&&dialogs.length===0);
  for(const width of [1440,768,390,320]){
    await page.setViewportSize({width,height:900});await page.locator('#patient-detail').scrollIntoViewIfNeeded();await page.locator('#patient-detail').click({button:'right'});
    check('screen and context menu fit '+width+'px',await page.evaluate(()=>{const r=document.querySelector('#patient-context-menu').getBoundingClientRect();return document.documentElement.scrollWidth<=innerWidth&&r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;}));
    await page.keyboard.press('Escape');
  }
  check('no cookies, browser persistence, operational modules or application transport is used',await page.evaluate(()=>window.persistenceCalls===0&&window.transportCalls===0)&&external.length===0&&(await context.cookies()).length===0);
  await page.reload();await page.waitForFunction(()=>window.PHIS_SIMULATOR);
  check('refresh drops all virtual records',await count()===0&&await page.locator('#saved-record-count').textContent()==='0');
  const padExample=fs.readFileSync(path.join(ROOT,'_dev/phis-simulator/pad-example.js'),'utf8');
  const pad=JSON.parse(await page.evaluate(padExample+'\nExecuteScript();'));
  check('provided PAD example completes search through verified duplicate-safe save',pad.ok&&pad.status==='SAVED'&&pad.readbackVerified&&pad.duplicateSafe&&await count()===1);
  const padAgain=JSON.parse(await page.evaluate(padExample+'\nExecuteScript();'));
  check('rerunning the complete PAD example does not duplicate its task',padAgain.ok&&padAgain.recordId===pad.recordId&&await count()===1);
  await page.selectOption('#simulation-scenario','duplicate');const ambiguousPad=JSON.parse(await page.evaluate(padExample+'\nExecuteScript();'));
  check('PAD example stops instead of selecting the first ambiguous row',!ambiguousPad.ok&&ambiguousPad.status==='AMBIGUOUS_MATCH'&&await count()===1);
  await page.selectOption('#simulation-scenario','normal');await page.selectOption('#simulation-save-mode','fail');const failedPad=JSON.parse(await page.evaluate(padExample+'\nExecuteScript();'));
  check('PAD example never reports a failed write as success',!failedPad.ok&&failedPad.status==='SAVE_FAILED'&&await count()===1);
  await page.selectOption('#simulation-save-mode','readback-mismatch');const mismatchPad=JSON.parse(await page.evaluate(padExample+'\nExecuteScript();'));
  check('PAD example refuses unverified readback',!mismatchPad.ok&&mismatchPad.status==='READBACK_FAILED'&&await count()===1);
  const blocked=await context.newPage();
  await blocked.route('**/*',r=>{
    if(r.request().url().startsWith('https://production.example.test/phis-simulator')){
      if(r.request().url().endsWith('simulator.js'))return r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(ROOT,'_dev/phis-simulator/simulator.js'),'utf8')});
      if(r.request().url().endsWith('.css'))return r.fulfill({contentType:'text/css',body:''});
      return r.fulfill({contentType:'text/html',body:html});
    }return r.abort();
  });
  await blocked.goto('https://production.example.test/phis-simulator');
  check('even a copied page cannot enable the simulator on a production hostname',await blocked.locator('#automation-status').textContent()==='DEVELOPMENT_ONLY'&&await blocked.locator('#simulator-controls').evaluate(el=>el.disabled)&&!await blocked.evaluate(()=>!!window.PHIS_SIMULATOR));
  const blockedPad=JSON.parse(await blocked.evaluate(padExample+'\nExecuteScript();'));check('PAD example refuses production origins before touching the workflow',blockedPad.status==='WRONG_ENVIRONMENT');
  await blocked.close();
  const noFlag=await context.newPage();await noFlag.route(url,r=>r.fulfill({contentType:'text/html',body:html.replace('enabled-by-local-development-server','disabled')}));await noFlag.goto(url);
  check('localhost without development response activation remains disabled',await noFlag.locator('#automation-status').textContent()==='DEVELOPMENT_ONLY'&&await noFlag.locator('#simulator-controls').evaluate(el=>el.disabled));await noFlag.close();
  check('no JavaScript errors or server request/body logs',errors.length===0&&serverErrors===''&&!serverOutput.includes(example));
  console.log('TOTAL '+checks+' PHIS simulator assertions passed');
 }finally{if(browser)await browser.close();server.kill('SIGTERM');}
})().catch(e=>{console.error(e);process.exitCode=1;});
