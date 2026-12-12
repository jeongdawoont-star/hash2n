/* =====================================================================
   juice.js — 특별방과후 고급 키트 공통 엔진 (순수 Canvas, 외부 의존성 없음)
   선생님 게임(달려라 적토마 · 지구 방위 · 모기사냥)의 연출을 모은 것:
   타격감(히트스톱) · 화면 흔들림 · 비네트 플래시(빨강=피격, 금색=보상) · 파티클 ·
   떠오르는 점수 · 콤보 배율 · 겹친 화음 효과음 · 시작/카운트다운/일시정지/결과 화면.

   쓰는 법 (키트 html 안에서):
     J.start({
       id:'slime', title:'슬라임 헌터', desc:'한 줄 소개', author:'03번 지호',
       howto:['← → 로 움직여요', '별을 모으면 점수!'],
       theme:{ bg1:'#0f172a', bg2:'#312e81', accent:'#facc15' },
       sprites:{ player:'img/player.png' },   // 없으면 이모지로 그림
       lives:3, stars:[100,300,600],           // 결과 화면 별 1~3개 기준 점수
       init(){...}, update(dt){...}, draw(ctx){...}
     });
   ===================================================================== */
(function () {
  'use strict';
  const J = (window.J = {});
  const $ = (id) => document.getElementById(id);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  J.clamp = clamp;
  J.rand = (a, b) => a + Math.random() * (b - a);
  J.randi = (a, b) => Math.floor(J.rand(a, b + 1));
  J.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  J.dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  J.hit = (a, b) => J.dist(a, b) < (a.r || 0) + (b.r || 0);
  J.lerp = (a, b, t) => a + (b - a) * t;

  /* ---------------------------------------------------------- 이징·트윈 */
  J.ease = {
    linear: (t) => t,
    outQuad: (t) => 1 - (1 - t) * (1 - t),
    outCubic: (t) => 1 - Math.pow(1 - t, 3),
    inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
    outBack: (t) => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    outElastic: (t) => t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1,
  };
  const tweens = [];
  J.tween = (obj, to, dur = 0.3, ease = 'outCubic', done) => {
    const from = {};
    for (const k in to) from[k] = obj[k];
    tweens.push({ obj, from, to, dur, t: 0, ease: J.ease[ease] || ease, done });
  };
  function stepTweens(dt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      tw.t += dt;
      const k = tw.ease(clamp(tw.t / tw.dur, 0, 1));
      for (const p in tw.to) tw.obj[p] = tw.from[p] + (tw.to[p] - tw.from[p]) * k;
      if (tw.t >= tw.dur) { tweens.splice(i, 1); tw.done && tw.done(); }
    }
  }

  /* ---------------------------------------------------------- 소리 (Web Audio) */
  let actx = null, master = null;
  let muted = localStorage.getItem('juice_muted') === '1';
  function unlockAudio() {
    try {
      if (!actx) {
        actx = new (window.AudioContext || window.webkitAudioContext)();
        master = actx.createGain();
        master.gain.value = muted ? 0 : 1;
        master.connect(actx.destination);
      }
      if (actx.state !== 'running') actx.resume();
    } catch (e) {}
  }
  // 효과음 느낌 (기획서 「소리」 문항): cute 뿅뿅 귀여운 · retro 8비트 오락실 · heavy 묵직한 액션 · none 효과음 없음
  let sfxStyle = 'retro';
  J.setSfxStyle = (s) => { sfxStyle = s || 'retro'; };
  function styled(f, d, type, vol, slideTo) {
    if (sfxStyle === 'cute') { type = type === 'sawtooth' || type === 'square' ? 'triangle' : type; f *= 1.25; slideTo *= 1.25; vol *= 0.9; }
    else if (sfxStyle === 'retro') { type = 'square'; vol *= 0.7; }
    else if (sfxStyle === 'heavy') { type = type === 'sine' ? 'triangle' : type === 'square' ? 'sawtooth' : type; f *= 0.7; slideTo *= 0.7; d *= 1.3; vol *= 1.1; }
    return [f, d, type, vol, slideTo];
  }
  function tone(f, d = 0.12, type = 'sine', vol = 0.08, slideTo = 0, delay = 0) {
    if (!actx || muted || sfxStyle === 'none') return;
    [f, d, type, vol, slideTo] = styled(f, d, type, vol, slideTo);
    try {
      const t0 = actx.currentTime + delay;
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + d);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + d + 0.02);
    } catch (e) {}
  }
  function noise(d = 0.15, vol = 0.1, hp = 800) {
    if (!actx || muted || sfxStyle === 'none') return;
    if (sfxStyle === 'cute') vol *= 0.4; else if (sfxStyle === 'heavy') { vol *= 1.3; hp *= 0.6; }
    try {
      const len = Math.floor(actx.sampleRate * d);
      const buf = actx.createBuffer(1, len, actx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = actx.createBufferSource(), g = actx.createGain(), f = actx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = hp;
      src.buffer = buf; g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(master); src.start();
    } catch (e) {}
  }
  const chord = (freqs, gap = 0.08, d = 0.4, type = 'triangle', vol = 0.08) =>
    freqs.forEach((f, i) => tone(f, d, type, vol, 0, i * gap));
  J.sfx = {
    tone, noise, chord,
    click: () => tone(880, 0.05, 'square', 0.04),
    coin: () => { tone(988, 0.07, 'square', 0.05); tone(1319, 0.18, 'square', 0.05, 0, 0.07); },
    jump: () => tone(260, 0.22, 'triangle', 0.1, 620),
    shoot: () => tone(900, 0.09, 'square', 0.04, 300),
    hit: () => { tone(180, 0.12, 'sawtooth', 0.09, 60); noise(0.08, 0.08, 1500); },
    explode: () => { noise(0.35, 0.16, 300); tone(120, 0.35, 'sawtooth', 0.1, 40); },
    hurt: () => { tone(110, 0.28, 'sawtooth', 0.11); tone(82, 0.32, 'square', 0.06, 0, 0.05); },
    power: () => { tone(140, 0.32, 'triangle', 0.12, 720); tone(523, 0.3, 'sine', 0.08, 1046, 0.02); },
    combo: (n) => tone(440 * Math.pow(2, Math.min(n, 12) / 12), 0.12, 'triangle', 0.08),
    win: () => { tone(220, 1.2, 'sawtooth', 0.08, 55); chord([523, 659, 784, 1046], 0.1, 0.6); },
    lose: () => chord([392, 330, 262, 196], 0.16, 0.45, 'triangle', 0.08),
    count: (last) => tone(last ? 880 : 440, last ? 0.35 : 0.15, 'square', 0.06),
  };
  /* 배경음악 (기획서 「배경음악」 문항): happy 신나는 · calm 잔잔한 · tense 긴장되는 · epic 웅장한 모험 · none 없음
     파일 없이 Web Audio 로 바로 연주하는 짧은 반복곡. 숫자 = 라(A4)에서 반음 거리, null = 쉼표 */
  const SONGS = {
    happy: { bpm: 138, wave: 'triangle', bassWave: 'square', key: 3,
      mel: [0, null, 4, null, 7, null, 4, null, 9, null, 7, 4, 5, null, 2, null, 0, null, 4, null, 7, null, 12, null, 11, null, 7, null, 9, 7, 4, null],
      bass: [-24, -24, -17, -17, -19, -19, -22, -22] },
    calm: { bpm: 84, wave: 'sine', bassWave: 'sine', key: 0,
      mel: [7, 12, 16, 12, 7, 12, 16, 12, 5, 9, 12, 9, 5, 9, 12, 9, 4, 7, 12, 7, 4, 7, 12, 7, 2, 7, 11, 7, 2, 7, 11, 7],
      bass: [-12, -12, -19, -19, -20, -20, -17, -17] },
    tense: { bpm: 150, wave: 'square', bassWave: 'sawtooth', key: -2,
      mel: [0, null, 0, 1, null, 0, null, -2, 0, null, 0, 3, null, 1, null, 0, 0, null, 0, 1, null, 0, null, -2, 5, null, 3, 1, null, 0, null, -2],
      bass: [-24, -24, -24, -24, -22, -22, -23, -23] },
    epic: { bpm: 108, wave: 'sawtooth', bassWave: 'triangle', key: -5,
      mel: [0, null, null, 3, 7, null, 12, null, 10, null, 8, null, 7, null, null, null, 5, null, null, 8, 12, null, 15, null, 14, null, 12, null, 10, null, 7, null],
      bass: [-24, -24, -24, -24, -28, -28, -26, -26] },
  };
  let bgmTimer = null, bgmGain = null, bgmStep = 0, bgmNext = 0, bgmSong = null;
  const hz = (n) => 440 * Math.pow(2, n / 12);
  function note(freq, start, dur, wave, vol) {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = wave; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(vol, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(bgmGain); o.start(start); o.stop(start + dur + 0.05);
  }
  J.bgm = (style) => {
    J.stopBgm();
    bgmSong = SONGS[style];
    if (!bgmSong || !actx) return;
    bgmGain = actx.createGain(); bgmGain.gain.value = bgmSong.wave === 'sawtooth' ? 0.035 : 0.05; bgmGain.connect(master);
    bgmStep = 0; bgmNext = actx.currentTime + 0.1;
    const s16 = 60 / bgmSong.bpm / 2;               // 8분음표 한 칸
    bgmTimer = setInterval(() => {
      if (J.state === 'pause') { bgmNext = actx.currentTime + 0.1; return; }
      while (bgmNext < actx.currentTime + 0.25) {
        const m = bgmSong.mel[bgmStep % bgmSong.mel.length];
        if (m !== null) note(hz(m + bgmSong.key), bgmNext, s16 * 0.9, bgmSong.wave, 0.5);
        if (bgmStep % 4 === 0) note(hz(bgmSong.bass[(bgmStep / 4) % bgmSong.bass.length] + bgmSong.key), bgmNext, s16 * 3.5, bgmSong.bassWave, 0.45);
        bgmNext += s16; bgmStep++;
      }
    }, 60);
  };
  J.stopBgm = () => {
    if (bgmTimer) clearInterval(bgmTimer);
    bgmTimer = null;
    if (bgmGain && actx) { const g = bgmGain; g.gain.setTargetAtTime(0.0001, actx.currentTime, 0.2); setTimeout(() => g.disconnect(), 800); }
    bgmGain = null;
  };
  J.setMuted = (m) => {
    muted = m;
    localStorage.setItem('juice_muted', m ? '1' : '0');
    if (master) master.gain.value = m ? 0 : 1;
    const b = $('jMute'); if (b) b.textContent = m ? '🔇' : '🔊';
  };
  J.vibrate = (ms = 30) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  /* ---------------------------------------------------------- 화면 연출 */
  const fx = (J.fx = { shake: 0, hitstop: 0, flash: 0, flashColor: '179,38,30', zoom: 1 });
  J.shake = (a = 0.5) => { fx.shake = Math.max(fx.shake, a); };
  J.hitstop = (sec = 0.06) => { fx.hitstop = Math.max(fx.hitstop, sec); };
  J.flash = (kind = 'hurt', strength = 1) => {
    fx.flashColor = kind === 'hurt' ? '179,38,30' : kind === 'gold' ? '224,179,84' : kind === 'white' ? '255,255,255' : kind;
    fx.flash = Math.max(fx.flash, strength);
  };
  J.punch = (z = 1.06) => { fx.zoom = z; };

  /* ---------------------------------------------------------- 파티클·떠오르는 글자 */
  const parts = [], pops = [];
  J.burst = (x, y, o = {}) => {
    const n = o.n || 16, cols = [].concat(o.color || ['#facc15', '#fb923c', '#f472b6', '#38bdf8']);
    for (let i = 0; i < n; i++) {
      const a = (o.angle ?? Math.random() * Math.PI * 2) + (o.spread ?? Math.PI * 2) * (Math.random() - 0.5) * (o.angle !== undefined ? 1 : 0);
      const sp = (o.speed || 220) * (0.4 + Math.random() * 0.8);
      parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: o.gravity ?? 380, life: (o.life || 0.7) * (0.6 + Math.random() * 0.6),
        t: 0, size: (o.size || 5) * (0.6 + Math.random() * 0.8), color: J.pick(cols), shape: o.shape || 'circle',
        emoji: o.emoji, rot: Math.random() * 6, vr: J.rand(-8, 8),
      });
    }
  };
  J.sparkle = (x, y, color = '#fde68a') => J.burst(x, y, { n: 10, color: [color, '#ffffff'], speed: 140, gravity: -40, shape: 'star', size: 6, life: 0.6 });
  J.smoke = (x, y) => J.burst(x, y, { n: 8, color: ['rgba(148,163,184,.6)', 'rgba(203,213,225,.5)'], speed: 60, gravity: -60, size: 12, life: 0.8 });
  J.confetti = () => {
    for (let i = 0; i < 90; i++)
      parts.push({ x: J.rand(0, J.W), y: J.rand(-80, -10), vx: J.rand(-60, 60), vy: J.rand(60, 220), g: 120, life: J.rand(1.6, 2.6), t: 0,
        size: J.rand(5, 9), color: J.pick(['#facc15', '#f472b6', '#38bdf8', '#4ade80', '#fb923c', '#a78bfa']), shape: 'square', rot: Math.random() * 6, vr: J.rand(-10, 10) });
  };
  J.pop = (x, y, text, o = {}) => pops.push({ x, y, text: String(text), t: 0, life: o.life || 0.9, color: o.color || '#fde047', size: o.size || 22 });
  function stepParts(dt) {
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.985; p.rot += p.vr * dt;
      if (p.t >= p.life) parts.splice(i, 1);
    }
    for (let i = pops.length - 1; i >= 0; i--) { pops[i].t += dt; if (pops[i].t >= pops[i].life) pops.splice(i, 1); }
  }
  function star(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, a = (i / 10) * Math.PI * 2 - Math.PI / 2; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  }
  function drawParts(ctx) {
    for (const p of parts) {
      const k = 1 - p.t / p.life;
      ctx.save(); ctx.globalAlpha = clamp(k * 1.4, 0, 1); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === 'star') star(ctx, p.size * (0.5 + k * 0.5));
      else if (p.shape === 'square') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else if (p.shape === 'emoji') { ctx.font = `${p.size * 2}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.emoji, 0, 0); }
      else { ctx.beginPath(); ctx.arc(0, 0, p.size * (0.4 + k * 0.6), 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    for (const p of pops) {
      const k = p.t / p.life, s = p.size * (k < 0.15 ? J.ease.outBack(k / 0.15) : 1);
      J.text(p.text, p.x, p.y - 50 * J.ease.outCubic(k), { size: s, color: p.color, alpha: 1 - Math.max(0, k - 0.6) / 0.4 });
    }
  }

  /* ---------------------------------------------------------- 그리기 도우미 */
  const imgs = {};
  J.text = (txt, x, y, o = {}) => {
    const ctx = J.ctx;
    ctx.save();
    ctx.globalAlpha = o.alpha ?? 1;
    ctx.font = `${o.weight || 900} ${Math.round(o.size || 20)}px "Malgun Gothic", sans-serif`;
    ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, (o.size || 20) / 5);
    ctx.strokeStyle = o.stroke || 'rgba(15,23,42,.9)'; ctx.strokeText(txt, x, y);
    ctx.fillStyle = o.color || '#fff'; ctx.fillText(txt, x, y);
    ctx.restore();
  };
  // key: CONFIG.sprites 이름(학생 손그림 이미지) 또는 이모지 글자. o: {rot, flip, sx, sy, alpha, shadow}
  J.sprite = (key, x, y, size, o = {}) => {
    const ctx = J.ctx, im = imgs[key];
    ctx.save(); ctx.translate(x, y);
    if (o.shadow !== false) {
      ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.ellipse(0, size * 0.55, size * 0.45, size * 0.12, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.rotate(o.rot || 0); ctx.scale((o.flip ? -1 : 1) * (o.sx || 1), o.sy || 1); ctx.globalAlpha = o.alpha ?? 1;
    if (im && im.complete && im.naturalWidth) {
      const r = im.naturalWidth / im.naturalHeight;
      const w = r >= 1 ? size : size * r, h = r >= 1 ? size / r : size;
      ctx.drawImage(im, -w / 2, -h / 2, w, h);
    } else {
      ctx.font = `${Math.round(size * 0.9)}px "Segoe UI Emoji","Apple Color Emoji",sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(o.emoji || key, 0, size * 0.04);
    }
    ctx.restore();
  };
  J.bg = (c1, c2) => {
    const g = J.ctx.createLinearGradient(0, 0, 0, J.H);
    g.addColorStop(0, c1 || J.theme.bg1); g.addColorStop(1, c2 || J.theme.bg2);
    J.ctx.fillStyle = g; J.ctx.fillRect(-40, -40, J.W + 80, J.H + 80);
  };
  // 반짝이는 별 배경 / 흘러가는 구름 등 패럴랙스 레이어
  const bgStars = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), s: Math.random() * 1.8 + 0.4, p: Math.random() * 6 }));
  J.starfield = (speed = 20) => {
    const ctx = J.ctx;
    for (const s of bgStars) {
      s.y = (s.y + (speed * s.s * J.dt) / J.H) % 1;
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(J.t * 2 + s.p));
      ctx.fillStyle = '#fff'; ctx.fillRect(s.x * J.W, s.y * J.H, s.s, s.s);
    }
    ctx.globalAlpha = 1;
  };
  J.roundRect = (x, y, w, h, r, fill, stroke) => {
    const ctx = J.ctx;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(); }
  };
  J.glow = (x, y, r, color = 'rgba(250,204,21,.5)') => {
    const g = J.ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    J.ctx.fillStyle = g; J.ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };

  /* ---------------------------------------------------------- 입력 (키보드 · 터치 · 가상 조이스틱) */
  const input = (J.input = { keys: {}, hit: {}, pointer: { down: false, x: 0, y: 0, tapped: false }, joy: { x: 0, y: 0, on: false } });
  J.key = (k) => !!input.keys[k];
  J.pressed = (k) => !!input.hit[k];                     // 이번 프레임에 막 눌렀는가
  J.axis = () => {
    let x = (J.key('ArrowRight') || J.key('d') ? 1 : 0) - (J.key('ArrowLeft') || J.key('a') ? 1 : 0);
    let y = (J.key('ArrowDown') || J.key('s') ? 1 : 0) - (J.key('ArrowUp') || J.key('w') ? 1 : 0);
    if (input.joy.on) { x = input.joy.x; y = input.joy.y; }
    return { x, y };
  };
  J.action = () => J.pressed(' ') || J.pressed('Enter') || input.pointer.tapped;

  /* ---------------------------------------------------------- 화면 구성 (HUD · 오버레이) */
  const CSS = `
  *{box-sizing:border-box;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
  html,body{margin:0;height:100%;overflow:hidden;background:#020617;font-family:"Malgun Gothic",sans-serif;color:#fff;touch-action:none}
  #jWrap{position:relative;width:100%;height:100%;max-width:560px;margin:0 auto;overflow:hidden}
  #jCanvas{position:absolute;inset:0;width:100%;height:100%;display:block}
  #jVignette{position:absolute;inset:0;pointer-events:none;opacity:0}
  #jHud{position:absolute;top:0;left:0;right:0;display:flex;align-items:center;gap:6px;padding:8px 10px;pointer-events:none;z-index:5}
  .jChip{background:rgba(15,23,42,.72);border:2px solid rgba(255,255,255,.14);border-radius:999px;padding:4px 10px;font-weight:900;font-size:14px;backdrop-filter:blur(4px);white-space:nowrap}
  #jScore{transition:transform .08s}#jScore.bump{transform:scale(1.35);color:#fde047}
  #jCombo{opacity:0;transition:opacity .2s;color:#fb923c}
  #jHud .sp{flex:1}
  .jBtn{pointer-events:auto;flex:none;width:36px;height:36px;border-radius:12px;border:2px solid rgba(255,255,255,.18);background:rgba(15,23,42,.72);color:#fff;font-size:18px;cursor:pointer}
  .jOv{position:absolute;inset:0;z-index:10;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:28px;background:radial-gradient(ellipse at center,rgba(15,23,42,.9),rgba(2,6,23,.97))}
  .jOv.hide{display:none}
  .jTitle{font-size:clamp(30px,9vw,46px);font-weight:900;margin:0 0 8px;line-height:1.15;text-shadow:0 4px 0 rgba(0,0,0,.45),0 0 24px var(--accent);animation:jBob 2.2s ease-in-out infinite}
  @keyframes jBob{50%{transform:translateY(-6px) rotate(-1deg)}}
  .jDesc{color:#cbd5e1;font-size:16px;margin:0 0 14px;line-height:1.5}
  .jHow{list-style:none;padding:12px 16px;margin:0 0 6px;background:rgba(255,255,255,.06);border-radius:14px;font-size:15px;line-height:1.8;text-align:left}
  .jBy{color:#94a3b8;font-size:13px;margin-top:10px}
  .jGo{margin-top:16px;padding:15px 44px;font-size:21px;font-weight:900;border:none;border-radius:16px;background:var(--accent);color:#1e1b4b;cursor:pointer;box-shadow:0 6px 0 rgba(0,0,0,.35);animation:jPulse 1.1s ease-in-out infinite}
  .jGo:active{transform:translateY(4px);box-shadow:0 2px 0 rgba(0,0,0,.35)}
  @keyframes jPulse{50%{transform:scale(1.06)}}
  .jBig{font-size:64px;font-weight:900;text-shadow:0 6px 0 rgba(0,0,0,.4)}
  .jStars{font-size:44px;letter-spacing:6px;margin:6px 0}
  .jStars span{display:inline-block;opacity:.18;transform:scale(.6);transition:all .35s cubic-bezier(.3,1.8,.5,1)}
  .jStars span.on{opacity:1;transform:scale(1)}
  .jNew{display:inline-block;background:#facc15;color:#422006;font-weight:900;border-radius:999px;padding:3px 12px;font-size:14px;margin-top:6px;animation:jPulse .8s infinite}
  #jCount{position:absolute;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;pointer-events:none;font-size:110px;font-weight:900;text-shadow:0 8px 0 rgba(0,0,0,.4)}
  @media (max-width:440px){#jBest{display:none}}
  #jUpd{position:absolute;bottom:10px;left:0;right:0;color:#fde68a;font-size:13px}`;
  function buildDom(cfg) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    document.documentElement.style.setProperty('--accent', cfg.theme.accent);
    const how = (cfg.howto || []).map((h) => `<li>${h}</li>`).join('');
    document.body.insertAdjacentHTML('afterbegin', `
    <div id="jWrap">
      <canvas id="jCanvas"></canvas>
      <div id="jVignette"></div>
      <div id="jHud" style="display:none">
        <div class="jChip">⭐ <span id="jScore">0</span></div>
        <div class="jChip" id="jLives"></div>
        <div class="jChip" id="jCombo">🔥 x1</div>
        <div class="sp"></div>
        <div class="jChip" id="jBest">최고 0</div>
        <button class="jBtn" id="jPause" aria-label="일시정지">⏸</button>
        <button class="jBtn" id="jMute" aria-label="소리">${muted ? '🔇' : '🔊'}</button>
      </div>
      <div id="jCount"></div>
      <div class="jOv" id="jStart">
        <div class="jTitle">${cfg.title}</div>
        <p class="jDesc">${cfg.desc || ''}</p>
        ${how ? `<ul class="jHow">${how}</ul>` : ''}
        <button class="jGo" id="jGo">▶ 시작하기</button>
        <div class="jBy">만든 사람: ${cfg.author || ''}</div>
        ${cfg.update_note ? `<div id="jUpd">${cfg.update_note}</div>` : ''}
      </div>
      <div class="jOv hide" id="jPaused">
        <div class="jBig">⏸</div><p class="jDesc">잠깐 쉬는 중이에요</p>
        <button class="jGo" id="jResume">▶ 계속하기</button>
      </div>
      <div class="jOv hide" id="jEnd">
        <div class="jTitle" id="jEndTitle">게임 끝!</div>
        <div class="jStars" id="jStarRow"><span>⭐</span><span>⭐</span><span>⭐</span></div>
        <div class="jBig" id="jEndScore">0</div>
        <p class="jDesc" id="jEndMsg"></p>
        <div id="jNewBest"></div>
        <button class="jGo" id="jRetry">↻ 다시 하기</button>
      </div>
    </div>`);
  }

  /* ---------------------------------------------------------- 점수 · 콤보 · 목숨 */
  let best = 0, comboT = 0;
  J.state = 'title';          // title → count → play → pause → end
  J.score = 0; J.combo = 0; J.lives = 3;
  function hud() {
    $('jScore').textContent = Math.floor(J.score);
    $('jLives').textContent = J.maxLives > 0 ? '❤️'.repeat(Math.max(0, J.lives)) + '🤍'.repeat(Math.max(0, J.maxLives - J.lives)) : '';
    $('jLives').style.display = J.maxLives > 0 ? '' : 'none';
    $('jBest').textContent = '최고 ' + best;
    const c = $('jCombo'); c.textContent = '🔥 x' + J.mult().toFixed(1); c.style.opacity = J.combo >= 3 ? 1 : 0;
  }
  J.mult = () => 1 + Math.min(J.combo, 20) * 0.1;
  // 점수 올리기: 콤보 배율 + 떠오르는 숫자 + HUD 튀기기. x,y 를 주면 그 자리에서 숫자가 뜸.
  J.addScore = (n, x, y, o = {}) => {
    const gain = Math.round(n * (o.noCombo ? 1 : J.mult()));
    J.score += gain;
    if (!o.noCombo) { J.combo++; comboT = 2.2; if (J.combo >= 3) J.sfx.combo(J.combo); }
    if (x !== undefined) J.pop(x, y, '+' + gain, { color: J.combo >= 5 ? '#fb923c' : '#fde047', size: 20 + Math.min(J.combo, 10) });
    const s = $('jScore'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump');
    setTimeout(() => s.classList.remove('bump'), 90);
    hud();
    return gain;
  };
  J.breakCombo = () => { J.combo = 0; hud(); };
  // 다쳤을 때: 빨간 비네트 + 흔들림 + 진동 + 소리. 목숨이 0이 되면 게임 끝.
  J.hurt = (msg) => {
    if (J.invuln > 0) return false;
    J.lives--; J.invuln = 1.0; J.combo = 0;
    J.flash('hurt', 1); J.shake(0.8); J.hitstop(0.08); J.vibrate(80); J.sfx.hurt();
    hud();
    if (J.lives <= 0) J.gameOver(msg || '다음엔 더 잘할 수 있어요!');
    return true;
  };
  J.heal = (n = 1) => { J.lives = Math.min(J.maxLives, J.lives + n); J.flash('gold', 0.6); J.sfx.power(); hud(); };
  J.invuln = 0;

  /* ---------------------------------------------------------- 루프 · 장면 */
  let cfg = null, last = 0, canvas, dpr = 1;
  J.t = 0; J.dt = 0;
  function resize() {
    const r = $('jWrap').getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    J.W = r.width; J.H = r.height;
    canvas.width = Math.round(J.W * dpr); canvas.height = Math.round(J.H * dpr);
    cfg && cfg.resize && cfg.resize(J.W, J.H);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (J.state === 'pause') dt = 0;
    J.dt = dt;
    stepTweens(dt);
    if (fx.hitstop > 0) { fx.hitstop -= dt; dt = 0; }
    J.t += dt;
    if (J.state === 'play') {
      J.invuln = Math.max(0, J.invuln - dt);
      if (comboT > 0 && (comboT -= dt) <= 0 && J.combo) { J.combo = 0; hud(); }
      cfg.update(dt);
    } else if (cfg.idle) cfg.idle(dt);
    stepParts(J.dt);
    fx.shake = Math.max(0, fx.shake - J.dt * 1.6);
    fx.flash = Math.max(0, fx.flash - J.dt * 2.2);
    fx.zoom += (1 - fx.zoom) * Math.min(1, J.dt * 10);
    // 그리기
    const ctx = J.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sh = fx.shake * fx.shake * 14;
    ctx.translate(J.W / 2 + J.rand(-sh, sh), J.H / 2 + J.rand(-sh, sh));
    ctx.scale(fx.zoom, fx.zoom);
    ctx.translate(-J.W / 2, -J.H / 2);
    cfg.draw(ctx);
    drawParts(ctx);
    $('jVignette').style.opacity = fx.flash;
    $('jVignette').style.background = `radial-gradient(ellipse at center,rgba(${fx.flashColor},0) 35%,rgba(${fx.flashColor},.8) 100%)`;
    input.hit = {}; input.pointer.tapped = false;
  }
  function countdown(done) {
    J.state = 'count';
    const el = $('jCount');
    let n = 3;
    const step = () => {
      if (n === 0) { el.textContent = 'GO!'; J.sfx.count(true); setTimeout(() => { el.textContent = ''; done(); }, 450); return; }
      el.textContent = n; el.animate([{ transform: 'scale(2)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 300, easing: 'cubic-bezier(.3,1.6,.5,1)' });
      J.sfx.count(false); n--; setTimeout(step, 550);
    };
    step();
  }
  J.begin = () => {
    unlockAudio(); J.sfx.click();
    $('jStart').classList.add('hide'); $('jEnd').classList.add('hide');
    $('jHud').style.display = '';
    J.score = 0; J.combo = 0; J.lives = J.maxLives = cfg.lives ?? 3; J.invuln = 0;
    parts.length = 0; pops.length = 0;
    cfg.init();
    hud();
    const music = () => (cfg.sound || {}).bgm && J.bgm(cfg.sound.bgm);
    if (cfg.countdown === false) { J.state = 'play'; music(); }
    else countdown(() => { J.state = 'play'; music(); });
  };
  J.pause = (on) => {
    if (J.state !== 'play' && J.state !== 'pause') return;
    J.state = on ? 'pause' : 'play';
    $('jPaused').classList.toggle('hide', !on);
  };
  function finish(title, msg, won) {
    if (J.state === 'end') return;
    J.state = 'end';
    J.stopBgm();
    const sc = Math.floor(J.score), isBest = sc > best;
    if (isBest) { best = sc; localStorage.setItem('juice_best_' + cfg.id, best); }
    hud();
    (won ? J.sfx.win : J.sfx.lose)();
    if (won || isBest) J.confetti();
    setTimeout(() => {
      $('jEndTitle').textContent = title;
      $('jEndMsg').textContent = msg || '';
      $('jNewBest').innerHTML = isBest && sc > 0 ? '<span class="jNew">🏆 새 최고 기록!</span>' : `최고 기록 ${best}`;
      $('jEnd').classList.remove('hide');
      const th = cfg.stars || [Infinity, Infinity, Infinity];
      const got = won ? Math.max(1, th.filter((t) => sc >= t).length) : th.filter((t) => sc >= t).length;
      [...$('jStarRow').children].forEach((s, i) => { s.classList.remove('on'); setTimeout(() => { if (i < got) { s.classList.add('on'); J.sfx.coin(); } }, 300 + i * 260); });
      $('jStarRow').style.display = cfg.stars ? '' : 'none';
      const el = $('jEndScore'), t0 = performance.now();
      (function roll(now) { const k = Math.min(1, (now - t0) / 700); el.textContent = Math.floor(sc * J.ease.outCubic(k)); if (k < 1) requestAnimationFrame(roll); })(t0);
    }, won ? 600 : 900);
  }
  J.gameOver = (msg) => { J.shake(1); finish('게임 끝!', msg, false); };
  J.win = (msg) => { J.flash('gold', 1); finish('성공! 🎉', msg, true); };

  J.start = (c) => {
    cfg = c;
    cfg.theme = Object.assign({ bg1: '#0f172a', bg2: '#312e81', accent: '#facc15' }, cfg.theme || {});
    J.theme = cfg.theme;
    J.setSfxStyle((cfg.sound || {}).sfx);
    document.title = cfg.title;
    buildDom(cfg);
    for (const k in cfg.sprites || {}) if (cfg.sprites[k]) { const im = new Image(); im.src = cfg.sprites[k]; imgs[k] = im; }
    best = Number(localStorage.getItem('juice_best_' + cfg.id) || 0);
    canvas = $('jCanvas'); J.ctx = canvas.getContext('2d'); J.canvas = canvas;
    resize(); addEventListener('resize', resize);
    // 입력
    addEventListener('keydown', (e) => {
      if (!input.keys[e.key]) input.hit[e.key] = true;
      input.keys[e.key] = true;
      if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
      if (e.key === 'p' || e.key === 'Escape') J.pause(J.state === 'play');
      if ((e.key === ' ' || e.key === 'Enter') && J.state === 'title') J.begin();
    });
    addEventListener('keyup', (e) => { input.keys[e.key] = false; });
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    let joyO = null;
    canvas.addEventListener('pointerdown', (e) => {
      unlockAudio();
      const p = pos(e); Object.assign(input.pointer, p, { down: true, tapped: true });
      joyO = p; input.joy = { x: 0, y: 0, on: false };
      cfg.tap && J.state === 'play' && cfg.tap(p.x, p.y);
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = pos(e); input.pointer.x = p.x; input.pointer.y = p.y;
      if (input.pointer.down && joyO && cfg.joystick !== false) {
        const dx = p.x - joyO.x, dy = p.y - joyO.y, d = Math.hypot(dx, dy);
        if (d > 8) input.joy = { x: clamp(dx / 50, -1, 1), y: clamp(dy / 50, -1, 1), on: true };
      }
    });
    addEventListener('pointerup', () => { input.pointer.down = false; input.joy = { x: 0, y: 0, on: false }; joyO = null; });
    $('jGo').onclick = J.begin; $('jRetry').onclick = J.begin;
    $('jPause').onclick = () => J.pause(J.state === 'play');
    $('jResume').onclick = () => J.pause(false);
    $('jMute').onclick = () => { unlockAudio(); J.setMuted(!muted); };
    document.addEventListener('visibilitychange', () => { if (document.hidden) J.pause(true); });
    cfg.init();                                   // 시작 화면 뒤에도 게임 배경이 보이게 미리 준비
    requestAnimationFrame((n) => { last = n; frame(n); });
  };
})();
