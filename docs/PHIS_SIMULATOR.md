# 가상 PHIS 시뮬레이터 — 개발·PAD 테스트 전용 (2026-11-22)

실제 PHIS에 연결하지 않습니다. 기존 상담메모·Google 계정·Drive·운영 DB·PHIS 요청 대기열과 연결되지 않는 독립 개발 도구입니다. 가상 기록의 **SAVED는 실제 PHIS 저장을 뜻하지 않습니다.**

## Python 없이 실행 — 단일 HTML (권장)

생성 파일: [`_dev/phis-simulator/phis-simulator-standalone.html`](../_dev/phis-simulator/phis-simulator-standalone.html)

1. 이 파일 하나만 보안 PC의 허용된 폴더에 저장합니다. GitHub 파일 미리보기 화면을 저장하지 말고 **Download raw file**로 HTML 원본을 받으세요.
2. 파일 우클릭 → **연결 프로그램 → Microsoft Edge**로 엽니다. Edge에서 Ctrl+O로 선택해도 됩니다. 주소는 `file:///C:/.../phis-simulator-standalone.html` 형태입니다.
3. 상태 **READY**를 확인하고 아래 기본 절차대로 지정된 가상정보만 사용합니다. 파일 안의 **PAD 예제 보기 → 예제 전체 선택**에서 Ctrl+C로 예제를 복사할 수 있습니다.

Python·Node·웹 서버·인터넷·CDN·API 연결 없이 동작합니다. CSS, JavaScript, PAD 예제를 모두 포함하며 다른 파일을 함께 복사할 필요가 없습니다. 같은 파일의 다른 창끼리도 가상 기록을 공유하지 않습니다. 새로고침·닫기 시 기록이 사라지므로 보존용 도구로 사용하지 마세요. 실제 개인정보를 입력할 수 있는 권한을 부여하지 않습니다.

**file:///와 PAD 제한:** Edge에서 수동으로 열리는 것과 PAD가 해당 탭에 연결하여 웹 JavaScript를 실행하는 것은 별개입니다. Power Automate 브라우저 확장의 파일 URL 접근 허용 여부, PAD/Edge 버전, 기관의 관리 정책에 따라 로컬 파일 웹 자동화가 제한될 수 있습니다. 허용된 경우 `edge://extensions`의 해당 확장 세부정보에서 파일 URL 접근 설정을 확인하세요. 설정이 없거나 잠겨 있으면 보안 정책을 우회하거나 해제하지 말고 기관 전산 담당자에게 승인된 파일 접근 또는 실행 방식을 문의하세요. PAD의 기존 브라우저 연결 동작과 JavaScript 작업에서 반환 JSON의 `ok`, `readbackVerified`, `duplicateSafe`를 실제로 확인해야 합니다. 단순 READY/SAVED 표시는 PAD 연결 성공이나 실제 PHIS 입력 성공을 뜻하지 않습니다.

Edge 자체에서 `ERR_BLOCKED_BY_ADMINISTRATOR`가 나오면 파일 열기가 관리 정책으로 차단된 것입니다. Python 미설치 오류와는 다른 사유이며, 이 HTML 수정만으로 해결할 수 없습니다. 기관에서 허용한 실행 방법을 요청하세요.

단일 HTML은 로컬 파일에서만 활성화됩니다. 같은 파일을 HTTP(S) 서버에 올리면 비활성화되며, 운영 Pages에는 배포하지 않습니다. 기존 개발 서버 실행은 아래 선택지로 그대로 유지합니다.

개발자가 원본 수정 후 단일 파일을 다시 만들 때만 Node가 필요합니다:

    npm run build:phis-standalone
    node _dev/build_phis_standalone.cjs --check

빌더는 기존 가상 화면·스타일·로직·PAD 예제를 합치며 인라인 코드의 SHA-256 CSP를 생성합니다. 외부 자원·통신은 CSP로 차단합니다. 원본을 수정한 경우 생성 파일도 함께 커밋하세요. 기존 `build_site.py`나 운영 빌드에는 연결하지 않습니다.

## Python 로컬 서버 실행·접속 (선택)

PAD를 실행할 PC에 이 저장소와 Python 3가 필요합니다. 별도 Python 패키지나 DB 설치는 필요하지 않습니다.

Windows PowerShell에서 저장소 폴더로 이동한 뒤:

    py -3 _dev\serve_phis_simulator.py --development

Linux/macOS 또는 이 클라우드 개발 환경:

    python3 _dev/serve_phis_simulator.py --development

Node/npm이 있으면 다음 명령도 같습니다:

    npm run dev:phis

