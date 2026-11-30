/* Vercel 서버 함수: https://hash2n.vercel.app/api/advent
   환경 변수 (Vercel > Settings > Environment Variables)
   - GEMINI_API_KEY           : Google AI Studio 무료 티어 API 키 (결제 미연동 프로젝트 권장)
   - GEMINI_MODEL (선택)      : 기본값 gemini-2.5-flash-lite (실패 시 gemini-2.5-flash 시도)
   - FIREBASE_SERVICE_ACCOUNT : 기존 fc.js와 동일 (Firestore advent_cache 저장·재사용용, 없어도 동작) */
import { createHash } from 'node:crypto';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const CACHE_COLLECTION = 'advent_cache';
const CACHE_VERSION = 3; // 2: 25일·산타 문장이 선물을 약속하지 않게, 3: 이름 조사 바로잡기
const DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];
const ALLOWED_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$|^https:\/\/([a-z0-9-]+\.)?(hash2n\.(vercel\.app|github\.io|com|kr)|vercel\.app)$/i;

// 3D 모델 ID 허용 목록 (models.js + models_plus.js + models_more.js)
const VALID_KINDS = new Set([
  'dog', 'cat', 'bear', 'bunny', 'ham', 'deer', 'pig', 'chick', 'unicorn', 'dino',
  'bone', 'bowl', 'collar', 'doghouse', 'paw', 'cushion', 'yarn', 'mousetoy', 'feather', 'fishtoy', 'brush', 'leash', 'cage', 'wheelrun', 'carrot', 'egg', 'footprint', 'fossil', 'volcano', 'leaf',
  'gamepad', 'console', 'tablet', 'phone', 'headphone', 'cartridge', 'arcade', 'coin', 'mushroom', 'heartlife', 'trophy', 'medal', 'robot', 'gear', 'battery', 'remote', 'laptop', 'camera', 'watch',
  'brick', 'bricks', 'minifig', 'castle', 'puzzle', 'dice', 'topspin', 'balloon', 'kite',
  'car', 'police', 'bus', 'train', 'plane', 'rocket', 'bike', 'scooter', 'skate', 'helmet', 'wrench', 'sign', 'wheelset',
  'ball', 'soccer', 'basket', 'baseball', 'bat', 'glove', 'shoe', 'rope', 'whistle', 'goal', 'racket', 'skirope', 'swim', 'goggle',
  'pencil', 'crayons', 'paintbrush', 'palette', 'sketchbook', 'clay', 'slime', 'scissors', 'frame', 'easel', 'stamp', 'tape', 'glitter',
  'note', 'drum', 'guitar', 'piano', 'xylophone', 'mic', 'bell', 'tambourine', 'speaker', 'musicbox', 'headset',
  'book', 'books', 'openbook', 'bookmark', 'glasses', 'lamp', 'globe', 'pencilcase', 'backpack', 'ruler', 'eraser', 'magnifier', 'scroll', 'medalbook',
  'planet', 'moon', 'telescope', 'ufo', 'astronaut', 'starstick', 'flask', 'magnet', 'microscope', 'crystal', 'comet', 'satellite',
  'fish', 'whale', 'octopus', 'shell', 'starfish', 'boat', 'anchor', 'turtle', 'crab', 'bubble', 'fishbowl', 'sub',
  'cake', 'cupcake', 'donut', 'icecream', 'cookie', 'ginger', 'candy', 'lolli', 'cane', 'apple', 'strawberry', 'pizza', 'bread', 'pan', 'chefhat', 'spoon', 'mug', 'juice', 'jam', 'ramen', 'sushi',
  'sweater', 'dress', 'hat', 'scarf', 'mitten', 'sock', 'hairpin', 'necklace', 'ring', 'bag', 'mirror', 'lipbalm', 'glassesstar', 'shoes2', 'tiara', 'umbrella',
  'crown', 'wand', 'gem', 'potion', 'bottle', 'castlepink', 'carriage', 'rainbow', 'heart', 'fairydust', 'book2', 'mapmagic', 'key', 'shoesglass', 'musicbox2',
  'card', 'cards', 'album', 'sticker', 'ddakji', 'figure', 'capsule', 'gacha', 'badge',
  'snowman', 'tree', 'ornament', 'wreath', 'snowglobe', 'candle', 'lantern', 'gift', 'sled', 'stocking', 'santahat', 'star', 'snowflake', 'reindeer', 'letter', 'cocoa', 'bellpair', 'clock', 'sun', 'plant',
  'golfball', 'tee', 'golfclub', 'putter', 'iron', 'golfflag', 'golfbag', 'visor', 'golfglove', 'golfmat', 'golfcart',
  'tamagotchi', 'squishy', 'popit', 'sandbucket', 'dollhouse', 'clawmachine', 'jenga', 'goboard', 'boardgame', 'cube', 'watergun', 'genielamp', 'treasure',
  'doctorbag', 'drone', 'excavator', 'bugnet', 'hoop', 'belt', 'rollerskate', 'trampoline', 'recorder', 'kalimba', 'projector', 'humidifier',
  'bracelet', 'earring', 'scrunchie', 'padding', 'hoodie', 'earmuff', 'perfume', 'nailpolish', 'handcream', 'piggybank', 'blanket',
  'choco', 'jelly', 'tanghulu', 'macaron', 'tteokbokki', 'chocosticks',
]);

