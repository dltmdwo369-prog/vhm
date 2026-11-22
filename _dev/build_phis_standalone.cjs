// Development artifact only. No production build or runtime dependencies.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const output = path.join(__dirname, 'phis-simulator/phis-simulator-standalone.html');
const escapeHTML = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const style = '\n' + read('ui-source/theme-v2.css') + '\n' + read('_dev/phis-simulator/simulator.css') + '\n';
const script = '\n' + read('_dev/phis-simulator/simulator.js').replace(/<\/script/gi, '<\\/script') + '\n';
const helper = '\ndocument.getElementById("btn-select-pad-example").addEventListener("click", function () { const field = document.getElementById("pad-javascript-example"); field.focus(); field.select(); });\n';
const hash = text => "'sha256-" + crypto.createHash('sha256').update(text).digest('base64') + "'";
const csp = "default-src 'none'; connect-src 'none'; script-src " + hash(script) + ' ' + hash(helper)
  + '; style-src ' + hash(style) + "; img-src 'none'; font-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
let html = read('_dev/phis-simulator/index.html')
  .replace('__VHM_DEVELOPMENT_ONLY__', 'enabled-local-standalone-file')
  .replace('<title>', '<meta http-equiv="Content-Security-Policy" content="' + csp + '">\n  <meta name="referrer" content="no-referrer">\n  <title>단일 파일 · ')
  .replace(/  <link rel="stylesheet"[^>]+>\n/g, '')
  .replace('  <script src="/phis-simulator/assets/simulator.js" defer></script>', '<style>' + style + '</style>')
  .replace('로컬 개발 서버에서만 시작할 수 있습니다.', '단일 HTML을 Edge에서 직접 열면 시작합니다. Python·서버·인터넷 연결이 필요하지 않습니다.');
const instructions = '<section class="sim-card"><h2>단일 파일 실행 · PAD 예제</h2>'
  + '<p>이 HTML 파일 하나만 PC에 저장하고 Edge로 직접 여세요. 주소는 file:///로 시작합니다. 실제 개인정보는 입력하지 마세요. 새로고침·닫기 시 가상 기록은 사라집니다.</p>'
  + '<p>PAD 웹 자동화는 file:///에서 확장 프로그램·기관 정책에 따라 제한될 수 있습니다. 수동 동작 성공만으로 PAD 연결 성공을 판단하지 마세요. 허용된 경우에만 확장의 파일 URL 접근 설정을 확인하고, 제한되면 전산 담당자에게 승인된 실행 방법을 문의하세요.</p>'
  + '<details><summary>PAD용 JavaScript 예제 보기</summary><p>아래 코드 전체를 선택·복사하여 PAD의 웹 페이지에서 JavaScript 함수 실행 작업에 사용합니다. 웹 페이지 연결이 허용된 경우에만 사용할 수 있습니다.</p>'
  + '<button id="btn-select-pad-example" type="button">예제 전체 선택 (Ctrl+C로 복사)</button>'
  + '<textarea id="pad-javascript-example" aria-label="PAD JavaScript 예제" rows="12" readonly spellcheck="false">'
  + escapeHTML(read('_dev/phis-simulator/pad-example.js')) + '</textarea></details></section>';
html = html.replace('  <footer', instructions + '\n  <footer')
  .replace('</body>', '<script>' + script + '</script>\n<script>' + helper + '</script>\n</body>');
if (process.argv.includes('--check')) {
  if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== html) {
    console.error('Standalone artifact is stale: node _dev/build_phis_standalone.cjs'); process.exitCode = 1;
  } else console.log('Standalone artifact matches source.');
} else { fs.writeFileSync(output, html); console.log(path.relative(root, output)); }
