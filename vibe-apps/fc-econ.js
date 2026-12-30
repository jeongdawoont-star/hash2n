/* =========================================================
   퍼스트클래스 라운지 — 화폐 엔진 (fc-econ.js)
   학생 라운지(브라우저)와 Vercel 서버(/api/fc)가 이 파일 하나를 같이 씁니다.
   - 보안 모드: 서버가 Firestore 트랜잭션 안에서 실행 (학생 브라우저는 돈을 직접 못 고침)
   - 연결 전/체험 모드: 라운지가 같은 계산을 직접 실행

   돈의 흐름
     ⭐ 포인트(저축, 퍼스트클래스 칭찬 점수) ─1P=100만원, 수수료 10%→ 💰 화폐(wallets/{학생}.cash)
     💰 화폐 → 📈 주식 투자(잠김) / 🛒 매점 / 🔨 경매(입찰하면 바로 빠지고, 밀리거나 취소하면 돌려받음) / 🏦 은행(학생끼리 거래)
   통화량(그날 물가 기준) = Σ(포인트 × 수수료 뺀 1P 값 + 지갑 + 입찰에 걸린 돈)
   ========================================================= */
(function (root) {
  'use strict';
  /** xMin·xGap·xDay = 환전 제한(최소 P·간격 초·하루 횟수), cap = 라운드 수익률 상한%, tax1/taxR1·tax2/taxR2 = 누진세 구간(수익률%)·세율% */
  const DEF_ST = { floor: 10, unit: 100000, rate: 1000000, buyFee: 10, fee: 10, div: 10, allowSelf: false, minBudget: 5, xMin: 5, xGap: 30, xDay: 3, cap: 50, tax1: 20, taxR1: 30, tax2: 40, taxR2: 60 };
  /** 경매·은행 기본값. seatMin·busMin = 최저 입찰가, step = 최소 인상폭, ext = 마감 직전 입찰 시 연장(분), lock = 마감 몇 분 전부터 취소 불가,
      bidGap = 다음 입찰까지 초, maxBid = 경매 하나에서 한 사람이 입찰(모금은 돈 보태기)할 수 있는 횟수 (0 = 제한 없음) */
  const DEF_EC = { seatMin: 46000000, busMin: 46000000, step: 1000000, ext: 2, lock: 10, bankers: [], bidGap: 5, maxBid: 4 };
  /** 매점 기본 상품 (가격 = 그날 1인당 통화량 × pct%) */
  const DEF_ITEMS = [
    { id: 'candy', name: '사탕', emoji: '🍬', pmin: 2, pmax: 5, pct: 3.5, stock: 30, daily: 2, on: true, auto: true },
    { id: 'enak', name: '에낙', emoji: '🍜', pmin: 20, pmax: 30, pct: 25, stock: 10, daily: 1, on: true, auto: true },
  ];

  const r10k = n => Math.round(n / 10000) * 10000;
  const dayKey = (t = Date.now()) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
  const units = m => Object.values(m || {}).reduce((a, b) => a + (+b || 0), 0);
  const won = n => { n = Math.round(n / 10000); const s = n < 0 ? '-' : ''; n = Math.abs(n); const e = Math.floor(n / 10000), m = n % 10000; return s + (e ? e.toLocaleString() + '억' + (m ? ' ' : '') : '') + (m || !e ? m.toLocaleString() + '만' : '') + '원'; };
  const rid = () => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 8);
  class EconError extends Error { constructor(m) { super(m); this.econ = true; } }
  const E = m => { throw new EconError(m); };

  const ST = set => { const cur = set?.stock || {}; return Object.assign({}, DEF_ST, cur, { unit: +cur.unit || 100000 }); };
  const EC = set => Object.assign({}, DEF_EC, set?.econ || {});
  /** 주가 성장률 상한 (손실은 −100%까지, 수익은 +cap%까지) */
  const capRate = (st, r) => Math.max(-1, Math.min(r, (+st.cap > 0 ? +st.cap : Infinity) / 100));
  /** 투자 수익 누진세: 원금 대비 수익률 tax1%까지 0%, tax1~tax2% 구간 taxR1%, tax2% 넘는 부분 taxR2% */
  function stockTax(st, principal, profit) {
    if (!(profit > 0) || !(principal > 0)) return 0;
    const b1 = principal * (+st.tax1 || 0) / 100, b2 = Math.max(b1, principal * (+st.tax2 || 0) / 100);
    const mid = Math.max(0, Math.min(profit, b2) - b1), top = Math.max(0, profit - b2);
    return Math.min(profit, r10k(mid * (+st.taxR1 || 0) / 100 + top * (+st.taxR2 || 0) / 100));
  }

  /* ---------- 상태 계산 (ctx = {main, att, set, stock, econ, wallets:{id:w}, auctions:[...] }) ---------- */
  const roster = c => c.main?.roster || [];
  const pending = (c, id) => Object.values(c.att?.pen || {}).filter(p => p.sid === id && !p.applied).reduce((a, p) => a + (+p.pts || 0), 0);
  /** 쓸 수 있는 포인트 = 퍼스트클래스 점수 − 아직 반영 안 된 조정 */
  const pts = (c, id) => (+(c.main?.scores?.[id]) || 0) - pending(c, id);
  const curRound = c => c.stock?.cur ? c.stock.rounds?.[c.stock.cur] : null;
  function lockedInv(c, id) { const R = curRound(c); if (!R || R.status === 'settled' || !(R.v >= 2)) return 0; return units(c.wallets[id]?.inv?.[R.id]) * ST(c.set).unit; }
  const cash = (c, id) => +c.wallets[id]?.cash || 0;
  /** 바로 쓸 수 있는 화폐 = 지갑 − 투자 중 */
  const free = (c, id) => cash(c, id) - lockedInv(c, id);
  /** 진행 중인 경매에 걸어 둔 돈 (지갑에서 이미 빠져 있음) */
  function escrow(c, id) { let n = 0; for (const a of c.auctions || []) if (a.status === 'open') { n += +a.by?.[id] || 0; for (const t of Object.values(a.top || {})) if (t && t.sid === id) n += +t.amt || 0; } return n; }
  const netPt = c => { const s = ST(c.set); return s.rate * (1 - (+s.buyFee || 0) / 100); };
  /** 총자산 = 포인트(수수료 뺀 값) + 지갑 + 입찰에 걸린 돈 */
  const asset = (c, id) => Math.max(0, pts(c, id)) * netPt(c) + cash(c, id) + escrow(c, id);
  function measure(c) {
    const r = roster(c), list = r.map(s => ({ id: s.id, a: asset(c, s.id) })), M = list.reduce((x, y) => x + y.a, 0);
    const sorted = list.map(x => x.a).sort((a, b) => a - b), med = sorted.length ? (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2 : 0;
    let P = 0, C = 0, X = 0; for (const s of r) { P += Math.max(0, pts(c, s.id)); C += cash(c, s.id); X += escrow(c, s.id); }
    return { M, n: r.length, perCap: r.length ? r10k(M / r.length) : 0, med: r10k(med), P, C, X };
  }
  /** 오늘 물가 기준. 오늘 처음 돈이 움직일 때 한 번 정해서(app/econ) 하루 동안 그대로 씀 */
  function econNow(c, now = Date.now()) {
    const d = dayKey(now);
    if (c.econ?.day === d) return { ...c.econ, frozen: true };
    return { day: d, ...measure(c), frozen: false };
  }
  const itemPrice = (it, eco) => Math.max(100000, r10k(eco.perCap * (+it.pct || 0) / 100));
  const soldToday = (it, d) => +it.sold?.[d] || 0;
  const myToday = (it, d, sid) => +it.cnt?.[d]?.[sid] || 0;

  /* ---------- 트랜잭션 도우미 ----------
     tx = { get(path) → 문서|null, col(name) → [{id,...}], now }
     실행 결과 ops = [{ op:'upd', path, f:{'a.b':값} } | { op:'put', path, d:{...} }]
     upd는 문서가 있으면 update(점 경로 = 그 칸을 통째로 바꿈), 없으면 새로 만듦 */
  async function loadCtx(tx, extra = {}) {
    const [main, att, set, stock, econ, wl, auctions] = await Promise.all([tx.get('app/main'), tx.get('app/attitude'), tx.get('app/settings'), tx.get('app/stock'), tx.get('app/econ'), tx.col('wallets'), tx.col('auctions')]);
    const c = { main, att, set, stock, econ, wallets: Object.fromEntries(wl.map(w => [w.id, w])), auctions, now: tx.now || Date.now(), ops: [] };
    for (const [k, p] of Object.entries(extra)) c[k] = p.endsWith('/') ? await tx.col(p.slice(0, -1)) : await tx.get(p);
    return c;
  }
  /** 읽기 절약: 몇 명의 지갑만 필요한 일은 전체 지갑·경매를 읽지 않음. 오늘 물가가 아직 안 정해졌으면(하루 첫 거래) 전체가 필요 */
  async function loadLite(tx, ids, auc) {
    /* 반 전체가 같이 쓰는 문서(점수표·조정 기록·설정·주식·물가)는 잠그지 않고 읽음(peek).
       트랜잭션으로 읽으면 34명 환전 + 퍼스트클래스 점수 보내기가 같은 문서 앞에서 서로 기다리다 시간이 넘어감.
       돈이 걸린 학생 지갑·경매만 트랜잭션으로 읽어서 잠금 → 같은 학생의 동시 요청은 순서대로 처리됨 */
    const pk = p => (tx.peek || tx.get)(p);
    const [main, att, set, stock, econ] = await Promise.all([pk('app/main'), pk('app/attitude'), pk('app/settings'), pk('app/stock'), pk('app/econ')]);
    const now = tx.now || Date.now();
    if (econ?.day !== dayKey(now)) return loadCtx(tx);
    const c = { main, att, set, stock, econ, wallets: {}, auctions: [], now, ops: [], lite: true };
    if (typeof auc === 'string' && /^[\w-]{1,60}$/.test(auc)) { const A = await tx.get('auctions/' + auc); if (A) c.auctions.push({ ...A, id: auc }); }
    for (const id of ids) await needW(tx, c, id);
    return c;
  }
  /** 가벼운 읽기에서 지갑 하나 더 (전체를 읽었으면 그대로) */
  async function needW(tx, c, id) { if (c.lite && id && !c.wallets[id]) { const w = await tx.get('wallets/' + id); if (w) c.wallets[id] = { ...w, id }; } }
  const upd = (c, path, f) => { const o = c.ops.find(x => x.op === 'upd' && x.path === path); if (o) Object.assign(o.f, f); else c.ops.push({ op: 'upd', path, f: { ...f } }); };
  const put = (c, path, d) => c.ops.push({ op: 'put', path, d });
  const nm = (c, id) => roster(c).find(s => s.id === id)?.name || '';
  function setCash(c, id, v) {
    if (!c.wallets[id]) c.wallets[id] = { cash: 0 };
    c.wallets[id].cash = v; upd(c, 'wallets/' + id, { cash: v, name: nm(c, id) });
  }
  const addCash = (c, id, d) => setCash(c, id, cash(c, id) + d);
  const ledger = (c, e) => { const id = rid(); put(c, 'ledger/' + id, { id, at: c.now, day: dayKey(c.now), ...e }); return id; };
  const isStu = (c, id) => roster(c).some(s => s.id === id);
  const needStu = (who, c) => { if (who.role !== 's' || !isStu(c, who.sid)) E('학생으로 들어와야 해요'); };
  const needT = who => { if (who.role !== 't') E('선생님만 할 수 있어요'); };
  const isBanker = (c, who) => who.role === 't' || (who.role === 's' && (EC(c.set).bankers || []).includes(who.sid));

  /** 하루가 바뀌면: 어제 판매를 보고 상품 가격 비율(pct)을 조정한 뒤, 오늘 통화량을 고정 */
  function rollDay(c) {
    const d = dayKey(c.now); if (c.econ?.day === d) return c.econ;
    const prev = c.econ?.day, m = measure(c), hist = { ...(c.econ?.hist || {}) };
    hist[d] = { M: m.M, perCap: m.perCap, med: m.med, n: m.n };
    const keys = Object.keys(hist).sort(); for (const k of keys.slice(0, Math.max(0, keys.length - 60))) hist[k] = null; // 최근 60일만
    const eco = { day: d, ...m, at: c.now };
    upd(c, 'app/econ', { day: d, M: m.M, n: m.n, perCap: m.perCap, med: m.med, P: m.P, C: m.C, X: m.X, at: c.now, ['hist.' + d]: hist[d], ...Object.fromEntries(Object.entries(hist).filter(e => e[1] === null).map(([k]) => ['hist.' + k, null])) });
    if (prev) for (const it of c.items || []) {
      if (!it.on || it.auto === false) continue;
      const s = soldToday(it, prev), stepP = ((+it.pmax || 0) - (+it.pmin || 0)) / 4; let p = +it.pct || 0;
      if (it.out === prev) p = Math.min(+it.pmax, p + stepP); // 어제 다 팔림 → 오름
      else if (s < (s + (+it.stock || 0)) / 2) p = Math.max(+it.pmin, p - stepP); // 절반도 안 팔림 → 내림
      if (p !== +it.pct) { it.pct = Math.round(p * 10) / 10; upd(c, 'shop/' + it.id, { pct: it.pct }); }
    }
    c.econ = eco; return eco;
  }

  /* ---------- 행동 ---------- */
  const ACT = {};
  /** 하루 물가 고정만 (아무나) */
  ACT.tick = async (tx, who) => {
    // 여러 기기가 동시에 불러도: 이미 오늘 물가가 정해졌으면 아무것도 잠그지 않고 끝 (아침마다 34대가 한꺼번에 부르던 문제)
    const now = tx.now || Date.now(), e = await (tx.peek || tx.get)('app/econ'); if (e?.day === dayKey(now)) return { c: { ops: [], now }, msg: '' };
    const c = await loadCtx(tx, { items: 'shop/' }); rollDay(c); return { c, msg: '' };
  };

  /** 환전 제한 (서버가 지갑을 잠근 상태에서 확인 → 같은 학생이 연타해도 하나씩만 통과)
      xMin: 한 번에 최소 P (가진 게 그보다 적으면 전부는 가능) · xGap: 다음 환전까지 초 · xDay: 하루 횟수 (선생님이 바꿔 준 기록은 빼고 셈) */
  function xLimit(c, me, n, max) {
    const st = ST(c.set), mine = (c.wallets[me]?.xl || []).filter(x => x.by !== 't');
    const xMin = Math.max(1, +st.xMin || 1), gap = Math.max(0, +st.xGap || 0) * 1000, day = Math.max(0, +st.xDay || 0);
    if (n < xMin && n < max) E(`한 번에 ${xMin}P 이상 바꿀 수 있어요`);
    const last = mine.reduce((a, x) => Math.max(a, +x.at || 0), 0);
    if (gap && c.now - last < gap) E(`${Math.ceil((gap - (c.now - last)) / 1000)}초 뒤에 다시 바꿀 수 있어요`);
    if (day && mine.filter(x => dayKey(x.at) === dayKey(c.now)).length >= day) E(`환전은 하루 ${day}번까지예요. 내일 다시 해요`);
  }
  /** ⭐ 포인트 → 💰 화폐 */
  ACT.xbuy = async (tx, who, a) => {
    const c = await loadLite(tx, [who.sid]); needStu(who, c); const me = who.sid, n = Math.floor(+a.pts);
    if (!(n > 0)) E('1P 이상 적어요'); if (n > pts(c, me)) E(`포인트가 모자라요 (지금 ${pts(c, me)}P)`);
    xLimit(c, me, n, pts(c, me));
    const st = ST(c.set), gross = n * st.rate, fee = r10k(gross * (+st.buyFee || 0) / 100), net = gross - fee, id = rid();
    const w = c.wallets[me] || {}; addCash(c, me, net);
    upd(c, 'wallets/' + me, { xl: [...(w.xl || []), { id, dir: 'buy', pts: n, won: net, fee, at: c.now }].slice(-200) });
    upd(c, 'app/attitude', { ['pen.buy' + id]: { sid: me, pts: n, at: c.now, applied: false, kind: 'buy', reason: `화폐로 바꿈 ${won(net)}` } });
    return { c, msg: `💰 ${won(net)}이 지갑에 들어왔어요` };
  };
  /** 💰 화폐 → ⭐ 포인트 (저축) */
  ACT.xsell = async (tx, who, a) => {
    const c = await loadLite(tx, [who.sid]); needStu(who, c); const me = who.sid, n = Math.floor(+a.pts);
    if (!(n > 0)) E('1P 이상 적어요');
    const st = ST(c.set), gross = n * st.rate, fee = r10k(gross * (+st.fee || 0) / 100), cost = gross + fee, id = rid();
    if (cost > free(c, me)) E(`쓸 수 있는 돈이 모자라요 (${won(cost)} 필요)`);
    xLimit(c, me, n, Math.floor(free(c, me) / ((st.rate + r10k(st.rate * (+st.fee || 0) / 100)) || 1)));
    const w = c.wallets[me] || {}; addCash(c, me, -cost);
    upd(c, 'wallets/' + me, { xl: [...(w.xl || []), { id, dir: 'sell', pts: n, won: cost, fee, at: c.now }].slice(-200) });
    upd(c, 'app/attitude', { ['pen.ex' + id]: { sid: me, pts: -n, at: c.now, applied: false, kind: 'ex', reason: `화폐 → 포인트 저축 ${won(cost)}` } });
    return { c, msg: `⭐ 포인트 +${n}P 저축! 퍼스트클래스에도 자동으로 들어가요` };
  };
  /** 📈 이번 라운드 투자 금액 저장 (inv = {학생id: 단위 수}) */
  ACT.invest = async (tx, who, a) => {
    const c = await loadLite(tx, [who.sid]); needStu(who, c); const me = who.sid, R = curRound(c), st = ST(c.set);
    if (!R || R.status !== 'open') E('지금은 투자할 수 없어요');
    const inv = {}; for (const [k, v] of Object.entries(a.inv || {})) { const u = Math.floor(+v); if (u > 0 && isStu(c, k) && (st.allowSelf || k !== me)) inv[k] = u; }
    const need = units(inv) * st.unit;
    if (R.v >= 2) { if (need > cash(c, me)) E(`화폐가 모자라요 (지갑 ${won(cash(c, me))})`); }
    else { const B = Math.max(pts(c, me), st.minBudget); if (units(inv) * st.unit > B * st.rate) E('투자 예산을 넘었어요'); }
    upd(c, 'wallets/' + me, { ['inv.' + R.id]: Object.fromEntries(Object.entries(inv).sort()), name: nm(c, me) });
    return { c, msg: '' };
  };

  /** 🛒 매점에서 사기 → 교환권(orders) */
  ACT.buy = async (tx, who, a) => {
    const c = await loadLite(tx, [who.sid]); needStu(who, c);
    // 물가가 오늘 정해져 있으면 산 물건 문서만 잠금 (다른 물건을 사는 친구와 서로 기다리지 않게)
    if (c.lite && /^[\w-]{1,60}$/.test(String(a.item || ''))) { const it0 = await tx.get('shop/' + a.item); c.items = it0 ? [{ ...it0, id: a.item }] : []; } else c.items = await tx.col('shop');
    const me = who.sid, eco = rollDay(c), d = eco.day;
    const it = (c.items || []).find(x => x.id === a.item); if (!it || !it.on) E('지금 팔지 않는 물건이에요');
    if ((+it.stock || 0) < 1) E('다 팔렸어요');
    if (+it.daily && myToday(it, d, me) >= +it.daily) E(`오늘은 ${it.daily}개까지만 살 수 있어요`);
    const price = itemPrice(it, eco); if (a.expect && +a.expect !== price) E(`가격이 ${won(price)}으로 바뀌었어요. 다시 확인해 주세요`);
    if (price > free(c, me)) E(`화폐가 모자라요 (${won(price)} 필요, 쓸 수 있는 돈 ${won(free(c, me))})`);
    addCash(c, me, -price);
    const left = +it.stock - 1, f = { stock: left, ['sold.' + d]: soldToday(it, d) + 1, ['cnt.' + d + '.' + me]: myToday(it, d, me) + 1 }; if (!left) f.out = d;
    upd(c, 'shop/' + it.id, f);
    const oid = rid(); put(c, 'orders/' + oid, { id: oid, sid: me, name: nm(c, me), item: it.id, label: `${it.emoji || ''} ${it.name}`.trim(), price, at: c.now, day: d, st: 'paid' });
    ledger(c, { kind: 'shop', from: me, to: null, amt: price, memo: it.name, ref: oid });
    return { c, msg: `🎟 ${it.name} 교환권이 생겼어요 (${won(price)})` };
  };
  /** 교환권 사용(간식 나눠 줌) — 선생님 */
  ACT.give = async (tx, who, a) => {
    needT(who); const c = await loadLite(tx, []); c.o = await tx.get('orders/' + a.id); const o = c.o; if (!o || o.st !== 'paid') E('이미 처리된 교환권이에요');
    upd(c, 'orders/' + a.id, { st: 'given', givenAt: c.now }); return { c, msg: `${o.name} ${o.label} 지급 완료` };
  };
  /** 교환권 취소 → 환불 (지급 전, 본인 또는 선생님) */
  ACT.refund = async (tx, who, a) => {
    const o = await tx.get('orders/' + a.id); if (!o || o.st !== 'paid') E('취소할 수 없는 교환권이에요');
    const c = await loadLite(tx, [o.sid]); c.o = o; const it0 = o.item ? await tx.get('shop/' + o.item) : null; c.items = it0 ? [{ ...it0, id: o.item }] : [];
    if (!(who.role === 't' || (who.role === 's' && who.sid === o.sid))) E('내 교환권만 취소할 수 있어요');
    if (o.auc && who.role !== 't') E('경매로 낙찰받은 과자는 취소할 수 없어요');
    addCash(c, o.sid, +o.price); upd(c, 'orders/' + a.id, { st: 'refund', refundAt: c.now });
    const it = (c.items || []).find(x => x.id === o.item);
    if (it) upd(c, 'shop/' + it.id, { stock: (+it.stock || 0) + 1, ['sold.' + o.day]: Math.max(0, soldToday(it, o.day) - 1), ['cnt.' + o.day + '.' + o.sid]: Math.max(0, myToday(it, o.day, o.sid) - 1), ...(it.out === o.day ? { out: null } : {}) });
    ledger(c, { kind: 'refund', from: null, to: o.sid, amt: +o.price, memo: o.label + ' 취소', ref: a.id });
    return { c, msg: `↩ ${won(o.price)} 돌려받았어요` };
  };

  /* 🔨 경매 (auctions/{id}) — kind 'seat'(교실 자리) | 'bus'(소풍 버스) | 'snack'(과자) | 'fund'(공동 이벤트 모금: 아래 ACT.fund)
     과자는 개수만큼 칸(slot)을 만들어 자리와 똑같이 처리: items:{과자id:{name,emoji,qty,min,ord}}, keys:['과자id_0', …]
     칸이 다 차면 새 입찰은 가장 낮은 입찰을 밀어냄(같은 금액이면 늦게 낸 쪽). 한 사람은 과자 전체에서 1개만
     { title, kind, keys:[팔 자리], min, step, end, status:'open'|'closed'|'done', top:{자리:{sid,amt,at}|null}, hist:[], result:{자리:sid} } */
  const aucOpen = (A, now) => A.status === 'open' && now < +A.end;
  /** 입찰 간격: 같은 학생은 bidGap초에 한 번만 입찰·취소 (경매 문서 하나에 요청이 몰리지 않게) */
  function bidGapCheck(c, A, me) {
    const gap = Math.max(0, +EC(c.set).bidGap || 0) * 1000; if (!gap) return;
    const last = (A.hist || []).reduce((t, h) => h.sid === me && h.x !== 'out' ? Math.max(t, +h.at || 0) : t, 0);
    if (c.now - last < gap) E(`${Math.ceil((gap - (c.now - last)) / 1000)}초 뒤에 다시 입찰할 수 있어요`);
  }
  /** 과자 k에 입찰하면 들어갈 칸: 내 칸 → 빈 칸 → 가장 낮은 입찰(같으면 늦게 낸 것) */
  const snackItem = (A, key) => (A.items || {})[String(key).replace(/_\d+$/, '')];
  function snackSlot(A, item, sid) {
    const ks = (A.keys || []).filter(k => k.replace(/_\d+$/, '') === item), T = A.top || {};
    return ks.find(k => sid && T[k]?.sid === sid) || ks.find(k => !T[k]) || ks.slice().sort((a, b) => T[a].amt - T[b].amt || T[b].at - T[a].at)[0];
  }
  /** 입찰 횟수: 다 썼어도 '밀려난' 학생은 빈 칸에 다시 들어갈 수 있음 (하나도 못 사는 일이 없게) */
  function bidLeft(A, sid) { const m = +A.maxBid || 0; return m ? Math.max(0, m - (+A.cnt?.[sid] || 0)) : Infinity; }
  function canReenter(A, sid) { const h = (A.hist || []).filter(x => x.sid === sid).at(-1); return !myTop(A, sid) && h?.x === 'out'; }
  const myTop = (A, sid) => Object.entries(A.top || {}).find(e => e[1] && e[1].sid === sid);
  ACT.bid = async (tx, who, a) => {
    const c = await loadLite(tx, [who.sid], a.auc); needStu(who, c); const me = who.sid, A = c.auctions.find(x => x.id === a.auc);
    if (!A || A.kind === 'fund' || !aucOpen(A, c.now)) E('입찰이 끝났어요');
    if (A.kind === 'snack') a = { ...a, key: snackSlot(A, String(a.item || ''), me) };
    if (!(A.keys || []).includes(a.key)) E(A.kind === 'snack' ? '경매하지 않는 과자예요' : '경매하지 않는 자리예요');
    bidGapCheck(c, A, me);
    const ec = EC(c.set), step = +A.step || ec.step, min = (A.kind === 'snack' ? +snackItem(A, a.key)?.min : +A.min) || ec.seatMin, amt = r10k(+a.amt);
    const cur = A.top?.[a.key], mine = myTop(A, me), hist = (A.hist || []).slice(-300), f = {};
    const left = bidLeft(A, me); if (!left && !(!cur && canReenter(A, me))) E(`입찰은 ${+A.maxBid}번까지예요${cur && canReenter(A, me) ? '. 비어 있는 곳에는 들어갈 수 있어요' : ''}`);
    if (left && left !== Infinity) f['cnt.' + me] = (+A.cnt?.[me] || 0) + 1;
    await needW(tx, c, cur?.sid); // 밀려나는 친구 지갑
    if (cur && cur.sid === me) { if (amt < +cur.amt + step) E(`${won(+cur.amt + step)} 이상으로 올려야 해요`); }
    else if (amt < (cur ? +cur.amt + step : min)) E(`${won(cur ? +cur.amt + step : min)} 이상 입찰해야 해요`);
    let back = 0; // 내가 다른 자리에 걸어 둔 돈 (옮기면 돌려받음)
    if (mine && mine[0] !== a.key) { back = +mine[1].amt; f['top.' + mine[0]] = null; hist.push({ k: mine[0], sid: me, amt: back, at: c.now, x: 'move' }); }
    const pay = cur && cur.sid === me ? amt - cur.amt : amt;
    if (pay > free(c, me) + back) E(`화폐가 모자라요 (${won(pay)} 필요, 쓸 수 있는 돈 ${won(free(c, me) + back)})`);
    addCash(c, me, back - pay);
    if (cur && cur.sid !== me) { addCash(c, cur.sid, +cur.amt); hist.push({ k: a.key, sid: cur.sid, amt: +cur.amt, at: c.now, x: 'out' }); }
    f['top.' + a.key] = { sid: me, amt, at: c.now }; hist.push({ k: a.key, sid: me, amt, at: c.now, x: 'bid' }); f.hist = hist;
    const ext = (+A.ext >= 0 ? +A.ext : ec.ext) * 60000; if (ext && +A.end - c.now < ext) f.end = c.now + ext; // 마감 직전 입찰 → 연장
    upd(c, 'auctions/' + A.id, f); A.top = { ...A.top, [a.key]: f['top.' + a.key] }; if (mine && mine[0] !== a.key) A.top[mine[0]] = null;
    return { c, msg: `🔨 ${won(amt)} 입찰! ${f.end ? '(마감 직전이라 시간이 늘었어요)' : ''}` };
  };
  ACT.unbid = async (tx, who, a) => {
    const c = await loadLite(tx, [who.sid], a.auc); needStu(who, c); const me = who.sid, A = c.auctions.find(x => x.id === a.auc);
    if (!A || !aucOpen(A, c.now)) E('입찰이 끝났어요');
    const mine = myTop(A, me); if (!mine) E('취소할 입찰이 없어요'); bidGapCheck(c, A, me);
    const lock = (+A.lock >= 0 ? +A.lock : EC(c.set).lock) * 60000; if (+A.end - c.now < lock) E(`마감 ${lock / 60000}분 전부터는 취소할 수 없어요`);
    addCash(c, me, +mine[1].amt);
    upd(c, 'auctions/' + A.id, { ['top.' + mine[0]]: null, hist: [...(A.hist || []).slice(-300), { k: mine[0], sid: me, amt: +mine[1].amt, at: c.now, x: 'cancel' }] });
    return { c, msg: `↩ 입찰을 취소하고 ${won(mine[1].amt)}을 돌려받았어요` };
  };
  /** 마감 → 낙찰 확정 (선생님. 시간이 지났으면 학생 화면도 자동으로 부를 수 있음) */
  ACT.close = async (tx, who, a) => {
    const A0 = await tx.get('auctions/' + a.auc); if (!A0 || A0.status !== 'open') E('이미 마감된 경매예요'); // 여러 화면이 동시에 불러도 첫 번째 말고는 여기서 끝
    const c = await loadLite(tx, [], a.auc); const A = c.auctions.find(x => x.id === a.auc); if (!A || A.status !== 'open') E('이미 마감된 경매예요');
    if (who.role !== 't' && c.now < +A.end) E('아직 마감 시간이 아니에요');
    if (A.kind === 'fund') { await fundBack(tx, c, A); upd(c, 'auctions/' + A.id, { status: 'void', failed: true, closedAt: c.now }); return { c, msg: `'${A.title}' 목표를 채우지 못해서 모두 돌려줬어요` }; }
    const result = {}, wins = [];
    for (const [k, t] of Object.entries(A.top || {})) if (t && t.sid) { result[k] = t.sid; wins.push({ k, ...t }); }
    for (const w of wins) ledger(c, { kind: 'auction', from: w.sid, to: null, amt: +w.amt, memo: `${A.title} ${A.kind === 'snack' ? snackItem(A, w.k)?.name || '' : (A.kind === 'bus' ? '버스 ' : '자리 ') + w.k}`, ref: A.id });
    // 과자는 낙찰되면 바로 교환권 → 선생님 '나눠 줄 간식'에 뜸
    if (A.kind === 'snack') for (const w of wins) { const it = snackItem(A, w.k) || {}, oid = rid(); put(c, 'orders/' + oid, { id: oid, sid: w.sid, name: nm(c, w.sid), item: null, auc: A.id, label: `${it.emoji || ''} ${it.name || ''}`.trim(), price: +w.amt, at: c.now, day: dayKey(c.now), st: 'paid' }); }
    const sales = (A.sales || []).concat(wins.map(w => ({ k: w.k, amt: +w.amt, at: c.now })));
    upd(c, 'auctions/' + A.id, { status: 'closed', closedAt: c.now, result, sales });
    return { c, msg: `🔨 마감! 낙찰 ${wins.length}${A.kind === 'snack' ? '개' : '자리'}` };
  };
  /** 경매 취소(선생님) — 걸린 돈 모두 돌려줌 */
  ACT.aCancel = async (tx, who, a) => {
    // 전체 지갑을 잠그지 않고, 입찰한 학생 지갑만 읽음 (환전과 부딪혀 오류 나던 문제)
    needT(who); const c = await loadLite(tx, [], a.auc); const A = c.auctions.find(x => x.id === a.auc); if (!A || A.status !== 'open') E('진행 중인 경매가 아니에요');
    if (A.kind === 'fund') { await fundBack(tx, c, A); upd(c, 'auctions/' + A.id, { status: 'void', closedAt: c.now }); return { c, msg: '모금을 취소하고 모두 돌려줬어요' }; }
    for (const t of Object.values(A.top || {})) if (t && t.sid) await needW(tx, c, t.sid);
    for (const t of Object.values(A.top || {})) if (t && t.sid) addCash(c, t.sid, +t.amt);
    upd(c, 'auctions/' + A.id, { status: 'void', top: {}, closedAt: c.now }); return { c, msg: '경매를 취소하고 모두 돌려줬어요' };
  };

  /* 🎪 공동 이벤트 모금 (auctions/{id}, kind 'fund') { title, emoji, goal, min, end, status, by:{학생:금액}, cnt, last:{학생:시각} }
     보태면 바로 지갑에서 빠지고, 목표를 채우는 순간 열림(status 'closed', reached). 마감까지 못 채우면 모두 돌려줌(status 'void', failed)
     경매와 같은 컬렉션이라 보안 규칙·구독을 새로 만들지 않아도 됨 */
  const fundSum = A => Object.values(A.by || {}).reduce((a, b) => a + (+b || 0), 0);
  async function fundBack(tx, c, A) { const L = Object.entries(A.by || {}).filter(e => +e[1] > 0); for (const [sid] of L) await needW(tx, c, sid); for (const [sid, n] of L) { addCash(c, sid, +n); ledger(c, { kind: 'fundback', from: null, to: sid, amt: +n, memo: A.title + ' 모금 돌려받음', ref: A.id }); } }
  function fundDone(c, A, by, f) {
    Object.assign(f, { status: 'closed', reached: true, closedAt: c.now });
    for (const [sid, n] of Object.entries(by)) if (+n > 0) ledger(c, { kind: 'fund', from: sid, to: null, amt: +n, memo: A.title, ref: A.id });
  }
  ACT.fund = async (tx, who, a) => {
    const c = await loadLite(tx, [who.sid], a.auc); needStu(who, c); const me = who.sid, A = c.auctions.find(x => x.id === a.auc);
    if (!A || A.kind !== 'fund' || !aucOpen(A, c.now)) E('모금이 끝났어요');
    const gap = Math.max(0, +EC(c.set).bidGap || 0) * 1000, wait = gap - (c.now - (+A.last?.[me] || 0)); if (gap && wait > 0) E(`${Math.ceil(wait / 1000)}초 뒤에 다시 보탤 수 있어요`);
    if (!bidLeft(A, me)) E(`한 이벤트에 ${+A.maxBid}번까지 보탤 수 있어요`);
    const left = +A.goal - fundSum(A), min = Math.min(+A.min || 100000, left), want = r10k(+a.amt); if (!(want >= min)) E(`${won(min)} 이상 보탤 수 있어요`);
    const amt = Math.min(want, left); if (amt > free(c, me)) E(`화폐가 모자라요 (쓸 수 있는 돈 ${won(free(c, me))})`);
    addCash(c, me, -amt); const mine = (+A.by?.[me] || 0) + amt, by = { ...A.by, [me]: mine }, done = amt >= left;
    const f = { ['by.' + me]: mine, ['cnt.' + me]: (+A.cnt?.[me] || 0) + 1, ['last.' + me]: c.now };
    if (done) fundDone(c, A, by, f);
    upd(c, 'auctions/' + A.id, f); A.by = by; if (done) A.status = 'closed';
    return { c, msg: done ? `🎉 목표 달성! '${A.title}' 열려요` : `🎪 ${won(amt)} 보탰어요${amt < want ? ' (남은 만큼만)' : ''}` };
  };
  /** 목표 금액 바꾸기 (선생님). 이미 모인 돈 이하로 낮추면 바로 달성 */
  ACT.fundGoal = async (tx, who, a) => {
    needT(who); const c = await loadLite(tx, [], a.auc), A = c.auctions.find(x => x.id === a.auc); if (!A || A.kind !== 'fund' || A.status !== 'open') E('진행 중인 모금이 아니에요');
    const goal = r10k(+a.goal), sum = fundSum(A), f = {}; if (!(goal > 0)) E('목표 금액을 적어요');
    f.goal = Math.max(goal, sum); if (sum >= goal) fundDone(c, A, A.by || {}, f);
    upd(c, 'auctions/' + A.id, f); return { c, msg: f.reached ? `🎉 목표 달성! '${A.title}' 열려요` : `목표를 ${won(goal)}으로 바꿨어요` };
  };

  /** 🏦 은행: 구매자 → 판매자 화폐 이동 (은행 직책 학생·선생님) */
  ACT.transfer = async (tx, who, a) => {
    const from = String(a.from || ''), to = String(a.to || ''), amt = r10k(+a.amt);
    const c = await loadLite(tx, [from, to].filter(x => /^[\w-]{1,60}$/.test(x))); if (!isBanker(c, who)) E('은행 직책만 할 수 있어요');
    if (!isStu(c, from) || !isStu(c, to) || from === to) E('구매자와 판매자를 다르게 골라요');
    if (who.role === 's' && (from === who.sid || to === who.sid)) E('내 거래는 다른 은행원이나 선생님이 입력해요');
    if (!(amt > 0)) E('금액을 10만원 단위로 적어요');
    if (amt > free(c, from)) E(`${nm(c, from)}의 화폐가 모자라요 (쓸 수 있는 돈 ${won(free(c, from))})`);
    addCash(c, from, -amt); addCash(c, to, amt);
    ledger(c, { kind: 'bank', from, to, amt, memo: String(a.memo || '').slice(0, 40), by: who.role === 't' ? 'T' : who.sid });
    return { c, msg: `🏦 ${nm(c, from)} → ${nm(c, to)} ${won(amt)} 보냈어요` };
  };
  /** 은행 거래 되돌리기 (선생님) */
  ACT.reverse = async (tx, who, a) => {
    needT(who); const c = await loadCtx(tx, { L: 'ledger/' + a.id }); const L = c.L;
    if (!L || L.kind !== 'bank' || L.rev) E('되돌릴 수 없는 기록이에요');
    addCash(c, L.to, -L.amt); addCash(c, L.from, +L.amt); upd(c, 'ledger/' + a.id, { rev: c.now });
    ledger(c, { kind: 'bankrev', from: L.to, to: L.from, amt: +L.amt, memo: '되돌림: ' + (L.memo || ''), ref: a.id, by: 'T' });
    return { c, msg: '거래를 되돌렸어요' };
  };

  /** 실행: 결과 ops를 돌려줌 (저장은 부른 쪽에서) */
  async function run(tx, who, name, args = {}) {
    const f = ACT[name]; if (!f) E('알 수 없는 요청');
    const r = await f(tx, who || {}, args);
    // ⏸ 선생님이 경제 활동을 멈추면 학생 요청은 아무것도 쓰지 않고 거절 (선생님 작업·물가 고정은 그대로)
    if (r.c.set?.econ?.pause && (who || {}).role !== 't' && name !== 'tick') E('선생님이 경제 활동을 잠시 멈췄어요. 조금 뒤에 다시 해요');
    if (name !== 'tick' && r.c.econ?.day !== dayKey(r.c.now) && r.c.ops.length) { // 오늘 첫 거래면 물가도 같이 고정
      if (!r.c.items) r.c.items = await tx.col('shop');
      rollDay(r.c);
    }
    return { ops: r.c.ops, msg: r.msg };
  }

  /** 점 경로 {'a.b': v} → {a:{b:v}} (새 문서 만들 때) */
  function expand(f) { const o = {}; for (const [k, v] of Object.entries(f)) { const p = k.split('.'); let t = o; for (let i = 0; i < p.length - 1; i++) t = t[p[i]] = (t[p[i]] && typeof t[p[i]] === 'object') ? t[p[i]] : {}; t[p.at(-1)] = v; } return o; }

  root.FCEcon = { DEF_ST, DEF_EC, DEF_ITEMS, ST, EC, capRate, stockTax, r10k, dayKey, won, units, pending, pts, cash, free, escrow, lockedInv, netPt, asset, measure, econNow, itemPrice, soldToday, myToday, curRound, myTop, aucOpen, snackItem, snackSlot, bidLeft, canReenter, fundSum, run, expand, ACT, EconError };
})(typeof globalThis !== 'undefined' ? globalThis : this);
