// Real static assets and simulated disconnected Google state; no user records.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');let browser,server,count=0;
const pass=name=>{count++;console.log('PASS '+name);};
(async()=>{
 const data=JSON.parse(fs.readFileSync(path.join(root,'data/education.json'),'utf8'));
 assert.equal(data.items.length,15);assert.equal(new Set(data.items.map(h=>h.id)).size,15);
 for(const h of data.items){assert.equal(h.sections.length,2);assert(h.sections.every(s=>s.items.length>=4));assert(h.danger.length>=3);assert(h.nurseText.startsWith(h.number+'. '));if(!h.elderWebOnly)assert(fs.readFileSync(path.join(root,'education',h.id+'.pdf')).subarray(0,5).equals(Buffer.from('%PDF-')));}
 pass('15 education topics with guidance, warning signs and PDFs where supplied');
 for(const name of fs.readdirSync(path.join(root,'education')))assert(fs.readFileSync(path.join(root,'education',name)).equals(fs.readFileSync(path.join(root,'site/education',name))));
 const educationParts = filename => { const html=fs.readFileSync(path.join(root,filename),'utf8'); return [html.match(/window\.VHM_EDUCATION = .+/)[0],html.match(/const EDU = [\s\S]+?(?=\n\n\/\* ---------- 보관함)/)[0].trim()]; };
 assert.deepEqual(educationParts('index.html'),educationParts('site/index.html'));pass('root and site/ education assets match');
 server=http.createServer((req,res)=>{const filename=path.join(root,decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!fs.existsSync(filename)){res.writeHead(404);res.end();return;}const file=fs.statSync(filename).isDirectory()?path.join(filename,'index.html'):filename;res.setHeader('Content-Type',file.endsWith('.pdf')?'application/pdf':file.endsWith('.js')?'text/javascript':'text/html');res.end(fs.readFileSync(file));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.VHM_CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
 const page=await browser.newPage(),errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{const url=route.request().url();if(['chrome:','chrome-extension:'].includes(new URL(url).protocol))return route.continue();if(!url.startsWith(base)){external.push(url);return route.abort();}if(url.endsWith('/config.js'))return route.fulfill({contentType:'text/javascript',body:"window.VHM_CONFIG={clientId:''}"});return route.continue();});
 await page.goto(base);await page.click('[data-tab="edu"]');assert.equal(await page.locator('.edu-card').count(),15);pass('education works without Google sign-in');
 await page.fill('#eduQuery','고지혈증');assert.equal(await page.locator('.edu-card').count(),1);assert.equal(await page.locator('.edu-card h3').innerText(),'이상지질혈증');
 await page.fill('#eduQuery','혈 당');assert.equal(await page.locator('.edu-card[data-ho=dm]').count(),1);
 await page.fill('#eduQuery','<img onerror=alert(1)>');assert.equal(await page.locator('.edu-card').count(),0);assert.equal(await page.locator('#eduCards img').count(),0);await page.click('[data-edu-reset]');assert.equal(await page.locator('.edu-card').count(),15);pass('keyword/whitespace search, empty reset and markup-safe input');
 await page.fill('#eduQuery','콩팥');await page.click('[data-edu-audience="why"]');assert.equal(await page.locator('#eduQuery').inputValue(),'콩팥');await page.click('[data-ho="dialysis"]');assert((await page.locator('.edu-pdf').getAttribute('data')).endsWith('#page=7'));assert.equal(await page.locator('[data-view="why"]').getAttribute('aria-pressed'),'true');
 await page.click('[data-view="sheet"]');assert.equal(await page.locator('.handout').count(),1);assert.equal(await page.locator('.ho-sec li').count(),8);await page.click('[data-edu-size]');assert.equal(await page.locator('.edu-large').count(),1);await page.click('[data-ho=""]');assert.equal(await page.locator('#eduQuery').inputValue(),'콩팥');await page.fill('#eduQuery','');pass('audience switching, correct source pages, enlarged text and search preservation');
 for(const h of data.items.filter(item=>item.elderWebOnly)){
  await page.click(`.edu-card[data-ho="${h.id}"]`);
  assert.equal(await page.locator('.handout > header, .edu-takeaways, .edu-metrics, .edu-sheet-body, .ho-danger').count(),5);
  assert((await page.locator('.edu-detail-heading .edu-eyebrow').textContent()).endsWith(`${h.number} / 15`));
  await page.click('[data-view="why"]');
  assert.equal(await page.locator('.evidence .ev-item p').textContent(),h.nurseText);
  assert.equal(await page.locator('.edu-pdf').getAttribute('data'),`education/nurse-evidence.pdf#page=${h.nursePages[0]}`);
  assert.equal(await page.locator('.edu-source-bar a').first().getAttribute('href'),`education/nurse-evidence.pdf#page=${h.nursePages[0]}`);
  await page.click('[data-view="sheet"]');
  await page.click('[data-ho=""]');
 }
 const guide=page.getByRole('region',{name:'삐콤씨 영양제 제공 가이드'});
 const guidePath='education/becom-c-elder-screening-checklist.pdf';
 assert.equal(await guide.getByText('가이드 PDF 보기').getAttribute('href'),guidePath);
 const guideDownload=page.waitForEvent('download');
 await guide.getByText('가이드 다운로드').click();
 assert.deepEqual(fs.readFileSync(await (await guideDownload).path()),fs.readFileSync(path.join(root,guidePath)));
 pass('new handouts, evidence PDF page links and guide download');
 await page.click('[data-ho="dkd-potassium"]');
 assert.equal(await page.locator('.edu-source-bar a').first().getAttribute('href'),'education/dkd-potassium.pdf');
 await page.click('[data-view="why"]');
 assert.equal(await page.locator('.edu-pdf').count(),0);
 assert.equal(await page.locator('.evidence .ev-item p').textContent(),data.items.at(-1).nurseText);
 await page.click('[data-view="sheet"]');
 await page.click('[data-ho=""]');
 pass('low-potassium handout retains its separate PDF and nurse text');
 const download=page.waitForEvent('download');await page.locator('.edu-downloads a').first().click();const file=await download;assert((await fs.promises.readFile(await file.path())).subarray(0,5).equals(Buffer.from('%PDF-')));pass('PDF download returns a real PDF');
 for(const width of [1440,768,390,320]){
  await page.setViewportSize({width,height:900});await page.click('[data-tab="edu"]');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(width===1440||width===390)await page.screenshot({path:path.join(root,'..','education-'+width+'.png'),fullPage:true});
  for(const h of data.items){await page.click('[data-ho="'+h.id+'"]');assert.equal(await page.locator('.ho-danger li').count(),h.danger.length);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),h.id+' overflow '+width);await page.click('[data-ho=""]');}
  pass(width+'px: all 15 readable sheets without horizontal overflow');
 }
 await page.setViewportSize({width:1440,height:1000});await page.click('[data-ho="htn"]');await page.screenshot({path:path.join(root,'..','education-detail.png'),fullPage:true});
 // Print layout must reset large type and isolate the selected handout.
 await page.emulateMedia({media:'print'});for(const h of data.items){await page.evaluate(id=>renderEdu(id,'sheet'),h.id);await page.pdf({path:path.join(root,'..','print-'+h.id+'.pdf'),preferCSSPageSize:true,printBackground:true});}pass('15 print documents generated for page-count inspection');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);pass('no script errors or external requests');
 console.log('TOTAL '+count+' education assertions passed');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});
