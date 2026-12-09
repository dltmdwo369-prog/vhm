# VHM WorkOS → PHIS PAD 모듈 연계 규격 (초안, 합성 데이터만)

> 상태: 2026-12-10 개발 설계 / 기존 V5~V11 성공본 유지 / 실제 PHIS 연결·자동저장 미구현

## 상위 목표 및 모듈 경계

```text
VHM 현장 상담기록 작성
  → AES 암호화 파일(.vhmx 호환성 검토 필요)
  → 기관이 승인한 파일전송 수단(예: LocalSend, 승인 여부 미확정)
  → 보안PC에서 승인된 복호화 모듈
  → 내부 표준 작업 데이터 / PAD 변수
  → PAD 화면 요소·대상자 검색
  → 대상자/상담일자/메모 대조
  → 담당자의 최종 확인 및 저장
  → 저장 후 재조회 검증
```

전송 수단과 복호화 파일 포맷은 **입력 어댑터**, PAD는 **처리 어댑터**로 분리합니다. PAD 스크립트가 파일전송 방법이나 암호화 구현을 알 필요는 없습니다.

**승인 조건:** LocalSend는 도구의 예시이지 기관 승인된 경로라는 뜻이 아닙니다. 실제 업무용 파일을 전송하거나 복호화·PAD 입력하기 전 기관의 보안·개인정보 처리 정책 확인이 필요합니다. 공개 VHM/GitHub Pages는 기관 내부 데이터 중계 서비스가 아닙니다.

## 현재 확인된 실측 사항

- 기존 가상 PHIS/PAD: V5~V8 단일 및 배치·중단 재개·중복 방지, VHM 가상 작업 관리 및 합성 데이터 검증. 기존 기능 변경 없음.
- 실제 PHIS 탐색 경로(사용자 확인): `보건사업 → 방문건강관리 → 가구·가구원관리 → 가구·가구원관리 → 등록번호(8자리) → 돋보기 → 가구원 우클릭 → V)방문서비스기록지 → 기타사항 → 추진상황이나 해결되지 못한 이유/그 외 의미있는 기록 → 저장`.
- 실제 PAD 읽기 전용 진단: 등록번호 입력창과 돋보기 버튼 인식 성공한 사례, 일부 선택자 테스트 실패 사례, 브라우저 제목 연결 실패 후 URL별 연결 성공 사례.
- 등록번호 입력창의 `Id`: `mf_wdc_main_subWindow1_wframe_wfm_trprSrch_regNo`, `mf_wdc_main_subWindow2_wframe_wfm_trprSrch_regNo` 등 변화 관찰. 고정 ID 실패·동적 ID 매칭 테스트는 **가상 DOM에서만** 검증.
- **미검증:** 실제 PHIS 대상자 검색·우클릭·메모 입력·저장·재조회, 기관 정책, 승인된 파일전송 방식 및 `.vhmx` 형식/복호화 인터페이스.

## 데이터 계약: 전송과 처리를 분리

1. 현장 암호화 `.vhmx` 파일은 기존 방식 그대로 유지합니다. 파일 확장자만으로 AES 모드·키 유도·메타데이터·무결성 보호를 추측하지 않습니다.
2. 기관 승인 전에는 실제 파일 파서나 복호화 키 처리 로직을 만들지 않습니다. 기존 `.vhmx` 사양·테스트 벡터가 확보되면 **독립 어댑터**에서 호환성을 검증합니다.
3. 보안PC의 복호화 어댑터는 로컬에서만 최소 항목을 검증한 뒤 **표준 상담 작업(스키마1)** 을 PAD 모듈로 전달하도록 설계합니다. 현재 구현된 합성 검사기는 `_dev/phis-simulator/workos-handoff-contract.js` 입니다.
4. PAD는 `jobId`·`target.registrationNumber`·`consultationDate`·`memo.text`를 받도록 설계하되, 실제 데이터 연결은 아직 구현하지 않습니다. 입력기 대신 테스트 스키마 검증만 제공합니다.
5. UI 요소 선택·대상자 재확인·중복 조회·최종 저장 확인은 별도 PHIS 처리 어댑터의 책임입니다. 화면이 정확히 한 명의 대상자로 확인되지 않으면 중단합니다.

### 합성 표준 작업 예시

```json
{
  "schemaVersion": 1,
  "environment": "PHIS_SIMULATOR_ONLY",
  "jobId": "sim-job-workos-0001",
  "target": { "registrationNumber": "00000001" },
  "consultationDate": "2026-12-10",
  "memo": {
    "text": "TEST_WORKOS_001\n혈압·복약 확인 / 가상 상담기록! @#$%"
  }
}
```

