/* Vercel 서버 함수: https://hash2n.vercel.app/api/afterschool
   특별방과후 「웹게임 제작 바이브코딩」 기획서·업그레이드 카드·손그림 사진 제출 (학생 로그인 없음)
   원본: 특별방과후/학습지/제출페이지/api_afterschool.js (배포 때 hash2n/api/afterschool.js 로 복사)
   환경 변수
   - FIREBASE_SERVICE_ACCOUNT : fc.js 와 같은 키 (Firestore 저장)
   - AFTERSCHOOL_KEY          : 선생님 PC·현황판용 비밀 키 (목록·사진 읽기·현황 쓰기·지우기)
   학생: POST {action:'submit', token, nphotos} → POST {action:'photo'} (사진 1장씩, 4.5MB 요청 제한 때문)
         token 이 문서 id 라서 같은 제출을 여러 번 눌러도(재시도) 한 번만 저장된다.
   선생님: GET ?key&list=1 (사진까지 다 올라온 것만) / GET ?key&photo=<id> / GET ?key&board=1차 (현황판, 1번 읽기)
          POST {action:'board', key, cohort, students:{s03:{...}}} / POST {action:'done'|'delete', key, ids} */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const SUBS = 'afterschool_submissions';
const PHOTOS = 'afterschool_photos';
const BOARD = 'afterschool_board';       // 반마다 문서 1개: 현황판이 한 번에 읽음
const MAX_PHOTO_B64 = 420_000;           // 1024px JPEG 기준 넉넉한 한도 (약 300KB)
const MAX_PHOTOS = 6;
const MAX_TEXT = 600;
const STALE_MS = 10 * 60 * 1000;         // 사진이 덜 올라와도 10분 지나면 글만으로 가져감

let db = null, initErr = null;
function init() {
  if (db || initErr) return;
  try {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) { initErr = 'not-configured'; return; }
    const sa = JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
    const app = getApps()[0] || initializeApp({ credential: cert(sa) });
    db = getFirestore(app);
  } catch (e) { console.error(e); initErr = 'init-failed'; }
}

const clean = (v, n = MAX_TEXT) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, n);
const isTeacher = (k) => !!process.env.AFTERSCHOOL_KEY && k === process.env.AFTERSCHOOL_KEY;
const boardRef = (cohort) => db.collection(BOARD).doc(cohort);
const skey = (num) => 's' + String(num).padStart(2, '0');
const ONE_COHORT = '1차';                // 차수 상관없이 모든 제출을 1차 현황판 하나로 모은다
const isSample = (v) => /샘플|예시/.test((v && v.name) || '');