브라우저 주소:

    http://127.0.0.1:8787/phis-simulator

다른 프로그램이 포트를 사용 중이면 명령 뒤에 **--port 8788**을 붙이고 해당 포트로 접속합니다. 서버를 종료하려면 Ctrl+C를 누릅니다. 기본 수신 주소는 127.0.0.1이며 외부 IP로 열어 주는 옵션은 제공하지 않습니다.

운영 GitHub Pages 주소의 경로가 아닙니다. PAD의 브라우저와 개발 서버는 같은 PC에서 실행하세요. 클라우드 개발 환경의 localhost를 사용자의 PC에서 그대로 열 수는 없습니다.

## 기본 절차

1. 대상자 관리 탭에서 **김테스트 / 1955-03-12**를 정확히 입력하고 검색합니다.
2. 일치 건수가 1건인지, 결과의 이름·생년월일·테스트 ID가 예상값인지 확인합니다.
3. 대상자 선택 → 상세정보에서 우클릭 → **방문서비스 입력**을 누릅니다.
4. 작업 ID를 **sim-job-pad-kim-001**처럼 정하고 가상 메모를 입력합니다.
5. 저장 후 **automation-status = SAVED**와 재조회 영역의 **data-verified = true**를 확인합니다.
6. 작업 ID 재조회로 대상자·원문·기록 ID가 같은지 확인합니다.
7. 동일 작업 ID와 같은 원문으로 저장을 반복합니다. 기록 수와 기록 ID는 같고 **data-idempotent = true**가 됩니다.

가상 메모 예시:

    혈압 측정 및 복약 상태 확인. 저염식 교육 실시.

기록은 브라우저 창의 메모리 Map에만 있습니다. 파일·서버 DB·IndexedDB·localStorage·sessionStorage에 저장하지 않습니다. **새로고침·창 닫기·전체 가상 기록 초기화** 시 사라집니다. 작업 ID 중복 방지는 이 창의 수명 안에서만 제공하며, 기기 간/서버 간 중복 실행 방지 기능이 아닙니다.

실제 개인정보·주민등록번호·PHIS 계정정보는 입력하지 마세요. 기타사항은 자유 입력란이므로 실제 개인정보인지 자동 판별하지는 않습니다. 아래 지정 데이터와 가상 메모만 사용합니다.

## 가상 대상자·시험 모드

| 기본 테스트 ID | 이름 | 생년월일 |
| --- | --- | --- |
| sim-patient-001 | 김테스트 | 1955-03-12 |
| sim-patient-002 | 이가상 | 1960-05-20 |
| sim-patient-003 | 박연습 | 1958-09-15 |

검색은 이름·생년월일의 정확 일치만 허용합니다. 부분 이름, 다른 생년월일, 앞뒤 공백도 일치하지 않습니다. 빈 검색값은 검증 오류입니다. 이름만으로 대상자를 선택하지 않습니다.

- **기본**: 위 3명만 제공합니다. 김테스트 / 1960-05-20으로 검색하면 0건입니다.
- **동명이인**: 시험 목적으로 이가상 레코드의 이름만 김테스트로 치환합니다. 새로운 이름이나 생년월일은 만들지 않습니다. 김테스트 / 1955-03-12와 김테스트 / 1960-05-20은 각각 다른 테스트 ID의 1건으로 구분됩니다.
- **중복**: 김테스트 / 1955-03-12 복사본 1건을 sim-patient-duplicate-001로 추가합니다. 2건이 표시되며 모든 선택과 저장을 차단합니다.
- **저장 실패**: 새 기록을 생성하지 않고 SAVE_FAILED를 표시합니다.
- **재조회 불일치**: 내부 가상 저장소에는 원문을 두되, 재조회 사본을 일부러 다르게 만들어 READBACK_FAILED를 표시합니다. 정상 모드로 돌려 같은 작업 ID를 재시도하면 기존 기록을 검증하며 추가 생성하지 않습니다.

검색 조건·시나리오를 변경하면 대상자 선택과 입력 화면은 무효화됩니다. 이벤트 없이 DOM value만 바꿔도 저장할 때 현재 검색값을 다시 대조하므로 이전 대상자에게 저장하지 않습니다. 다른 대상자나 원문을 같은 작업 ID로 저장하면 JOB_CONFLICT이며 기존 기록은 보존됩니다.

## 고정 DOM 계약

요청된 ID는 다음과 같이 고정되어 있습니다.

