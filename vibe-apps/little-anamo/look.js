// 고밀도 2등신 치비 + 트리오브세이비어풍 동화 색감(차분한 색·부드러운 명암·갈색 선) 캐릭터 렌더러
// 시트: /chars/<부품>_<m|f><s|n|l>.png  (R = 부위×16+8, G = 셀명암(0..4)×60, B = (nx_q<<4)|ny_q, A), meta_<태그>.json
const BASE = "chars/";
export const REG = { skin: 1, hair: 2, shirt: 3, pants: 4, boots: 5, belt: 6, gold: 7, metal: 8, gear: 9, deco: 10, wood: 11, gem: 12, leather: 13, white: 14 };

// 종족: [이름, 부품, 기본 체형(0 작게 1 보통 2 크게), 기본 피부색]
export const RACES = [
  ["인간", [], 1, "#f6d7c0"],
  ["엘프", ["ears_elf"], 1, "#fbe8d8"],
  ["드워프", ["beard"], 0, "#ecc0a0"],
  ["수인", ["ears_cat", "tail_cat"], 1, "#f8dcc6"],
  ["노움", ["ears_gnome"], 0, "#f3cdb2"],
  ["오크", ["tusks"], 2, "#a3bd88"],
  ["트롤", ["ears_troll", "tusks"], 2, "#93b8c8"],
  ["타우렌", ["horns"], 2, "#a98068"],
];
export const JOBS = [
  ["모험가", []],
  // 리틀 아나모: 소인은 맨손(무기·들고 있는 물건 없음)
  ["전사", ["helmet", "pads"]],
  ["마법사", ["hat_wizard", "robe"]],
  ["궁수", ["hood"]],
  ["성직자", ["mitre", "robe_white"]],
  ["도적", ["bandana", "cape"]],
  ["대장장이", ["apron"]],
];
export const HAIRS = [
  ["단정", []],
  ["스파이크", ["hair_spiky"]],
  ["트윈테일", ["hair_twintail"]],
  ["별빛장발", ["hair_long"]],
  ["포니테일", ["hair_ponytail"]],
  ["바보털단발", ["hair_bob"]],
];
// 테두리 빛: 은은한 자연광(트오세풍). 순서는 꾸밈 코드 호환을 위해 5개 유지
export const RIMS = [
  ["모닥불빛", [255, 200, 140], "#ffc88c"],
  ["달빛", [196, 212, 250], "#c4d4fa"],
  ["노을빛", [250, 176, 160], "#fab0a0"],
  ["숲빛", [200, 228, 180], "#c8e4b4"],
  ["없음", null, "#8a7a70"],
];
export const SIZES = ["작게", "보통", "크게"];
export const EXPR = ["기본", "웃음", "감은눈", "놀람", "졸림", "슬픔"];
export const EYES = ["반짝눈", "큰눈", "고양이눈", "동글눈"];
export const DECO = [
  ["scarf", "목도리"],
  ["glasses", "안경"],
  ["bag", "모험가방"],
  ["flower", "별꽃핀"],
  ["mug", "거품머그"],
];
export const COLORS = [
  ["skin", "피부"], ["hair", "머리"], ["shirt", "윗옷"], ["pants", "바지"],
  ["boots", "신발"], ["gear", "장비"], ["deco", "장식"], ["eyeC", "눈"],
];

// 트오세풍 동화 팔레트: 채도를 낮춘 따뜻한 색(아이보리·버건디·세이지·네이비·머스터드)
export const SWATCH = {
  skin: ["#fbe8d8", "#f6d7c0", "#ecc0a0", "#c99070", "#a3bd88", "#93b8c8", "#a98068", "#d9cbe4"],
  hair: ["#f0dca8", "#e0b86a", "#b9773f", "#8a5a3c", "#4e3a34", "#2f2c3a", "#c47c6c", "#e4b7bd", "#bdb4cc", "#f3eee4"],
  eyeC: ["#5a7fa8", "#7a5a8c", "#4e7a62", "#a0674a", "#3e4a6a", "#b35f6a", "#6b4a3a", "#8aa0b8"],
  any: ["#8c3b3b", "#3e5070", "#6f8a5e", "#c9a35e", "#ece2cc", "#a96f8e", "#5a4636", "#d4a5a0", "#4a6b6f", "#b8743e", "#33303c", "#f4ecdc"],
};