// 프롬프트에 넣을 대표 모델 목록 (토큰 절약 + 다양성 확보)
const PROMPT_KINDS = [
  'gamepad', 'console', 'cartridge', 'arcade', 'headphone', 'headset', 'laptop', 'tablet', 'phone', 'camera', 'watch', 'remote', 'speaker', 'projector', 'drone', 'battery', 'gear', 'robot',
  'car', 'police', 'bus', 'train', 'plane', 'rocket', 'bike', 'scooter', 'skate', 'helmet', 'wrench', 'sign', 'wheelset', 'excavator', 'boat', 'sub',
  'dog', 'cat', 'bear', 'bunny', 'ham', 'deer', 'pig', 'chick', 'unicorn', 'dino', 'paw', 'bone', 'bowl', 'collar', 'doghouse', 'egg', 'fossil', 'volcano', 'fish', 'whale', 'octopus', 'turtle',
  'brick', 'bricks', 'minifig', 'castle', 'puzzle', 'dice', 'topspin', 'balloon', 'kite', 'card', 'cards', 'album', 'sticker', 'figure', 'capsule', 'gacha', 'badge', 'cube', 'boardgame', 'jenga', 'tamagotchi', 'squishy', 'popit', 'clawmachine', 'dollhouse', 'treasure',
  'ball', 'soccer', 'basket', 'baseball', 'bat', 'glove', 'shoe', 'rope', 'whistle', 'goal', 'racket', 'swim', 'goggle', 'golfball', 'golfclub', 'golfbag', 'rollerskate', 'trampoline', 'hoop', 'belt',
  'pencil', 'crayons', 'paintbrush', 'palette', 'sketchbook', 'clay', 'slime', 'frame', 'easel', 'stamp', 'glitter', 'book', 'books', 'openbook', 'bookmark', 'glasses', 'lamp', 'globe', 'pencilcase', 'backpack', 'magnifier', 'scroll', 'mapmagic',
  'note', 'drum', 'guitar', 'piano', 'xylophone', 'mic', 'bell', 'tambourine', 'musicbox', 'recorder', 'kalimba',
  'planet', 'moon', 'telescope', 'ufo', 'astronaut', 'flask', 'magnet', 'microscope', 'crystal', 'comet', 'satellite',
  'cake', 'cupcake', 'donut', 'icecream', 'cookie', 'candy', 'apple', 'strawberry', 'pizza', 'bread', 'pan', 'mug', 'juice', 'ramen', 'sushi', 'choco', 'jelly', 'macaron', 'tteokbokki',
  'sweater', 'dress', 'hat', 'scarf', 'mitten', 'sock', 'hairpin', 'necklace', 'ring', 'bag', 'mirror', 'lipbalm', 'tiara', 'umbrella', 'crown', 'wand', 'gem', 'potion', 'bottle', 'rainbow', 'heart', 'key', 'bracelet', 'earring', 'padding', 'hoodie', 'perfume', 'piggybank', 'blanket',
  'coin', 'heartlife', 'mushroom', 'trophy', 'medal', 'cushion', 'clock', 'sun', 'plant', 'gift', 'star', 'snowglobe', 'lantern', 'candle',
].join(', ');

