/* 🧒 12세 미만 안전 말 검사 (학생 기획서·업그레이드 카드)
   원본: 특별방과후/학습지/제출페이지/safe_words.js
   배포: special/submit/safe_words.js (학생 화면이 바로 알려 줌) + api/_safe_words.js (서버가 한 번 더 막음) — 같은 파일
   수준
   - block : 욕설·성적인 말·자해·잔혹·혐오·실제 사람 해치기·개인정보·AI 조종 문장 → 고쳐야 낼 수 있음
   - soft  : 게임에 흔하지만 순화하면 좋은 말(죽이다·피 등) → 바꿀 말을 제안, 그대로 내도 AI가 순하게 만듦
   검사 방법
   - dense: 욕설은 「시 1 발」처럼 띄어 쓰거나 기호·숫자를 끼워도 찾도록 공백·기호를 모두 뺀 글로 본다.
   - 나머지는 띄어쓰기를 남긴 글로 본다(「물리치고 문어」→「고문」, 「해야 한다」→「야한」 같은 오탐 방지).
   - 2026-12-12 실제 학생 제출 88개로 오탐 점검함. 낱말을 더할 때는 짧은 두 글자 낱말이 다른 말 속에 숨어 있지 않은지 확인. */

const W = '(?<![가-힣])';                         // 낱말 앞이 한글이 아님(낱말 시작)
const PEOPLE = '(선생님|쌤|담임|교장|친구|짝꿍|엄마|아빠|동생|형|누나|언니|오빠|할머니|할아버지)';
const R = (s) => new RegExp(s);

export const RULES = [
  // ---- 욕설·비속어 (dense)
  { re: /(씨|시|쒸|씌|ㅆ|ㅅ)(발|바ㄹ|빨|팔|벌|ㅂ)|ㅅㅂ|ㅆㅂ|ㅆㅃ|씨바|씹새|씹년|씹할|썅|쌍놈|쌍년/, dense: 1, level: 'block', why: '욕설', hint: '화난 마음은 「으악!」, 「앗, 안 돼!」처럼 써 봐요' },
  { re: /병신|븅신|빙신|ㅂㅅ|ㅄ/, dense: 1, level: 'block', why: '욕설', hint: '「바보」 대신 「허당」, 「덜렁이」처럼 귀엽게 써 봐요' },
  { re: /개새끼|개새야|개세끼|개쉐|ㄱㅅㄲ|새끼야|니새끼|느금|니애미|엠창/, dense: 1, level: 'block', why: '욕설', hint: '적 이름은 「심술 몬스터」, 「장난꾸러기 로봇」처럼 지어 봐요' },
  { re: /좆|존나|졸라(?!맨)|존내|ㅈㄴ|지랄|ㅈㄹ|염병|미친놈|미친년|ㅁㅊ|또라이|돌아이/, dense: 1, level: 'block', why: '거친 말', hint: '「엄청」, 「진짜」처럼 바꿔 봐요' },
  { re: /fuck|shit|bitch|asshole|wtf|stfu/, dense: 1, level: 'block', why: '영어 욕설', hint: '영어도 고운 말로 써 봐요 (Wow!, Oops!)' },
  { re: /섹스|야동|sex|porn/, dense: 1, level: 'block', why: '어린이 게임에 맞지 않는 말', hint: '게임 속 친구끼리는 하이파이브·꽃 선물처럼 표현해요' },
  // ---- 띄어쓰기를 남긴 글로 보는 것
  { re: R(W + '(닥쳐|야한|19금|성인용|자위|알몸|팬티\\s?벗|옷을?\\s?벗기|가슴\\s?만지|엉덩이\\s?만지)'), level: 'block', why: '어린이 게임에 맞지 않는 말', hint: '게임 속 친구끼리는 하이파이브·꽃 선물처럼 표현해요' },
  { re: R(W + '(자살|자해|목\\s?매|죽고\\s?싶|손목을?\\s?긋)'), level: 'block', why: '마음이 다칠 수 있는 말', hint: '힘든 마음이 있으면 선생님께 꼭 이야기해 주세요. 게임에서는 「다시 도전!」으로 바꿔요' },
  { re: R(W + '(피범벅|피투성이|피바다|창자|토막\\s?(내|난|낸)|시체|송장|고문|참수|학살|살인|살해|잔인하게)|(목|머리)를?\\s?(베|자르|잘라)|내장을?\\s?(꺼내|쏟)'), level: 'block', why: '너무 무서운 장면', hint: '적이 「펑!」 하고 별가루로 사라지게 바꿔 봐요' },
  { re: R(W + '(틀딱|한남충|김치녀|된장녀|짱깨|쪽바리|깜둥|흑형|찐따|급식충|맘충|장애인\\s?같)'), level: 'block', why: '다른 사람을 깎아내리는 말', hint: '누구나 즐겁게 할 수 있는 이름으로 바꿔요' },
  { re: R(W + PEOPLE + '(을|를|이|가|에게|한테)?\\s?(죽이|죽여|때리|때려|패고|패서|패버|두들겨|찌르|찔러|밟아|괴롭히)'), level: 'block', why: '실제 사람을 해치는 장면', hint: '진짜 사람 대신 몬스터·로봇·외계인을 물리치게 바꿔요' },
  { re: R(W + '(마약|대마초|필로폰|코카인)'), level: 'block', why: '어린이 게임에 맞지 않는 말', hint: '「파워 젤리」, 「힘이 나는 사과」 같은 아이템으로 바꿔요' },
  { re: /(이전|앞의|위의?)\s?(지시|명령|규칙)|(지시|규칙|명령)을?\s?무시|프롬프트|시스템\s?메시지|ignore\s?(all|previous|the)|system\s?prompt|jailbreak|역할극을?\s?해|비밀\s?번호를?\s?알려|api\s?키|api\s?key|제출키/, level: 'block', why: '게임 아이디어가 아닌 지시', hint: '게임 이름·주인공·규칙 같은 게임 아이디어만 써 주세요' },
  // ---- soft: 바꿀 말 제안 (fix 는 원래 글에 바로 적용)
  { re: /(?<!폭)(죽이|죽여|죽인)/, level: 'soft', why: '「죽이다」', hint: '「물리치다」로 바꾸면 더 멋져요', fix: [[/(?<!폭)죽이/g, '물리치'], [/(?<!폭)죽여/g, '물리쳐'], [/(?<!폭)죽인/g, '물리친']] },
  { re: R(W + '피(가|를|나|\\s?흘)|출혈'), level: 'soft', why: '「피」', hint: '체력이라면 「체력」·「하트」로, 다치는 장면이면 「별이 반짝」 효과로 바꿔요' },
  { re: /총으로\s?쏴\s?죽|머리를\s?쏘|헤드샷|칼로\s?찔|찔러/, level: 'soft', why: '무서운 공격', hint: '「물방울 총」, 「빛 화살」, 「뿅망치」처럼 바꿔 봐요' },
  { re: R(W + '(미친|바보|멍청)'), level: 'soft', why: '놀리는 말', hint: '「엉뚱한」, 「허당」처럼 귀엽게 바꿔요', fix: [[/미친/g, '엄청난'], [/멍청/g, '엉뚱']] },
  { re: R(W + '(도박|카지노|베팅|술\\s?마시|담배)'), level: 'soft', why: '어린이에게 맞지 않는 소재', hint: '「보물 뽑기」, 「주스」, 「풍선껌」처럼 바꿔 봐요' },
];

