// 리틀 아나모 · 내 그림 저장소
// - 그림(레이어 통째로)은 IndexedDB 'little-anamo'에, 엔딩 수·기회 수는 localStorage에 둔다
// - 엔딩(숨은 그림 모두 찾기)을 3번 볼 때마다 기회 1개. 갤러리에서 작품을 지워도 세어 둔 수는 줄지 않는다
// - 그림 한 장: {id, word, mix, layers:[{name,hidden,data}], active, flat, thumb, created, updated}
//   mix=true 이면 같은 낱말의 사전 그림과 무작위로 섞여 나온다
(function () {
  const DOC = 512, PER = 3;
  const ls = {
    get: k => { try { return localStorage.getItem(k) } catch (e) { return null } },
    set: (k, v) => { try { localStorage.setItem(k, v) } catch (e) {} }
  };
  const num = k => Math.max(0, parseInt(ls.get(k) || '0', 10) || 0);

  let dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise((ok, no) => {
      let r;
      try { r = indexedDB.open('little-anamo', 1) } catch (e) { no(e); return }
      r.onupgradeneeded = () => r.result.createObjectStore('pics', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result);
      r.onerror = () => no(r.error);
    });
    return dbP;
  }
  function tx(mode, fn) {
    return db().then(d => new Promise((ok, no) => {
      const t = d.transaction('pics', mode), s = t.objectStore('pics'), q = fn(s);
      t.oncomplete = () => ok(q && q.result);
      t.onerror = () => no(t.error);
    }));
  }

  function loadImg(src) {
    return new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = src });
  }
  // 투명한 바탕의 그림 → 그린 부분만 남긴 캔버스(게임이 조각으로 바꿀 때 쓴다)
  function trim(src) {
    const W = src.width, H = src.height, a = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (a[(y * W + x) * 4 + 3] > 20) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) return null;
    const m = 4; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(W - 1, x1 + m); y1 = Math.min(H - 1, y1 + m);
    return cropTo(src, [x0, y0, x1 - x0 + 1, y1 - y0 + 1]);
  }
  function cropTo(src, b) {
    const c = document.createElement('canvas'); c.width = b[2]; c.height = b[3]; c.box = b;
    c.getContext('2d', { willReadFrequently: true }).drawImage(src, b[0], b[1], b[2], b[3], 0, 0, b[2], b[3]);
    return c;
  }
  async function full(dataURL) {
    const im = await loadImg(dataURL), c = document.createElement('canvas');
    c.width = im.naturalWidth || DOC; c.height = im.naturalHeight || DOC;
    c.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0);
    return c;
  }
  async function cvFrom(dataURL) { return trim(await full(dataURL)) }
  // 합친 그림(cv)과 선 레이어 그림(lineCv)을 같은 자리로 잘라 둔다: 선 조각과 색 조각의 크기·위치가 같도록
  async function prepare(p) {
    p.cv = await cvFrom(p.flat);
    p.lineCv = p.cv && p.lineFlat ? cropTo(await full(p.lineFlat), p.cv.box) : null;
    return p;
  }

  const MP = {
    DOC, PER,
    list: [],
    ready: null,
    test: /[?&]test=draw\b/.test(location.search),
    endings: () => num('la.end'),
    tix: () => num('la.tix'),
    // 다음 기회까지 남은 엔딩 수(1~3)
    left: () => PER - (num('la.end') % PER),
    addEnding() {
      const e = num('la.end') + 1; ls.set('la.end', String(e));
      const gained = e % PER === 0;
      if (gained) ls.set('la.tix', String(num('la.tix') + 1));
      return { gained, tix: num('la.tix'), left: PER - (e % PER), endings: e };
    },
    spend() { const t = num('la.tix'); if (t < 1) return false; ls.set('la.tix', String(t - 1)); return true },
    byWord: w => MP.list.filter(p => p.word === w),
    get: id => MP.list.find(p => p.id === id),
    trim, cvFrom,
    async put(p) {
      p.updated = Date.now();
      await prepare(p);
      const { cv, lineCv, ...rec } = p;
      await tx('readwrite', s => s.put(rec));
      const i = MP.list.findIndex(q => q.id === p.id);
      if (i >= 0) MP.list[i] = p; else MP.list.unshift(p);
      return p;
    },
    async rename(id, word, mix) {
      const p = MP.get(id); if (!p) return;
      p.word = word; if (mix !== undefined) p.mix = mix;
      p.updated = Date.now();
      const { cv, lineCv, ...rec } = p;
      await tx('readwrite', s => s.put(rec));
    },
    async del(id) {
      await tx('readwrite', s => s.delete(id));
      MP.list = MP.list.filter(p => p.id !== id);
    },
    newId: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  };

  MP.ready = (async () => {
    // 시험 주소(?test=draw): 기회를 3개 채워 둔다
    if (MP.test && num('la.tix') < 3) ls.set('la.tix', '3');
    try {
      const all = await tx('readonly', s => s.getAll()) || [];
      all.sort((a, b) => (b.updated || 0) - (a.updated || 0));
      for (const p of all) { try { await prepare(p) } catch (e) { p.cv = null } }
      MP.list = all.filter(p => p.cv);
    } catch (e) { MP.list = []; MP.noDb = true }
    return MP.list;
  })();

  window.MyPics = MP;
})();
