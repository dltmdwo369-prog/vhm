/* Drafts stay in memory. Explicit saves use the encrypted consultation lifecycle. */
(function(){
'use strict';
const forms=window.VHM_SURVEYS, drafts=new Map(), savedIds=new Map(); const current = {survey:'', checklist:''};
const panelsOpen = {survey:true, checklist:true};
let saving = false;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function validate(d){
 const f=forms.find(f=>f.id===d?.form);
 if(!f||typeof d.name!=='string'||!d.name.trim()||d.name.length>80||!Array.isArray(d.answers)||d.answers.length!==f.fields.length)throw Error('조사표 형식 또는 대상자 이름을 확인하세요.');
 d.answers.forEach((a,i)=>{const q=f.fields[i];if(q.options){if(q.multi){if(!Array.isArray(a)||new Set(a).size!==a.length||!a.every(v=>Number.isInteger(v)&&v>=0&&v<q.options.length))throw Error('조사표 선택값 오류');}else if(a!==null&&(!Number.isInteger(a)||a<0||a>=q.options.length))throw Error('조사표 선택값 오류');}else if(typeof a!=='string'||a.length>2000)throw Error('조사표 입력값 오류');});return d;
}
function fresh(f){return {form:f.id,name:'',answers:f.fields.map(q=>q.options?(q.multi?[]:null):'')};}
function checklistScore(d, f) {
 let complete = true, total = 0, maximum = 0;
 const sections = f.sections.map(section => {
  let points = 0, max = 0, answered = 0, count = 0;
  for (let i = section.start; i < section.end; i++) {
   const values = f.fields[i].points;
   if (!values) continue;
   count++;
   max += Math.max(...values);
   const value = values[d.answers[i]];
   if (value !== undefined) { points += value; answered++; }
  }
  if (!count) return '';
  complete &&= answered === count;
  total += points; maximum += max;
  return `${section.label} ${points}/${max}점 (${answered}/${count}문항)`;
 }).filter(Boolean);
 return sections.join(' · ') + ` · ${complete?'채점 대상 합계':'현재 응답 합계'} ${total}/${maximum}점.`;
}
function score(d){const checklist=forms.find(f=>f.id===d.form&&f.checklist);if(checklist)return checklistScore(d,checklist);const n=d.form==='phq'?9:d.form==='sgds'?15:0;if(!n)return '';const a=d.answers.slice(0,n),done=a.filter(x=>x!==null).length;let total=a.reduce((s,v,i)=>s+(v===null?0:d.form==='phq'?v:([0,4,6,10,12].includes(i)?v===1:v===0)?1:0),0);return `${done}/${n}문항 응답 · ${done===n?'총점':'응답한 문항 점수'} ${total}점`+(d.form==='sgds'&&done===n&&total>=8?' · 전문의 상담 권유(원본 기준)':'')+(d.form==='phq'&&a[8]>0?' · 9번 응답에 따라 위험 확인 및 정신건강복지센터 연계 검토':'')+' · 선별검사이며 진단이 아닙니다.';}
function mount(){
 const host=document.querySelector('#surveyTools');
 if(!host)return;
 host.innerHTML=[['survey','기초조사표 작성·저장'],['checklist','선별조사표·체크리스트 작성·저장']].map(([section,title])=>
  `<details class="card nt-yellow-card nt-survey-panel" data-survey-panel="${section}"${panelsOpen[section]?' open':''}>
    <summary>${title}</summary>
    <div class="row nt-survey-actions" id="${section}Buttons">${forms.filter(f=>!!f.checklist===(section==='checklist')).map(f=>
     `<button type="button" data-survey="${f.id}" aria-pressed="${current[section]===f.id}">${esc(f.title)}</button>`).join('')}</div>
    <p class="hint">저장 목록에서 대상자 이름과 양식으로 구분합니다. 저장 시 기기에 암호화해 보관하고, Drive 동기화가 켜져 있으면 Drive에도 저장합니다.</p>
    <div id="${section}Editor"></div>
  </details>`).join('');
 host.querySelectorAll('[data-survey-panel]').forEach(panel=>{
  const section=panel.dataset.surveyPanel;
  panel.ontoggle=()=>{if(panel.isConnected)panelsOpen[section]=panel.open;};
  panel.querySelectorAll('[data-survey]').forEach(button=>button.onclick=()=>{
   current[section]=button.dataset.survey;
   panel.querySelectorAll('[data-survey]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
   render(section);
  });
  render(section);
 });
}
function render(section){
 const box=document.querySelector('#'+section+'Editor'),f=forms.find(f=>f.id===current[section]);
 if(!box||!f)return;
 if(!drafts.has(f.id))drafts.set(f.id,fresh(f));
 const d=drafts.get(f.id);
 const question=(q,i)=>{
  const choices=q.options?(q.optionOrder||q.options.map((_,index)=>index)).map(index=>{
   const option=q.options[index];
   const checked=q.multi?d.answers[i].includes(index):d.answers[i]===index;
   const points=q.points&&!option.endsWith('점')?' ('+q.points[index]+'점)':'';
   return `<label><input type="${q.multi?'checkbox':'radio'}" name="${section}-${i}" data-q="${i}" value="${index}" ${checked?'checked':''}>${esc(option)}${points}</label>`;
  }).join(''):'';
  const field=q.options?`<div class="row nt-survey-actions">${choices}</div>${q.multi?'':`<button type="button" class="small" data-unset="${i}">선택 해제</button>`}`:
   `<textarea rows="2" maxlength="2000" data-q="${i}">${esc(d.answers[i])}</textarea>`;
  return `<fieldset class="nt-survey-question"><legend>${i+1}. ${esc(q.label)}</legend>${field}</fieldset>`;
 };
 const fields=f.sections?f.sections.map(s=>`<h4>${esc(s.label)}</h4>${f.fields.slice(s.start,s.end).map((q,i)=>question(q,s.start+i)).join('')}`).join(''):f.fields.map(question).join('');
 box.innerHTML=`<h3>${esc(f.title)}</h3><p class="hint">${esc(f.period)}</p><label class="f">대상자 이름<input id="${section}Name" maxlength="80" autocomplete="off" value="${esc(d.name)}"></label>${fields}
  <p id="${section}Score" role="status">${esc(score(d))}</p><div class="row nt-survey-actions"><button type="button" class="primary" id="${section}Save"${saving?' disabled':''}>이 ${f.checklist?'체크리스트':'조사표'} 새로 저장</button><button type="button" id="${section}Reset">새 대상자 / 입력 지우기</button></div><p id="${section}Status" role="status"></p>`;
 const control=suffix=>box.querySelector('#'+section+suffix);
 control('Name').oninput=e=>d.name=e.target.value;
 const updateScore=()=>{control('Score').textContent=score(d);};
 box.querySelectorAll('[data-q]').forEach(el=>el.oninput=()=>{
  const i=+el.dataset.q,q=f.fields[i];
  d.answers[i]=q.options?(q.multi?[...box.querySelectorAll(`[data-q="${i}"]:checked`)].map(x=>+x.value):+el.value):el.value;
  updateScore();
 });
 box.querySelectorAll('[data-unset]').forEach(button=>button.onclick=()=>{
  const input=box.querySelector(`[data-q="${button.dataset.unset}"]:checked`);
  if(input)input.checked=false;
  d.answers[+button.dataset.unset]=null;
  updateScore();
 });
 control('Save').onclick=async()=>{
  if(saving)return;
  const status=control('Status');
  const saveButtons=()=>document.querySelectorAll('#surveySave, #checklistSave');
  saving=true;
  saveButtons().forEach(button=>button.disabled=true);
  try{
   validate(d);
   await CONSULTATIONS.saveSurvey(structuredClone(d));
   status.textContent=document.querySelector('#consultStatus')?.textContent||'';
  }catch(error){status.textContent=error.message;}
  finally{saving=false;saveButtons().forEach(button=>button.disabled=false);}
 };
 control('Reset').onclick=()=>{
  if(confirm('이 양식의 이름과 응답을 지울까요? 저장본은 유지됩니다.')){
   drafts.set(f.id,fresh(f));savedIds.delete(f.id);render(section);
  }
 };
}
const sectionOf=id=>forms.find(f=>f.id===id)?.checklist?'checklist':'survey';
function restore(d,id){
 validate(d);
 if(id)savedIds.set(d.form,id);
 const section=sectionOf(d.form);
 current[section]=d.form;
 panelsOpen[section]=true;
 drafts.set(d.form,structuredClone(d));
 mount();
 document.querySelector(`[data-survey-panel="${section}"]`)?.scrollIntoView({block:'start'});
}
function clear(){savedIds.clear();drafts.clear();current.survey=current.checklist='';mount();}
function deleted(ids){
 for(const [form,id] of savedIds){
  if(!ids.includes(id))continue;
  drafts.delete(form);savedIds.delete(form);
  const section=sectionOf(form);
  if(current[section]===form)current[section]='';
 }
 mount();
}
window.SURVEYS={mount,restore,validate,clear,score,deleted,markSaved:(d,id)=>savedIds.set(d.form,id)};
mount();
})();