export const FACE_W = 8, FACE_H = 4;
export const FACE_INK = [null, "먹", "눈색", "흰색", "볼", "입", "그림자"];

export const DEFAULT = {
  body: 0, size: 1, race: 0, job: 0, hair: 1, rim: 0, expr: 1, eye: 0, faceMode: 0, decoMask: 1, face: null,
  col: {
    skin: "#f6d7c0", hair: "#b9773f", shirt: "#ece2cc", pants: "#5a4636",
    boots: "#6b4a36", gear: "#3e5070", deco: "#8c3b3b", eyeC: "#5a7fa8",
  },
};

export const clone = (L) => ({ ...L, col: { ...L.col }, face: L.face ? L.face.slice() : null });
const h3 = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) >> 4).toString(16)).join("");
const x3 = (s) => "#" + [...s].map((c) => c + c).join("");

// 코드 v3: "3" + 몸·체형·종족·직업·표정·눈·얼굴방식·헤어·림라이트(9자) + 장식(2자 hex) + 색 8×3(24자) + [얼굴 32자] = 36자(최대 68자 <= 80자 규칙 통과)
export function encode(L) {
  let s = "3" + [L.body, L.size, L.race, L.job, L.expr, L.eye, L.faceMode, L.hair ?? 1, L.rim ?? 0].map((v) => (v | 0).toString(36)).join("")
    + (L.decoMask & 31).toString(16).padStart(2, "0");
  s += COLORS.map(([k]) => h3(L.col[k] || DEFAULT.col[k])).join("");
  if (L.faceMode && L.face) s += L.face.map((v) => v | 0).join("");
  return s;
}

export function decode(s) {
  const L = clone(DEFAULT);
  if (typeof s !== "string" || !s) return L;
  if (s[0] === "3" && s.length >= 36) {
    const n = (i) => parseInt(s[i], 36);
    [L.body, L.size, L.race, L.job, L.expr, L.eye, L.faceMode, L.hair, L.rim] = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n);
    L.decoMask = parseInt(s.slice(10, 12), 16);
    COLORS.forEach(([k], i) => { const c = s.slice(12 + i * 3, 15 + i * 3); if (/^[0-9a-f]{3}$/.test(c)) L.col[k] = x3(c); });
    if (L.faceMode && s.length >= 36 + 32) L.face = [...s.slice(36, 68)].map((c) => Math.min(6, parseInt(c, 10) | 0));
  } else if (s[0] === "2" && s.length >= 34) {
    const n = (i) => parseInt(s[i], 36);
    [L.body, L.size, L.race, L.job, L.expr, L.eye, L.faceMode] = [1, 2, 3, 4, 5, 6, 7].map(n);
    L.decoMask = parseInt(s.slice(8, 10), 16);
    COLORS.forEach(([k], i) => { const c = s.slice(10 + i * 3, 13 + i * 3); if (/^[0-9a-f]{3}$/.test(c)) L.col[k] = x3(c); });
    if (L.faceMode && s.length >= 34 + 32) L.face = [...s.slice(34, 66)].map((c) => Math.min(6, parseInt(c, 10) | 0));
    L.hair = [1, 1, 3, 4, 5, 1, 0][L.job] ?? (L.body ? 2 : 1);
    L.rim = L.job === 2 || L.job === 5 ? 1 : L.job === 4 ? 2 : 0;
  } else if (s.length === 14) {
    const v = [...s].map((c) => parseInt(c, 36));
    L.body = v[0]; L.race = v[1]; L.job = v[2]; L.eye = v[10]; L.expr = v[12]; L.decoMask = v[13];
  }
  const lim = { body: 2, size: 3, race: RACES.length, job: JOBS.length, expr: EXPR.length, eye: EYES.length, faceMode: 2, hair: HAIRS.length, rim: RIMS.length, decoMask: 32 };
  for (const k in lim) if (!(L[k] >= 0 && L[k] < lim[k])) L[k] = DEFAULT[k];
  if (L.faceMode && (!L.face || L.face.length !== 32)) L.faceMode = 0;
  return L;
}

