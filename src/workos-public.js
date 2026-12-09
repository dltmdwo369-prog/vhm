// Education shares these UI helpers with the legacy application.
const $ = selector => document.querySelector(selector);
const S = {eduId:null};
const esc = value => String(value).replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);

(() => {
  const tabs = [...document.querySelectorAll('.public-nav a')];
  function showTab() {
    const active = tabs.find(link => link.hash === location.hash) || tabs[0];
    for (const link of tabs) {
      $(link.hash).hidden = link !== active;
      if (link === active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }
  addEventListener('hashchange', showTab);
  showTab();
  renderEdu();
  bindEdu();

  const make = (tag, text) => {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    return element;
  };
  const pairs = object => Object.entries(object);
  const model = VHM_REFERRALS;
  const services = VHM_PUBLIC_REFERRALS.services.map(model.service);
  const filterIds = ['field','group','route','intake'];
  const choices = [
    [...new Set(services.map(s => s.field))].sort().map(field => [field,field]),
    pairs(model.groupLabels), pairs(model.routes), pairs(model.intakeLabels)
  ];
  for (const [index, id] of filterIds.entries()) {
    const select = $('#referral-' + id);
    select.append(new Option('전체', ''));
    for (const [value,label] of choices[index]) select.append(new Option(label,value));
    select.addEventListener('change', renderReferrals);
  }
  // Legacy broad needs still advertised by catalogs are included with their refined groups.
  const broadNeeds = [...new Set(services.flatMap(service => service.needs))];
  const broadIds = new Map(broadNeeds.map((label,index) => [label,'public-need-' + index]));
  const needGroups = model.groupedNeeds([{items:broadNeeds.map(label => ({label,id:broadIds.get(label)}))}]);
  for (const group of needGroups) {
    if (!group.items.length) continue;
    const fieldset = make('fieldset');
    fieldset.append(make('legend',group.name));
    for (const item of group.items) {
      const label = make('label'), checkbox = make('input');
      checkbox.type = 'checkbox';
      checkbox.value = item.id;
      label.append(checkbox,document.createTextNode(' ' + item.label));
      fieldset.append(label);
    }
    $('#referral-needs').append(fieldset);
  }

  function link(title, url) {
    const safe = model.safeUrl(url);
    if (!safe) return null;
    const anchor = make('a',title);
    anchor.href = safe;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    return anchor;
  }
  function referralCard(service, hits) {
    const detail = make('details');
    detail.append(make('summary', service.name + ' · ' + (service.org || '기관 미확인')));
    const entries = make('dl');
    const fields = [
      ['분야', service.field], ['대상조건',service.conditions], ['연락처',service.contact],
      ['의뢰 방식',model.routes[service.referralCode]], ['접수 상태',service.intakeStatus],
      ['신청 절차',service.apply], ['필요 서류',service.docs], ['사전 승인',service.preapprovalStatus],
      ['메모',service.memo], ['양식',service.formsNote || '담당기관에 최신 양식 요청'],
      ['최종 확인일',service.checkedAt], ['공식 안내 발행일',service.sourcePublishedDate]
    ];
    if (hits.length) fields.unshift(['추천 근거',hits.join(' · ')]);
    for (const [label,value] of fields) entries.append(make('dt',label),make('dd',value || '미확인'));
    detail.append(entries);
    const sources = make('ul');
    const anchors = [
      link(service.officialSourceTitle || '공식 안내',service.officialGuideUrl),
      ...service.forms.map(form => link(form.name,form.url))
    ];
    for (const anchor of anchors.filter(Boolean)) {
      const item = make('li');
      item.append(anchor);
      sources.append(item);
    }
    if (sources.childElementCount) detail.append(sources);
    return detail;
  }
  function renderReferrals() {
    const query = $('#referral-query').value;
    const [field,group,route,intake] = filterIds.map(id => $('#referral-' + id).value);
    const selected = new Set([...document.querySelectorAll('#referral-needs input:checked')].map(e => e.value));
    const expanded = model.expandNeedSelection(needGroups, selected);
    const results = $('#referral-results');
    results.replaceChildren();
    let count = 0;
    for (const [status,label] of [['consultable','상담 및 연계 가능'],['needs_contact','담당기관 확인 필요']]) {
      const matches = [];
      for (const service of services) {
        if (service.verificationStatus !== status || !model.matchesSearch(service,query) ||
            (field && service.field !== field) || (group && !model.groups(service).includes(group)) ||
            (route && String(service.referralCode) !== route) || (intake && model.intake(service) !== intake)) continue;
        const hits = [...new Set([
          ...model.refinedHits(service,service.needs,expanded),
          ...service.needs.filter(need => expanded.has(broadIds.get(need)))
        ])];
        if (!selected.size || hits.length) matches.push(referralCard(service,hits));
      }
      if (matches.length) results.append(make('h3',label + ' ' + matches.length + '건'),...matches);
      count += matches.length;
    }
    $('#referral-count').textContent = count ? (selected.size ? '검토 후보 ' : '검색 결과 ') + count + '건' : '일치하는 서비스가 없습니다.';
  }
  $('#referral-query').addEventListener('input',renderReferrals);
  $('#referral-needs').addEventListener('change',renderReferrals);
  // Normalize browser-restored UI before the first render as well as on return.
  function clearEphemeral() {
    $('#public-birth').value = '';
    $('#public-age').textContent = '생년월일은 화면에서만 사용합니다.';
    $('#referral-query').value = '';
    for (const id of filterIds) $('#referral-' + id).value = '';
    for (const checkbox of document.querySelectorAll('#referral-needs input')) checkbox.checked = false;
    if (EDU.query || $('#eduQuery')?.value) {
      EDU.query = '';
      renderEdu();
    }
    renderReferrals();
  }
  $('#age-clear').addEventListener('click',() => {
    $('#public-birth').value = '';
    $('#public-birth').dispatchEvent(new Event('input'));
  });
  $('#public-birth').addEventListener('input',event => {
    const [year,month,day] = event.target.value.split('-').map(Number);
    if (!day) {
      $('#public-age').textContent = '생년월일은 화면에서만 사용합니다.';
      return;
    }
    const now = new Date();
    const beforeBirthday = month > now.getMonth() + 1 || (month === now.getMonth() + 1 && day > now.getDate());
    const age = now.getFullYear() - year - Number(beforeBirthday);
    $('#public-age').textContent = age < 0 ? '미래 날짜입니다.' : '만 ' + age + '세';
  });
  addEventListener('pagehide',clearEphemeral);
  addEventListener('pageshow',clearEphemeral);

  // This local schema has no free-text field, identifiers from legacy, or cloud connection.
  const planKey = 'vhm-public-work-plan-v1';
  const planTypes = new Map([['work','일반 업무'],['education','교육'],['meeting','회의'],['monthly','월간 업무 계획']]);
  const now = new Date();
  let month = new Date(now.getFullYear(),now.getMonth(),1);
  let editId = null;
  function readPlan() {
    const entries = JSON.parse(localStorage.getItem(planKey) || '[]');
    if (!Array.isArray(entries)) throw new Error('invalid plan');
    return entries.map(entry => {
      const {id,date,time,type} = entry || {};
      if (!validPlan({id,date,time,type})) throw new Error('invalid plan entry');
      return {id,date,time,type};
    });
  }
  function validPlan({id,date,time,type}) {
    return typeof id === 'string' && /^[a-z0-9-]{1,64}$/.test(id) &&
      typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date &&
      typeof time === 'string' && (time === '' || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) &&
      planTypes.has(type);
  }
  function renderPlan() {
    $('#plan-month').textContent = new Intl.DateTimeFormat('ko',{year:'numeric',month:'long'}).format(month);
    const prefix = month.getFullYear() + '-' + String(month.getMonth() + 1).padStart(2,'0');
    const list = $('#plan-list');
    list.replaceChildren();
    let entries;
    try { entries = readPlan(); }
    catch { $('#plan-status').textContent = '이 브라우저의 일반 업무 일정을 읽을 수 없습니다.'; return; }
    const matching = entries.filter(entry => entry.date.startsWith(prefix + '-')).sort((a,b) =>
      (a.date + a.time).localeCompare(b.date + b.time));
    for (const entry of matching) {
      const row = make('li',[entry.date,entry.time,planTypes.get(entry.type)].filter(Boolean).join(' · '));
      const edit = make('button','편집'), remove = make('button','삭제');
      edit.onclick = () => {
        editId = entry.id;
        $('#plan-date').value = entry.date;
        $('#plan-time').value = entry.time;
        $('#plan-type').value = entry.type;
        $('#plan-save').textContent = '수정 저장';
        $('#plan-cancel').hidden = false;
        $('#plan-date').focus();
      };
      remove.onclick = () => savePlan(entries => entries.filter(item => item.id !== entry.id),'일정을 삭제했습니다.',() => {
        if (editId === entry.id) resetForm();
      });
      row.append(edit,remove);
      list.append(row);
    }
    if (!matching.length) list.append(make('li','이달에 등록된 일반 업무 일정이 없습니다.'));
  }
  function savePlan(change,message,after) {
    try {
      localStorage.setItem(planKey,JSON.stringify(change(readPlan())));
      after();
      renderPlan();
      $('#plan-status').textContent = message;
    } catch {
      $('#plan-status').textContent = '일정을 저장하지 못했습니다. 브라우저 저장소를 확인하세요.';
    }
  }
  function resetForm() {
    editId = null;
    $('#public-plan-form').reset();
    $('#plan-save').textContent = '일정 추가';
    $('#plan-cancel').hidden = true;
  }
  $('#public-plan-form').addEventListener('submit',event => {
    event.preventDefault();
    const editing = editId;
    const record = {
      id: editing || crypto.randomUUID(), date:$('#plan-date').value,
      time:$('#plan-time').value, type:$('#plan-type').value
    };
    if (!validPlan(record)) return;
    savePlan(entries => {
      if (editing && !entries.some(entry => entry.id === editing)) throw new Error('missing plan');
      return [...entries.filter(entry => entry.id !== record.id),record];
    },'이 브라우저에 일정을 저장했습니다.',() => {
      const [year,index] = record.date.split('-').map(Number);
      month = new Date(year,index - 1,1);
      resetForm();
    });
  });
  $('#plan-cancel').addEventListener('click',resetForm);
  for (const [id,step] of [['previous',-1],['next',1]]) {
    $('#plan-' + id).addEventListener('click',() => {
      month = new Date(month.getFullYear(),month.getMonth() + step,1);
      renderPlan();
    });
  }
  addEventListener('storage',event => { if (event.key === planKey) renderPlan(); });
  clearEphemeral();
  renderPlan();
})();
