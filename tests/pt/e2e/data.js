/* E2E 에 쓰는 지어낸 자료. 이름·수업·숫자는 모두 가상이다. */
'use strict';
const DAY = 86400000;

// ---------- 수업에서 오간 말(받아쓰기 서버의 답) ----------
const SEG1 = { dur: 10, turns: [
  { sp: 0, t: '안녕하세요 오늘은 하체부터 가겠습니다. 스쿼트 20킬로로 12개씩 세 세트 갈게요.' },
  { sp: 0, t: '하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 열 열하나 열둘. 좋아요 앉는 깊이가 지난번보다 깊어졌어요.' },
  { sp: 1, t: '아 다리가 후들거려요.' },
  { sp: 0, t: '일어날 때 무릎이 안쪽으로 모이지 않게 발끝 방향으로 밀어 주세요.' }] };
const SEG2 = { dur: 8, turns: [
  { sp: 0, t: '이번에는 런지 맨몸으로 10개씩 두 세트 할게요. 상체 세우고 천천히 내려가세요.' },
  { sp: 0, t: '하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 열. 오른쪽으로 바꿀게요.' },
  { sp: 1, t: '네 알겠습니다.' },
  { sp: 0, t: '오늘 수고하셨어요. 집에서 하루 20분씩 걷기 해 주세요.' }] };
const SEG3 = { dur: 5, turns: [{ sp: 0, t: '물 한 잔 드시고 마무리 스트레칭까지 하고 가시면 됩니다.' }] };
const RECAP = '오늘 레그프레스 60킬로로 15개 세 세트 했습니다. 끝까지 힘을 일정하게 준 점이 좋았고 다음에는 발 위치를 조금 더 높게 놓겠습니다.';

const ex = (o) => Object.assign({ name: '', part: '기타', said_as: '', alts: [], status: 'done', quote: '', seg: 0, confidence: 'high', unit: 'rep', sets: [], well: '', fix: '', cues: [] }, o);
const SQUAT = ex({ name: '스쿼트', said_as: '스쿼트', quote: '스쿼트 20킬로로 12개씩 세 세트 갈게요', seg: 1, sets: [{ w: 20, r: 12 }, { w: 20, r: 12 }, { w: 20, r: 12 }],
  well: '앉는 깊이가 지난번보다 깊어졌습니다.', fix: '일어날 때 무릎이 안쪽으로 모이지 않게 합니다.', cues: ['무릎은 발끝 방향으로'] });
const LUNGE = ex({ name: '런지', said_as: '런지', quote: '런지 맨몸으로 10개씩 두 세트 할게요', seg: 2, sets: [{ w: null, r: 10 }, { w: null, r: 10 }], fix: '상체를 세우고 천천히 내려갑니다.' });
// 하지 않은 운동: 근거 문장이 받아쓴 글 어디에도 없다
const GHOST = ex({ name: '랫풀다운', said_as: '랫풀다운', quote: '랫풀다운 30킬로로 15개씩 세 세트 하겠습니다', seg: 2, sets: [{ w: 30, r: 15 }], well: '등에 힘이 잘 들어갔습니다.' });
const organize = (o) => Object.assign({ transcript_quality: 'good', quality_note: '', exercises: [], feedback_manual: [], coaching: [], homework: [], condition: { text: '', quote: '' }, highlights: [], summary: [], next_said: [], trainer_note: '', uncertain: [] }, o);

