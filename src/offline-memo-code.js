/* Stateless codec. The caller supplies text and receives strings; no storage or transport. */
const OfflineMemoCode = (() => {
  const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', {fatal:true, ignoreBOM:true});
  const maxBytes = 8192;
  const rounds = 600000;
  const version = 'A' + OFFLINE_DICTIONARY.version;
  const envelopeLength = n => Math.ceil((16 + 12 + n + 16) * 8 / 5);
  const groupedLength = n => n + Math.floor((n - 1) / 5) + 9; // B1-, separator, five checksum symbols
  function base32(bytes) {
    let acc = 0, bits = 0, result = '';
    for (const byte of bytes) {
      acc = (acc << 8) | byte;
      bits += 8;
      while (bits >= 5) {
        bits -= 5;
        result += alphabet[(acc >>> bits) & 31];
      }
    }
    if (bits) result += alphabet[(acc << (5 - bits)) & 31];
    return result;
  }
  function unbase32(value) {
    let acc = 0, bits = 0;
    const result = [];
    for (const digit of value) {
      const index = alphabet.indexOf(digit);
      if (index < 0) throw new Error('코드에 사용할 수 없는 문자가 있습니다.');
      acc = (acc << 5) | index;
      bits += 5;
      if (bits >= 8) {
        bits -= 8;
        result.push((acc >>> bits) & 255);
      }
    }
    const bytes = Uint8Array.from(result);
    if (base32(bytes) !== value) throw new Error('코드 길이 또는 끝 문자가 올바르지 않습니다.');
    return bytes;
  }
  async function hash(value, length) {
    const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
    return base32(new Uint8Array(digest)).slice(0, length);
  }
  const dictionaryHash = () => hash(JSON.stringify(Object.entries(OFFLINE_DICTIONARY.phrases).sort()), 8);
  const joinPhrases = ids => ids.map(id => OFFLINE_DICTIONARY.phrases[id]).join('\n');
  function verifyIds(ids) {
    if (!ids.length || ids.length > 16 || new Set(ids).size !== ids.length ||
        ids.some(id => !Object.hasOwn(OFFLINE_DICTIONARY.phrases, id))) {
      throw new Error('표준 문구 코드를 확인하세요.');
    }
  }
  async function standard(ids) {
    verifyIds(ids);
    const body = [version, await dictionaryHash(), ...ids].join('-');
    return body + '-' + await hash(body, 5);
  }
  function inspect(text) {
    const bytes = encoder.encode(text);
    return {bytes:bytes.length, length:groupedLength(envelopeLength(bytes.length))};
  }
  function newPassword() {
    return base32(crypto.getRandomValues(new Uint8Array(16))).match(/.{1,5}/g).join('-');
  }
  async function keyFor(password, salt) {
    const normalized = password.replace(/[\s-]/g, '').toUpperCase();
    if (normalized.length !== 26 || unbase32(normalized).length !== 16) {
      throw new Error('별도로 전달받은 26자리 복호화 암호를 확인하세요.');
    }
    return deriveKey(normalized, salt);
  }
  async function deriveKey(password, salt) {
    const base = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', salt, iterations:rounds}, base,
      {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
  }
  function encodeMemo(text) {
    const plain = encoder.encode(text);
    if (!text.trim() || plain.length > maxBytes || decoder.decode(plain) !== text) {
      throw new Error('유효한 상담 원문을 UTF-8 기준 8,192바이트 이내로 입력하세요.');
    }
    return plain;
  }
  async function seal(plain, password, derive, header) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await derive(password, salt);
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
      {name:'AES-GCM', iv, additionalData:header}, key, plain));
    const bytes = new Uint8Array(28 + ciphertext.length);
    bytes.set(salt);
    bytes.set(iv, 16);
    bytes.set(ciphertext, 28);
    return bytes;
  }
  const codeHeader = encoder.encode('B1');
  const fileHeader = encoder.encode('VHMX\x01');
  const maxFileBytes = fileHeader.length + 44 + maxBytes;
  async function encrypt(text, password) {
    const payload = base32(await seal(encodeMemo(text), password, keyFor, codeHeader));
    return 'B1-' + payload.match(/.{1,5}/g).join('-') + '-' + await hash('B1-' + payload, 5);
  }
  async function restore(code, password) {
    if (code.length > 25000) throw new Error('입력한 코드가 너무 깁니다.');
    const normalized = code.replace(/\s/g, '').toUpperCase();
    const parts = normalized.split('-');
    const prefix = parts.shift();
    const checksum = parts.pop();
    if (prefix === version) {
      const id = parts.shift();
      if (id !== await dictionaryHash()) throw new Error('문구 사전이 다릅니다. 두 기기에서 같은 버전을 여세요.');
      if (checksum !== await hash([prefix, id, ...parts].join('-'), 5)) throw new Error('체크섬이 다릅니다. 코드의 오타를 확인하세요.');
      verifyIds(parts);
      return joinPhrases(parts);
    }
    if (prefix !== 'B1') throw new Error('지원하지 않는 코드 버전 또는 형식입니다. 두 기기에서 같은 버전을 여세요.');
    const payload = parts.join('');
    if (payload.length > envelopeLength(maxBytes) || checksum !== await hash('B1-' + payload, 5)) {
      throw new Error('체크섬이 다릅니다. 코드의 오타를 확인하세요.');
    }
    const bytes = unbase32(payload);
    if (bytes.length <= 44 || bytes.length > 44 + maxBytes) throw new Error('암호문 길이가 올바르지 않습니다.');
    return open(bytes, password, keyFor, codeHeader, '복호화에 실패했습니다. 암호와 코드를 확인하세요.');
  }
  async function open(bytes, password, derive, header, errorMessage) {
    const key = await derive(password, bytes.slice(0, 16));
    try {
      const plain = await crypto.subtle.decrypt(
        {name:'AES-GCM', iv:bytes.slice(16, 28), additionalData:header}, key, bytes.slice(28));
      return decoder.decode(plain);
    } catch (_) {
      throw new Error(errorMessage);
    }
  }
  async function encryptFile(text, password) {
    const characters = [...password];
    if (characters.length < 20 || characters.length > 256 || password.trim().length < 20 ||
        new Set(characters).size < 10) {
      throw new Error('20~256자의 길고 고유한 암호를 사용하세요. 무작위 문자 또는 무작위 단어 조합을 권장합니다.');
    }
    const envelope = await seal(encodeMemo(text), password, deriveKey, fileHeader);
    const file = new Uint8Array(fileHeader.length + envelope.length);
    file.set(fileHeader);
    file.set(envelope, fileHeader.length);
    return file;
  }
  function validateFile(bytes) {
    if (bytes.length <= fileHeader.length + 44 || bytes.length > maxFileBytes ||
        !fileHeader.slice(0, 4).every((byte, i) => bytes[i] === byte)) {
      throw new Error('올바른 .vhmx 파일이 아니거나 파일이 손상되었습니다.');
    }
    if (bytes[4] !== fileHeader[4]) throw new Error('지원하지 않는 .vhmx 버전입니다.');
  }
  async function openFile(bytes, password) {
    validateFile(bytes);
    if (!password || password.length > 512) throw new Error('파일을 만들 때 입력한 암호를 확인하세요.');
    return open(bytes.slice(fileHeader.length), password, deriveKey, fileHeader,
      '파일 인증에 실패했습니다. 암호가 다르거나 파일이 변경·손상되었습니다.');
  }
  async function fileFingerprint(bytes) {
    validateFile(bytes);
    return base32(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
  }
  return Object.freeze({standard, restore, encrypt, inspect, newPassword, joinPhrases, dictionaryHash, version, maxBytes, maxFileBytes, encryptFile, openFile, fileFingerprint});
})();
