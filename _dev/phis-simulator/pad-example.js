// Paste into PAD "Run JavaScript function on web page". Synthetic local page only.
function ExecuteScript() {
  const reply = value => JSON.stringify(value);
  const marker = document.querySelector('meta[name="vhm-phis-development"]')?.content;
  const localServer = ['localhost','127.0.0.1'].includes(location.hostname)
    && location.protocol === 'http:' && marker === 'enabled-by-local-development-server';
  const localFile = location.protocol === 'file:' && location.hostname === ''
    && marker === 'enabled-local-standalone-file';
  if ((!localServer && !localFile) || window.top !== window.self
      || document.documentElement.dataset.simulator !== 'phis-v1') {
    return reply({ok:false,status:'WRONG_ENVIRONMENT'});
  }
  if (!document.querySelector('#simulator-controls') || document.querySelector('#simulator-controls').disabled) {
    return reply({ok:false,status:'NOT_READY'});
  }
  const name = '김테스트', birth = '1955-03-12';
  const memo = '혈압 측정 및 복약 상태 확인. 저염식 교육 실시.';
  const jobId = 'sim-job-pad-kim-001';
  const status = () => document.querySelector('#automation-status').textContent;
  const set = (selector,value) => {
    const el = document.querySelector(selector);
    el.value = value;
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
  };
  document.querySelector('#tab-patients').click();
  set('#search-name',name);
  set('#search-birth',birth);
  document.querySelector('#btn-search').click();
  const rows = document.querySelectorAll('#search-results [data-patient-id]');
  if (rows.length !== 1 || rows[0].disabled) return reply({ok:false,status:status(),matches:rows.length});
  if (rows[0].dataset.name !== name || rows[0].dataset.birth !== birth) return reply({ok:false,status:'IDENTITY_MISMATCH'});
  rows[0].click();
  document.querySelector('#patient-detail').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
  document.querySelector('#menu-visit-service').click();
  if (document.querySelector('#visit-panel').hidden || document.querySelector('#btn-save-visit').disabled) {
    return reply({ok:false,status:status()});
  }
  set('#visit-memo',memo);
  set('#job-id',jobId);
  document.querySelector('#btn-save-visit').click();
  if (status() !== 'SAVED') return reply({ok:false,status:status()});
  const initialCount = Number(document.querySelector('#saved-record-count').textContent);
  const saved = JSON.parse(document.querySelector('#saved-record-json').textContent);
  set('#lookup-job-id',jobId);
  document.querySelector('#btn-readback').click();
  const loaded = JSON.parse(document.querySelector('#saved-record-json').textContent);
  const verified = document.querySelector('#record-readback').dataset.verified === 'true'
    && loaded.id === saved.id && loaded.jobId === jobId
    && loaded.patient.name === name && loaded.patient.birth === birth
    && loaded.memo === memo && loaded.type === 'simulated-visit-service';
  if (!verified || status() !== 'READBACK_OK') return reply({ok:false,status:'READBACK_FAILED'});
  // Exercise idempotency as the final step; another click must reuse the same record.
  document.querySelector('#btn-save-visit').click();
  const duplicateSafe = status() === 'SAVED'
    && document.querySelector('#automation-status').dataset.idempotent === 'true'
    && Number(document.querySelector('#saved-record-count').textContent) === initialCount
    && document.querySelector('#record-readback').dataset.recordId === saved.id;
  return reply({ok:duplicateSafe,status:status(),jobId,recordId:saved.id,readbackVerified:verified,duplicateSafe});
}
