/* Standalone development fixture. No production modules, auth, persistence or network APIs. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const marker = document.querySelector('meta[name="vhm-phis-development"]')?.content;
  const localServer = ['127.0.0.1', 'localhost'].includes(location.hostname)
    && location.protocol === 'http:' && marker === 'enabled-by-local-development-server';
  const localFile = location.protocol === 'file:' && location.hostname === ''
    && marker === 'enabled-local-standalone-file';
  if ((!localServer && !localFile) || window.top !== window.self
      || document.documentElement.dataset.simulator !== 'phis-v1') {
    $('automation-message').textContent = '전용 로컬 개발 서버 또는 단일 HTML 파일을 직접 열어 실행하세요. 운영용 기능이 아닙니다.';
    $('menu-visit-service').disabled = true;
    return;
  }

  const BASE = Object.freeze([
    Object.freeze({id:'sim-patient-001', name:'김테스트', birth:'1955-03-12'}),
    Object.freeze({id:'sim-patient-002', name:'이가상', birth:'1960-05-20'}),
    Object.freeze({id:'sim-patient-003', name:'박연습', birth:'1958-09-15'})
  ]);
  const EXAMPLE = '혈압 측정 및 복약 상태 확인. 저염식 교육 실시.';
  const records = new Map();
  let matches = [], selected = null, editorOpen = false, sequence = 0, lastSearch = null;
  const clone = value => typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));
  let jobSequence = 0;
  const node = (tag, value, id) => {
    const element = document.createElement(tag);
    if (value != null) element.textContent = String(value);
    if (id) element.id = id;
    return element;
  };
  function status(code, message, record = null, duplicate = false) {
    const el = $('automation-status');
    el.textContent = code;
    Object.assign(el.dataset, {status:code, environment:'development', recordId:record?.id || '', jobId:record?.jobId || '', idempotent:String(duplicate)});
    $('automation-message').textContent = message;
  }
  function patients() {
    const scenario = $('simulation-scenario').value;
    if (scenario === 'normal') return BASE;
    // Only provided synthetic names and birth dates are used, never an invented real person.
    if (scenario === 'same-name') return BASE.map(p => p.id === 'sim-patient-002' ? {...p, name:'김테스트'} : p);
    if (scenario === 'duplicate') return [...BASE, {...BASE[0], id:'sim-patient-duplicate-001'}];
    return [];
  }
  const query = () => ({name:$('search-name').value, birth:$('search-birth').value, scenario:$('simulation-scenario').value});
  const exactMatches = q => patients().filter(p => p.name === q.name && p.birth === q.birth);
  const equalQuery = (a, b) => !!a && a.name === b.name && a.birth === b.birth && a.scenario === b.scenario;
  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const d = new Date(value + 'T00:00:00Z');
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === value;
  }
  function selectionIsCurrent() {
    if (!selected || !lastSearch || !equalQuery(lastSearch, query()) || matches.length !== 1) return false;
    const current = exactMatches(query());
    return current.length === 1 && current[0].id === selected.id && current[0].name === selected.name && current[0].birth === selected.birth;
  }
  function hideMenu() {
    const menu=$('patient-context-menu'), restore=menu.contains(document.activeElement);
    menu.hidden=true;
    if(restore&&selected)$('patient-detail').focus({preventScroll:true});
  }
  function clearReadback() {
    const area = $('record-readback');
    Object.assign(area.dataset, {verified:'false', jobId:'', recordId:'', patientId:''});
    area.replaceChildren(node('p', '아직 조회한 가상 기록이 없습니다.'));
  }
  function memoChanged() {
    $('memo-state').textContent = $('visit-memo').value.length + '자 · 가상 메모만 입력하세요.';
    if (editorOpen) status('EDITING', '가상 기타사항을 수정했습니다. 저장 후 재조회로 확인하세요.');
  }
  function invalidate(message = '검색을 실행하세요.', code = 'SEARCH_DIRTY') {
    matches = []; selected = null; lastSearch = null; editorOpen = false;
    hideMenu(); clearReadback();
    $('search-results').replaceChildren();
    $('search-results').dataset.matchCount = '0';
    Object.assign($('patient-detail').dataset, {patientId:'', name:'', birth:''});
    $('patient-detail').replaceChildren(node('p', '검색 후 대상자를 선택하세요.'));
    $('btn-open-visit-menu').disabled = true;
    $('visit-panel').hidden = true;
    $('btn-save-visit').disabled = true;
    $('visit-memo').value = ''; memoChanged();
    status(code, message);
  }
  function search() {
    invalidate();
    const q = query();
    if (!q.name.trim() || !validDate(q.birth)) {
      status('INVALID_SEARCH', '가상 대상자 이름과 생년월일 YYYY-MM-DD를 모두 입력하세요.');
      return;
    }
    lastSearch = q;
    matches = exactMatches(q);
    $('search-results').dataset.matchCount = String(matches.length);
    if (!matches.length) {
      $('search-results').append(node('p', '대상자 없음 (0건)'));
      status('NO_MATCH', '이름·생년월일이 정확히 일치하는 가상 대상자가 없습니다.');
      return;
    }
    $('search-results').append(node('p', '일치 대상자 ' + matches.length + '건'));
    const ul = node('ul');
    for (const p of matches) {
      const li = node('li'), button = node('button');
      button.type = 'button'; button.className = 'sim-patient';
      Object.assign(button.dataset, {patientId:p.id, name:p.name, birth:p.birth});
      button.disabled = matches.length !== 1;
      button.setAttribute('aria-disabled', String(button.disabled));
      button.append(node('b', p.name), node('span', p.birth), node('span', '선택'));
      button.addEventListener('click', () => selectPatient(p.id));
      li.append(button); ul.append(li);
    }
    $('search-results').append(ul);
    status(matches.length === 1 ? 'MATCH_FOUND' : 'AMBIGUOUS_MATCH', matches.length === 1 ? '정확히 일치하는 1명을 확인한 뒤 선택하세요.' : '2건 이상입니다. 자동 처리를 중단합니다. 대상자 선택·입력·저장은 차단됩니다.');
  }
  function selectPatient(id) {
    if (matches.length !== 1 || !equalQuery(lastSearch, query()) || exactMatches(query()).length !== 1 || matches[0].id !== id) {
      status('SELECTION_BLOCKED', '검색 조건이 변경되었거나 일치 결과가 1건이 아닙니다. 다시 검색하세요.');
      return;
    }
    selected = clone(matches[0]); hideMenu(); editorOpen = false;
    Object.assign($('patient-detail').dataset, {patientId:selected.id, name:selected.name, birth:selected.birth});
    $('patient-detail').replaceChildren(node('p', '이름: ' + selected.name), node('p', '생년월일: ' + selected.birth), node('p', '테스트 ID: ' + selected.id));
    $('btn-open-visit-menu').disabled = false;
    $('btn-save-visit').disabled = true; $('visit-panel').hidden = true;
    status('SELECTED', '가상 대상자를 선택했습니다. 대상자 정보에서 우클릭하세요.');
  }
  function openMenu(event) {
    event?.preventDefault();
    if (!selectionIsCurrent()) {
      hideMenu(); status('SELECTION_REQUIRED', '정확히 일치하는 1명을 검색·선택해야 메뉴를 열 수 있습니다.');
      return;
    }
    const menu = $('patient-context-menu'), rect = $('patient-detail').getBoundingClientRect();
    menu.hidden = false;
    const x = event?.clientX || rect.left + 12, y = event?.clientY || rect.top + 12;
    menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px';
    status('CONTEXT_MENU_OPEN', '방문서비스 입력 메뉴를 선택하세요.');
    $('menu-visit-service').focus({preventScroll:true});
  }
  function openEditor() {
    if ($('patient-context-menu').hidden || !selectionIsCurrent()) {
      status('SELECTION_REQUIRED', '현재 대상자의 우클릭 메뉴에서 방문서비스 입력을 선택하세요.');
      return;
    }
    hideMenu(); editorOpen = true; $('visit-panel').hidden = false;
    $('btn-save-visit').disabled = false;
    status('EDITING', '가상 기타사항과 sim-job- 작업 ID를 확인하세요.');
    $('visit-memo').focus();
  }
  const samePayload = (a, b) => a.patient.id === b.patient.id && a.patient.name === b.patient.name && a.patient.birth === b.patient.birth && a.memo === b.memo && a.jobId === b.jobId;
  function readRecord(jobId, simulate = true) {
    const record = records.get(jobId);
    if (!record) return null;
    const result = clone(record);
    if (simulate && $('simulation-save-mode').value === 'readback-mismatch') result.memo += ' [가상 재조회 불일치]';
    return result;
  }
  function displayRecord(record, verified) {
    const area = $('record-readback');
    Object.assign(area.dataset, {verified:String(verified), jobId:record.jobId, recordId:record.id, patientId:record.patient.id});
    area.replaceChildren(node('p', record.patient.name, 'saved-patient-name'), node('p', record.patient.birth, 'saved-patient-birth'), node('p', record.jobId, 'saved-job-id'), node('p', record.id, 'saved-record-id'), node('p', record.memo, 'saved-visit-memo'), node('pre', JSON.stringify(record,null,2), 'saved-record-json'));
  }
  function save() {
    if (!editorOpen || !selectionIsCurrent()) {
      invalidate('대상자 또는 검색 조건이 변경되었습니다. 정확히 일치하는 1명을 다시 검색·선택하세요.', 'WORKFLOW_BLOCKED');
      return;
    }
    const memo = $('visit-memo').value, jobId = $('job-id').value, mode = $('simulation-save-mode').value;
    if (!memo.trim() || memo.length > 5000 || jobId.length > 100 || !/^sim-job-[A-Za-z0-9][A-Za-z0-9_-]*$/.test(jobId)) {
      status('VALIDATION_ERROR', '기타사항(1~5,000자)과 sim-job-로 시작하는 테스트 작업 ID를 확인하세요.');
      return;
    }
    if (!['normal','fail','readback-mismatch'].includes(mode)) {
      status('VALIDATION_ERROR', '유효한 저장 시험 모드를 선택하세요.');
      return;
    }
    const expected = {jobId, patient:clone(selected), memo}, existing = records.get(jobId);
    if (existing && !samePayload(existing, expected)) {
      status('JOB_CONFLICT', '같은 작업 ID에 다른 대상자나 내용이 저장되어 있습니다. 덮어쓰거나 중복 생성하지 않았습니다.');
      return;
    }
    if (mode === 'fail') {
      status('SAVE_FAILED', '가상 저장 실패입니다. 새 기록을 생성하지 않았습니다.');
      return;
    }
    if (!existing) records.set(jobId, {...expected, id:'sim-visit-' + String(++sequence).padStart(6,'0'), schema:1, type:'simulated-visit-service', environment:'development', createdAt:new Date().toISOString()});
    $('saved-record-count').textContent = String(records.size);
    $('lookup-job-id').value = jobId;
    const stored = readRecord(jobId), verified = samePayload(stored, expected);
    displayRecord(stored, verified);
    if (!verified) {
      status('READBACK_FAILED', '가상 재조회 내용이 요청과 다릅니다. SAVED로 처리하지 않습니다.');
      return;
    }
    status('SAVED', existing ? '같은 작업의 가상 기록을 재조회·검증했습니다. 중복 기록은 없습니다.' : '가상 방문기록을 생성하고 대상자·원문·작업 ID를 재조회하여 검증했습니다.', stored, !!existing);
  }
  function lookup() {
    const jobId = $('lookup-job-id').value, actual = records.get(jobId), stored = readRecord(jobId);
    if (!actual || !stored) {
      clearReadback(); status('RECORD_NOT_FOUND', '이 창에 해당 작업 ID의 가상 기록이 없습니다.');
      return;
    }
    const verified = samePayload(actual, stored);
    displayRecord(stored, verified);
    status(verified ? 'READBACK_OK' : 'READBACK_FAILED', verified ? '가상 저장소에서 원문·대상자·작업 ID를 다시 확인했습니다.' : '가상 재조회 내용이 일치하지 않습니다.', verified ? stored : null);
  }
  function newJob() {
    $('job-id').value = 'sim-job-' + (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Date.now().toString(36) + '-' + (++jobSequence));
    if (editorOpen) status('EDITING', '새 테스트 작업 ID를 만들었습니다. 가상 기록은 아직 저장하지 않았습니다.');
  }
  function describeScenario() {
    const messages = {
      normal:'기본 가상정보: 김테스트 / 1955-03-12, 이가상 / 1960-05-20, 박연습 / 1958-09-15.',
      'same-name':'동명이인 시험: 이가상 레코드의 이름만 김테스트로 가상 치환합니다. 제공된 생년월일은 그대로이며 이름·생년월일 정확 일치로 구분합니다.',
      duplicate:'중복 시험: 김테스트 / 1955-03-12 복사본 1건을 추가합니다. 2건 이상이면 자동 처리 중단.'
    };
    $('scenario-description').textContent = messages[$('simulation-scenario').value] || '유효한 가상 시나리오를 선택하세요.';
  }
  function reset() {
    records.clear(); sequence = 0;
    $('simulation-scenario').value = 'normal'; $('simulation-save-mode').value = 'normal';
    $('search-name').value = BASE[0].name; $('search-birth').value = BASE[0].birth;
    $('lookup-job-id').value = ''; $('saved-record-count').textContent = '0';
    newJob(); describeScenario(); invalidate('가상 기록을 초기화했습니다. 실제 데이터에는 접근하지 않았습니다.', 'READY');
  }
  $('patient-search').addEventListener('submit', event => { event.preventDefault(); search(); });
  $('visit-form').addEventListener('submit', event => { event.preventDefault(); save(); });
  for (const id of ['search-name','search-birth']) for (const type of ['input','change']) $(id).addEventListener(type, () => invalidate('검색 조건이 변경되었습니다. 다시 검색하세요.'));
  for (const type of ['input','change']) $('visit-memo').addEventListener(type, memoChanged);
  for (const type of ['input','change']) $('job-id').addEventListener(type, () => { if (editorOpen) status('EDITING', '작업 ID가 변경되었습니다. 저장 시 중복 여부를 확인합니다.'); });
  $('simulation-scenario').addEventListener('change', () => { invalidate('가상 검색 시나리오를 변경했습니다. 다시 검색하세요.'); describeScenario(); });
  $('simulation-save-mode').addEventListener('change', () => status(editorOpen ? 'EDITING' : 'READY', '가상 저장·재조회 시험 모드를 변경했습니다.'));
  $('patient-detail').addEventListener('contextmenu', openMenu);
  $('patient-detail').addEventListener('keydown', event => { if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) openMenu(event); });
  $('btn-open-visit-menu').addEventListener('click', () => openMenu());
  $('menu-visit-service').addEventListener('click', openEditor);
  $('btn-example-memo').addEventListener('click', () => { $('visit-memo').value = EXAMPLE; $('visit-memo').dispatchEvent(new Event('input',{bubbles:true})); $('visit-memo').dispatchEvent(new Event('change',{bubbles:true})); });
  $('btn-new-job').addEventListener('click', newJob);
  $('btn-readback').addEventListener('click', lookup);
  $('btn-reset-simulator').addEventListener('click', reset);
  $('tab-patients').addEventListener('click', () => { $('patients-panel').hidden = false; hideMenu(); $('search-name').focus(); });
  document.addEventListener('click', event => { if (!$('patient-context-menu').contains(event.target) && !$('patient-detail').contains(event.target) && event.target !== $('btn-open-visit-menu')) hideMenu(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hideMenu(); });
  window.addEventListener('resize', hideMenu);
  window.PHIS_SIMULATOR = Object.freeze({
    version:'1', environment:'development',
    getRecord:jobId => readRecord(String(jobId), false),
    listRecords:() => Array.from(records.values(), clone),
    reset
  });
  $('simulator-controls').disabled = false;
  reset();
})();