export const tagOf = (L) => ["m", "f"][L.body] + "snl"[L.size];
export function layersOf(L) {
  const out = [...(HAIRS[L.hair ?? 1]?.[1] || []), ...RACES[L.race][1], ...JOBS[L.job][1]];
  DECO.forEach(([n], i) => { if (L.decoMask & (1 << i)) out.push(n); });
  return out;
}

export function random() {
  const r = (n) => Math.floor(Math.random() * n), pick = (a) => a[r(a.length)];
  const race = r(RACES.length), L = clone(DEFAULT);
  L.body = r(2); L.race = race; L.size = RACES[race][2]; L.job = r(JOBS.length);
  L.hair = r(HAIRS.length); L.rim = r(4);
  L.expr = pick([0, 1, 1, 3]); L.eye = r(EYES.length);
  L.decoMask = [0, 1, 2, 4, 8, 1 | 2, 1 | 8, 2 | 4][r(8)];
  const hue = Math.random(), hsl = (h, s, l) => rgb2hex(hsl2rgb([(h + 1) % 1, s, l]));
  L.col = {
    skin: race >= 5 || race === 0 ? RACES[race][3] : pick(SWATCH.skin.slice(0, 4)),
    hair: pick(SWATCH.hair),
    shirt: Math.random() < 0.4 ? pick(["#ece2cc", "#f4ecdc", "#d8cbb0"]) : hsl(hue, 0.22 + Math.random() * 0.22, 0.52 + Math.random() * 0.2),
    pants: hsl(hue + 0.52, 0.2, 0.26 + Math.random() * 0.14),
    boots: hsl(0.07, 0.3, 0.26 + Math.random() * 0.12),
    gear: hsl(hue + 0.30 + Math.random() * 0.25, 0.32, 0.38 + Math.random() * 0.14),
    deco: pick(["#8c3b3b", "#c9a35e", "#6f8a5e", "#a96f8e", "#3e5070"]),
    eyeC: pick(SWATCH.eyeC),
  };
  return L;
}

// ---------- 가이낙스 / 트리거 유채색 하드 셀셰이더 ----------
export function hex2rgb(h) { return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); }
export function rgb2hex(rgb) { return "#" + rgb.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join(""); }
export function rgb2hsl([r, g, b]) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
  return [h, s, l];
}
export function hsl2rgb([h, s, l]) {
  if (!s) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)];
}

const rampCache = new Map();
const mixc = (c, t, k) => c.map((v, i) => Math.round(v * (1 - k) + t[i] * k));
// 트오세풍 5단 명암: 그림자는 따뜻한 모브·갈색 쪽으로 살짝만 돌리고 채도를 낮춰 수채화처럼 부드럽게
function ramp(hex, isSkin = false) {
  const cKey = hex + (isSkin ? ":s" : "");
  let r = rampCache.get(cKey); if (r) return r;
  const [h, s, l] = rgb2hsl(hex2rgb(hex));
  const toward = (hh, t, d) => { const dh = ((t - hh + 1.5) % 1) - 0.5; return (hh + dh * d + 1) % 1; };
  if (isSkin) {
    r = [
      [toward(h, 0.99, 0.30), Math.min(1, s * 0.9 + 0.08), Math.max(0.2, l - 0.24)],
      [toward(h, 0.0, 0.16), Math.min(1, s * 0.95 + 0.04), Math.max(0.3, l - 0.1)],
      [h, s, l],
      [toward(h, 0.1, 0.1), s * 0.9, Math.min(0.94, l + 0.05)],
      [toward(h, 0.11, 0.15), s * 0.8, Math.min(0.97, l + 0.1)],
    ].map((v) => hsl2rgb(v).map((x) => Math.round(x * 255)));
  } else {
    const sb = s * 0.88;
    r = [
      [toward(h, 0.86, 0.22), Math.min(1, sb * 0.9 + 0.04), Math.max(0.1, l * 0.52)],
      [toward(h, 0.86, 0.1), sb, Math.max(0.16, l * 0.76)],
      [h, sb, l],
      [toward(h, 0.11, 0.1), sb * 0.86, Math.min(0.92, l + (1 - l) * 0.24)],
      [toward(h, 0.12, 0.16), sb * 0.7, Math.min(0.96, l + (1 - l) * 0.45)],
    ].map((v) => hsl2rgb(v).map((x) => Math.round(x * 255)));
    r[0] = mixc(r[0], [58, 40, 46], 0.3);   // 가장 깊은 그림자는 따뜻한 밤색과 섞음
  }
  rampCache.set(cKey, r);
  return r;
}

