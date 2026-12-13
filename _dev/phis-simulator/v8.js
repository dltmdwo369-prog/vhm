// Fixed independent reference. No arbitrary exports, code interpolation or live endpoints.
(() => {
  'use strict';
  const reference = {
    schemaVersion:1, environment:'PHIS_SIMULATOR_ONLY', batchVersion:7,
    batchId:'sim-batch-v7-249fa4dd-fd8a-4252-bbb9-000000000001',
    jobs:['김테스트','이가상','박연습'].map((name,i) => ({
      jobId:'sim-job-v7-249fa4dd-fd8a-4252-bbb9-00000000000'+(i+1),
      patient:{name,birth:['1955-03-12','1960-05-20','1958-09-15'][i]},
      memo:'TEST_WORKOS_00'+(i+1)+' 가상 상담\n원문 "검증" 100% 🧪  '
    }))
  };
  const original = JSON.stringify(reference,null,2);
  if (typeof window === 'undefined') { module.exports = original; return; }
  const sim = window.PHIS_SIMULATOR;
  if (!sim || sim.environment !== 'development' || top !== self ||
      location.hostname !== '127.0.0.1' || location.protocol !== 'http:' ||
      location.pathname !== '/phis-simulator/v8') return;
  const $ = id => document.getElementById(id);
  const panel = document.createElement('section');
  panel.className='sim-card';
  panel.innerHTML='<h2>V8 · 합성 3건 전용</h2><input id="batch-file" type="file" accept=".json"><button id="run-v8">검증 후 가상 저장</button><pre id="audit-v8" aria-live="polite"></pre>';
  document.querySelector('main').prepend(panel);
  const input=$('batch-file');
  let ready=null, generation=0;
  const audit = (status,index=0) => {
    $('audit-v8').append(new Date().toISOString()+' #'+index+' '+status+'\n');
    return status;
  };
  input.onchange=async () => {
    ready=null;
    const token=++generation;
    let reason='FILE_REQUIRED';
    try {
      const file=input.files[0];
      if (!file) throw Error();
      reason='INVALID_FILE';
      if (!/\.json$/i.test(file.name)||!file.size||file.size>200000) throw Error();
      reason='INVALID_JSON';
      const raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      if (token!==generation) return;
      const data=JSON.parse(raw);
      reason='BATCH_INTEGRITY_FAILED';
      // Exact bytes after UTF-8 BOM removal reject duplicate keys and rehashed edits.
      if (raw!==original) throw Error();
      ready=data;
      audit('READY');
    } catch { if(token===generation) audit(reason); }
  };
  input.oncancel=()=>{ generation++; ready=null; audit('CANCELLED'); };
  const set=(id,value)=>{
    $(id).value=value;
    for(const type of ['input','change']) $(id).dispatchEvent(new Event(type,{bubbles:true}));
  };
  function run(builtin=false) {
    const batch=builtin && generation===0 ? reference : ready;
    const results=[];
    let reason='FILE_REQUIRED', created=0, resumed=0;
    const check=(ok,code)=>{if(!ok){reason=code;throw Error();}};
    const finish=(ok,status)=>JSON.stringify({test:'PHIS_SIM_V8_MULTI_PATIENT',ok,status,
      batchId:batch?.batchId,total:3,created,resumed,passed:created+resumed,
      failed:results.length-created-resumed,remaining:3-results.length,results});
    let current;
    try {
      check(batch,'FILE_REQUIRED');
      for (const [i,job] of batch.jobs.entries()) {
        reason='UI_ERROR';
        const {patient:{name,birth},jobId,memo}=job;
        const id='sim-patient-00'+(i+1);
        current={index:i+1,patient:name,jobId};
        const identity=(p,key)=>p?.[key]===id&&p.name===name&&p.birth===birth;
        const matches=r=>identity(r?.patient,'id')&&r.jobId===jobId&&r.memo===memo&&
          r.type==='simulated-visit-service'&&r.environment==='development';
        const existing=sim.getRecord(jobId);
        const rows=sim.listRecords();
        check(!rows.some(r=>r.patient.id===id&&r.memo===memo&&r.jobId!==jobId),'POSSIBLE_DUPLICATE');
        if(existing) check(matches(existing),'JOB_CONFLICT');
        else {
          $('tab-patients').click();
          set('search-name',name); set('search-birth',birth); $('btn-search').click();
          const found=document.querySelectorAll('#search-results [data-patient-id]');
          check(found.length===1&&!found[0].disabled&&identity(found[0].dataset,'patientId'),'TARGET_UNCONFIRMED');
          found[0].click();
          const detail=$('patient-detail');
          detail.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
          $('menu-visit-service').click();
          check(identity(detail.dataset,'patientId')&&!$('visit-panel').hidden,'IDENTITY_MISMATCH');
          set('visit-memo',memo); set('job-id',jobId);
          check(identity(detail.dataset,'patientId')&&$('visit-memo').value===memo&&
            $('job-id').value===jobId&&!$('btn-save-visit').disabled,'DRAFT_CHANGED');
          reason='SAVE_UNCERTAIN';
          $('btn-save-visit').click();
          const state=$('automation-status').textContent;
          check(state==='SAVED',['SAVE_FAILED','READBACK_FAILED'].includes(state)?state:reason);
        }
        reason='READBACK_FAILED';
        set('lookup-job-id',jobId); $('btn-readback').click();
        const record=JSON.parse($('saved-record-json').textContent);
        check($('automation-status').textContent==='READBACK_OK'&&$('record-readback').dataset.verified==='true'
          &&matches(record)&&record.id===sim.getRecord(jobId)?.id&&sim.listRecords().length===rows.length+(existing?0:1),reason);
        if(existing) resumed++; else created++;
        results.push({...current,ok:true,status:audit(existing?'ALREADY_VERIFIED':'INTEGRATION_VERIFIED',i+1)});
      }
      return finish(true,audit('INTEGRATION_VERIFIED'));
    } catch {
      if(current) results.push({...current,ok:false,status:reason});
      return finish(false,audit(reason,current?.index));
    }
  }
  $('run-v8').onclick=()=>run();
  window.VHM_V8=Object.freeze({run});
})();
