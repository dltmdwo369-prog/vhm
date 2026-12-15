// All records, keys and dates below are synthetic fixtures.
'use strict';
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {createCipheriv,createDecipheriv,pbkdf2Sync} = require('node:crypto');
const {chromium} = require('playwright');
const {createSyntheticWorkflow} = require('../_dev/phis-simulator/workos-review-readback');
const {validateSyntheticJob} = require('../_dev/phis-simulator/workos-handoff-contract');

const root = path.resolve(__dirname,'..');
const pub = path.join(root,'dist/public');
const secure = path.join(root,'dist/secure/offline-memo.html');
const password = 'TEST-only-vhmx-f0x!K81-qP77';
const memo = 'TEST_WORKOS_001\n가상 상담 <표기> & "문구" 😀\r\n마침\n';
const header = Buffer.from([0x56,0x48,0x4d,0x58,0x01]);
const formatKey = salt => pbkdf2Sync(password,salt,600000,32,'sha256');
const pass = label => console.log('PASS ' + label);
const oldVector = () => {
  const salt = Buffer.alloc(16,0x23), iv = Buffer.alloc(12,0x34);
  const cipher = createCipheriv('aes-256-gcm',formatKey(salt),iv);
  cipher.setAAD(header);
  return Buffer.concat([header,salt,iv,cipher.update(memo,'utf8'),cipher.final(),cipher.getAuthTag()]);
};
function openAsV1(bytes) {
  assert.deepEqual(bytes.subarray(0,5),header);
  const decipher = createDecipheriv('aes-256-gcm',formatKey(bytes.subarray(5,21)),bytes.subarray(21,33));
  decipher.setAAD(header);
  decipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([decipher.update(bytes.subarray(33,-16)),decipher.final()]).toString('utf8');
}
const restore = (page,name,buffer,passphrase = password) => page.locator('#incomingFile')
  .setInputFiles({name,mimeType:'application/octet-stream',buffer}).then(async () => {
    await page.fill('#importPassword',passphrase);
    await page.click('#importFile');
  });
const status = (page,pattern) => page.waitForFunction(source =>
  new RegExp(source).test(document.querySelector('#status').textContent),pattern.source);