- 등록번호 8자리는 `00000001` 등 **3개 합성 ID만 검증용**으로 허용. 실제 등록번호는 환자식별정보로 취급합니다.
- 한글·특수문자·줄바꿈은 복호화 후 **그대로 전달**합니다. 불필요한 `trim()`, 개행 변환, HTML/URL 인코딩, 문자열 재조합을 금지합니다. 입력 전후 UTF-8 바이트 해시를 비교하고 독립 재조회한 값도 원문과 비교하도록 설계합니다.
- `jobId`는 재시도·중복 방지의 논리 식별자입니다. 실제 시스템에서 이를 신뢰하려면 승인된 내부 저장 이력·원자성 보장이 따로 필요합니다.

## 실행 상태(향후 승인된 내부 처리기 계약)

| 상태 | 다음 동작 | 자동 중단 사유 |
| --- | --- | --- |
| `PREPARED` | 필수 필드·원문 해시 검증 | 손상·필수값 누락·복호화 실패 |
| `TARGET_CONFIRMED` | 화면 대상자와 식별정보 재대조 | 0명/2명 이상·ID 불일치·선택자 불확실 |
| `DRAFT_REVIEW` | 메모·상담일자·표시 내용 담당자 육안 확인 | 줄바꿈/특수문자 변형, 대상자 불일치 |
| `APPROVED_TO_SAVE` | 허용된 환경에서만 저장 | 재조회 시 기존 기록 발견, 승인 만료 |
| `SAVED_UNVERIFIED` | PHIS 독립 재조회 | 시간초과·중복·저장 여부 불분명 |
| `VERIFIED` | 내부 처리 기록 완료 | 원문/대상자/상담일자 불일치 |
| `HALTED` | 담당자 조사 후 결정 | 재시도 시 중복 위험 |

개발 중에는 해당 상태를 **합성 시뮬레이터로만 연습**합니다. 실제 PAD에서 `APPROVED_TO_SAVE` 이후 실행하는 코드는 추가하지 않습니다.


## 합성 데이터 담당자 확인·저장·재조회 흐름 (이번 구현)

추가된 파일:
- `_dev/phis-simulator/workos-review-readback.js`: **가상 메모리 저장소만 사용하는** 단계별 상태 머신
- `tests/test-workos-review-readback.js`: 수동 확인 필수, 중복·불일치 중단, 한글·특수문자·줄바꿈 원문 유지, 저장 후 별도 재조회 결과 비교
- GitHub Actions: 기존 `workos-phis-handoff.yml`에서 신규 테스트까지 실행

단계별 흐름:

1. `validateSyntheticJob`가 합성 작업을 검증하고, 대상자가 정확히 1명 일치하며 이미 처리된 작업이 없는지 사전 점검합니다. 실패 시 `HALTED`.
2. `DRAFT_REVIEW`: 확인용 원문 및 UTF-8 SHA-256 지문을 표시할 수 있으나 **자동 저장하지 않습니다**.
3. `approve({...})`: 담당자가 검토한 등록번호·상담일자·메모 해시와 명시적 확인값이 모두 일치해야 `APPROVED_TO_SAVE`가 됩니다. 이는 **시뮬레이터의 확인 절차일 뿐 공식 사용자 인증·결재가 아닙니다**.
4. `simulateSave()`: **가상 메모리 Map**에만 기록하고 `SAVED_UNVERIFIED`로 이동합니다. PHIS 버튼을 누르지 않습니다.
5. `verify(readback)`: 별도로 전달된 합성 재조회 값의 작업 ID·가상 등록번호·상담일자·기록 ID·메모 UTF-8 SHA-256 및 문자열을 모두 대조합니다. 일치할 때만 `VERIFIED`, 불일치 시 `HALTED`입니다.

동일 작업 ID의 중복 저장, 대상자 불일치, 담당자 확인 누락, 재조회 메모 손상이 발견되면 더 진행하지 않습니다.

**한계:** 검증기는 개발용 Node.js 가상 함수이며, 현재 PAD와 실제 PHIS 화면·파일전송·`.vhmx` 복호화에는 연결되어 있지 않습니다. 상태 및 승인값이 실제 권한 증명이 되는 것은 아닙니다.


## .vhmx 복원 원문 → 표준 작업 어댑터(합성 데이터 검증)

- 새 파일: `_dev/phis-simulator/workos-decrypted-text-adapter.js`
- 검증: `tests/test-workos-decrypted-text-adapter.js` (UTF-8, 한글·특수문자·CRLF/LF·탭·이모지, 담당자 확인, 중복 방지·재조회)
- 입력: **기존 복호화 도구에서 이미 복원한 텍스트**(`plainText`)와 별도로 확인한 가상 `registrationNumber`, `consultationDate`, `jobId`.
- 출력: 기존 `validateSyntheticJob` 규격의 합성 작업 `job`, 원문 SHA-256 `memoSha256`.
- 원문은 `trim()`, Unicode 정규화, CRLF 변환 등을 전혀 하지 않음. PAD로 전달하는 문자열이 바뀌면 검증 중단.
- 등록번호·상담일자를 복호화된 메모에서 **추출하거나 추측하지 않음**. 기존 `.vhmx` 파일에 별도 대상자 식별 필드가 있다고 가정하지 않음.
- 실제 `.vhmx` 파일/암호/PBKDF2/AES-GCM 바이너리 레이아웃을 파싱·수정하지 않음. **현재 공개 GitHub main에서 `offline-memo.html` 원본을 직접 확인하지 못했으므로 구형 암호화 파일 호환성을 성공했다고 주장하지 않음.**
- 모든 변환은 `PHIS_SIMULATOR_ONLY` 작업 3건만 허용; 실제 대상자 번호·메모를 자동 변환하거나 PHIS에 전송하는 기능이 아님.