function palette(L) {
  const P = [], c = L.col;
  P[REG.skin] = ramp(c.skin, true);
  P[REG.hair] = ramp(c.hair);
  P[REG.shirt] = ramp(c.shirt);
  P[REG.pants] = ramp(c.pants);
  P[REG.boots] = ramp(c.boots);
  P[REG.belt] = ramp("#6b4a36");
  P[REG.gold] = ramp("#d6ae62");
  P[REG.metal] = ramp("#c6c9d2");
  P[REG.gear] = ramp(c.gear);
  P[REG.deco] = ramp(c.deco);
  P[REG.wood] = ramp("#9a7050");
  P[REG.gem] = ramp("#8cc4c4");
  P[REG.leather] = ramp("#7a5540");
  P[REG.white] = ramp("#f4ecdc");
  return P;
}

// ---------- 부품 불러오기 ----------
const meta = {}, metaP = {}, sheets = {}, loading = {};
export function loadMeta(t) { if (!metaP[t]) metaP[t] = fetch(`${BASE}meta_${t}.json`).then((r) => r.json()).then((m) => (meta[t] = m)); return metaP[t]; }
function loadLayer(name, t) {
  const key = name + "_" + t; if (sheets[key] || loading[key]) return sheets[key];
  loading[key] = new Promise((ok) => {
    const im = new Image();
    im.onload = () => {
      const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
      const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(im, 0, 0);
      sheets[key] = { w: im.width, d: x.getImageData(0, 0, im.width, im.height).data }; ok();
    };
    im.onerror = () => { sheets[key] = { empty: true }; ok(); };
    im.src = `${BASE}${name}_${t}.png`;
  });
  return null;
}
export async function preload(L) {
  const t = tagOf(L); await loadMeta(t);
  const avail = new Set(meta[t]?.layers || []);
  const ns = ["body", ...layersOf(L)].filter((n) => !avail.size || avail.has(n));
  ns.forEach((n) => loadLayer(n, t));
  await Promise.all(ns.map((n) => loading[n + "_" + t]));
}

// ---------- 한 프레임 합성 (셀명암 + 듀얼 림라이트 + 별 하이라이트 + 아니메 눈 + 색감 외곽선) ----------
const cache = new Map();
export function animFrames(L, anim) {
  const m = meta[tagOf(L)];
  if (!m) return [];
  const list = m.frames.map((f, i) => (f.anim === anim ? i : -1)).filter((i) => i >= 0);
  return list.length ? list : anim === "atk" ? m.frames.map((f, i) => (f.anim === "walk" ? i : -1)).filter((i) => i >= 0) : [];
}