| 요소 | 선택자 |
| --- | --- |
| 대상자 관리 탭 | #tab-patients |
| 이름 검색 | #search-name |
| 생년월일 검색 | #search-birth |
| 검색 버튼 | #btn-search |
| 검색 결과/건수 | #search-results / data-match-count |
| 선택 정보 | #patient-detail |
| 방문서비스 입력 메뉴 | #menu-visit-service |
| 기타사항 | #visit-memo |
| 저장 버튼 | #btn-save-visit |
| 상태 | #automation-status |

검색 결과의 버튼마다 **data-patient-id / data-name / data-birth**가 있습니다. 예를 들어 결과 하나를 선택할 때:

    document.querySelector('#search-results [data-patient-id="sim-patient-001"]').click();

추가 자동화 선택자:

| 용도 | 선택자/속성 |
| --- | --- |
| 검색/저장 시험 모드 | #simulation-scenario / #simulation-save-mode |
| 테스트 작업 ID / 새 작업 | #job-id / #btn-new-job |
| 메모 입력 이벤트 반영 | #memo-state |
| 재조회할 ID / 조회 버튼 | #lookup-job-id / #btn-readback |
| 기록 수 | #saved-record-count |
| 재조회 결과 | #record-readback |
| 원문 / 대상자 / 생년월일 | #saved-visit-memo / #saved-patient-name / #saved-patient-birth |
| 전체 가상 기록 JSON | #saved-record-json |
| 초기화 | #btn-reset-simulator |

**automation-status.textContent**와 **data-status**는 동일한 코드입니다. 성공 시 data-job-id와 data-record-id를 함께 확인합니다. data-idempotent는 중복 생성 없이 기존 기록을 확인한 경우 true입니다. 재조회 영역에도 data-job-id / data-record-id / data-patient-id / data-verified가 있습니다.

| 상태 | 의미 |
| --- | --- |
| READY | 개발 도구 준비 |
| MATCH_FOUND / NO_MATCH | 정확 일치 1건 / 0건 |
| AMBIGUOUS_MATCH | 정확 일치 2건 이상, 중단 |
| SELECTED / CONTEXT_MENU_OPEN / EDITING | 선택 / 메뉴 / 입력 단계 |
| INVALID_SEARCH / VALIDATION_ERROR | 필수값·날짜·메모·작업 ID 검증 오류 |
| SEARCH_DIRTY / SELECTION_BLOCKED / SELECTION_REQUIRED / WORKFLOW_BLOCKED | 재검색·선택 필요, 저장 차단 |
| SAVED | 가상 기록 생성 또는 중복 재사용 후 내용 검증 성공 |
| JOB_CONFLICT | 같은 작업 ID의 다른 내용, 덮어쓰기 금지 |
| SAVE_FAILED / READBACK_FAILED | 가상 실패 / 재조회 불일치 |
| READBACK_OK / RECORD_NOT_FOUND | 명시적 재조회 성공 / 없음 |
| DEVELOPMENT_ONLY | 개발 서버·호스트 조건 미충족, 조작 불가 |

별도 재조회 버튼은 상태를 READBACK_OK로 바꿉니다. SAVED 직후 성공을 확인한 다음 재조회 결과를 검사하세요. 단순히 과거 기록이 화면에 있다는 이유로 새 작업 성공으로 판단하지 마세요.

## Power Automate Desktop 사용

Windows의 PAD와 Chrome/Edge의 승인된 Power Automate 브라우저 확장이 필요합니다. 해당 브라우저로 위 로컬 주소를 열고 페이지 준비를 기다린 뒤, **웹 페이지에서 JavaScript 함수 실행** 액션을 사용합니다.

전체 10단계 예제는 [_dev/phis-simulator/pad-example.js](../_dev/phis-simulator/pad-example.js)의 **ExecuteScript** 함수입니다. 내용을 액션에 복사합니다. 반환 JSON의 ok / status / readbackVerified / duplicateSafe / jobId / recordId를 확인하세요.

이 예제는 로컬 개발 서버 또는 전용 단일 HTML의 file: 실행 조건, 개발 표식, 가상 DOM을 먼저 확인합니다. 운영 호스트에서는 WRONG_ENVIRONMENT를 반환하고 조작하지 않습니다. 검색 결과가 2건 이상이면 첫 번째 결과를 임의 선택하지 않습니다. 작업 ID는 고정이므로 같은 창에서 여러 번 실행해도 같은 가상 기록을 재사용합니다.

개별 PAD 액션으로 나누려면 value 설정 후 input과 change 이벤트를 모두 발생시키고, 버튼의 click 메서드와 상세정보의 contextmenu 이벤트를 사용합니다. 키보드 Shift+F10, 실제 우클릭, 화면의 메뉴 열기 버튼도 같은 메뉴를 엽니다. alert나 팝업 대기는 사용하지 않습니다.