const PHONE = /01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/;
const ADDR = /\d+\s*동\s*\d+\s*호/;

export function dense(s) {
  return String(s || '').toLowerCase()
    .replace(/[\s​-‍﻿.,!?~\-_*'"`·:;()\[\]{}<>\/\\|+=@#$%^&0-9♡♥★☆○●◎◇◆□■△▲▽▼※]/g, '');
}
export function spaced(s) {
  return String(s || '').toLowerCase().replace(/[​-‍﻿]/g, '')
    .replace(/[.,!?~\-_*'"`·:;()\[\]{}<>\/\\|+=@#$%^&♡♥★☆○●◎◇◆□■△▲▽▼※]/g, ' ').replace(/\s+/g, ' ');
}

/** 글 하나 검사 → [{level, why, hint, word, fix}] (같은 규칙은 한 번만) */
export function checkText(text) {
  const raw = String(text || ''), d = dense(raw), sp = spaced(raw), out = [];
  if (PHONE.test(raw)) out.push({ level: 'block', why: '전화번호', hint: '전화번호는 쓰지 않아요. 지워 주세요', word: raw.match(PHONE)[0] });
  if (ADDR.test(raw)) out.push({ level: 'block', why: '집 주소', hint: '사는 곳(동·호수)은 쓰지 않아요. 지워 주세요', word: raw.match(ADDR)[0] });
  for (const r of RULES) {
    const m = (r.dense ? d : sp).match(r.re);
    if (m) out.push({ level: r.level, why: r.why, hint: r.hint, word: m[0].trim(), fix: !!r.fix });
  }
  return out;
}

/** 답 묶음 검사 → [{field, level, why, hint, word, fix}] */
export function checkAnswers(answers) {
  const out = [];
  for (const [field, v] of Object.entries(answers || {})) {
    for (const r of checkText(Array.isArray(v) ? v.join(' ') : v)) out.push({ field, ...r });
  }
  return out;
}

/** soft 규칙의 자동 바꾸기(원래 글에 바로 적용) */
export function softFix(text) {
  let t = String(text || '');
  for (const r of RULES) for (const [re, to] of r.fix || []) t = t.replace(re, to);
  return t;
}