향후 기존 `offline-memo.html` 복호화 원본이나 정확한 복호화 출력 인터페이스가 확인되면, **그 원문 출력을 어댑터에 연결하는 테스트만 추가**합니다. 암호화 파일 포맷과 기존 암복호화 엔진은 변경하지 않습니다.


## PAD 변수 평면 JSON 인터페이스 — 합성 데이터 전용

WorkOS 입력 어댑터와 PAD 흐름을 **변수 계약**으로 분리했습니다.

- 모듈: `_dev/phis-simulator/workos-pad-variables.js`
- 샘플 생성: `node _dev/phis-simulator/generate-pad-variables-fixture.js ./workos-synthetic-pad-vars.json` (**새 파일만 생성; 기존 파일 덮어쓰기 거부**)
- 자동 검증: `tests/test-workos-pad-variables.js`
- 생성되는 필드: `schemaVersion`, `environment`, `jobId`, `registrationNumber`, `consultationDate`, `testMemo`, `memoSha256`.
- `environment`는 **항상 `PHIS_SIMULATOR_ONLY`**, 등록번호는 합성값 3개로 제한합니다. `testMemo`는 디코딩·정규화·개행 재작성 없이 정확히 보존합니다.
- 검증 시 `testMemo`의 SHA-256과 `memoSha256` 값이 일치하는지 확인합니다. 한글·이모지·CRLF/LF·탭이 변경되면 실패합니다.

### PAD에서 샘플 파일을 읽는 개발 절차(가상 PHIS 전용)

1. 기존 PAD 성공 흐름을 **복사**해 별도의 가상 테스트 흐름으로 사용합니다.
2. 위 명령으로 만든 **합성 JSON** 파일을 PAD의 파일 텍스트 읽기 액션으로 읽습니다(UTF-8).
3. JSON을 사용자 지정 개체로 변환하고 키 이름을 확인합니다. `environment=PHIS_SIMULATOR_ONLY`가 아니면 즉시 중단합니다.
4. `testMemo`를 기존 가상 시뮬레이터의 테스트 메모 변수로 전달할 수 있게 설계합니다. 단, **기존 PAD V7 배치 JSON과 형식이 다르므로 그 배치 로직에 이 평면 JSON을 그대로 입력하지 않습니다.** 별도 변수 매핑 테스트가 필요합니다.
5. 합성 메모 원문·바이트 해시·가상 ID를 확인하고, 승인된 테스트 절차에서만 가상 화면 동작을 진행합니다. **실제 PHIS Edge 탭에는 연결하거나 입력하지 않습니다.**

> 표준 JSON을 만들었다는 것은 **PAD GUI의 변수 매핑과 실제 시뮬레이터 입력까지 실행 검증했다는 의미가 아닙니다.** 기존 V5~V11 흐름은 수정하지 않았습니다. 운영 PHIS의 자동 입력/저장도 구현하지 않았습니다.

## 사용자/개발자 체크포인트

- **유지:** 기존 PAD UI 요소 식별 흐름, 가상 PHIS V5~V8 성공본, VHM PHIS 요청 암호화 구조, 기존 `.vhmx` 원본.
- **분리:** 파일전송 방법 ↔ `.vhmx` 해독 ↔ 표준 데이터 검증 ↔ PAD 실행/검증.
- **다음 합성 작업:** `subWindow1/2` 선택자 읽기 전용 검사, 합성 상담메모의 한글/기호/CRLF/LF 정확성 검사, 실패/중복시 중단 상태.
- **확인 필요:** 기존 `.vhmx` 포맷의 실제 명세와 복호화 모듈 인터페이스, 운영 환경의 승인된 전달 방법.
- **금지:** 실제 등록번호·진료기록·복호화 비밀번호·운영 PHIS 주소를 공개 저장소, 공개 VHM, 채팅으로 전달하지 않음.

관련 문서: [실제 화면 흐름 관찰](PHIS_REGISTRATION_NUMBER_FLOW.md), [가상 PAD MVP](PHIS_PAD_MVP.md), [기관 도입 보안 경계](PHIS_OPERATIONS_READINESS.md).