재조회용 페이지 내부 읽기 API도 있습니다. DOM 기반 PAD 액션은 이 API 없이도 동작합니다.

    window.PHIS_SIMULATOR.getRecord('sim-job-pad-kim-001')
    window.PHIS_SIMULATOR.listRecords()

반환값은 사본입니다. 이 API로 원본 가상 기록을 수정하거나 실제 PHIS 요청을 가져올 수 없습니다.

## 운영 기능과의 분리

- 개발 서버는 **--development** 명시 실행과 loopback 바인딩을 요구합니다. Host/Origin 검사와 경로 허용 목록을 사용하며, 운영 페이지·설정·원본 모듈·임의 파일·쓰기 API를 제공하지 않습니다.
- 원래 디자인의 theme-v2.css만 읽어 재사용합니다. Google 로그인·상담메모·Drive·PHIS 대기열 모듈을 불러오지 않습니다.
- CSP로 외부 통신·프레임·폼 전송·외부 자원을 차단하고 응답 캐시·리퍼러·요청 내용 로그를 남기지 않습니다. 클라이언트는 저장소/네트워크 API를 사용하지 않습니다.
- 소스는 **_dev** 아래에 있고 GitHub Pages 설정에서 해당 디렉터리를 제외합니다. 운영 빌드의 index.html과 site에는 시뮬레이터 경로/메뉴/실행 코드를 넣지 않습니다.
- 복사된 HTML이 운영 호스트에 있거나 개발 서버 활성 표식이 없으면 초기 disabled 상태를 유지합니다. 공개 Git 저장소의 소스 열람을 실제 PHIS 접근 권한으로 간주하지 않습니다.
- 기존 운영 인증을 완화하거나 우회하는 경로는 없습니다. 이 도구에는 실제 PHIS 접근 기능이나 사용자 DB를 읽을 권한 자체가 없습니다.

## 검증 범위

tests/test-phis-simulator.js는 실제 loopback 개발 서버와 Chromium을 구동하여 고정 선택자, JavaScript/실제 우클릭, 정확 검색·동명이인·중복 중단, 저장/재조회/중복 방지/충돌, 필수값, 실패/불일치, XSS, 새로고침 초기화, 저장소/외부 전송 미사용, 개발 접근 제한, PAD 예제와 1440/768/390/320px 화면을 검증합니다.

Linux 클라우드에서는 Windows Power Automate Desktop 자체를 실행하지 않았습니다. 실제 PHIS·기관 보안망·실제 개인정보·운영 DB·실제 사용자 Google 계정 검증도 하지 않았습니다. PAD 브라우저 확장과 JavaScript 액션의 실제 호환성은 대상 Windows PC에서 추가 확인해야 합니다.

### 단일 HTML 검증 (2026-11-22)

`tests/test-phis-simulator-standalone.js`는 공백·한글 경로의 임시 폴더에 HTML 하나만 복사하고 실제 `file:///`로 열어 검사합니다. Microsoft Edge Linux 155에서 실행하여 고정 ID, DOM-only PAD 예제, 실제·JavaScript 우클릭, 검색·동명이인·중복 중단, 저장·재조회·충돌·실패, XSS, 메모리 초기화, 네트워크·저장소 미사용, 320/390/768/1440px 배치, 구형 API 대체 경로 및 HTTP에서 비활성화를 검증합니다. 브라우저 엔진을 지정하려면 `VHM_STANDALONE_BROWSER`에 해당 실행 파일 경로를 설정합니다.

클라우드의 기본 Chromium에는 파일 URL을 막는 관리 정책이 있어 직접 파일 열기가 거부되었습니다. 정책 변경 없이 개발 환경의 별도 Edge 실행 파일로 검증했습니다. 보건소 Windows Edge 및 실제 PAD 확장/JavaScript 액션은 이 환경에서 검증하지 못했습니다. 기관 PC에서의 파일 열기 및 PAD 연결은 위 절차로 추가 확인해야 합니다.

전체 회귀 검증: `VHM_STANDALONE_BROWSER=/path/to/msedge npm test` — 732개 PASS(기존 700 + 단일 HTML 32), 실패 0. 기존 일정·상담메모·Drive·암호화·연계·교육자료 테스트는 기존 Chromium 설정을 유지했습니다. 운영 index.html/site/index.html·src·ui-source·OAuth 설정·build_site.py·Pages 설정에는 변경이 없습니다.
