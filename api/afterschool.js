/* Vercel 서버 함수: https://hash2n.vercel.app/api/afterschool
   특별방과후 「웹게임 제작 바이브코딩」 기획서·업그레이드 카드·손그림 사진 제출 (학생 로그인 없음)
   환경 변수
   - FIREBASE_SERVICE_ACCOUNT : fc.js 와 같은 키 (Firestore 저장)
   - AFTERSCHOOL_KEY          : 선생님 PC 가져오기용 비밀 키 (목록·사진 읽기·지우기)
   학생: POST {action:'submit'} → POST {action:'photo'} (사진 1장씩, 4.5MB 요청 제한 때문)
   선생님: GET ?key=..&list=1 / GET ?key=..&photo=<id> / POST {action:'done'|'delete', key, ids} */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const SUBS = 'afterschool_submissions';
const PHOTOS = 'afterschool_photos';
const MAX_PHOTO_B64 = 950_000;          // Firestore 문서 1MB 제한 안쪽
const MAX_PHOTOS = 6;
const MAX_TEXT = 600;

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
      const all = req.query.all === '1';
      const q = all ? db.collection(SUBS) : db.collection(SUBS).where('done', '==', false);
      const snap = await q.limit(300).get();
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data(), created: d.data().created?.toMillis?.() || 0 }))
        .sort((a, b) => a.created - b.created);
      return res.json({ ok: true, items });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false });
    const b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

    if (b.action === 'submit') {
      const cohort = clean(b.cohort, 4), num = clean(b.num, 3).replace(/\D/g, ''), name = clean(b.name, 12).replace(/[\\/:*?"<>|\s]/g, '');
      const kind = b.kind === 'card' ? 'card' : 'plan';
      if (!/^\d차$/.test(cohort) || !num || !name) return res.status(400).json({ ok: false, error: '반·번호·이름을 확인해 주세요' });
      const answers = {};
      for (const [k, v] of Object.entries(b.answers || {}).slice(0, 60)) answers[clean(k, 40)] = clean(Array.isArray(v) ? v.join(', ') : v);
      const ref = await db.collection(SUBS).add({ cohort, num: num.padStart(2, '0'), name, kind, answers, photos: [], done: false, created: FieldValue.serverTimestamp() });
      return res.json({ ok: true, id: ref.id });
    }
    if (b.action === 'photo') {
      const data = String(b.data || '');
      if (!data || data.length > MAX_PHOTO_B64 || !/^[A-Za-z0-9+/=]+$/.test(data.slice(0, 200))) return res.status(400).json({ ok: false, error: '사진이 너무 커요' });
      const subRef = db.collection(SUBS).doc(String(b.id || 'x'));
      const sub = await subRef.get();
      if (!sub.exists || sub.data().done) return res.status(404).json({ ok: false, error: '제출을 찾지 못했어요' });
      if ((sub.data().photos || []).length >= MAX_PHOTOS) return res.status(400).json({ ok: false, error: '사진은 6장까지예요' });
      const slot = ['앞면', '뒷면', '그림', '카드'].includes(b.slot) ? b.slot : '그림';
      const p = await db.collection(PHOTOS).add({ sub: subRef.id, slot, data, created: FieldValue.serverTimestamp() });
      await subRef.update({ photos: FieldValue.arrayUnion({ id: p.id, slot }) });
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
      return res.json({ ok: true, n: ids.length });
    }
    return res.status(400).json({ ok: false, error: 'action' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: 'server' });
  }
}