async function tabTo(page, key, target) {
  await page.keyboard.press(key);
  assert(await target.evaluate(element => element === document.activeElement),key + ' must focus ' + target);
  assert.equal(await page.evaluate(() => window.consultationTabHandled), true);
}
async function observeTab(page) {
  await page.evaluate(() => window.addEventListener('keydown',event => {
    if (event.key === 'Tab') window.consultationTabHandled = event.defaultPrevented;
  }));
}
const safePage = async (browser,allowed) => {
  const context = await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});
  const requests = [], errors = [];
  context.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  if (allowed) await context.route('**/*', route => allowed(route.request().url()) ? route.continue() : route.abort());
  return {page,context,requests,errors};
};
function probeStorage() {
  const keys = [];
  for (const [label,store] of [['local',localStorage],['session',sessionStorage]]) {
    for (const key of Object.keys(store)) keys.push([label,key,store.getItem(key)]);
  }
  return Promise.all([indexedDB.databases(),globalThis.caches?.keys()]).then(([db,cache]) =>
    ({keys,db,cache:cache || [],cookie:location.protocol === 'file:' ? '' : document.cookie}));
}
async function testPublic(browser,base) {
  const {page,context,requests,errors} = await safePage(browser,url => url.startsWith(base));
  await page.goto(base);
  assert.equal(await page.locator('.edu-card').count(),15);
  await page.fill('#eduQuery','콩팥');
  await page.click('[data-edu-audience="why"]');
  await page.click('.edu-card[data-ho="dialysis"]');
  assert.match(await page.locator('.edu-pdf').getAttribute('data'),/#page=7$/);
  pass('Public reuses education browsing and nurse source page');
  await page.click('a[href="#tab-link"]');
  assert.match(await page.locator('#referral-count').textContent(),/69건/);
  assert.match(await page.locator('#referral-results').textContent(),/48건.*21건/s);
  await page.fill('#referral-query','건강 동행');
  assert.match(await page.locator('#referral-results').textContent(),/건강동행/);
  await page.fill('#referral-query','<b>가상</b> "입력"');
  assert.equal(await page.locator('#referral-results b').count(),0);
  await page.fill('#referral-query','');
  await page.selectOption('#referral-intake','waiting');
  assert.match(await page.locator('#referral-results').textContent(),/일상돌봄/);
  await page.selectOption('#referral-intake','');
  await page.click('#public-needs summary');
  await page.getByLabel('긴급 지원 필요',{exact:true}).check();
  assert.match(await page.locator('#referral-count').textContent(),/검토 후보/);
  pass('Public search, 48/21 catalog, intake filter, urgent referral and literal input');
  await page.click('a[href="#tab-forms"]');
  const filePromise = page.waitForEvent('download');
  await page.getByRole('link',{name:'노인우울척도 (SGDS-K)'}).click();
  const file = await filePromise;
  assert.match(fs.readFileSync(await file.path()).subarray(0,5).toString(),/^%PDF-/);
  pass('public forms download is served from the allowlist');
  await page.click('a[href="#tab-age"]');
  await page.fill('#public-birth','1955-03-12');
  assert.match(await page.locator('#public-age').textContent(),/만 \d+세/);
  assert.deepEqual((await page.evaluate(probeStorage)).keys,[]);
  await page.reload();
  assert.equal(await page.inputValue('#public-birth'),'');
  pass('age and referral input have no persisted browser record');
  await page.click('a[href="#tab-plan"]');
  await page.fill('#plan-date','2026-06-15');
  await page.fill('#plan-time','09:30');
  await page.selectOption('#plan-type','meeting');
  await page.click('#plan-save');
  assert.match(await page.locator('#plan-list').textContent(),/2026-06-15 · 09:30 · 회의/);
  const saved = (await page.evaluate(probeStorage)).keys;
  assert.equal(saved.length,1);
  assert.deepEqual(Object.keys(JSON.parse(saved[0][2])[0]).sort(),['date','id','time','type']);
  await page.reload();
  assert.equal((await page.evaluate(probeStorage)).keys[0][2],saved[0][2]);
  await page.fill('#plan-date','2026-06-16');
  await page.selectOption('#plan-type','monthly');
  await page.click('#plan-save');
  await page.locator('#plan-list li').first().getByRole('button',{name:'편집'}).click();
  await page.selectOption('#plan-type','education');
  await page.click('#plan-save');
  assert.match(await page.locator('#plan-list li').first().textContent(),/교육/);
  await page.locator('#plan-list li').first().getByRole('button',{name:'삭제'}).click();
  assert.equal(await page.locator('#plan-list li').count(),1);
  pass('general calendar adds, edits and deletes with a fixed local-only schema');
  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:850});
    for (const hash of ['edu','link','forms','age','plan']) {
      await page.locator('a[href="#tab-' + hash + '"]').click();
      await page.locator('#tab-' + hash).waitFor({state:'visible'});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,hash + ' ' + width);
    }
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests.filter(url => !url.startsWith(base)),[]);
  assert(!requests.some(url => /[?]|1955-03-12/.test(url)));
  pass('Public has no external data requests or horizontal overflow at four widths');
  await context.close();
}