export function frame(L, fi, d, opts = {}) {
  const t = tagOf(L), m = meta[t]; if (!m) { loadMeta(t); return null; }
  const expr = opts.blink && !L.faceMode ? 2 : L.expr;
  const key = encode(L) + ":" + fi + ":" + d + ":" + expr + (opts.mat ? ":m" + opts.mat : "");
  let c = cache.get(key); if (c) return c;

  const avail = new Set(m.layers || []);
  const names = ["body", ...layersOf(L)].filter((n) => !avail.size || avail.has(n));
  const ls = names.map((n) => sheets[n + "_" + t] || loadLayer(n, t));
  if (!ls[0] || ls[0].empty) return null;
  const complete = ls.every(Boolean);

  const TW = m.tw, TH = m.th, N = TW * TH;
  const P = opts.mat ? matPalette(opts.mat) : palette(L);
  const px = new Uint8ClampedArray(N * 4);
  const nrmBuf = new Uint8Array(N);
  const regBuf = new Uint8Array(N);
  const shBuf = new Uint8Array(N);
  const hasNormal = m.tw >= 80; // 고밀도 법선 시트 여부

  for (const s of ls) {
    if (!s || s.empty) continue;
    for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
      const q = ((d * TH + j) * s.w + fi * TW + i) * 4;
      if (!s.d[q + 3]) continue;
      const idx = j * TW + i;
      regBuf[idx] = (s.d[q] - 8) >> 4;
      shBuf[idx] = hasNormal ? Math.min(4, Math.round(s.d[q + 1] / 60)) : Math.min(3, (s.d[q + 1] / 80) | 0);
      nrmBuf[idx] = s.d[q + 2];
      px[idx * 4 + 3] = 255;
    }
  }
  const an = m.anchors.find((a) => a.f === fi && a.d === d);
  if (hasNormal) cleanShade(regBuf, shBuf, px, TW, TH, an);
  for (let idx = 0; idx < N; idx++) {
    if (!px[idx * 4 + 3]) continue;
    const col = (P[regBuf[idx]] || P[REG.shirt])[shBuf[idx]], o = idx * 4;
    px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2];
  }

  // 은은한 테두리 빛 & 보석 반짝임 (동상이 아닐 때)
  if (!opts.mat && hasNormal) {
    const rimRgb = RIMS[L.rim ?? 0]?.[1];
    for (let j = 1; j < TH - 1; j++) for (let i = 1; i < TW - 1; i++) {
      const idx = j * TW + i, o = idx * 4;
      if (!px[o + 3]) continue;
      const rv = regBuf[idx], sv = shBuf[idx];
      const isBorder = !(px[o - 1] && px[o + 7] && px[o - TW * 4 + 3] && px[o + TW * 4 + 3]);
      if (isBorder && rv !== REG.skin) {
        const b = nrmBuf[idx], nx = (b >> 4) / 7.5 - 1, ny = (b & 15) / 7.5 - 1;
        if (rimRgb && nx > 0.45) {
          px[o] = px[o] * 0.62 + rimRgb[0] * 0.38;
          px[o + 1] = px[o + 1] * 0.62 + rimRgb[1] * 0.38;
          px[o + 2] = px[o + 2] * 0.62 + rimRgb[2] * 0.38;
        }
      } else if (rv === REG.gem && sv >= 3) {
        px[o] = 255; px[o + 1] = 255; px[o + 2] = 255;
      }
    }
  }

  if (an && Math.abs(an.ang) < 98 && !opts.mat) {
    if (L.faceMode && L.face) drawGridFace(px, TW, TH, an, L, hasNormal ? 2 : 1);
    else if (hasNormal) drawAnimeFace(px, TW, TH, an, L, expr);
    else drawLegacyFace(px, TW, TH, an, L, expr);
  }

  // 트오세풍 외곽선: 따뜻한 밤색 + 인접 부위의 어두운 색을 섞어 부드럽게
  const out = new Uint8ClampedArray(px);
  for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) {
    const o = (j * TW + i) * 4; if (px[o + 3]) continue;
    let sr = 0, sg = 0, sb = 0, cnt = 0;
    if (i > 0 && px[o - 1]) { sr += px[o - 4]; sg += px[o - 3]; sb += px[o - 2]; cnt++; }
    if (i < TW - 1 && px[o + 7]) { sr += px[o + 4]; sg += px[o + 5]; sb += px[o + 6]; cnt++; }
    if (j > 0 && px[o - TW * 4 + 3]) { const q = o - TW * 4; sr += px[q]; sg += px[q + 1]; sb += px[q + 2]; cnt++; }
    if (j < TH - 1 && px[o + TW * 4 + 3]) { const q = o + TW * 4; sr += px[q]; sg += px[q + 1]; sb += px[q + 2]; cnt++; }
    if (cnt) {
      out[o] = Math.round(46 * 0.62 + (sr / cnt) * 0.38 * 0.55);
      out[o + 1] = Math.round(30 * 0.62 + (sg / cnt) * 0.38 * 0.55);
      out[o + 2] = Math.round(34 * 0.62 + (sb / cnt) * 0.38 * 0.55);
      out[o + 3] = 255;
    }
  }

  c = document.createElement("canvas"); c.width = TW; c.height = TH;
  c.getContext("2d").putImageData(new ImageData(out, TW, TH), 0, 0);
  c.anchor = an; c.foot = m.foot; c.wUnit = m.scale || 1;
  let top = 0;
  while (top < TH && !out.subarray(top * TW * 4, (top + 1) * TW * 4).some((v, k) => k % 4 === 3 && v)) top++;
  c.topRow = top;
  if (complete) { if (cache.size > 4000) cache.clear(); cache.set(key, c); }
  return c;
}