// ---------- Firebase (선택적 캐시, 실패해도 Gemini 동작) ----------
let db = null;
let dbTried = false;
function getDb() {
  if (db || dbTried) return db;
  dbTried = true;
  try {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!raw) return null;
    const sa = JSON.parse(raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
    const app = getApps()[0] || initializeApp({ credential: cert(sa) });
    db = getFirestore(app);
    db.settings({ ignoreUndefinedProperties: true });
    return db;
  } catch (e) {
    console.warn('[advent] firestore init skipped:', e?.message || e);
    return null;
  }
}

// ---------- 간단한 인스턴스 내 레이트 리밋 ----------
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 12;
const ipHits = new Map();
function checkRate(ip) {
  const now = Date.now();
  const list = (ipHits.get(ip) || []).filter(t => now - t < RATE_WINDOW_MS);
  if (list.length >= RATE_MAX) return false;
  list.push(now);
  ipHits.set(ip, list);
  if (ipHits.size > 500) {
    for (const [k, v] of ipHits) if (!v.length || now - v[v.length - 1] > RATE_WINDOW_MS) ipHits.delete(k);
  }
  return true;
}

// ---------- 소원 정규화 & 캐시 키 ----------
const STRIP_END = /(받고\s*싶어요|받고\s*싶어|갖고\s*싶어요|갖고\s*싶어|주세요|주세용|사주세요|선물|이랑|랑|이나|나|이에요|예요|이요|요|하고|이고|은|는|이|가|을|를|도|와|과|좀)$/g;
function normalizeWish(raw) {
  let s = String(raw || '').trim().toLowerCase();
  s = s.replace(/[\s.,!?~'"“”‘’()\-_/[\]{}+=*&^%$#@`|\\:;<>]+/g, '');
  let prev;
  do {
    prev = s;
    s = s.replace(STRIP_END, '');
  } while (s !== prev && s.length > 1);
  return s.slice(0, 32);
}

function cacheDocId(norm) {
  const safe = norm.replace(/[^a-z0-9가-힣]/g, '');
  if (safe && safe.length <= 28 && !/^\.+$/.test(safe)) return `w_${safe}`;
  return 'h_' + createHash('sha256').update(norm || 'empty').digest('hex').slice(0, 20);
}

// ---------- 구간별 셔플 (작은 소품 → 큰 소품 흐름은 유지하면서 순서 변주) ----------
function bandedShuffle(items) {
  const out = items.map(it => ({ ...it, colors: Array.isArray(it.colors) ? [...it.colors] : [] }));
  const band = 5;
  for (let start = 0; start < out.length; start += band) {
    const end = Math.min(out.length, start + band);
    for (let i = end - 1; i > start; i--) {
      const j = start + Math.floor(Math.random() * (i - start + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
  }
  return out;
}

// ---------- 선물 약속 막기 ----------
// 부모님·산타가 그 선물을 실제로 주지 않을 수도 있으니, 25일 문장과 산타 답장은 선물을 '준다/온다'고 약속하지 않는다
const PROMISE_RE = /(선물\s?(을|로)?\s?(해\s?)?(줄|드릴)[게께]|선물할[게께]|(보내|가져다|사|챙겨|건네)\s?(줄|드릴)[게께]|드릴[게께]|준비(했|한|해\s?(뒀|두었|놨|놓았))|보냈|보낼[게께]|열면[^.!?]*(거야|거란다|있어|있단다)|안길\s?거|안겨\s?(줄|드릴)|품에|손에\s?쥐|찾아왔|찾아갈|찾아올|도착했|도착할|받게\s?될|받을\s?(거|수\s?있을)|배달|놓아\s?둘|놓고\s?갈|머리맡)/;
export function promisesGift(s) { return PROMISE_RE.test(String(s || '')); }
const FINAL_FALLBACK = '{소원}! {이름:가} 이 소원을 얼마나 손꼽아 기다렸는지 산타 할아버지도 다 알고 계셔. 설레며 기다린 스물다섯 날이 정말 멋졌어!';

// ---------- 출력 검증 & 정제 ----------
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
function cleanKind(k) {
  if (typeof k !== 'string') return 'gift';
  const t = k.trim();
  if (VALID_KINDS.has(t)) return t;
  if (t.startsWith('e:') && t.length >= 3 && t.length <= 14) return t;
  return 'gift';
}
function cleanColors(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.filter(c => typeof c === 'string' && HEX_RE.test(c.trim())).slice(0, 2);
}
function cleanText(s, maxLen) {
  return String(s || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim()
    // 이름 자리표시자 뒤 이중 조사 바로잡기: {이름:이}의 → {이름:의}, {이름:가}에게 → {이름:에게}
    .replace(/\{이름:(?:이|가)\}(의|에게|한테|도|는|와|랑)/g, '{이름:$1}')
    .slice(0, maxLen);
}
function validatePack(raw, wish) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return null;
  const seenName = new Set();
  const items = [];
  for (const it of raw.items) {
    if (!it || typeof it !== 'object') continue;
    const name = cleanText(it.name, 20);
    const story = cleanText(it.story, 90);
    if (!name || !story || seenName.has(name)) continue;
    seenName.add(name);
    items.push({
      name,
      kind: cleanKind(it.kind),
      colors: cleanColors(it.colors),
      story,
    });
    if (items.length >= 20) break;
  }
  if (items.length < 10) return null;
  const say = cleanText(raw.say, 70) || `${wish}! 정말 멋진 선물이네, 딱 맞게 준비해 볼게!`;
  const fin = raw.final && typeof raw.final === 'object' ? {
    kind: cleanKind(raw.final.kind),
    colors: cleanColors(raw.final.colors),
    story: (s => (s && !promisesGift(s) ? s : FINAL_FALLBACK))(cleanText(raw.final.story, 100)),
  } : {
    kind: items[items.length - 1].kind,
    colors: items[items.length - 1].colors,
    story: FINAL_FALLBACK,
  };
  const santa = Array.isArray(raw.santa)
    ? raw.santa.map(l => cleanText(l, 120)).filter(l => l && !promisesGift(l)).slice(0, 2)
    : [];
  return { say, items, final: fin, santa };
}

// ---------- Gemini 호출 ----------
function buildPrompt(wishes) {
  const listStr = wishes.map((w, i) => `${i + 1}. "${w}"`).join('\n');
  return `너는 따뜻하고 재치 있는 크리스마스 어드벤트 캘린더의 편지 요정 '방울이'야.
사용자가 산타에게 받고 싶은 소원을 적었어. 각 소원마다 12월 1일~24일 동안 매일 하나씩 열릴 작은 선물 20개와 25일 소원 상자, 산타 답장 문장을 만들어 줘.

소원 목록:
${listStr}

규칙:
1. 반드시 아래 JSON 형식만 출력해 (마크다운 코드블록 없이 순수 JSON).
2. 특정 사람 이름(예: 민준이 등)은 절대 넣지 마. 아이 이름은 자리표시자만 써: 부를 때 {이름:아}, 주어 {이름:가}, 목적어 {이름:를}, '~에게'는 {이름:에게}, '~의'는 {이름:의}. 조사는 자리표시자 안에만 넣고 뒤에 또 붙이지 마(틀린 예: {이름:가}에게). 소원은 {소원} 사용 가능.
3. 같은 3D 모델(kind)이어도 소원의 세계관·부품·액세서리·밈·특징을 살린 센스 있는 한국어 이름(name)과 다정한 반말 한 줄 이야기(story)를 지어 줘.
   예) "GTA6" → "바이스 시티 선글라스"(glassesstar), "오픈월드 비밀 지도"(mapmagic), "스포츠카 열쇠"(key), "네온 야자수 스티커"(sticker) 등.
   예) "플스5 프로" → "듀얼센스 그립"(gamepad), "초고속 SSD 칩"(cartridge), "4K 빛나는 배지"(badge), "헤드셋 거치대"(headphone) 등.
4. items는 정확히 20개. 1번은 작고 가벼운 소품/힌트, 20번으로 갈수록 기대감이 커지는 멋진 아이템 순서로 배치해. item name은 20개 모두 서로 다르게.
5. 폭력적·선정적·위험한 표현은 피하고, 모든 연령이 웃으며 즐길 수 있는 유쾌하고 따뜻한 분위기로 써 줘.
6. kind는 반드시 아래 허용 ID 목록 중 하나이거나 "e:이모지"(예: "e:🏎️", "e:🎮") 형식만 사용해. 가능하면 허용 ID를 우선 사용해.
허용 kind 목록: ${PROMPT_KINDS}
7. colors는 선택 사항이며 넣을 때만 ["#RRGGBB", "#RRGGBB"] 형식 1~2개.
8. final.story와 santa는 아이가 실제로 그 선물을 받는다고 약속하면 안 돼. 부모님이나 산타가 그 선물을 주지 않을 수도 있어.
   - 소원 선물 이름은 꼭 또렷하게 넣고, 그 선물의 생김새·쓰임·설렘을 생생하게 그려 줘. 두루뭉술하게 돌려 말하지 마.
   - 대신 '소원을 잘 들었어 / 꼭 기억할게 / 그 선물로 하고 싶은 일을 상상해 봐 / 손꼽아 기다린 마음이 멋져' 쪽으로 써.
   - 금지 표현: 선물할게, 줄게, 보내 줄게, 가져다줄게, 준비했어, 품에 안길 거야, 찾아왔어, 도착했어, 받게 될 거야, 머리맡에 놓아둘게.
   좋은 예) "아이폰" final: "반짝이는 사과 로고 아이폰! {이름:가} 이 소원을 얼마나 손꼽아 기다렸는지 산타 할아버지도 다 알고 계셔."
   좋은 예) "아이폰" santa: "아이폰으로 어떤 순간을 찍고 싶은지 할아버지한테도 꼭 들려주렴. {이름:가} 바라는 그 마음, 할아버지가 소중히 기억할게."
   나쁜 예) "진짜 아이폰이 품에 쏙 안길 거야!", "산타가 애플 기기를 선물할게!"

출력 JSON 스키마:
{
  "packs": [
    {
      "wish": "원래 소원 문자열 그대로",
      "say": "요정 방울이의 짧은 반말 리액션 1문장 (40자 이내)",
      "items": [
        { "name": "아이템 이름 (2~14자)", "kind": "허용ID 또는 e:이모지", "colors": ["#3a86ff"], "story": "따뜻하고 재치 있는 반말 한 줄 이야기 (15~50자)" }
      ],
      "final": {
        "kind": "25일 소원 상자 대표 모델 ID 또는 e:이모지",
        "colors": ["#ffffff"],
        "story": "25일 소원 상자 한 줄 이야기 (20~60자, 선물 이름은 또렷하게, 받는다는 약속은 금지)"
      },
      "santa": [
        "산타 할아버지가 이 소원에 맞춰 해 주는 따뜻한 답장 문장 1~2개 (반말, 각 30~80자, 선물 이름은 넣되 준다는 약속은 금지)"
      ]
    }
  ]
}`;
}

async function callGeminiOnce(apiKey, model, prompt) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 16000);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.9,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!resp.ok) {
      const err = new Error(`gemini ${resp.status}`);
      err.status = resp.status;
      throw err;
    }
    const json = await resp.json();
    const parts = json?.candidates?.[0]?.content?.parts || [];
    const textPart = [...parts].reverse().find(p => !p.thought && typeof p.text === 'string') || parts[0];
    const text = textPart?.text || '';
    const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    return JSON.parse(cleaned);
  } finally {
    clearTimeout(timer);
  }
}

async function generateWithGemini(apiKey, wishes) {
  const envModel = (process.env.GEMINI_MODEL || '').trim();
  const models = envModel ? [envModel, ...DEFAULT_MODELS.filter(m => m !== envModel)] : DEFAULT_MODELS;
  const prompt = buildPrompt(wishes);
  let lastErr = null;
  for (const m of models) {
    try {
      return await callGeminiOnce(apiKey, m, prompt);
    } catch (e) {
      lastErr = e;
      if (e?.status === 429 || e?.status === 404) continue;
    }
  }
  throw lastErr || new Error('gemini-failed');
}

// ---------- HTTP 핸들러 ----------
export default async function handler(req, res) {
  const origin = req.headers.origin || '';
  if (origin && ALLOWED_ORIGIN_RE.test(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  if (origin && !ALLOWED_ORIGIN_RE.test(origin)) {
    return res.status(403).json({ ok: false, error: 'origin not allowed' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const rawWishes = Array.isArray(body?.wishes) ? body.wishes : [];
  const wishes = rawWishes
    .map(w => cleanText(w, 24))
    .filter(Boolean)
    .slice(0, 3);
  if (!wishes.length) return res.status(400).json({ ok: false, error: 'no wishes' });

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  if (!checkRate(ip)) {
    return res.status(429).json({ ok: false, fallback: true, error: 'rate-limit' });
  }

  // 소원별 정규화 키 매핑
  const entries = wishes.map(w => {
    const norm = normalizeWish(w);
    return { wish: w, norm, docId: cacheDocId(norm) };
  });

  const firestore = getDb();
  const cachedByDoc = new Map();
  let cacheHits = 0;

  // 1) Firestore 캐시 조회
  if (firestore) {
    try {
      const uniqueIds = [...new Set(entries.map(e => e.docId))];
      const refs = uniqueIds.map(id => firestore.collection(CACHE_COLLECTION).doc(id));
      const snaps = await firestore.getAll(...refs);
      snaps.forEach((snap, idx) => {
        if (snap.exists) {
          const d = snap.data();
          if (d?.v === CACHE_VERSION && d?.data?.items?.length >= 10) {
            cachedByDoc.set(uniqueIds[idx], d.data);
          }
        }
      });
    } catch (e) {
      console.warn('[advent] cache read failed:', e?.message || e);
    }
  }

  // 2) 캐시에 없는 소원만 Gemini로 생성
  const missedMap = new Map();
  for (const e of entries) {
    if (cachedByDoc.has(e.docId)) {
      cacheHits++;
    } else if (!missedMap.has(e.docId)) {
      missedMap.set(e.docId, e);
    }
  }

  const missedList = [...missedMap.values()];
  const generatedByDoc = new Map();

  if (missedList.length > 0) {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (apiKey) {
      await Promise.all(missedList.map(async (m) => {
        try {
          const resJson = await generateWithGemini(apiKey, [m.wish]);
          const rawPacks = Array.isArray(resJson?.packs) ? resJson.packs : (Array.isArray(resJson) ? resJson : [resJson]);
          const matched = rawPacks.find(p => normalizeWish(p?.wish) === m.norm) || rawPacks[0];
          const valid = validatePack(matched, m.wish);
          if (valid) {
            generatedByDoc.set(m.docId, valid);
            if (firestore) {
              await firestore.collection(CACHE_COLLECTION).doc(m.docId).set({
                v: CACHE_VERSION,
                norm: m.norm,
                wish: m.wish,
                createdAt: Date.now(),
                data: valid,
              }).catch(err => console.warn('[advent] cache write failed:', err?.message || err));
            }
          }
        } catch (e) {
          console.warn('[advent] gemini failed for wish:', m.wish, e?.message || e);
        }
      }));
    }
  }

  // 3) 최종 응답 조합 (캐시 적중분은 구간별 셔플로 순서 변주)
  const packs = [];
  for (const e of entries) {
    if (cachedByDoc.has(e.docId)) {
      const p = cachedByDoc.get(e.docId);
      packs.push({
        wish: e.wish,
        fromCache: true,
        say: p.say,
        items: bandedShuffle(p.items),
        final: p.final,
        santa: p.santa || [],
      });
    } else if (generatedByDoc.has(e.docId)) {
      const p = generatedByDoc.get(e.docId);
      packs.push({
        wish: e.wish,
        fromCache: false,
        say: p.say,
        items: p.items,
        final: p.final,
        santa: p.santa || [],
      });
    } else {
      packs.push(null); // 이 소원만 로컬 폴백
    }
  }

  const anyOk = packs.some(Boolean);
  if (!anyOk) {
    return res.status(200).json({ ok: false, fallback: true });
  }

  const source = cacheHits === entries.length ? 'cache' : cacheHits > 0 ? 'mixed' : 'ai';
  return res.status(200).json({ ok: true, source, packs });
}