async function testSecure(browser,base) {
  const {page,context,requests,errors} = await safePage(browser);
  await context.setOffline(true);
  const fileUrl = pathToFileURL(secure).href;
  await page.goto(fileUrl);
  assert.equal(await page.locator('#generateFile').isEnabled(),true);
  for (const width of [320,390,768,1440]) {
    await page.setViewportSize({width,height:850});
    for (const mode of ['sendMode','receiveMode']) {
      await page.click('#' + mode);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true,mode + ' ' + width);
    }
  }
  await page.click('#sendMode');
  pass('Secure send and receive fit four viewport widths');
  await observeTab(page);
  await page.locator('#freeText').focus();
  await tabTo(page,'Tab',page.locator('#reviewedText'));
  await tabTo(page,'Tab',page.locator('#filePassword'));
  await tabTo(page,'Tab',page.locator('#filePasswordConfirm'));
  await tabTo(page,'Tab',page.locator('#generateFile'));
  await tabTo(page,'Tab',page.locator('#newDraft')); // Skip the unavailable download link.
  await tabTo(page,'Shift+Tab',page.locator('#generateFile'));
  await page.click('#receiveMode');
  await page.locator('#incomingFile').focus();
  await tabTo(page,'Tab',page.locator('#importPassword'));
  await tabTo(page,'Tab',page.locator('#importFile'));
  await tabTo(page,'Tab',page.locator('#receivePanel summary'));
  await tabTo(page,'Tab',page.locator('#restoredText')); // Skip collapsed code controls.
  await page.click('#sendMode');
  pass('Secure explicitly moves hardware Tab focus through both forms and skips unavailable controls');
  await page.locator('#standardChoices input').first().check();
  await page.click('#appendPhrases');
  assert((await page.inputValue('#freeText')).length > 0);
  const generate = async text => {
    await page.fill('#freeText',text);
    await page.check('#reviewedText');
    await page.fill('#filePassword',password);
    await page.fill('#filePasswordConfirm',password);
    await page.locator('#generateFile').press('Enter');
    await status(page,/암호화 완료/);
    const event = page.waitForEvent('download');
    await tabTo(page,'Tab',page.locator('#saveEncryptedFile'));
    await page.keyboard.press('Enter');
    const download = await event;
    assert.match(download.suggestedFilename(),/^consultation-[a-f0-9]{16}\.vhmx$/);
    return fs.readFileSync(await download.path());
  };
  const caseOne = await generate(memo.replace(/\r\n/g,'\n'));
  await page.click('#newDraft');
  const caseTwo = await generate('TEST_WORKOS_002\n두 번째 가상 상담');
  assert.equal(openAsV1(caseOne),memo.replace(/\r\n/g,'\n'));
  assert.equal(openAsV1(caseTwo),'TEST_WORKOS_002\n두 번째 가상 상담');
  assert.notDeepEqual(caseOne.subarray(5,21),caseTwo.subarray(5,21));
  assert.notDeepEqual(caseOne.subarray(21,33),caseTwo.subarray(21,33));
  assert(!caseOne.includes(Buffer.from('TEST_WORKOS_001')));
  pass('offline exports remain v1, use fresh salt/IV, and preserve UTF-8 through independent v1 decryption');
  assert.equal(await page.locator('#transferQueue li[data-stage="TRANSFER_PENDING"]').count(),2);
  const ids = await page.locator('#transferQueue li').evaluateAll(rows => rows.map(row => row.dataset.fileId));
  assert.equal(new Set(ids).size,2);
  assert(ids.every(id => /^[A-Z0-9]{52}$/.test(id)));
  await page.locator('#transferQueue input').first().uncheck();
  await page.click('#prepareDownloads');
  assert.equal(await page.locator('#preparedDownloads a').count(),1);
  await page.locator('#transferQueue input').first().check();
  await page.click('#prepareDownloads');
  assert.equal(await page.locator('#preparedDownloads a').count(),2);
  pass('separate ciphertext per consultation, selection and explicit individual download links');
  const old = oldVector();
  await page.click('#receiveMode');
  await restore(page,'legacy.vhmx',old);
  await status(page,/파일 인증 확인/);
  assert.equal(await page.inputValue('#restoredText'),memo.replace(/\r\n/g,'\n')); // textarea line-ending behavior
  assert.match(await page.locator('#restoredText').getAttribute('data-file-id'),/^[A-Z0-9]{52}$/);
  const raw = await page.evaluate(async ({bytes,password}) =>
    OfflineMemoCode.openFile(Uint8Array.from(bytes),password),{bytes:[...old],password});
  assert.deepEqual(Buffer.from(raw),Buffer.from(memo));
  pass('new decoder accepts independent legacy v1 vector including byte-identical CRLF');
  const originalHtml = process.env.VHM_V1_REFERENCE;
  if (originalHtml) {
    const legacy = await context.newPage();
    await legacy.goto(pathToFileURL(originalHtml).href);
    const decodedByLegacy = await legacy.evaluate(async ({bytes,password}) =>
      OfflineMemoCode.openFile(Uint8Array.from(bytes),password),{bytes:[...caseOne],password});
    assert.deepEqual(Buffer.from(decodedByLegacy),Buffer.from(memo.replace(/\r\n/g,'\n')));
    const originalWriter = await legacy.evaluate(async ({memo,password}) =>
      Array.from(await OfflineMemoCode.encryptFile(memo,password)),{memo,password});
    assert.equal(await page.evaluate(async ({bytes,password}) =>
      OfflineMemoCode.openFile(Uint8Array.from(bytes),password),{bytes:originalWriter,password}),memo);
    await legacy.close();
    pass('both v1 directions verified against the pinned historical standalone');
  }
  await restore(page,'renamed.vhmx',old);
  await status(page,/이미 복원한/);
  assert.equal(await page.inputValue('#restoredText'),'');
  await restore(page,'wrong-pass.vhmx',caseOne,'wrong-synthetic-password');
  await status(page,/파일 인증에 실패/);
  assert.equal(await page.inputValue('#importPassword'),'');
  const tampered = Buffer.from(caseOne);
  tampered[tampered.length - 1] ^= 1;
  await restore(page,'tampered.vhmx',tampered);
  await status(page,/파일 인증에 실패/);
  assert.equal(await page.inputValue('#restoredText'),'');
  pass('duplicate bytes under a new name, wrong passwords, and tampered auth tags fail closed');

  const job = validateSyntheticJob({schemaVersion:1,environment:'PHIS_SIMULATOR_ONLY',
    jobId:'sim-job-workos-split-1',target:{registrationNumber:'00000001'},
    consultationDate:'2026-06-15',memo:{text:raw}});
  const store = new Map();
  const flow = createSyntheticWorkflow({store,job,matchCount:1,uiMatches:true});
  const review = flow.preview();
  assert.deepEqual(Buffer.from(review.memoText),Buffer.from(memo));
  flow.approve({...review,confirmed:true});
  flow.simulateSave();
  assert.equal(flow.verify({...store.get(job.jobId)}).status,'VERIFIED');
  assert.equal(createSyntheticWorkflow({store,job,matchCount:1,uiMatches:true}).getState().status,'HALTED');
  pass('decrypted bytes pass the synthetic PAD contract, human review, readback and duplicate gate');

  await restore(page,'second.vhmx',caseTwo);
  await status(page,/파일 인증 확인/);
  assert.equal(await page.locator('#restoredText').getAttribute('data-stage'),'DECRYPTED_VERIFIED');
  await page.fill('#restoredText','검토 수정');
  assert.equal(await page.locator('#restoredText').getAttribute('data-stage'),'EDITED_FOR_REVIEW');
  await page.click('#useRestoredDraft');
  assert.equal(await page.inputValue('#freeText'),'검토 수정');
  assert.equal(await page.inputValue('#restoredText'),'');
  assert.equal(await page.locator('#reviewedText').isChecked(),false);
  const storage = await page.evaluate(probeStorage);
  assert.deepEqual(storage,{keys:[],db:[],cache:[],cookie:''});
  await page.reload();
  assert.equal(await page.inputValue('#restoredText'),'');
  assert.equal(await page.locator('#transferQueue li').count(),0);
  await page.fill('#freeText','TEST_WORKOS_003 implicit session');
  await page.fill('#filePassword',password);
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  assert.equal(await page.inputValue('#freeText'),'');
  assert.equal(await page.inputValue('#filePassword'),'');
  assert.deepEqual(await page.evaluate(probeStorage),{keys:[],db:[],cache:[],cookie:''});
  assert(!requests.some(url => /^https?:/.test(url)));
  assert.deepEqual(errors,[]);
  pass('offline no network, no plaintext/key storage, reload and restored-page event clear sensitive UI');
  await context.close();

  // Actual browser history, using HTTP only for a local harness. A separate
  // synthetic event above checks the persisted handler even when BFCache misses.
  const history = await safePage(browser);
  await history.context.addInitScript(() => {
    addEventListener('pageshow',event => { window.restoredFromCache = event.persisted; });
  });
  await history.page.goto(base + 'secure-test');
  await history.page.fill('#freeText','TEST_WORKOS_004 history');
  await history.page.goto(base + 'blank');
  await history.page.goBack({waitUntil:'commit'});
  await history.page.locator('#freeText').waitFor();
  await history.page.waitForFunction(() => typeof window.restoredFromCache === 'boolean');
  assert.equal(await history.page.inputValue('#freeText'),'');
  console.log('INFO history BFCache persisted=' + await history.page.evaluate(() => window.restoredFromCache));
  await history.page.close();
  const fresh = await history.context.newPage();
  await fresh.goto(base + 'secure-test');
  assert.equal(await fresh.inputValue('#freeText'),'');
  pass('actual browser history and fresh tab do not restore a Secure draft');
  await history.context.close();
}