function putMix(px, TW, TH, x, y, rgb, mix = 1) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= TW || y >= TH) return;
  const o = (y * TW + x) * 4; if (!px[o + 3]) return;
  if (mix >= 0.99) { px[o] = rgb[0]; px[o + 1] = rgb[1]; px[o + 2] = rgb[2]; }
  else {
    px[o] = Math.round(px[o] * (1 - mix) + rgb[0] * mix);
    px[o + 1] = Math.round(px[o + 1] * (1 - mix) + rgb[1] * mix);
    px[o + 2] = Math.round(px[o + 2] * (1 - mix) + rgb[2] * mix);
  }
}

const c255 = (hex) => hex2rgb(hex).map((v) => Math.round(v * 255));
export function faceInks(L) {
  const P = palette(L), sk = P[REG.skin][2];
  return [sk, [58, 36, 40], c255(L.col.eyeC), [255, 252, 248], [238, 140, 140], [176, 88, 88], P[REG.skin][0]];
}

// ---------- 명암 정리: 점 노이즈 제거 + 얼굴은 밝고 깨끗한 2단 셀 ----------
function cleanShade(reg, sh, px, TW, TH, an) {
  const src = sh.slice(), cnt = new Uint8Array(5);
  for (let j = 1; j < TH - 1; j++) for (let i = 1; i < TW - 1; i++) {
    const idx = j * TW + i; if (!px[idx * 4 + 3]) continue;
    const r = reg[idx]; cnt.fill(0); let same = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!dj && !di) continue; const k = idx + dj * TW + di;
      if (px[k * 4 + 3] && reg[k] === r) { cnt[src[k]]++; same++; }
    }
    if (same < 4 || cnt[src[idx]] >= 2) continue;   // 이웃과 2칸 이상 같으면 그대로
    let best = src[idx], bc = 0; for (let v = 0; v < 5; v++) if (cnt[v] > bc) { bc = cnt[v]; best = v; }
    sh[idx] = best;
  }
  if (!an || Math.abs(an.ang) >= 98) return;
  // 얼굴: 머리카락 그림자(0) 띠는 살리고 나머지는 밝은 기본색으로 통일
  const a = an.ang * Math.PI / 180, cx = an.fx + 2.2 * Math.sin(a), cy = an.fy + 1;
  for (let j = Math.floor(cy - 8); j <= cy + 7; j++) for (let i = Math.floor(cx - 11); i <= cx + 11; i++) {
    if (i < 0 || j < 0 || i >= TW || j >= TH) continue;
    const idx = j * TW + i; if (!px[idx * 4 + 3] || reg[idx] !== REG.skin) continue;
    if (((i - cx) / 11) ** 2 + ((j - cy) / 7.5) ** 2 > 1) continue;
    const up = j > 0 ? idx - TW : idx;
    sh[idx] = reg[up] === REG.hair || (sh[idx] === 0 && reg[up - TW] === REG.hair) ? 1 : 3;
  }
}

