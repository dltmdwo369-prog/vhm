// Two fake Google accounts, synthetic ciphertext and files only.
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert/strict');
const ROOT=path.join(__dirname,'..','site'),CAL='https://www.googleapis.com/auth/calendar',DRIVE='https://www.googleapis.com/auth/drive.file';
let count=0,seq=0,wrong=false,expired=false,corrupt=false,silentDriveFail=false;const log=[],auth=[],tokens=new Map([['cal-token','old']]),accounts={old:new Map(),new:new Map()},cals=[{id:'calendar@example.test',summary:'primary',primary:true,accessRole:'owner'}],events=new Map();
const check=(name,ok)=>{assert.ok(ok,name);console.log('PASS '+name);count++;};
function add(account,id,name,bytes,extra={}){const f={id,name,mimeType:'application/octet-stream',size:String(Buffer.byteLength(bytes)),modifiedTime:'2026-11-20T00:00:00Z',bytes:Buffer.from(bytes),appProperties:{},parents:['source-folder'],...extra};accounts[account].set(id,f);return f;}
const server=http.createServer((req,res)=>{const file=path.join(ROOT,req.url.split('?')[0]==='/'?'index.html':req.url.split('?')[0]);if(req.url==='/config.js')return res.end('window.VHM_CONFIG={clientId:"fake-client"};');if(!fs.existsSync(file)){res.writeHead(404);return res.end();}res.end(fs.readFileSync(file));});
(async()=>{await new Promise(r=>server.listen(0,r));const browser=await chromium.launch({executablePath:process.env.VHM_CHROMIUM||'/usr/bin/chromium'});try{const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.addInitScript(()=>{if(!localStorage.getItem('vhm-keep'))localStorage.setItem('vhm-keep',JSON.stringify({on:false}));});
await page.route('**/*',r=>r.request().url().startsWith('http://localhost:')?r.continue():r.abort());
await page.route('https://accounts.google.com/o/oauth2/v2/auth**',r=>{const q=new URL(r.request().url()).searchParams,drive=q.get('scope')===DRIVE,source=drive&&q.get('login_hint')==='calendar@example.test',token=drive?(source?'source-':'drive-')+(++seq):'cal-token';tokens.set(token,drive&&!source?'new':'old');auth.push({scope:q.get('scope'),hint:q.get('login_hint'),include:q.get('include_granted_scopes'),token,prompt:q.get('prompt')});if(drive&&silentDriveFail&&q.get('prompt')==='none')return r.fulfill({status:302,headers:{location:q.get('redirect_uri')+'#'+new URLSearchParams({error:'login_required',state:q.get('state')})}});const scopes=drive?DRIVE:CAL+' '+DRIVE;return r.fulfill({status:302,headers:{location:q.get('redirect_uri')+'#'+new URLSearchParams({access_token:token,expires_in:'3600',scope:scopes,state:q.get('state')})}});});
await page.route('https://oauth2.googleapis.com/revoke**',r=>r.fulfill({status:200,body:''}));
await page.route('https://www.googleapis.com/**',async route=>{const req=route.request(),u=new URL(req.url()),p=u.pathname,method=req.method(),token=(req.headers().authorization||'').replace('Bearer ',''),account=tokens.get(token),store=accounts[account];log.push({account,method,path:p,token});const send=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 if(p.startsWith('/calendar/')){if(token!=='cal-token')return send({error:{message:'wrong calendar principal'}},403);if(p==='/calendar/v3/users/me/calendarList')return send({items:cals});if(p==='/calendar/v3/calendars'&&method==='POST'){const data=JSON.parse(req.postData());const c={id:'cal'+(++seq),...data,accessRole:'owner'};cals.push(c);return send(c);}const m=/calendars\/([^/]+)(?:\/events(?:\/([^/]+))?)?$/.exec(p),cal=cals.find(c=>c.id===decodeURIComponent(m?.[1]||''));if(p.includes('/events')){if(method==='POST'){const e={id:'event'+(++seq),...JSON.parse(req.postData())};events.set(e.id,e);return send(e);}return send({items:[...events.values()]});}if(method==='PATCH')Object.assign(cal,JSON.parse(req.postData()));return send(cal||{});}
 if(!store)return send({error:{message:'invalid token'}},401);if(account==='new'&&expired)return send({error:{message:'expired drive'}},401);
 if(p==='/drive/v3/about')return send({user:{emailAddress:account==='old'?'calendar@example.test':wrong?'wrong@example.test':'large-drive@example.test'},storageQuota:{limit:'1000000000000',usage:'0'}});
 if(p==='/drive/v3/files'&&method==='GET'){const q=u.searchParams.get('q')||'',name=/name\s*=\s*'([^']+)'/.exec(q)?.[1],parent=/'([^']+)' in parents/.exec(q)?.[1],mime=/mimeType\s*=\s*'([^']+)'/.exec(q)?.[1],prop=/key='([^']+)' and value='([^']+)'/.exec(q);const files=[...store.values()].filter(f=>!f.trashed&&(!parent||f.parents?.includes(parent))&&(!mime||f.mimeType===mime)&&((name&&prop&&q.includes(' or '))?(f.name===name||f.appProperties?.[prop[1]]===prop[2]):(!name||f.name===name)&&(!prop||f.appProperties?.[prop[1]]===prop[2]))).map(({bytes,...f})=>f);return send({files});}
 if(account==='old'&&method!=='GET'&&!p.startsWith('/calendar/'))return send({error:{message:'source read only'}},403);
 if(p==='/drive/v3/files'&&method==='POST'){const d=JSON.parse(req.postData()),id='target-folder'+(++seq);add(account,id,d.name,'',{mimeType:d.mimeType,parents:[]});return send({id});}
 if(p==='/upload/drive/v3/files'&&method==='POST'){const body=req.postDataBuffer().toString('binary'),boundary=/boundary=([^;]+)/.exec(req.headers()['content-type'])[1],parts=body.split('--'+boundary).slice(1,-1).map(s=>s.slice(s.indexOf('\r\n\r\n')+4,-2)),meta=JSON.parse(Buffer.from(parts[0],'binary').toString()),id='target-file'+(++seq);const b=Buffer.from(parts[1],'binary');add(account,id,meta.name,corrupt?Buffer.from('corrupt'):b,meta);return send({id});}
 const m=/\/drive\/v3\/files\/([^/]+)$/.exec(p);if(m){const f=store.get(m[1]);if(!f)return send({error:{message:'not found'}},404);if(method==='GET'&&u.searchParams.get('alt')==='media')return route.fulfill({status:200,body:f.bytes});if(method==='GET'){const {bytes,...meta}=f;return send(meta);}if(method==='PATCH'){const d=JSON.parse(req.postData());if(d.appProperties)f.appProperties={...f.appProperties,...d.appProperties};return send({id:f.id});}if(method==='DELETE'){store.delete(f.id);return route.fulfill({status:204});}}
 return send({error:{message:'unsupported fake endpoint'}},400);
});
const base='http://localhost:'+server.address().port+'/';await page.goto(base);await Promise.all([page.waitForNavigation(),page.click('#btnConnect')]);await page.waitForFunction(()=>VHM_AUTH.valid()&&localStorage.getItem('vhm-email'));
await page.evaluate(async()=>{await SERVER.lockSetup('fake-split-password-123');await MEMOLOCK.refresh();});const keyScope=await page.evaluate(()=>SERVER.consultationScope());
const record=await page.evaluate(async()=>{await NOTES.open();document.querySelector('#ntOut').value='가상 상담 이전 원문';const note=NOTES.snapshot(),r={schema:1,id:crypto.randomUUID(),created:new Date().toISOString(),note,strokes:[]};return {id:r.id,...await SERVER.sealConsultation(r)};});
add('old','source-folder','방문건강관리 연계자료','',{mimeType:'application/vnd.google-apps.folder',parents:[]});
add('old','source-form','가상 양식.pdf',Buffer.from([0,1,2,255]),{mimeType:'application/pdf'});
add('old','source-image','memo-image-synthetic.vhm','vhm-image1:synthetic-ciphertext');
add('old','source-note','vhm-consult-'+record.id+'.vhm',record.encrypted,{appProperties:{vhmType:'consultation-v1'}});
const deletedId='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';add('old','source-marker','vhm-consult-deleted-'+keyScope+'-'+deletedId+'.json','{}',{appProperties:{vhmType:'consultation-deleted-v1'}});add('old','source-deleted','vhm-consult-'+deletedId+'.vhm','old deleted ciphertext',{appProperties:{vhmType:'consultation-v1'}});
add('old','source-links','vhm-links.json',JSON.stringify({schema:3,services:[{id:'fake-service',forms:[{fileId:'source-form',link:'https://drive.google.com/file/d/source-form/view'}]}]}),{mimeType:'application/json'});
add('old','source-large','가상 큰 파일.zip','fake',{size:String(21*1048576)});
const originals=[...accounts.old].map(([id,f])=>[id,Buffer.from(f.bytes),JSON.stringify({...f,bytes:undefined})]);
check('calendar login requests only calendar scope',auth[0].scope===CAL);
const oldToken=await page.evaluate(()=>VHM_AUTH.token);await page.click('[data-tab="set"]');await page.locator('#driveTargetEmail').fill('large-drive@example.test');
async function connectDrive(){await Promise.all([page.waitForNavigation(),page.click('#driveAccountConnect')]);await page.waitForFunction(()=>!!VHM_AUTH.redirectResult?.drive);await page.waitForFunction(()=>!document.querySelector('#sync .spin'));await page.waitForSelector('#tab-set:not([hidden])');}
wrong=true;await connectDrive();await page.waitForFunction(()=>VHM_AUTH.redirectResult?.driveError);
check('wrong selected Drive identity is rejected without replacing Calendar token',await page.evaluate(t=>VHM_AUTH.token===t&&VHM_AUTH.valid()&&!VHM_AUTH.hasDrive,oldToken));
check('unverified account never receives an application write',!log.some(r=>r.account==='new'&&r.method!=='GET'));
wrong=false;await connectDrive();await page.waitForFunction(()=>VHM_AUTH.hasDrive&&VHM_AUTH.driveInfo().email==='large-drive@example.test');
check('Drive-only OAuth works without a Calendar scope in its callback',auth.at(-1).scope===DRIVE&&auth.at(-1).include==='false'&&auth.at(-1).hint==='large-drive@example.test');
check('calendar token and verified primary identity stay unchanged',await page.evaluate(t=>VHM_AUTH.token===t&&localStorage.getItem('vhm-email')==='calendar@example.test',oldToken));
check('original encryption key survives Drive authentication redirect',await page.evaluate(()=>SERVER.consultationScope())===keyScope);
check('unmigrated old encrypted files remain readable through source-only fallback',await page.evaluate(async()=>String(await SERVER.fetchConsultation('source-note')).startsWith('vhm-consult1:')));
await page.evaluate(()=>SERVER.getBootstrap());check('all Calendar calls keep the Calendar principal',log.filter(r=>r.path.startsWith('/calendar/')).every(r=>r.token==='cal-token'));
const beforePreview=log.length;await page.locator('#driveAccountSettings summary').click();await page.click('#driveMigrationPreview');await page.waitForSelector('#driveMigrationPreviewList p');
check('migration preview reads only and shows files requiring manual transfer',!log.slice(beforePreview).some(r=>r.method!=='GET')&&(await page.locator('#driveMigrationPreviewList').innerText()).includes('20MB 초과'));
check('migration execution requires explicit confirmation',await page.locator('#driveMigrationApply').isDisabled());
await page.check('#driveMigrationConfirm');await page.click('#driveMigrationApply');await page.waitForFunction(()=>!VHM_AUTH.migrationBusy&&document.querySelector('#driveMigrationResults')?.textContent.includes('검증 완료'));
const copied=[...accounts.new.values()],bySource=id=>copied.find(f=>f.appProperties?.vhmSourceFileId===id);
check('binary form and encrypted consultation bytes are copied exactly',bySource('source-form')?.bytes.equals(accounts.old.get('source-form').bytes)&&bySource('source-note')?.bytes.toString()===record.encrypted);
check('deletion markers transfer and deleted records are not resurrected',!!bySource('source-marker')&&!bySource('source-deleted'));
check('oversized files remain in the original account for manual transfer',!bySource('source-large')&&accounts.old.has('source-large'));
check('link JSON points to the verified new form ID',JSON.parse(bySource('source-links').bytes).services[0].forms[0].fileId===bySource('source-form').id);
check('old opaque attachment IDs resolve to the new verified copy',await page.evaluate(async()=>{const blob=await SERVER.fetchConsultation('source-note');return (await SERVER.openConsultation(blob)).note.out==='가상 상담 이전 원문';}));
check('all migration writes use the target account',log.slice(beforePreview).filter(r=>r.method!=='GET'&&!r.path.startsWith('/calendar/')).every(r=>r.account==='new'));
check('old Drive files and their metadata are untouched',originals.every(([id,bytes,meta])=>accounts.old.get(id).bytes.equals(bytes)&&JSON.stringify({...accounts.old.get(id),bytes:undefined})===meta));
const initialCount=accounts.new.size;await page.click('#driveMigrationPreview');await page.waitForSelector('#driveMigrationPreviewList p');await page.check('#driveMigrationConfirm');await page.click('#driveMigrationApply');await page.waitForFunction(()=>!VHM_AUTH.migrationBusy&&document.querySelector('#driveMigrationResults')?.textContent.includes('중복 없음'));
check('repeated migration verifies existing data without duplicate files',accounts.new.size===initialCount);
// A changed source must never overwrite an existing, different target file.
const form=accounts.old.get('source-form'),savedForm=Buffer.from(form.bytes),savedTime=form.modifiedTime;form.bytes=Buffer.from('changed fake form');form.modifiedTime='2026-11-20T00:01:00Z';
async function migrateAgain(){await page.click('#driveMigrationPreview');await page.waitForSelector('#driveMigrationPreviewList p');await page.check('#driveMigrationConfirm');await page.click('#driveMigrationApply');await page.waitForFunction(()=>!VHM_AUTH.migrationBusy&&document.querySelector('#driveMigrationResults')?.children.length>0);}
await migrateAgain();check('conflicting target content is never overwritten',accounts.new.get(bySource('source-form').id).bytes.equals(savedForm)&&(await page.locator('#driveMigrationResults').innerText()).includes('확인/복사 실패'));
form.bytes=savedForm;form.modifiedTime=savedTime;
const extraFile=add('old','source-failure','가상 검증 실패.txt','fake verification bytes');originals.push([extraFile.id,Buffer.from(extraFile.bytes),JSON.stringify({...extraFile,bytes:undefined})]);corrupt=true;
await migrateAgain();corrupt=false;check('corrupt upload readback is reported as failure with source intact',accounts.old.get(extraFile.id).bytes.toString()==='fake verification bytes'&&(await page.locator('#driveMigrationResults').innerText()).includes('가상 검증 실패.txt · 확인/복사 실패'));
const bad=[...accounts.new.values()].find(f=>f.appProperties?.vhmSourceFileId===extraFile.id);accounts.new.delete(bad.id);await migrateAgain();
check('an interrupted or failed copy can resume without touching prior good copies',Array.from(accounts.new.values()).find(f=>f.appProperties?.vhmSourceFileId===extraFile.id)?.bytes.toString()==='fake verification bytes'&&accounts.new.get(bySource('source-note').id).bytes.toString()===record.encrypted);
const beforeArchive=log.length;await page.click('[data-tab="box"]');await page.waitForSelector('#arApp:not([hidden])');await page.waitForFunction(()=>document.querySelector('#arQuotaTxt')?.textContent.includes('남은 용량'));
check('archive folder and quota calls also use the target Drive token',log.slice(beforeArchive).filter(r=>r.path.startsWith('/drive/')).every(r=>r.account==='new')&&log.slice(beforeArchive).some(r=>r.path==='/drive/v3/about'));
await page.click('[data-tab="set"]');await page.locator('#driveAccountSettings details').evaluate(el=>el.open=true);await Promise.all([page.waitForNavigation(),page.click('#driveSourceConnect')]);await page.waitForFunction(()=>VHM_AUTH.driveInfo().sourceReady&&VHM_AUTH.hasDrive);
check('explicit source-only reconnect preserves target and Calendar identities',auth.at(-1).hint==='calendar@example.test'&&auth.at(-1).scope===DRIVE&&await page.evaluate(()=>VHM_AUTH.token==='cal-token'&&VHM_AUTH.driveInfo().email==='large-drive@example.test'));
await page.reload();await page.waitForFunction(()=>VHM_AUTH.hasDrive);check('independent Drive connection survives reload',await page.evaluate(()=>VHM_AUTH.token==='cal-token'&&VHM_AUTH.driveToken()!==VHM_AUTH.token));
await page.click('[data-tab="set"]');for(const width of [1440,768,390,320]){await page.setViewportSize({width,height:900});check('account settings fit '+width+'px',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
expired=true;let failed=false;try{await page.evaluate(()=>SERVER.listConsultations());}catch(_){failed=true;}expired=false;
check('Drive 401 expires only Drive and keeps Calendar connected',failed&&await page.evaluate(()=>VHM_AUTH.valid()&&VHM_AUTH.token==='cal-token'&&!VHM_AUTH.hasDrive));
await page.reload();await page.waitForFunction(()=>VHM_AUTH.valid());check('expired separate session never silently falls back to old-account writes',await page.evaluate(()=>VHM_AUTH.driveInfo().separate&&!VHM_AUTH.hasDrive));
await page.click('[data-tab="set"]');await connectDrive();await page.waitForFunction(()=>VHM_AUTH.hasDrive);
const maintained=await page.evaluate(()=>{KEEP.setCfg({on:true,weekdays:false,from:'00:00',to:'23:59'});const original=Date.now,exp=VHM_AUTH.exp;VHM_AUTH.exp+=3600000;Date.now=()=>original()+53*60000;const before=VHM_AUTH.request;let got='';VHM_AUTH.request=(kind,opt)=>{got=kind+':'+opt.silent;};try{KEEP.tick();}finally{VHM_AUTH.request=before;Date.now=original;VHM_AUTH.exp=exp;KEEP.setCfg({on:false});}return got;});
check('keepalive selects Drive renewal without replacing the Calendar session',maintained==='drive:true');
await Promise.all([page.waitForNavigation(),page.evaluate(()=>KEEP.refreshNow('drive'))]);await page.waitForFunction(()=>VHM_AUTH.hasDrive);await page.waitForSelector('#tab-set:not([hidden])');
check('silent Drive renewal restores the previous tab and keeps the Calendar account',await page.locator('#tab-set').isVisible()&&await page.evaluate(()=>VHM_AUTH.token==='cal-token'));
check('target email preference is local to the Calendar profile and absent from public HTML',await page.evaluate(()=>localStorage.getItem('vhm-drive-target-v1:'+encodeURIComponent('calendar@example.test'))==='large-drive@example.test')&&!fs.readFileSync(path.join(ROOT,'index.html'),'utf8').includes('large-drive@example.test'));
// Reproduce both tokens expiring together, including a Drive token already discarded on reload.
async function prepareRenewal(mode) {
 await page.evaluate(mode=>{
  KEEP.setCfg({on:true,weekdays:false,from:'00:00',to:'23:59'});
  const calendar=JSON.parse(sessionStorage.getItem('vhm-token'));
  if(mode==='both')calendar.exp=Date.now()+5*60000;
  sessionStorage.setItem('vhm-token',JSON.stringify(calendar));
  const drive=JSON.parse(sessionStorage.getItem('vhm-drive-token-v1'));
  drive.exp=Date.now()+(mode==='both'?5*60000:-60000);
  sessionStorage.setItem('vhm-drive-token-v1',JSON.stringify(drive));
  SERVER.lockStash();
 },mode);
 await page.reload({waitUntil:'domcontentloaded'});
}
async function renewed(){await page.waitForFunction(()=>VHM_AUTH.valid()&&VHM_AUTH.hasDrive&&VHM_AUTH.exp-Date.now()>50*60000&&VHM_AUTH.driveInfo().expiresAt-Date.now()>50*60000);await page.waitForFunction(()=>!document.querySelector('#sync .spin'));}
let renewStart=auth.length;await prepareRenewal('both');await renewed();
check('simultaneous expiration renews Calendar then Drive under one work-hours setting',auth.slice(renewStart).length===2&&auth[renewStart].scope.startsWith(CAL)&&auth[renewStart+1].scope===DRIVE&&auth.slice(renewStart).every(r=>r.prompt==='none'));
check('automatic chain preserves distinct account hints and scopes',auth[renewStart].hint==='calendar@example.test'&&auth[renewStart+1].hint==='large-drive@example.test'&&auth[renewStart+1].include==='false');
renewStart=auth.length;await prepareRenewal('expired');await renewed();
check('expired Drive token discarded on reload is reconnected automatically',auth.length===renewStart+1&&auth.at(-1).scope===DRIVE);
check('renewal preference stores no token or credentials in localStorage',await page.evaluate(()=>localStorage.getItem('vhm-drive-maintain-v1:'+encodeURIComponent('calendar@example.test'))==='large-drive@example.test'&&!Object.values(localStorage).some(v=>/cal-token|drive-\d+/.test(v))));
// A missing tab session behaves like reopening the app: account preference alone cannot authorize writes.
await page.evaluate(()=>{sessionStorage.removeItem('vhm-token');sessionStorage.removeItem('vhm-drive-token-v1');sessionStorage.removeItem('vhm-drive-source-v1');});renewStart=auth.length;
await page.reload({waitUntil:'domcontentloaded'});await renewed();
check('reopening with no tokens restores both approved accounts using Google authorization',auth.length===renewStart+2&&auth.at(-2).scope.startsWith(CAL)&&auth.at(-1).scope===DRIVE);
silentDriveFail=true;renewStart=auth.length;await prepareRenewal('expired');await page.waitForFunction(()=>VHM_AUTH.redirectResult?.driveError&&!!sessionStorage.getItem('vhm-drive-silent-fail'));
await page.evaluate(()=>{KEEP.tick();KEEP.tick();});await page.waitForTimeout(500);
check('failed Drive silent login keeps Calendar and stops repeated redirects',auth.length===renewStart+1&&await page.evaluate(()=>VHM_AUTH.valid()&&!VHM_AUTH.hasDrive));
const calendarRefreshStart=auth.length;
await Promise.all([page.waitForNavigation(),page.evaluate(()=>{VHM_AUTH.exp=Date.now()+5*60000;KEEP.tick();})]);await page.waitForFunction(()=>VHM_AUTH.valid()&&VHM_AUTH.exp-Date.now()>50*60000);
check('Drive retry cooldown does not prevent Calendar renewal',auth.length===calendarRefreshStart+1&&auth.at(-1).scope.startsWith(CAL));
silentDriveFail=false;await page.evaluate(()=>KEEP.setCfg({on:false}));await page.click('[data-tab="set"]');await connectDrive();await page.waitForFunction(()=>VHM_AUTH.hasDrive);
const policy=await page.evaluate(()=>{
 const original=VHM_AUTH.request;let called=0;VHM_AUTH.request=()=>{called++;};
 const now=Date.now,exp=VHM_AUTH.exp;VHM_AUTH.exp+=3600000;Date.now=()=>now()+53*60000;
 try{KEEP.setCfg({on:false});KEEP.tick();const disabled=called===0;
 const hour=String((new Date().getHours()+2)%24).padStart(2,'0');KEEP.setCfg({on:true,weekdays:false,from:hour+':00',to:hour+':01'});KEEP.tick();const outside=called===0;
 KEEP.setCfg({on:true,weekdays:false,from:'00:00',to:'23:59'});NOTES._state.extra='가상 작성 중';KEEP.tick();const busy=called===0;NOTES._state.extra='';return {disabled,outside,busy};
 }finally{Date.now=now;VHM_AUTH.exp=exp;VHM_AUTH.request=original;KEEP.setCfg({on:false});}
});
check('Drive follows the same disabled, outside-hours and unsaved-work safeguards',policy.disabled&&policy.outside&&policy.busy);
await page.click('#driveAccountDisconnect');check('Drive-only disconnect keeps Calendar login and stored files',await page.evaluate(()=>VHM_AUTH.valid()&&!VHM_AUTH.hasDrive&&!VHM_AUTH.driveInfo().renewWanted)&&accounts.new.size>=initialCount);
await page.evaluate(()=>VHM_AUTH.signOut());check('full signout clears all account tokens without deleting files',await page.evaluate(()=>!VHM_AUTH.valid()&&!sessionStorage.getItem('vhm-drive-token-v1')&&!sessionStorage.getItem('vhm-drive-source-v1')&&document.querySelector('#driveTargetEmail').value==='')&&accounts.old.size===originals.length);
check('no JavaScript errors',errors.length===0);console.log('TOTAL '+count+' separate Drive assertions passed');
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