async function testLegacyTemplateGuard(browser,base) {
  const {page,context,errors} = await safePage(browser,url => url.startsWith(base));
  await page.goto(base + 'legacy-test');
  const result = await page.evaluate(async () => {
    const data = NOTES._defaults();
    const first = data.items[0];
    first.id = 'invalid fixture id';
    const input = JSON.stringify(data);
    localStorage.setItem('vhm-notes-tpl',input);
    let remoteWrites = 0;
    SERVER.hasDrive = () => true;
    SERVER.notesLoad = async () => ({data});
    SERVER.notesSave = async () => { remoteWrites++; };
    await NOTES.open();
    return {localUnchanged:localStorage.getItem('vhm-notes-tpl') === input,remoteWrites,
      invalidRendered:!!document.querySelector('[data-it="invalid fixture id"]') ||
        NOTES._state.tpl.items.some(item => item.id === 'invalid fixture id')};
  });
  assert.deepEqual(result,{localUnchanged:true,remoteWrites:0,invalidRendered:false});
  assert.deepEqual(errors,[]);
  pass('legacy template schema rejects an invalid attribute identifier without overwriting either source');

  await page.click('[data-tab="note"]');
  await page.locator('#ntOut').waitFor({state:'visible'});
  await observeTab(page);
  await page.locator('#ntExtra').focus();
  await tabTo(page,'Tab',page.locator('#ntOut'));
  await tabTo(page,'Shift+Tab',page.locator('#ntExtra'));
  const checklist = page.locator('[data-survey-panel="checklist"]');
  await checklist.locator('[data-survey="frailty-checklist"]').click();
  await checklist.locator('summary').click();
  await checklist.locator('summary').focus();
  await tabTo(page,'Tab',page.locator('#ntReferrals')); // Closed checklist fields are skipped.
  await checklist.locator('summary').press('Enter');
  await checklist.locator('#checklistName').focus();
  const answers = checklist.locator('fieldset').first().locator('input[type=radio]');
  await tabTo(page,'Tab',answers.nth(0));
  await tabTo(page,'Tab',answers.nth(1));
  await page.keyboard.press('Space');
  assert.equal(await answers.nth(1).isChecked(),true);
  await tabTo(page,'Shift+Tab',answers.nth(0));
  await tabTo(page,'Shift+Tab',checklist.locator('#checklistName'));
  assert.deepEqual(errors,[]);
  pass('legacy consultation fields and individual checklist choices remain reachable in both directions');
  await context.close();
}

