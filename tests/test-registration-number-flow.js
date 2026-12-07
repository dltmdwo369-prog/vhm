// Synthetic registration-number lookup fixture; no PHIS connection.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const fs=require('node:fs');
 const source=fs.readFileSync(path.resolve(__dirname,'../_dev/phis-simulator/registration-number-flow.html'),'utf8');
 const served=fs.readFileSync(path.resolve(__dirname,'../site/dev/registration-number-flow.html'),'utf8');
 assert.equal(source,served,'public preview must match local synthetic fixture');
 const browser=await chromium.launch({executablePath:process.env.VHM_CHROMIUM||'/usr/bin/chromium',headless:true});
 try{
  const context=await browser.newContext();
  const page=await context.newPage();const network=[],errors=[];
  page.on('request',req=>{if(!req.url().startsWith('file:'))network.push(req.url());});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('file://'+path.resolve(__dirname,'../_dev/phis-simulator/registration-number-flow.html'));
  assert.equal(await page.locator('html').getAttribute('data-simulator'),'phis-registration-fixture-v1');
  const input=page.locator('#registration-number'),search=page.locator('#search-button');
  await input.fill('111');await search.click();assert.match(await page.locator('#search-status').innerText(),/숫자 8자리/);
  await input.fill('12345678');await search.click();assert.match(await page.locator('#search-status').innerText(),/합성 테스트 등록번호가 아닙니다/);
  await input.fill('00000001');await search.click();
  assert.equal(await page.locator('#member-list button').count(),1);
  await page.locator('#member-list button').click({button:'right'});
  await page.locator('#visit-record-menu').click();
  await page.locator('#other-tab').click();
  await page.locator('#significant-memo').fill('TEST_REG_001\n가상 기록 테스트');
  await page.locator('#save-button').click();
  assert.match(await page.locator('#record-status').innerText(),/SIMULATED_SAVED/);
  assert.match(await page.locator('#readback').innerText(),/일치 true/);
  await page.locator('#save-button').click();
  assert.match(await page.locator('#record-status').innerText(),/ALREADY_VERIFIED/);
  assert.equal(await page.evaluate(()=>window.SYNTHETIC_REGISTRATION_FIXTURE.getSavedCount()),1);
  await input.fill('00000002');await search.click();
  assert.equal(await page.locator('#member-section').isHidden(),true);
  assert.equal(await page.locator('#record-section').isHidden(),true);
  assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
  console.log('PASS synthetic registration number PHIS menu flow, input guard, save/readback, idempotency, network absence');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
