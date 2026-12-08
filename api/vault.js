/* Vercel 서버 함수: https://hash2n.vercel.app/api/vault
   APK 저장소의 잠긴 항목(M8·Drive)을 여는 비밀번호를 주인 구글 계정에게만 내준다.
   - 로그인 확인: 토큰 사이트와 같은 Firebase 프로젝트(git-page-eda67)의 구글 로그인 토큰을
     Google identitytoolkit 에 물어서 확인 (서명·만료는 구글이 검사)
   - 비밀번호 보관: FIREBASE_SERVICE_ACCOUNT 프로젝트의 Firestore hbVault/apk 문서
     (브라우저 규칙으로는 읽을 수 없는 경로, 서버만 읽고 씀)
   요청: POST { a: 'get', item } → { ok, pw | null }
         POST { a: 'set', item, pw } → { ok }      (둘 다 Authorization: Bearer <Firebase ID 토큰>) */
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const AUTH_API_KEY = 'AIzaSyD5rpto-MKPvzetwaOz0a9SqeG35Q-nJXw'; // git-page-eda67 웹 키(공개용)
const OWNERS = ['jeongdawoont@gmail.com', 'doldown@kshcm.net'];  // apk/gate.js 의 OWNERS 와 같아야 함
const ITEMS = ['m8', 'drive'];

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

async function ownerEmail(authz) {
  const idToken = String(authz || '').replace(/^Bearer\s+/i, '').trim();
  if (!idToken) return null;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${AUTH_API_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken })
  });
  if (!r.ok) return null;
  const u = (await r.json()).users?.[0];
  const email = String(u?.email || '').toLowerCase();
  const google = (u?.providerUserInfo || []).some(p => p.providerId === 'google.com');
  return u && u.emailVerified && google && OWNERS.includes(email) ? email : null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  let body = req.body; if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  try {
    if (!(await ownerEmail(req.headers.authorization))) return res.status(403).json({ ok: false, error: '주인 구글 계정으로 로그인해야 열 수 있어요' });
    if (!ITEMS.includes(body.item)) return res.status(400).json({ ok: false, error: 'item' });
    init();
    if (!db) return res.status(503).json({ ok: false, error: initErr });
    const ref = db.doc('hbVault/apk');
    if (body.a === 'get') {
      const s = await ref.get();
      return res.status(200).json({ ok: true, pw: (s.exists && s.data()[body.item]) || null });
    }
    if (body.a === 'set') {
      const pw = String(body.pw || '');
      if (!pw || pw.length > 200) return res.status(400).json({ ok: false, error: 'pw' });
      await ref.set({ [body.item]: pw, [body.item + 'At']: Date.now() }, { merge: true });
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ ok: false, error: 'a' });
  } catch (e) { console.error(e); return res.status(500).json({ ok: false, error: '서버 오류' }); }
}