(async () => {
  execFileSync('python3',['build_workos.py'],{cwd:root,stdio:'inherit'});
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(),'vhm-workos-test-'));
  let legacy;
  try {
    execFileSync('python3',['build_site.py','--output',temporary],{cwd:root});
    legacy = fs.readFileSync(path.join(temporary,'index.html'));
  } finally {
    fs.rmSync(temporary,{recursive:true,force:true});
  }
  const server = http.createServer((req,res) => {
    const requested = new URL(req.url,'http://localhost').pathname;
    // Test-only route for the separate legacy fixture.
    if (requested === '/legacy-test') {
      res.setHeader('Content-Type','text/html; charset=utf-8');
      return res.end(legacy);
    }
    if (requested === '/config.js') {
      res.setHeader('Content-Type','text/javascript');
      return res.end('window.VHM_CONFIG={clientId:""};');
    }
    const file = requested === '/secure-test' ? secure : path.join(pub,requested === '/' ? 'index.html' : requested);
    if (requested === '/blank') return res.end('blank test page');
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end(); }
    const types = {'.js':'text/javascript','.css':'text/css','.pdf':'application/pdf','.html':'text/html'};
    res.setHeader('Content-Type',types[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const browser = await chromium.launch({executablePath:process.env.VHM_CHROMIUM || '/usr/bin/chromium',
    ignoreDefaultArgs:['--disable-back-forward-cache']});
  try {
    for (const leaked of ['offline-memo.html','config.js','_dev','site','src']) assert(!fs.existsSync(path.join(pub,leaked)));
    pass('Public artifact contains no legacy or Secure runtime files');
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    await testPublic(browser,base);
    await testSecure(browser,base);
    await testLegacyTemplateGuard(browser,base);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
