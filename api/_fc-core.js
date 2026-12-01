/* 퍼스트클래스 라운지 서버 핵심 (테스트에서 가짜 db/auth를 넣어 쓸 수 있게 분리)
   - 로그인: 비밀번호 확인 → Firebase 로그인 토큰 발급 (학생 uid = 학급코드__학생id, 선생님 = 학급코드__T)
   - 돈: fc-econ.js 를 Firestore 트랜잭션 안에서 실행 (학생 브라우저는 지갑·장부를 직접 못 씀) */
import crypto from 'node:crypto';

const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
/** 라운지·퍼스트클래스와 같은 학생 비밀번호 해시 */
export const pinHash = (sid, pin) => sha('fc-lounge:' + sid + ':' + pin);
const CODE_RE = /^[A-Za-z0-9_-]{1,60}$/;
const SID_RE = /^[A-Za-z0-9_-]{1,40}$/;

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (m, s = 400) => { throw new HttpError(s, m); };

export function makeCore({ db, auth, X, codes = null, now = () => Date.now() }) {
  const D = (code, p) => db.doc(`fc/${code}/${p}`);
  const C = (code, n) => db.collection(`fc/${code}/${n}`);
  const getData = async ref => { const s = await ref.get(); return s.exists ? s.data() : null; };

  /* 비밀번호 대입 막기: 5번 틀리면 잠깐 잠금 (학생 5분, 선생님 10분) */
  async function limited(code, key, lockMs, fn) {
    const ref = D(code, 'priv/rl'), rl = (await getData(ref)) || {}, r = rl[key] || { n: 0, until: 0 };
    if (r.until > now()) bad(`비밀번호를 여러 번 틀려서 잠겼어요. ${Math.ceil((r.until - now()) / 60000)}분 뒤에 다시 해요`, 429);
    const ok = await fn();
    if (ok) { if (r.n) await ref.set({ [key]: { n: 0, until: 0 } }, { merge: true }); return true; }
    const n = r.n + 1; await ref.set({ [key]: n >= 5 ? { n: 0, until: now() + lockMs } : { n, until: 0 } }, { merge: true });
    return false;
  }
  const token = (code, uid, claims) => auth.createCustomToken(`${code}__${uid}`, { cls: code, ...claims });
  async function who(code, idToken) {
    if (!idToken) bad('로그인이 필요해요', 401);
    let d; try { d = await auth.verifyIdToken(idToken); } catch (e) { bad('로그인이 만료됐어요. 다시 들어와 주세요', 401); }
    if (d.cls !== code) bad('다른 학급의 로그인이에요', 403);
    return d.role === 't' ? { role: 't' } : d.role === 's' && d.sid ? { role: 's', sid: d.sid } : bad('권한이 없어요', 403);
  }

  async function checkTeacher(code, pin) {
    const p = await getData(D(code, 'priv/teacher'));
    if (p?.h) return sha(p.salt + ':' + pin) === p.h;
    const legacy = await getData(D(code, 'app/secret')); // 보안 전환 전: 예전 PIN(없으면 1234)으로 처음 한 번
    return pin === String(legacy?.tpin || '1234');
  }
  async function setTeacherPin(code, pin) {
    const salt = crypto.randomBytes(12).toString('hex');
    await D(code, 'priv/teacher').set({ salt, h: sha(salt + ':' + pin), at: now() });
    const sec = D(code, 'app/secret'); const s = await getData(sec); if (s && 'tpin' in s) await sec.set({ tpin: null }, { merge: true });
  }

  /** 트랜잭션 안에서 fc-econ 실행 */
  function runEcon(code, w, name, args) {
    return db.runTransaction(async t => {
      const exists = new Set();
      const tx = {
        now: now(),
        async get(p) { const s = await t.get(D(code, p)); if (s.exists) { exists.add(p); return s.data(); } return null; },
        /** 잠그지 않는 읽기 (반 공용 문서용). exists에 넣지 않아서 쓸 때는 merge set → 필드 단위로 합쳐져 다른 요청을 덮지 않음 */
        async peek(p) { const s = await D(code, p).get(); return s.exists ? s.data() : null; },
        async col(n) { const q = await t.get(C(code, n)); return q.docs.map(d => { exists.add(n + '/' + d.id); return { id: d.id, ...d.data() }; }); },
      };
      const r = await X.run(tx, w, name, args);
      for (const o of r.ops) {
        const ref = D(code, o.path);
        if (o.op === 'put') t.set(ref, o.d);
        else if (exists.has(o.path)) t.update(ref, o.f);
        else t.set(ref, X.expand(o.f), { merge: true });
      }
      return { msg: r.msg, n: r.ops.length };
    });
  }

  /* 🍎 그림 감상 (서버의 GEMINI_API_KEY). 학생이 올리자마자 서버가 씀 → 선생님 기기가 꺼져 있어도 감상이 달림
     여러 기기가 동시에 불러도 트랜잭션으로 '작업 중' 표시를 먼저 잡은 한 번만 Gemini를 부름 */
  const GEM_MODELS = () => [...new Set([(process.env.GEMINI_MODEL || '').trim() || 'gemini-2.5-flash-lite', 'gemini-2.5-flash'])];
  async function geminiPraise(key, mime, b64, w, full, cname) {
    const first = full.length >= 3 ? full.slice(1) : full; // 성은 빼고 이름만
    const yi = first && (first.charCodeAt(first.length - 1) - 0xAC00) % 28 ? '이' : '';
    const prompt = `너는 ${cname || '초등학교'} 담임 선생님이고 미술 교육 전문가야. ${first ? `학생 '${first}'` : '선생님'}이(가) 학급 그림 담벼락에 올린 작품${w.title ? ` (제목: "${String(w.title).slice(0, 60)}")` : ''} 사진을 보고 감상 댓글을 써 줘.
[지침]
1. ${first ? `"${first}${yi}의 그림은~", "${first}${yi}가 그린~"처럼 이름을 불러서 시작해.` : '작품 이야기로 바로 시작해.'}
2. 미술 전문가의 눈으로 실제로 보이는 조형 요소(색의 조화·대비, 선의 느낌, 형태, 구도와 공간, 질감, 표현 기법, 독창적인 아이디어) 중 2가지 이상을 구체적으로 짚어서 칭찬해. 미술 용어는 초등학생이 알아듣게 쉽게 풀어 써.
3. 다정한 선생님 말투(예: "~했구나!", "~이 정말 멋지다")로, 초등학생이 읽고 뿌듯해지게 2~3문장, 180자 이내로 써. 이모지는 1개까지.
4. 점수 매기기, 다른 친구와 비교, 고칠 점 지적은 하지 마.
5. 사진이 그림·만들기 작품이 아니고 사람 얼굴, 교실 풍경, 글씨만 있는 화면 같은 것이면 art를 false로 하고 praise는 "그림이나 만들기 작품을 올려 주면 선생님이 감상을 써 줄게!"로 해.
반드시 JSON으로만 답해: {"art": true, "praise": "감상"}`;
    let last;
    for (const m of GEM_MODELS()) {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12000);
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: 'POST', signal: ctl.signal, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ inline_data: { mime_type: mime, data: b64 } }, { text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.9 } }) });
        if (res.status === 401 || res.status === 403) throw Object.assign(new Error('서버 Gemini 키가 맞지 않아요 (' + res.status + ')'), { fatal: 1 });
        if (!res.ok) { last = Object.assign(new Error(`${m} 응답 ${res.status}`), { rate: res.status === 429 }); continue; }
        const data = await res.json(), raw = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
        const j = JSON.parse(raw.replace(/```json|```/g, '').trim()), o = Array.isArray(j) ? j[0] : j;
        if (o && (o.praise || o.art === false)) return { art: o.art !== false, praise: String(o.praise || '').trim().slice(0, 300) };
        last = new Error('감상이 비어 있어요');
      } catch (e) { last = e.name === 'AbortError' ? new Error(`${m} 응답이 늦어요`) : e; if (e.fatal) break; }
      finally { clearTimeout(timer); }
    }
    throw last || new Error('응답 없음');
  }
  async function wallAi(code, id) {
    const key = (process.env.GEMINI_API_KEY || '').trim(); if (!key) return { ok: false, error: 'no-key' };
    if (!/^[\w-]{1,60}$/.test(id)) bad('그림이 없어요');
    const ref = D(code, 'wall/' + id);
    const claim = await db.runTransaction(async t => {
      const s = await t.get(ref); if (!s.exists) return null; const w = s.data(), ai = w.ai || {}, t0 = now();
      if (ai.st === 'done' || ai.by === 'teacher' || Object.values(w.cm || {}).some(c => !c.by)) return null; // 이미 감상 있음·선생님이 직접 씀
      if (ai.st === 'busy' && t0 - (+ai.at || 0) < 120000) return null; // 다른 기기·서버가 쓰는 중
      if (ai.st === 'err' && (+ai.n || 1) >= 3 && t0 - (+ai.at || 0) < 600000) return null; // 3번 실패하면 10분 쉼
      const n = ai.st === 'err' ? (+ai.n || 1) + 1 : 1;
      t.update(ref, { ai: { st: 'busy', at: t0, dev: 'server', n } }); return { w, n };
    });
    if (!claim) return { ok: true, skip: true };
    try {
      const im = await getData(D(code, 'wallimg/' + id)), mm = /^data:([^;,]+);base64,(.+)$/s.exec(im?.img || ''); if (!mm) throw new Error('그림 파일이 없어요');
      const main = await getData(D(code, 'app/main')), full = (main?.roster || []).find(s => s.id === claim.w.by)?.name || '';
      const r = await geminiPraise(key, mm[1], mm[2], claim.w, full, main?.cname);
      await ref.update({ ai: { st: 'done', t: r.praise, at: now(), by: 'ai' }, ...(r.art ? {} : { hidden: true }) });
      return { ok: true };
    } catch (e) {
      await ref.update({ ai: e.rate ? { st: 'wait' } : { st: 'err', msg: String(e.message || e).slice(0, 120), at: now(), n: claim.n } }).catch(() => { });
      return { ok: false, error: String(e.message || e).slice(0, 120) };
    }
  }

  async function handle(body = {}, authz = '') {
    const a = body.a;
    if (a === 'ping') return { ok: true, secure: true, v: 1 };
    const code = String(body.code || '');
    if (!CODE_RE.test(code)) bad('학급 코드가 이상해요');
    if (codes && !codes.includes(code)) bad('등록되지 않은 학급이에요', 403);
    const idToken = (authz.match(/^Bearer (.+)$/) || [])[1];

    if (a === 'slogin') {
      const sid = String(body.sid || ''), pin = String(body.pin || '');
      if (!SID_RE.test(sid) || !/^\d{4,8}$/.test(pin)) bad('비밀번호를 확인해요');
      const ok = await limited(code, 's_' + sid, 5 * 60000, async () => {
        const pins = await getData(D(code, 'pins/main'));
        let h = pins?.h?.[sid];
        if (!h) h = (await getData(D(code, 'app/main')))?.pinH?.[sid]; // 보안 전환 전 자료
        return !!h && h === pinHash(sid, pin);
      });
      if (!ok) bad('비밀번호가 달라요', 401);
      return { ok: true, token: await token(code, sid, { role: 's', sid }) };
    }
    if (a === 'tlogin') {
      const pin = String(body.pin || ''); if (!/^\d{4,12}$/.test(pin)) bad('PIN을 확인해요');
      const ok = await limited(code, 't', 10 * 60000, () => checkTeacher(code, pin));
      if (!ok) bad('PIN이 달라요', 401);
      const fresh = !(await getData(D(code, 'priv/teacher')))?.h;
      if (fresh) await setTeacherPin(code, pin); // 처음 로그인하면 지금 PIN을 서버 전용 칸으로 옮김
      return { ok: true, token: await token(code, 'T', { role: 't' }), weak: pin.length < 6 || pin === '1234' };
    }

    const w = await who(code, idToken);
    if (a === 'handoff') { if (w.role !== 't') bad('선생님만', 403); return { ok: true, token: await token(code, 'T', { role: 't' }) }; }
    if (a === 'tpin') {
      if (w.role !== 't') bad('선생님만', 403); const pin = String(body.pin || '');
      if (!/^\d{6,12}$/.test(pin)) bad('교사 PIN은 숫자 6~12자리로 정해요'); await setTeacherPin(code, pin); return { ok: true };
    }
    if (a === 'wallAi') return await wallAi(code, String(body.id || ''));
    if (a === 'run') {
      try { const r = await runEcon(code, w, String(body.name || ''), body.args || {}); return { ok: true, ...r }; }
      catch (e) { if (e.econ) bad(e.message, 409); throw e; }
    }
    bad('알 수 없는 요청');
  }
  return { handle, runEcon, HttpError };
}
