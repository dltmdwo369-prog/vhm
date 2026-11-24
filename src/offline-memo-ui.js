(() => {
  const $ = id => document.getElementById(id);
  const codec = OfflineMemoCode;
  let generation = 0;
  let locked = false;
  let busy = false;
  let downloadUrl = '';
  const importedFiles = new Set();
  const actions = ['generateStandard', 'generateFree', 'restoreCode', 'selectRestored', 'generateFile', 'importFile'];
  function status(message, error = false) {
    $('status').textContent = message;
    $('status').dataset.error = String(error);
  }
  function setBusy(value) {
    busy = value;
    for (const id of actions) $(id).disabled = value || !globalThis.crypto?.subtle;
    for (const id of ['freeText','reviewedText','incomingCode','incomingPassword','incomingFile','filePassword','filePasswordConfirm','importPassword']) $(id).disabled = value;
    $('standardChoices').querySelectorAll('input').forEach(input => { input.disabled = value; });
  }
  function clearDownload() {
    const link = $('saveEncryptedFile');
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    downloadUrl = '';
    link.removeAttribute('href');
    link.removeAttribute('download');
    link.hidden = true;
  }
  function reset(message = '') {
    generation++;
    clearDownload();
    $('incomingFile').value = '';
    for (const el of document.querySelectorAll('textarea,input[type=password]')) el.value = '';
    for (const el of document.querySelectorAll('input[type=checkbox]')) el.checked = false;
    for (const id of ['standardLength','freeLength']) $(id).textContent = '';
    setBusy(false);
    status(message);
  }
  const ids = () => Array.from($('standardChoices').querySelectorAll('input:checked'), field => field.value);
  for (const [id, phrase] of Object.entries(OFFLINE_DICTIONARY.phrases)) {
    const label = document.createElement('label');
    const field = document.createElement('input');
    field.type = 'checkbox';
    field.value = id;
    label.append(field, document.createTextNode(phrase));
    $('standardChoices').append(label);
  }
  const supported = !!globalThis.crypto?.subtle;
  if (supported) codec.dictionaryHash().then(hash => {
    $('dictionaryInfo').textContent = '문구 사전 ' + codec.version + ' · ' + hash;
  });
  else status('이 브라우저 환경에서 Web Crypto를 사용할 수 없습니다. 승인된 HTTPS 주소나 지원하는 브라우저에서 파일을 여세요.', true);
  setBusy(false);
  function show(receive) {
    $('sendPanel').hidden = receive;
    $('receivePanel').hidden = !receive;
    $('sendMode').setAttribute('aria-pressed', String(!receive));
    $('receiveMode').setAttribute('aria-pressed', String(receive));
  }
  if (location.hash === '#import') show(true);
  $('sendMode').onclick = () => show(false);
  $('receiveMode').onclick = () => show(true);
  $('clearData').onclick = () => reset('이 화면의 입력, 코드, 암호와 복원 문장을 지웠습니다.');
  $('lockData').onclick = () => {
    locked = !locked;
    reset(locked ? '입력을 지우고 전송 화면을 잠갔습니다.' : '새 전송을 시작할 수 있습니다.');
    $('transferPanels').hidden = locked;
    $('sendMode').disabled = locked;
    $('receiveMode').disabled = locked;
    $('lockData').textContent = locked ? '다시 시작' : '잠금';
  };
  $('standardChoices').onchange = () => {
    $('standardPreview').value = codec.joinPhrases(ids());
    $('standardCode').value = '';
    $('standardLength').textContent = '';
  };
  $('freeText').oninput = () => {
    clearDownload();
    const {bytes, length} = codec.inspect($('freeText').value);
    $('freeLength').textContent = bytes > codec.maxBytes ? bytes.toLocaleString() + '바이트 · 8,192바이트 한도 초과'
      : bytes ? bytes.toLocaleString() + '바이트 · 코드 ' + length.toLocaleString() + '자(구분 기호 포함)' : '';
    $('generatedPassword').value = '';
    $('encryptedCode').value = '';
    $('reviewedText').checked = false;
  };
  for (const id of ['incomingCode','incomingPassword','incomingFile','importPassword']) $(id).oninput = () => {
    $('restoredText').value = '';
    status('');
  };
  function run(work, display) {
    return async () => {
      if (busy || locked || !supported) return;
      const current = ++generation;
      setBusy(true);
      status('처리 중…');
      try {
        const result = await work();
        if (current === generation) display(result);
      } catch (error) {
        if (current === generation) status(error instanceof Error && error.name === 'Error' ? error.message : '전송 데이터를 처리하지 못했습니다.', true);
      } finally {
        if (current === generation) setBusy(false);
      }
    };
  }
  $('generateStandard').onclick = run(() => codec.standard(ids()), code => {
    $('standardCode').value = code;
    $('standardLength').textContent = codec.version + ' · 코드 ' + code.length + '자';
    status('표준 코드를 만들었습니다.');
  });
  $('generateFree').onclick = run(async () => {
    if (!$('reviewedText').checked) throw new Error('대상자 식별정보 제거 여부를 먼저 확인하세요.');
    const password = codec.newPassword();
    return {password, code:await codec.encrypt($('freeText').value, password)};
  }, ({password, code}) => {
    $('generatedPassword').value = password;
    $('encryptedCode').value = code;
    status('암호화 코드를 만들었습니다. 복호화 암호는 별도로 전달하세요.');
  });
  $('restoreCode').onclick = run(async () => {
    $('restoredText').value = '';
    const password = $('incomingPassword').value;
    $('incomingPassword').value = '';
    return codec.restore($('incomingCode').value, password);
  }, text => {
    $('restoredText').value = text;
    const format = $('incomingCode').value.replace(/\s/g, '').toUpperCase().startsWith('B1-')
      ? 'B1 암호와 무결성 확인' : codec.version + ' 문구 사전 및 체크섬 확인';
    status(format + ' · 복원 완료');
  });
  for (const id of ['filePassword','filePasswordConfirm']) $(id).oninput = clearDownload;
  $('generateFile').onclick = run(async () => {
    clearDownload();
    const password = $('filePassword').value;
    const confirmation = $('filePasswordConfirm').value;
    $('filePassword').value = '';
    $('filePasswordConfirm').value = '';
    if (!$('reviewedText').checked) throw new Error('대상자 식별정보 제거 여부를 먼저 확인하세요.');
    if (password !== confirmation) throw new Error('전송 암호와 확인 입력이 일치하지 않습니다.');
    return codec.encryptFile($('freeText').value, password);
  }, bytes => {
    const suffix = Array.from(crypto.getRandomValues(new Uint8Array(8)),
      byte => byte.toString(16).padStart(2, '0')).join('');
    downloadUrl = URL.createObjectURL(new Blob([bytes], {type:'application/octet-stream'}));
    const link = $('saveEncryptedFile');
    link.href = downloadUrl;
    link.download = 'consultation-' + suffix + '.vhmx';
    link.hidden = false;
    status('암호화 파일을 만들었습니다. .vhmx 파일을 내려받아 기관 허용 USB로 이동하세요.');
  });
  $('importFile').onclick = run(async () => {
    $('restoredText').value = '';
    const file = $('incomingFile').files[0];
    const password = $('importPassword').value;
    $('importPassword').value = '';
    if (!file || !/\.vhmx$/i.test(file.name)) throw new Error('USB의 .vhmx 파일을 선택하세요.');
    if (file.size > codec.maxFileBytes) throw new Error('.vhmx 파일 크기 한도를 초과했습니다.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    const fingerprint = await codec.fileFingerprint(bytes);
    if (importedFiles.has(fingerprint)) throw new Error('이 화면에서 이미 복원한 파일입니다. 같은 파일을 다시 처리하지 않았습니다.');
    const text = await codec.openFile(bytes, password);
    return {text, fingerprint};
  }, ({text, fingerprint}) => {
    importedFiles.add(fingerprint);
    $('incomingFile').value = '';
    $('restoredText').value = text;
    status('파일 인증 확인 · 복원 완료');
  });
  $('selectRestored').onclick = () => {
    if (!$('restoredText').value.trim()) { status('먼저 상담내용을 복원하세요.', true); return; }
    $('restoredText').focus();
    $('restoredText').select();
    status('선택한 문장을 직접 복사할 수 있습니다.');
  };
  addEventListener('pagehide', () => reset());
})();
