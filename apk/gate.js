/* APK 저장소 잠금: 주인 구글 계정으로만 열기
   - 로그인은 토큰 사이트(token-usage-eda67.web.app)와 같은 Firebase 프로젝트 git-page-eda67
     → Firebase 콘솔 > Authentication > 설정 > 승인된 도메인에 이 사이트 도메인이 있어야 함
   - 잠긴 파일(.enc)의 비밀번호는 /api/vault 가 주인에게만 내줌. 처음 한 번만 직접 입력하면 서버에 저장됨 */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult, onAuthStateChanged, signOut }
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';

const app = initializeApp({
  apiKey: 'AIzaSyD5rpto-MKPvzetwaOz0a9SqeG35Q-nJXw',
  authDomain: 'git-page-eda67.firebaseapp.com',
  projectId: 'git-page-eda67',
  appId: '1:416521816192:web:e76fcbff3d858975533e65'
});
export const OWNERS = ['jeongdawoont@gmail.com', 'doldown@kshcm.net']; // api/vault.js 의 OWNERS 와 같아야 함
const auth = getAuth(app);
const provider = new GoogleAuthProvider();
provider.setCustomParameters({ login_hint: OWNERS[0], prompt: 'select_account' });

const isOwner = u => !!u && OWNERS.includes(String(u.email || '').toLowerCase());
const ready = new Promise(r => { const off = onAuthStateChanged(auth, () => { off(); r(); }); });
getRedirectResult(auth).catch(() => {});

export const currentUser = () => auth.currentUser;
export const onUser = fn => onAuthStateChanged(auth, u => fn(isOwner(u) ? u : null, u));
export const logout = () => signOut(auth);

/** 로그인(필요하면 팝업) 후 주인인지 확인. 버튼 클릭 안에서 바로 불러야 팝업이 막히지 않음 */
export async function login() {
  await ready;
  if (!auth.currentUser) {
    try { await signInWithPopup(auth, provider); }
    catch (e) {
      if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') { await signInWithRedirect(auth, provider); return null; }
      if (e.code === 'auth/unauthorized-domain') throw new Error('이 주소는 아직 구글 로그인이 허용되지 않았어요 (Firebase 승인된 도메인에 ' + location.hostname + ' 추가 필요)');
      if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') return null;
      throw e;
    }
  }
  const u = auth.currentUser;
  if (!isOwner(u)) { await signOut(auth); throw new Error((u?.email || '이') + ' 계정은 열 수 없어요. ' + OWNERS[0] + ' 로 로그인해 주세요.'); }
  return u;
}

async function vault(body) {
  const u = auth.currentUser; if (!u) throw new Error('로그인이 필요해요');
  const r = await fetch('/api/vault', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await u.getIdToken() },
    body: JSON.stringify(body)
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.ok) throw new Error(j.error || ('서버 오류 ' + r.status));
  return j;
}
export const getPw = async item => (await vault({ a: 'get', item })).pw;
export const savePw = (item, pw) => vault({ a: 'set', item, pw });

/* 비밀번호로 암호화된 파일 열기 (AES-GCM, PBKDF2-SHA256) */
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export async function openSealed(url, pw) {
  const box = await (await fetch(url, { cache: 'no-store' })).json();
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(box.salt), iterations: box.iter, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(box.iv) }, key, b64(box.ct)));
}