// ---------- 고밀도(96×112) 아니메 눈: 도트 틀(오른쪽 눈 기준, 3열 = 바깥쪽) ----------
// L 속눈썹 · D 진한 홍채 · I 홍채 · G 밝은 홍채 · W 하이라이트 · w 흰자
const EYE_T = [
  ["LLLL", "WDD.", "DDI.", "IIW.", "GGG."],          // 초롱별눈
  ["LLLL", "WDDL", "DDD.", "IDI.", "GIG.", ".GG."],  // 트오세큰눈
  ["...L", "LLL.", "IDI.", "IDI.", "GDG."],          // 고양이눈
  ["LLL.", "DWD.", "DDD.", ".D.."],                  // 순한동글
];
const EYE_X = {
  closed: ["....", "....", "LLLL", "...."],
  happy: ["....", ".LL.", "L..L"],
  sleepy: ["....", "....", "LLLL", "DII.", "GG.."],
  wow: ["LLLL", "wDw.", "DWD.", "wDw.", ".w.."],
};
function drawAnimeFace(px, TW, TH, an, L, expr) {
  const a = an.ang * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  const cx = an.fx + 2.6 * sa, cy = an.fy, sp = 4.4 * ca;
  const [, , iris, , blush, mouth, shade] = faceInks(L);
  const ink = {
    L: [52, 32, 38],
    D: [Math.round(iris[0] * 0.4 + 30), Math.round(iris[1] * 0.4 + 20), Math.round(iris[2] * 0.4 + 24)],
    I: iris,
    G: [Math.round(iris[0] * 0.55 + 112), Math.round(iris[1] * 0.55 + 108), Math.round(iris[2] * 0.55 + 100)],
    W: [255, 255, 255], w: [250, 246, 255],
  };
  const narrow = Math.abs(an.ang) > 36;
  const tpl = expr === 2 ? EYE_X.closed : expr === 4 ? EYE_X.sleepy : expr === 3 ? EYE_X.wow
    : expr === 1 && L.eye === 3 ? EYE_X.happy : EYE_T[L.eye] || EYE_T[0];
  for (const e of [-1, 1]) {
    if (Math.abs(an.ang) > 58 && e * an.ang < 0) continue;     // 옆모습: 먼 눈 숨김
    const far = narrow && e * an.ang < 0;
    const ex = Math.round(cx + e * sp), ey = Math.round(cy) - 3;
    tpl.forEach((row, r) => {
      for (let k = 0; k < row.length; k++) {
        const ch = row[k]; if (ch === ".") continue;
        if (far && k === 1) continue;                          // 먼 눈은 1칸 좁게
        const kk = far && k > 1 ? k - 1 : k;
        putMix(px, TW, TH, ex + e * (kk - 1), ey + r, ink[ch]);
      }
    });
    if (expr === 5) putMix(px, TW, TH, ex + e * 2, ey - 1, ink.L);   // 슬픔: 처진 눈썹
    const by = ey + Math.min(tpl.length, 5) + (tpl.length > 5 ? 0 : 0);
    putMix(px, TW, TH, ex + e * 1, by, blush, expr === 1 ? 0.75 : 0.5);
    putMix(px, TW, TH, ex + e * 2, by, blush, expr === 1 ? 0.55 : 0.35);
  }
  // 입
  const mx = Math.round(cx + 1.2 * sa), my = Math.round(cy) + 4;
  if (expr === 3) { putMix(px, TW, TH, mx, my, ink.L); putMix(px, TW, TH, mx, my + 1, mouth); }
  else if (expr === 1) { putMix(px, TW, TH, mx - 1, my, mouth); putMix(px, TW, TH, mx, my + 1, mouth); putMix(px, TW, TH, mx + 1, my, mouth); putMix(px, TW, TH, mx, my, [255, 150, 160]); }
  else if (expr === 5) { putMix(px, TW, TH, mx - 1, my + 1, shade); putMix(px, TW, TH, mx, my, shade); putMix(px, TW, TH, mx + 1, my + 1, shade); }
  else putMix(px, TW, TH, mx, my, mouth, 0.85);
}

function drawLegacyFace(px, TW, TH, an, L, expr) {
  const a = an.ang * Math.PI / 180, sp = 2.2 * Math.cos(a), sx = 1.6 * Math.sin(a), cx = an.fx + sx, cy = an.fy;
  const [, ink, iris] = faceInks(L);
  for (const e of [-1, 1]) {
    if (Math.abs(an.ang) > 55 && e * an.ang < 0) continue;
    const x = Math.round(cx + e * sp - 0.5), y = Math.round(cy - 0.5);
    putMix(px, TW, TH, x, y - 1, ink); putMix(px, TW, TH, x, y, expr === 2 ? ink : iris);
  }
}