const LESSON_AI = organize({
  exercises: [SQUAT, LUNGE, GHOST],
  coaching: [{ text: '스쿼트에서 일어날 때 무릎을 발끝 방향으로 밀어 주세요.', about: '스쿼트', quote: '무릎이 안쪽으로 모이지 않게 발끝 방향으로 밀어 주세요' },
    { text: '런지는 상체를 세우고 천천히 내려가 주세요.', about: '런지', quote: '상체 세우고 천천히 내려가세요' },
    { text: '랫풀다운은 어깨를 내리고 당겨 주세요.', about: '랫풀다운', quote: '어깨 내리고 당겨 주세요' }],
  homework: [{ text: '하루 20분씩 걷기', quote: '집에서 하루 20분씩 걷기 해 주세요' }],
  highlights: [{ text: '스쿼트에서 앉는 깊이가 깊어졌습니다.', about: '스쿼트', quote: '앉는 깊이가 지난번보다 깊어졌어요' }],
  summary: [{ text: '오늘은 스쿼트를 20kg로 12회씩 세 세트 진행했습니다.', about: ['스쿼트'] }, { text: '런지는 맨몸으로 두 세트 진행했습니다.', about: ['런지'] }, { text: '랫풀다운으로 등 운동도 함께 했습니다.', about: ['랫풀다운'] }],
  trainer_note: '다음 수업에서 스쿼트 무릎 방향을 다시 확인', uncertain: ['두 번째 세트 횟수를 정확히 듣지 못했습니다.']
});
const RECAP_AI = organize({
  transcript_quality: 'unusable', quality_note: '받아쓴 글이 없고 말로 정리한 내용만 있습니다.',
  exercises: [ex({ name: '레그프레스', said_as: '레그프레스', quote: '레그프레스 60킬로로 15개 세 세트 했습니다', seg: 0, sets: [{ w: 60, r: 15 }, { w: 60, r: 15 }, { w: 60, r: 15 }], well: '끝까지 힘을 일정하게 주었습니다.', fix: '발 위치를 조금 더 높게 놓습니다.' })],
  summary: [{ text: '오늘은 레그프레스를 60kg로 15회씩 세 세트 진행했습니다.', about: ['레그프레스'] }]
});
const PLAN = { focus: '상체와 코어를 함께', items: [{ name: '시티드 로우', sets: 3, reps: 12, weight: 25, unit: 'rep', note: '지난 수업에서 하체를 주로 했습니다.' }, { name: '플랭크', sets: 3, reps: 40, weight: null, unit: 'sec', note: '코어' }] };

// ---------- 1.7 이 남긴 자료(새 칸이 하나도 없다) ----------
const set17 = (done) => (x) => ({ w: x[0], r: x[1], done });
function entry17(name, part, sets, o) { return Object.assign({ id: 'e_' + name, name, part, unit: 'rep', sets: sets.map(set17(true)), note: '', src: 'manual', touched: true }, o || {}); }
function session17(id, mid, at, o) {
  return Object.assign({ id, memberId: mid, status: 'done', startAt: at, endAt: at + 50 * 60000, endedBy: 'manual', planMin: 50, extraMin: 0, autoEnd: true, no: 1, tot: 20, trainer: '박트레이너', branch: '테스트점', entries: [], planFocus: '',
    tx: [], memos: [], feel: '', pain: '', rec: true, coaching: '', cond: '', homework: '', summary: '', tnote: '', next: null, uncertain: [], edited: {}, aiState: 'ok', confirm: null, createdAt: at, updatedAt: at, seq: 0 }, o || {});
}
const SIG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const consent = (v, at) => ({ v, rec: true, health: true, auto: true, media: true, at, sig: SIG, by: '박트레이너' });
const member17 = (id, name, o) => Object.assign({ id, name, phone: '', gender: '', birthYear: null, goal: '', caution: '', memo: '', createdAt: Date.now() - 60 * DAY, consent: null, nextPlan: null }, o || {});
const SETTINGS17 = { trainer: '박트레이너', branch: '테스트점', lessonMin: 50, autoEnd: true, segSec: 180, recOn: true, onboarded: true, micId: '', micLabel: '', beep: true, micRaw: false };
const added = (mid, n, at) => ({ id: 'l_add_' + mid, memberId: mid, type: 'add', qty: n, note: 'PT ' + n + '회 등록', at });
const usedBy = (s) => ({ id: 'use_' + s.id, memberId: s.memberId, type: 'use', qty: -1, note: '', at: s.endAt, sessionId: s.id });
const auto = (s, cv) => ({ m: 'auto', at: s.endAt, by: '박트레이너', consentAt: s.startAt - DAY, sig: null, cv, ev: { n: 1, ch: 60 } });
const words = (seg) => seg.turns.map((x) => x.t);

module.exports = { DAY, SEG1, SEG2, SEG3, RECAP, SQUAT, LUNGE, GHOST, LESSON_AI, RECAP_AI, PLAN, organize, ex, entry17, session17, consent, member17, SETTINGS17, added, usedBy, auto, words };