const norm = (s) => String(s || '').replace(/[\s「」『』"'()·.,!?~-]/g, '').toLowerCase();

// 번호는 학생이 쓴 값과 상관없이 선착순으로 준다(샘플은 셈에서 뺌). 동시에 여러 명이 내도 겹치지 않게 현황판 문서로 트랜잭션을 건다.
// - 기획서: 늘 새 번호. 같은 학생이 또 내면 덮어쓰지 않고 그 학생의 두 번째 게임이 된다(인증서에서 이름으로 묶음).
//           단 카드만 내고 게임이 없는 번호가 있으면 그 번호를 쓴다.
// - 카드: 같은 이름의 게임 중 「고칠 게임」 이름과 맞는 것, 없으면 가장 최근(번호 큰) 게임. 처음 보는 이름이면 새 번호.
async function assignNum(cohort, name, kind, target) {
  return db.runTransaction(async (tx) => {
    const ref = boardRef(cohort);
    const d = await tx.get(ref);
    const real = Object.entries((d.exists && d.data().students) || {}).filter(([, v]) => !isSample(v));
    const mine = real.filter(([, v]) => v.name === name).sort(([a], [c]) => a.localeCompare(c));
    if (kind === 'card' && mine.length) {
      const t = norm(target), titled = mine.filter(([, v]) => norm(v.title));
      const hit = t && (titled.find(([, v]) => norm(v.title) === t) || titled.find(([, v]) => norm(v.title).includes(t) || t.includes(norm(v.title))));
      return (hit || mine[mine.length - 1])[0].slice(1);
    }
    const empty = kind === 'plan' && mine.find(([, v]) => !v.plan && !v.live);
    if (empty) return empty[0].slice(1);
    const n = real.reduce((m, [k]) => Math.max(m, Number(k.slice(1)) || 0), 0) + 1;
    const sid = String(n).padStart(2, '0');
    tx.set(ref, { students: { [skey(sid)]: { name, stage: '접수', stageAt: Date.now() } }, updated: Date.now() }, { merge: true });
    return sid;
  });
}

// 학생 제출 소식을 현황판에 바로 반영 (실패해도 제출은 성공으로 둔다)
async function boardTouch(cohort, num, fields) {
  try {
    await boardRef(cohort).set({ students: { [skey(num)]: fields }, updated: Date.now() }, { merge: true });
  } catch (e) { console.error('board', e); }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  init();
  if (!db) return res.status(503).json({ ok: false, error: initErr || 'db' });
  try {
    if (req.method === 'GET') {
      if (!isTeacher(req.query.key)) return res.status(403).json({ ok: false, error: 'key' });
      if (req.query.photo) {
        const d = await db.collection(PHOTOS).doc(String(req.query.photo)).get();
        if (!d.exists) return res.status(404).json({ ok: false });
        return res.json({ ok: true, ...d.data(), created: undefined });
      }
      if (req.query.board) {
        const d = await boardRef(clean(req.query.board, 4)).get();
        return res.json({ ok: true, board: d.exists ? d.data() : { students: {} } });
      }
      const all = req.query.all === '1';
      const q = all ? db.collection(SUBS) : db.collection(SUBS).where('done', '==', false);
      const snap = await q.limit(300).get();
      const now = Date.now();
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data(), created: d.data().created?.toMillis?.() || 0 }))
        .filter((it) => all || it.ready !== false || now - it.created > STALE_MS)
        .sort((a, b) => a.created - b.created);
      return res.json({ ok: true, items });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

    if (b.action === 'submit') {
      const cohort = ONE_COHORT, cohortInput = clean(b.cohort, 4), numInput = clean(b.num, 3).replace(/\D/g, ''), name = clean(b.name, 12).replace(/[\\/:*?"<>|\s]/g, '');
      const kind = b.kind === 'card' ? 'card' : 'plan';
      if (!/^\d차$/.test(cohort) || !name) return res.status(400).json({ ok: false, error: '반·이름을 확인해 주세요' });
      const token = String(b.token || '');
      if (!/^[A-Za-z0-9_-]{12,40}$/.test(token)) return res.status(400).json({ ok: false, error: '페이지를 새로 고쳐 주세요' });
      const nphotos = Math.max(0, Math.min(MAX_PHOTOS, Number(b.nphotos) || 0));
      const answers = {};
      for (const [k, v] of Object.entries(b.answers || {}).slice(0, 60)) answers[clean(k, 40)] = clean(Array.isArray(v) ? v.join(', ') : v);
      const ref = db.collection(SUBS).doc(token);
      const old = await ref.get();                       // 같은 제출을 다시 누름 → 처음 받은 번호 그대로
      if (old.exists) return res.json({ ok: true, id: token, num: old.data().num, again: true });
      const num = await assignNum(cohort, name, kind, answers['고칠 게임']);
      try {
        await ref.create({ cohort, cohortInput, num, numInput, name, kind, answers, nphotos, ready: nphotos === 0,
          photos: [], done: false, created: FieldValue.serverTimestamp() });
      } catch (e) {
        if (e.code === 6 || /already exists/i.test(e.message)) return res.json({ ok: true, id: token, num, again: true });
        throw e;
      }
      const now = Date.now();
      await boardTouch(cohort, num, kind === 'plan'
        ? { name, plan: now, stage: nphotos ? '사진 받는 중' : '접수', stageAt: now }
        : { name, cards: FieldValue.increment(1), cardAt: now, stage: nphotos ? '사진 받는 중' : '수정 접수', stageAt: now });
      return res.json({ ok: true, id: token, num });
    }
    if (b.action === 'photo') {
      const data = String(b.data || '');
      if (!data || data.length > MAX_PHOTO_B64 || !/^[A-Za-z0-9+/=]+$/.test(data.slice(0, 200))) return res.status(400).json({ ok: false, error: '사진이 너무 커요' });
      const subRef = db.collection(SUBS).doc(String(b.id || 'x'));
      const sub = await subRef.get();
      if (!sub.exists || sub.data().done) return res.status(404).json({ ok: false, error: '제출을 찾지 못했어요' });
      const s = sub.data(), have = s.photos || [];
      const idx = Number.isInteger(b.idx) ? b.idx : have.length;
      if (have.some((p) => p.idx === idx)) return res.json({ ok: true, again: true });    // 재시도로 같은 사진이 또 옴
      if (have.length >= MAX_PHOTOS) return res.status(400).json({ ok: false, error: '사진은 6장까지예요' });
      const slot = ['앞면', '뒷면', '그림', '카드'].includes(b.slot) ? b.slot : '그림';
      const pid = `${subRef.id}_${idx}`;
      await db.collection(PHOTOS).doc(pid).set({ sub: subRef.id, slot, data, created: FieldValue.serverTimestamp() });
      const ready = have.length + 1 >= (s.nphotos || 0);
      await subRef.update({ photos: FieldValue.arrayUnion({ id: pid, slot, idx }), ...(ready ? { ready: true } : {}) });
      if (ready) await boardTouch(s.cohort, s.num, { stage: s.kind === 'plan' ? '접수' : '수정 접수', stageAt: Date.now(), photos: have.length + 1 });
      return res.json({ ok: true });
    }
    if (b.action === 'board') {
      if (!isTeacher(b.key)) return res.status(403).json({ ok: false, error: 'key' });
      const cohort = clean(b.cohort, 4);
      if (!/^\d차$/.test(cohort)) return res.status(400).json({ ok: false });
      const students = {};
      for (const [k, v] of Object.entries(b.students || {}).slice(0, 80)) {
        if (!/^s\d{2,3}$/.test(k) || typeof v !== 'object') continue;
        students[k] = {};
        for (const [f, x] of Object.entries(v).slice(0, 20)) students[k][clean(f, 20)] = typeof x === 'number' ? x : clean(x, 300);
      }
      // 빈 students:{} 를 merge 로 쓰면 기존 명단이 통째로 지워지므로, 있을 때만 넣는다
      const patch = { updated: Date.now(), ...(b.pc ? { pc: Date.now() } : {}) };
      if (Object.keys(students).length) patch.students = students;
      await boardRef(cohort).set(patch, { merge: true });
      return res.json({ ok: true });
    }
    if (b.action === 'done' || b.action === 'delete') {
      if (!isTeacher(b.key)) return res.status(403).json({ ok: false, error: 'key' });
      const ids = (b.ids || []).slice(0, 300).map(String);
      for (const id of ids) {
        const ref = db.collection(SUBS).doc(id);
        if (b.action === 'done') { await ref.update({ done: true }); continue; }
        const s = await ref.get();
        for (const ph of (s.exists ? s.data().photos : []) || []) await db.collection(PHOTOS).doc(ph.id).delete();
        await ref.delete();
      }
      if (b.action === 'delete' && b.board) await boardRef(clean(b.board, 4)).delete();
      return res.json({ ok: true, n: ids.length });
    }
    return res.status(400).json({ ok: false, error: 'action' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: 'server' });
  }
}