// 직접 그린 얼굴(8×4 칸 → 고밀도 시트에서는 2×2 도트 스케일)
function drawGridFace(px, TW, TH, an, L, k = 2) {
  const a = an.ang * Math.PI / 180, ca = Math.cos(a), sx = 1.8 * k * Math.sin(a), inks = faceInks(L);
  for (let r = 0; r < FACE_H; r++) for (let c = 0; c < FACE_W; c++) {
    const v = L.face[r * FACE_W + c]; if (!v) continue;
    const u = c - (FACE_W - 1) / 2;
    if (Math.abs(an.ang) > 55 && u * an.ang < -0.5) continue;
    const bx = Math.floor(an.fx + sx + u * k * ca), by = Math.round(an.fy - 2 * k + r * k);
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) putMix(px, TW, TH, bx + dx, by + dy, inks[v]);
  }
}

export function presetGrid(L) {
  const g = new Array(32).fill(0), at = (c, r, v) => { if (c >= 0 && c < 8 && r >= 0 && r < 4) g[r * 8 + c] = v; };
  for (const [c, side] of [[1, -1], [6, 1]]) {
    if (L.expr === 1 && L.eye === 3) { at(c - 1, 2, 1); at(c, 1, 1); at(c + 1, 2, 1); at(c + side, 3, 4); }
    else if (L.expr === 2 || L.expr === 4) { at(c, 2, 1); at(c + side, 2, 1); }
    else { at(c, 1, 1); at(c, 2, 2); at(c - side, 1, 1); at(c - side, 2, 3); if (L.expr === 3) at(c, 0, 1); }
  }
  at(3, 3, L.expr === 1 ? 5 : 6); if (L.expr === 3) at(4, 3, 1);
  return g;
}

export function dirIndex(vx, vy) {
  const fx = vx, fy = -vy, tx = 0, ty = -1;
  const ang = Math.atan2(fx * ty - fy * tx, fx * tx + fy * ty);
  return ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
}

// ---------- 동상: 돌·은·금 ----------
const MAT = { 1: "#9c958e", 2: "#c8d4e6", 3: "#f4c44e" };
const MOFF = { 1: 0.04, 2: -0.06, 3: 0.02, 4: -0.08, 5: -0.1, 6: -0.12, 7: 0.06, 8: 0.04, 9: -0.02, 10: 0.02, 11: -0.06, 12: 0.08, 13: -0.08, 14: 0.06 };
function matPalette(mat) {
  const [h, s, l] = rgb2hsl(hex2rgb(MAT[mat])), P = [];
  for (let r = 1; r <= 14; r++) P[r] = ramp(rgb2hex(hsl2rgb([h, s, Math.max(0.1, Math.min(0.9, l + (MOFF[r] || 0)))])));
  return P;
}
const SBANDS = [0.3, 0.55, 0.72, 1.01];
export function statue(L, mats, d = 0) {
  const t = tagOf(L), m = meta[t]; if (!m) { loadMeta(t); return null; }
  const fi = animFrames(L, "idle")[0] ?? 0, imgs = {};
  for (const mt of new Set(mats.filter(Boolean))) { imgs[mt] = frame(L, fi, d, { mat: mt }); if (!imgs[mt]) return null; }
  const any = Object.values(imgs)[0]; if (!any) return null;
  const TW = m.tw, TH = m.th, top = any.topRow, foot = m.foot, hgt = Math.max(1, foot - top);
  const c = document.createElement("canvas"); c.width = TW; c.height = TH; const x = c.getContext("2d");
  for (let j = 0; j < TH; j++) {
    const f = (foot - j) / hgt, band = SBANDS.findIndex((b) => f <= b), mt = mats[Math.max(0, band)];
    if (!mt || !imgs[mt]) continue; x.drawImage(imgs[mt], 0, j, TW, 1, 0, j, TW, 1);
  }
  c.foot = foot; c.topRow = top; c.wUnit = m.scale || 1;
  return c;
}
