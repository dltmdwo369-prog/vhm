// Published IDs are immutable within a version. Bump the version for any mapping change.
// Phrases are drawn from the default medication, health education and follow-up items in notes.js.
const OFFLINE_DICTIONARY = Object.freeze({
  version: 1,
  phrases: Object.freeze({
    RX01: '처방약 규칙적으로 복용 중이라 함.',
    RX02: '복약을 가끔 거른다고 하여 규칙적 복약 교육함.',
    ED01: '고혈압 관리 교육함.',
    ED02: '당뇨 관리 교육함.',
    ED03: '저염식 교육함.',
    ED04: '수분 섭취 교육함.',
    ED05: '규칙적 운동 교육함.',
    ED06: '복약 교육함.',
    ED07: '낙상 예방 교육함.',
    ED08: '치매 예방 교육함.',
    ED09: '감염병 예방 교육함.',
    FU01: '다음 방문 일정 안내함.',
    FU02: '보건소 내소 권유함.'
  })
});
