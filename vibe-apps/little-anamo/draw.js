// 리틀 아나모 · 내 그림판
// 붓·지우개·페인트통, 굵기, 색, 되돌리기·다시 하기, 레이어(추가·지우기·순서·숨기기)
// 레이어를 통째로 저장해서 나중에 다시 열어 고칠 수 있다. 저장은 mypics.js가 맡는다
// 게임 쪽은 Draw.setup({T, maxLen, dictRef, onChange, toast})로 이어 준다
(function () {
  const MP = window.MyPics, DOC = MP.DOC, MAXL = 5, HIST = 40;
  let H = null; // setup으로 받는 게임 쪽 도구
  const T = (k, v) => H.T(k, v);
  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e };
  const btn = (cls, label, icon, fn) => {
    const b = el('button', 'dbtn ' + (cls || '')); b.type = 'button';
    if (icon) b.insertAdjacentHTML('beforeend', ICON[icon]);
    if (label) b.append(el('span', '', label));
    if (fn) b.onclick = fn; return b;
  };
  const ICON = {
    brush: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20c3 0 5-1.5 5-4a2.5 2.5 0 0 0-5 0c0 1.5-1 2.5-2 3"/><path d="M9.5 14.5 20 4"/><path d="m16 8 2 2"/></svg>',
    eraser: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 20H8.5l-4.2-4.3a1.5 1.5 0 0 1 0-2.1L14 4l6 6-8.5 8.5"/><path d="m9 9 6 6"/></svg>',
    fill: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7-7 7z"/><path d="M5 12h14"/><path d="M20 16s2 2.2 2 3.5a2 2 0 0 1-4 0c0-1.3 2-3.5 2-3.5"/></svg>',
    undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>',
    redo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/></svg>',
    clear: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/></svg>',
    fit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.8M6.3 6.3C3.6 8.1 2 12 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.7-1.3"/></svg>',
    up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    layers: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></svg>'
  };
  const COLORS = ['#2b2420', '#ffffff', '#8a8580', '#8b5a2b', '#e23b3b', '#f58a1f', '#f7d038', '#9ad04f', '#2f9e44', '#4cc3f0', '#2f6fdb', '#23307a', '#8e4ec6', '#f58fb8', '#f6d3b3', '#e8c48f'];

  // ---------- 모양 ----------
  const CSS = `
.dov{position:fixed;inset:0;z-index:20;background:light-dark(#efe6d6,#1b1f2b);display:grid;grid-template-rows:auto minmax(0,1fr);font:15px/1.4 "BinggraeB","Gowun Dodum",sans-serif;color:var(--ink)}
.dtop{display:flex;gap:8px;align-items:center;padding:8px 10px;background:var(--card);border-bottom:2px solid var(--line)}
.dtop .dword{flex:1;max-width:260px;font:18px "Isamanru",sans-serif;min-height:44px;padding:6px 12px;border-radius:12px;border:2.5px solid #7a4f2c;background:#fffdf7;color:#3a2c2a}
.dtop .dlen{font-size:13px;color:var(--soft);white-space:nowrap}
.dtop .sp{flex:1}
.dmain{display:grid;grid-template-columns:auto minmax(0,1fr) 250px;min-height:0}
.dtools{display:flex;flex-direction:column;gap:6px;padding:8px;background:var(--card);border-right:2px solid var(--line);overflow:auto;width:150px}
.dwrap{position:relative;min-width:0;min-height:0;overflow:hidden;touch-action:none}
.dwrap canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.dtip{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);margin:0;max-width:calc(100% - 24px);background:rgba(255,250,242,.94);color:#4a3d35;border:1.5px solid #e6d2b5;border-radius:12px;padding:5px 12px;font-size:14px;text-align:center;pointer-events:none;transition:opacity .3s}
.dside{display:flex;flex-direction:column;gap:8px;padding:8px;background:var(--card);border-left:2px solid var(--line);overflow:auto}
.dside h3{display:flex;align-items:center;justify-content:space-between;margin:0;font:400 17px/1.2 "Isamanru",sans-serif}
.dbtn{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:44px;min-width:44px;padding:4px 8px;border-radius:12px;border:2px solid #b89a78;background:#fffaf0;color:#5a3a1e;font:14px/1.1 "BinggraeB",sans-serif;white-space:nowrap}
.dbtn svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.dbtn[aria-pressed=true]{background:#ffd27a;border-color:#8a4a12;color:#4a2406;box-shadow:inset 0 2px 4px rgba(0,0,0,.15)}
.dbtn:disabled{opacity:.4;cursor:default}
.dbtn.main{background:linear-gradient(#ffd27a,#f6a23a);border-color:#8a4a12;color:#4a2406;font:17px "Isamanru",sans-serif;padding:4px 16px}
.dtools .dbtn{justify-content:flex-start;width:100%}
.dgrp{display:flex;flex-direction:column;gap:6px;padding-bottom:6px;border-bottom:1.5px dashed var(--line)}
.dgrp:last-child{border-bottom:0}
.drow{display:flex;gap:6px}
.drow .dbtn{flex:1;padding:4px}
.dsize{display:flex;flex-direction:column;align-items:center;gap:4px}
.dsize input{width:100%;accent-color:#f6a23a;min-height:30px}
.ddot{display:grid;place-items:center;width:64px;height:64px}
.ddot i{display:block;border-radius:50%;background:#2b2420;border:1px solid rgba(0,0,0,.25)}
.dsw{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
.dsw button{width:100%;aspect-ratio:1;min-height:0;border-radius:50%;border:2px solid rgba(0,0,0,.2);padding:0}
.dsw button[aria-pressed=true]{outline:3px solid #f6a23a;outline-offset:1px;border-color:#fff}
.dpick{display:flex;align-items:center;gap:6px;font-size:13px}
.dpick input{width:44px;height:36px;border:0;padding:0;background:none}
.dlay{display:flex;flex-direction:column;gap:6px}
.dl{display:grid;grid-template-columns:36px 44px minmax(0,1fr);min-width:0;grid-template-rows:auto auto;gap:4px 6px;align-items:center;padding:6px;border:2px solid var(--line);border-radius:12px;background:var(--say);cursor:pointer}
.dl.on{border-color:#f6a23a;background:light-dark(#fff3dc,#3a3122)}
.dl.off canvas{opacity:.35}
.dl canvas{grid-row:1/3;grid-column:2;width:44px;height:44px;border-radius:6px;border:1px solid var(--line);background:#fff}
.dl .eye{grid-row:1/3;min-width:36px;width:36px;padding:0}
.dl .nmw{grid-column:3;display:flex;gap:5px;align-items:center;min-width:0}
.dl .kind{flex:none;min-width:34px;height:30px;padding:0 6px;border-radius:9px;font:13px/1 "Isamanru",sans-serif;border:2px solid}
.k-line.kind{background:#2b2420;color:#fff6e4;border-color:#2b2420}
.k-color.kind{background:linear-gradient(135deg,#ffd27a,#f58fb8 55%,#9fd6f5);color:#4a2406;border-color:#c07a2a}
.dadds{display:flex;gap:6px}.dadds .dbtn{min-width:0;padding:4px 9px}
.dadds .k-line{border-color:#2b2420}.dadds .k-color{border-color:#c07a2a}
.dl.k-line-row{border-left:6px solid #2b2420}.dl.k-color-row{border-left:6px solid #f2a541}
.dl .nm{font:14px "BinggraeB",sans-serif;min-height:30px;padding:2px 6px;border-radius:8px;border:1.5px solid transparent;background:transparent;color:inherit;width:100%}
.dl.on .nm{border-color:var(--line);background:#fffdf7;color:#3a2c2a}
.dl .ops{grid-column:3;display:flex;gap:4px}
.dl .ops .dbtn{min-height:32px;min-width:0;padding:0;border-radius:8px;flex:1}
.dl .ops svg{width:18px;height:18px}
.dlhelp{font-size:13px;color:var(--soft);margin:0}
.ddlg{position:absolute;inset:0;display:grid;place-items:center;padding:16px;background:rgba(30,20,10,.35);z-index:2}
.ddlg .box{background:var(--card);border-radius:20px;padding:20px;width:min(440px,100%);max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:10px;box-shadow:0 12px 40px rgba(40,25,10,.3)}
.ddlg h3{margin:0;font:400 20px/1.25 "Isamanru",sans-serif}
.ddlg p{margin:0}
.ddlg .pv{display:flex;gap:10px;justify-content:center}
.ddlg .pv figure{margin:0;text-align:center;font-size:13px;color:var(--soft)}
.ddlg .pv img{width:96px;height:96px;object-fit:contain;border-radius:12px;border:1.5px solid var(--line);background:#fff}
.ddlg .opt{display:flex;flex-direction:column;align-items:stretch;gap:2px;text-align:left;min-height:52px;padding:8px 14px;border-radius:14px;border:2px solid #b89a78;background:#fffaf0;color:#5a3a1e}
.ddlg .opt b{font:400 16px "Isamanru",sans-serif}
.ddlg .opt small{font-size:13px;color:#7d6b5f}
.ddlg .opt.main{background:linear-gradient(#ffe3a6,#ffd27a);border-color:#8a4a12}
.ddlg input{font:17px "BinggraeB",sans-serif;min-height:44px;padding:6px 12px;border-radius:12px;border:2px solid #b89a78;background:#fffdf7;color:#3a2c2a}
.ddlg .err{color:var(--acc2);font-size:14px}
.ddlg .row2{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
/* 내 그림 목록 */
#mine{z-index:6!important}
.mstat{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;padding:10px 14px;border-radius:14px;background:light-dark(#fff3dc,#3a3122);border:1.5px solid var(--line)}
.mstat p{margin:0}
.mtix{display:flex;gap:4px}
.mtix i{width:18px;height:18px;border-radius:50%;border:2px solid #8a4a12;background:transparent}
.mtix i.on{background:#f6a23a}
.mgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.mcard{border:1.5px solid var(--line);border-radius:14px;overflow:hidden;display:flex;flex-direction:column;background:var(--say)}
.mcard img{width:100%;aspect-ratio:1;object-fit:contain;background:#fff;display:block}
.mcard>div{padding:6px 8px 8px;display:flex;flex-direction:column;gap:6px}
.mcard b{font:400 19px/1.15 "Isamanru",sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mcard b small{font:12px "BinggraeB",sans-serif;color:var(--soft);margin-left:4px}
.mcard .row{flex-wrap:nowrap;gap:6px}.mcard .row .btn{flex:1;min-height:36px;padding:4px 6px;font-size:14px;border-radius:12px}
.badge{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 6px;margin-left:6px;border-radius:11px;background:#9a3a5a;color:#fff;font:13px/1 sans-serif;vertical-align:1px}
/* 태블릿 세로·휴대폰: 도구는 아래 한 줄, 레이어는 그 아래 */
@media (max-width:860px){
  .dmain{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto auto}
  .dwrap{grid-row:1}.dtools{grid-row:2}.dside{grid-row:3}
  .dtools{flex-direction:row;width:auto;border-right:0;border-top:2px solid var(--line);overflow-x:auto;overflow-y:hidden;padding:6px}
  .dtools .dgrp{flex-direction:row;border-bottom:0;border-right:1.5px dashed var(--line);padding:0 6px 0 0;align-items:center;flex:none}
  .dtools .dbtn{width:auto}
  .dtools .dbtn span{display:none}
  .dsize{flex-direction:row;width:150px}.ddot{width:40px;height:40px}
  .dsw{grid-template-columns:repeat(8,30px)}.dsw button{width:30px;height:30px}
  .dside{border-left:0;border-top:2px solid var(--line);flex-direction:row;align-items:stretch;overflow-x:auto;padding:6px;max-height:none}
  .dside h3{flex-direction:column;justify-content:center;gap:4px;font-size:14px}
  .dlay{flex-direction:row}
  .dl{width:200px;flex:none}
  .dlhelp{display:none}
  .dside h3{flex:none}.dadds{flex-direction:column;gap:4px}.dadds .dbtn{min-height:36px;padding:2px 8px}
  .dl{width:230px}
}
@media (min-width:600px) and (max-width:860px){.dtools{flex-wrap:wrap;overflow:visible;row-gap:6px}}
@media (max-width:520px){.dtop .dlen{display:none}.dtop .dword{min-width:0}.dl{width:210px}}
`;

  // ---------- 상태 ----------
  let ov, wrap, view, vx, wordIn, lenNote, tipEl, sizeIn, dotI, swBox, pickIn, layBox, undoB, redoB, dlg;
  let layers = [], active = 0, tool = 'brush', color = COLORS[0], sizes = { brush: 10, eraser: 26 };
  let hist = [], fut = [], dirty = false, editing = null, isNew = false;
  let vs = 1, ox = 0, oy = 0, dpr = 1, hover = null;
  let built = false, tipTimer = 0;

  // kind: 'line'(선) | 'color'(색). 선 조각(매달기·막대·그림자·유리·구슬)은 선 레이어만 모아 만든다
  function mkLayer(name, kind) {
    const c = document.createElement('canvas'); c.width = c.height = DOC;
    return { cv: c, ctx: c.getContext('2d', { willReadFrequently: true }), name, hidden: false, kind: kind === 'line' ? 'line' : 'color' };
  }

  // ---------- 화면 짓기 ----------
  function build() {
    if (built) return; built = true;
    const st = el('style'); st.textContent = CSS; document.head.append(st);
    ov = el('div', 'dov'); ov.id = 'drawOv'; ov.hidden = true; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    // 위: 닫기 · 낱말 · 저장
    const top = el('div', 'dtop');
    wordIn = el('input', 'dword'); wordIn.type = 'text'; wordIn.autocomplete = 'off';
    wordIn.addEventListener('input', () => { updLen(); dirty = true });
    lenNote = el('span', 'dlen');
    top.append(btn('', T('dClose'), null, tryClose), wordIn, lenNote, el('span', 'sp'), btn('main', T('dSave'), null, save));
    // 왼쪽(좁으면 아래): 도구
    const tools = el('div', 'dtools');
    const g1 = el('div', 'dgrp');
    for (const [k, lab] of [['brush', 'dBrush'], ['eraser', 'dEraser'], ['fill', 'dFill']]) {
      const b = btn('', T(lab), k, () => setTool(k)); b.dataset.tool = k; b.title = T(lab) + ' (' + { brush: 'B', eraser: 'E', fill: 'G' }[k] + ')'; g1.append(b);
    }
    const g2 = el('div', 'dgrp dsize');
    const dot = el('div', 'ddot'); dotI = el('i'); dot.append(dotI);
    sizeIn = el('input'); sizeIn.type = 'range'; sizeIn.min = 2; sizeIn.max = 64; sizeIn.setAttribute('aria-label', T('dSize'));
    sizeIn.oninput = () => { if (tool !== 'fill') sizes[tool] = +sizeIn.value; updDot() };
    g2.append(dot, sizeIn);
    const g3 = el('div', 'dgrp');
    swBox = el('div', 'dsw');
    for (const c of COLORS) { const b = el('button'); b.type = 'button'; b.style.background = c; b.dataset.c = c; b.setAttribute('aria-label', c); b.onclick = () => setColor(c); swBox.append(b) }
    const pk = el('label', 'dpick'); pickIn = el('input'); pickIn.type = 'color'; pickIn.oninput = () => setColor(pickIn.value); pk.append(pickIn, el('span', '', T('dMore')));
    g3.append(swBox, pk);
    const g4 = el('div', 'dgrp');
    const r1 = el('div', 'drow');
    undoB = btn('', '', 'undo', undo); undoB.title = T('dUndo') + ' (Ctrl+Z)'; undoB.setAttribute('aria-label', T('dUndo'));
    redoB = btn('', '', 'redo', redo); redoB.title = T('dRedo') + ' (Ctrl+Y)'; redoB.setAttribute('aria-label', T('dRedo'));
    r1.append(undoB, redoB);
    g4.append(r1, btn('', T('dClear'), 'clear', clearLayer), btn('', T('dFit'), 'fit', () => { fit(); render() }));
    tools.append(g1, g2, g3, g4);
    // 가운데: 그림 종이
    wrap = el('div', 'dwrap'); view = el('canvas'); vx = view.getContext('2d'); tipEl = el('p', 'dtip'); tipEl.setAttribute('role', 'status');
    wrap.append(view, tipEl);
    // 오른쪽(좁으면 아래): 레이어
    const side = el('div', 'dside');
    const h = el('h3'); h.append(el('span', '', T('dLayers')));
    const adds = el('div', 'dadds');
    for (const k of ['line', 'color']) { const b = btn('k-' + k, T(k === 'line' ? 'dKindLine' : 'dKindColor'), 'plus', () => addLayer(k)); b.dataset.add = k; b.setAttribute('aria-label', T(k === 'line' ? 'dAddLine' : 'dAddColor')); b.title = T(k === 'line' ? 'dAddLine' : 'dAddColor'); adds.append(b) }
    h.append(adds);
    layBox = el('div', 'dlay');
    side.append(h, layBox, el('p', 'dlhelp', T('dLayerHelp')));
    const main = el('div', 'dmain'); main.append(tools, wrap, side);
    ov.append(top, main);
    document.body.append(ov);

    new ResizeObserver(() => { const fresh = !view.width; sizeView(); if (fresh) fit(); render() }).observe(wrap);
    wrap.addEventListener('pointerdown', pDown);
    wrap.addEventListener('pointermove', pMove);
    wrap.addEventListener('pointerup', pUp);
    wrap.addEventListener('pointercancel', pUp);
    wrap.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { hover = null; render() } });
    wrap.addEventListener('wheel', onWheel, { passive: false });
    wrap.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('keydown', onKey, true);
  }

  function updLen() { const n = [...wordIn.value.trim()].length; lenNote.textContent = T('dLen', { n, m: maxLen() }); lenNote.style.color = n > maxLen() ? 'var(--acc2)' : '' }
  const maxLen = () => (H.maxLen ? H.maxLen() : MAXL);

  function setTool(k) {
    tool = k;
    for (const b of ov.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === k);
    sizeIn.disabled = k === 'fill'; if (k !== 'fill') sizeIn.value = sizes[k];
    updDot();
    if (k === 'fill' && isLineLayer()) tip(T('dTipFill'), 4200);
  }
  function setColor(c) {
    color = c; for (const b of swBox.children) b.setAttribute('aria-pressed', b.dataset.c === c);
    if (/^#[0-9a-f]{6}$/i.test(c)) pickIn.value = c;
    if (tool === 'eraser') setTool('brush'); updDot();
  }
  function updDot() {
    const s = tool === 'fill' ? 22 : Math.max(3, Math.min(60, sizes[tool]));
    dotI.style.width = dotI.style.height = s + 'px';
    dotI.style.background = tool === 'eraser' ? 'repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/8px 8px' : color;
  }
  const isLineLayer = () => layers[active] && layers[active].kind === 'line';
  function tip(s, ms = 3000) { tipEl.textContent = s; tipEl.style.opacity = 1; clearTimeout(tipTimer); if (ms) tipTimer = setTimeout(() => { tipEl.style.opacity = 0 }, ms) }

  // ---------- 화면 맞춤·그리기 ----------
  function sizeView() {
    dpr = Math.min(2, devicePixelRatio || 1);
    const w = wrap.clientWidth, h = wrap.clientHeight;
    view.width = Math.max(1, Math.round(w * dpr)); view.height = Math.max(1, Math.round(h * dpr));
  }
  function fit() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    vs = Math.max(.1, Math.min(w, h) * .94 / DOC); ox = (w - DOC * vs) / 2; oy = (h - DOC * vs) / 2;
  }
  let raf = 0;
  function render() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint() }) }
  function paint() {
    if (!view.width) return;
    vx.setTransform(dpr, 0, 0, dpr, 0, 0);
    vx.clearRect(0, 0, view.width, view.height);
    // 종이
    vx.save(); vx.shadowColor = 'rgba(60,35,15,.25)'; vx.shadowBlur = 12; vx.shadowOffsetY = 3;
    vx.fillStyle = '#ffffff'; vx.fillRect(ox, oy, DOC * vs, DOC * vs); vx.restore();
    vx.imageSmoothingEnabled = vs < 2;
    for (const L of layers) if (!L.hidden) vx.drawImage(L.cv, ox, oy, DOC * vs, DOC * vs);
    vx.strokeStyle = 'rgba(122,79,44,.35)'; vx.lineWidth = 1; vx.strokeRect(ox + .5, oy + .5, DOC * vs - 1, DOC * vs - 1);
    // 붓 크기 미리보기(마우스)
    if (hover && tool !== 'fill' && !stroke) {
      const r = sizes[tool] / 2 * vs; vx.beginPath(); vx.arc(hover.x, hover.y, Math.max(1.5, r), 0, Math.PI * 2);
      vx.strokeStyle = 'rgba(0,0,0,.55)'; vx.lineWidth = 1.5; vx.stroke(); vx.strokeStyle = 'rgba(255,255,255,.8)'; vx.lineWidth = .75; vx.stroke();
    }
  }
  function toDoc(e) { const r = wrap.getBoundingClientRect(); return { x: (e.clientX - r.left - ox) / vs, y: (e.clientY - r.top - oy) / vs, sx: e.clientX - r.left, sy: e.clientY - r.top } }

  // ---------- 손가락·펜·마우스 ----------
  const pts = new Map(); let stroke = null, pinch = null, pan = null, spaceDown = false;
  function pDown(e) {
    if (dlg) return;
    wrap.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, toDoc(e));
    // 두 손가락: 확대·이동. 방금 시작한 획은 없던 일로
    if (pts.size === 2) {
      if (stroke) { if (stroke.n < 12 && performance.now() - stroke.t0 < 300) cancelStroke(); else endStroke() }
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy), cx: (a.sx + b.sx) / 2, cy: (a.sy + b.sy) / 2, vs, ox, oy };
      return;
    }
    if (pts.size > 2) return;
    if (e.button === 1 || e.button === 2 || spaceDown) { pan = { x: e.clientX, y: e.clientY, ox, oy }; return }
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const p = toDoc(e), L = layers[active];
    if (L.hidden) { tip(T('dHiddenLayer')); return }
    if (tool === 'fill') { if (p.x >= 0 && p.y >= 0 && p.x < DOC && p.y < DOC) bucket(p.x | 0, p.y | 0); return }
    const before = L.ctx.getImageData(0, 0, DOC, DOC);
    stroke = { L, before, x0: p.x, y0: p.y, x1: p.x, y1: p.y, last: p, n: 0, t0: performance.now(), maxW: 0 };
    dab(p, e);
  }
  function pMove(e) {
    if (e.pointerType === 'mouse') { const r = wrap.getBoundingClientRect(); hover = { x: e.clientX - r.left, y: e.clientY - r.top }; if (!stroke) render() }
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, toDoc(e));
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.sx - b.sx, a.sy - b.sy), cx = (a.sx + b.sx) / 2, cy = (a.sy + b.sy) / 2;
      const ns = Math.max(.2, Math.min(12, pinch.vs * d / Math.max(1, pinch.d)));
      // 처음 두 손가락 가운데에 있던 종이 점이 지금 가운데에 오도록
      const dx = (pinch.cx - pinch.ox) / pinch.vs, dy = (pinch.cy - pinch.oy) / pinch.vs;
      vs = ns; ox = cx - dx * ns; oy = cy - dy * ns; render(); return;
    }
    if (pan) { ox = pan.ox + e.clientX - pan.x; oy = pan.oy + e.clientY - pan.y; render(); return }
    if (!stroke) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ce of (evs.length ? evs : [e])) segment(toDoc(ce), ce);
    render();
  }
  function pUp(e) {
    pts.delete(e.pointerId);
    if (pinch) { if (pts.size < 2) pinch = null; return }
    if (pan) { pan = null; return }
    if (stroke) endStroke();
  }
  function width(e) { const base = sizes[tool]; return e.pointerType === 'pen' && e.pressure > 0 ? Math.max(1, base * (.25 + .75 * e.pressure)) : base }
  function prep(ctx) {
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.strokeStyle = ctx.fillStyle = color; ctx.lineCap = ctx.lineJoin = 'round';
  }
  function grow(s, p, w) { s.x0 = Math.min(s.x0, p.x); s.y0 = Math.min(s.y0, p.y); s.x1 = Math.max(s.x1, p.x); s.y1 = Math.max(s.y1, p.y); s.maxW = Math.max(s.maxW, w) }
  function dab(p, e) {
    const s = stroke, c = s.L.ctx, w = width(e); prep(c);
    c.beginPath(); c.arc(p.x, p.y, w / 2, 0, Math.PI * 2); c.fill(); c.globalCompositeOperation = 'source-over';
    grow(s, p, w); render();
  }
  function segment(p, e) {
    const s = stroke, c = s.L.ctx, w = width(e); prep(c);
    c.lineWidth = w; c.beginPath(); c.moveTo(s.last.x, s.last.y); c.lineTo(p.x, p.y); c.stroke(); c.globalCompositeOperation = 'source-over';
    s.last = p; s.n++; grow(s, p, w);
  }
  function cancelStroke() { stroke.L.ctx.putImageData(stroke.before, 0, 0); stroke = null; render() }
  function endStroke() {
    const s = stroke; stroke = null; const m = Math.ceil(s.maxW / 2) + 2;
    const x = Math.max(0, Math.floor(s.x0 - m)), y = Math.max(0, Math.floor(s.y0 - m)), x2 = Math.min(DOC, Math.ceil(s.x1 + m)), y2 = Math.min(DOC, Math.ceil(s.y1 + m));
    if (x2 <= x || y2 <= y) { render(); return }
    pushPx(s.L, x, y, crop(s.before, x, y, x2 - x, y2 - y), s.L.ctx.getImageData(x, y, x2 - x, y2 - y));
    render(); updThumbs();
  }
  function crop(full, x, y, w, h) {
    const out = new ImageData(w, h), a = full.data, b = out.data;
    for (let j = 0; j < h; j++) b.set(a.subarray(((y + j) * DOC + x) * 4, ((y + j) * DOC + x + w) * 4), j * w * 4);
    return out;
  }
  function onWheel(e) {
    e.preventDefault();
    const r = wrap.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const k = Math.exp(-e.deltaY * .0015), ns = Math.max(.2, Math.min(12, vs * k));
    ox = mx - (mx - ox) * ns / vs; oy = my - (my - oy) * ns / vs; vs = ns; render();
  }

  // ---------- 페인트통 ----------
  // 보이는 레이어를 모두 합친 모습에서 비슷한 색을 따라 번진다. 칠은 지금 레이어에 한다
  // 선 밑으로 2칸 더 번져서 선 가장자리에 흰 틈이 남지 않게 한다(빈 곳으로는 번지지 않음)
  function bucket(sx, sy) {
    const comp = document.createElement('canvas'); comp.width = comp.height = DOC;
    const cc = comp.getContext('2d', { willReadFrequently: true });
    for (const L of layers) if (!L.hidden) cc.drawImage(L.cv, 0, 0);
    const A = cc.getImageData(0, 0, DOC, DOC).data, N = DOC * DOC, o0 = (sy * DOC + sx) * 4;
    const r0 = A[o0], g0 = A[o0 + 1], b0 = A[o0 + 2], a0 = A[o0 + 3];
    const same = i => { const o = i * 4, a = A[o + 3]; if (a0 < 30) return a < 60; if (a < 30) return false; return Math.abs(A[o] - r0) + Math.abs(A[o + 1] - g0) + Math.abs(A[o + 2] - b0) + Math.abs(a - a0) < 90 };
    const fill = new Uint8Array(N), st = [sy * DOC + sx]; fill[st[0]] = 1;
    let x0 = sx, y0 = sy, x1 = sx, y1 = sy;
    while (st.length) {
      const i = st.pop(), x = i % DOC, y = (i - x) / DOC;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && !fill[i - 1] && same(i - 1)) { fill[i - 1] = 1; st.push(i - 1) }
      if (x < DOC - 1 && !fill[i + 1] && same(i + 1)) { fill[i + 1] = 1; st.push(i + 1) }
      if (y > 0 && !fill[i - DOC] && same(i - DOC)) { fill[i - DOC] = 1; st.push(i - DOC) }
      if (y < DOC - 1 && !fill[i + DOC] && same(i + DOC)) { fill[i + DOC] = 1; st.push(i + DOC) }
    }
    for (let k = 0; k < 2; k++) {
      const add = [];
      for (let y = Math.max(0, y0 - 1); y <= Math.min(DOC - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(DOC - 1, x1 + 1); x++) {
        const i = y * DOC + x; if (fill[i] || A[i * 4 + 3] < 40) continue;
        if ((x > 0 && fill[i - 1] === 1) || (x < DOC - 1 && fill[i + 1] === 1) || (y > 0 && fill[i - DOC] === 1) || (y < DOC - 1 && fill[i + DOC] === 1)) add.push(i);
      }
      for (const i of add) fill[i] = 2 + k;
      for (const i of add) fill[i] = 1;
      x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(DOC - 1, x1 + 1); y1 = Math.min(DOC - 1, y1 + 1);
    }
    const L = layers[active], w = x1 - x0 + 1, h = y1 - y0 + 1;
    const before = L.ctx.getImageData(x0, y0, w, h), after = new ImageData(new Uint8ClampedArray(before.data), w, h), d = after.data;
    const n = parseInt(color.slice(1), 16), cr = n >> 16 & 255, cg = n >> 8 & 255, cb = n & 255;
    let changed = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (fill[(y + y0) * DOC + x + x0]) { const o = (y * w + x) * 4; d[o] = cr; d[o + 1] = cg; d[o + 2] = cb; d[o + 3] = 255; changed++ }
    if (!changed) return;
    L.ctx.putImageData(after, x0, y0);
    pushPx(L, x0, y0, before, after); render(); updThumbs();
    if (isLineLayer()) tip(T('dTipFill'), 4200);
  }

  // ---------- 되돌리기 ----------
  const snapLayers = () => ({ list: layers.map(L => ({ L, hidden: L.hidden, name: L.name, kind: L.kind })), active });
  function applySnap(s) { layers = s.list.map(o => { o.L.hidden = o.hidden; o.L.name = o.name; o.L.kind = o.kind; return o.L }); active = Math.min(s.active, layers.length - 1) }
  function push(h) { hist.push(h); if (hist.length > HIST) hist.shift(); fut = []; dirty = true; updUndo() }
  function pushPx(L, x, y, b, a) { push({ k: 'px', L, x, y, b, a }) }
  function pushSt(b) { push({ k: 'st', b, a: snapLayers() }) }
  function undo() {
    const h = hist.pop(); if (!h) return;
    if (h.k === 'px') h.L.ctx.putImageData(h.b, h.x, h.y); else applySnap(h.b);
    fut.push(h); dirty = true; updUndo(); renderLayers(); render();
  }
  function redo() {
    const h = fut.pop(); if (!h) return;
    if (h.k === 'px') h.L.ctx.putImageData(h.a, h.x, h.y); else applySnap(h.a);
    hist.push(h); dirty = true; updUndo(); renderLayers(); render();
  }
  function updUndo() { undoB.disabled = !hist.length; redoB.disabled = !fut.length }
  function clearLayer() {
    const L = layers[active], b = L.ctx.getImageData(0, 0, DOC, DOC);
    if (!b.data.some((v, i) => i % 4 === 3 && v)) return;
    L.ctx.clearRect(0, 0, DOC, DOC); pushPx(L, 0, 0, b, L.ctx.getImageData(0, 0, DOC, DOC)); render(); updThumbs();
    tip(T('dCleared', { n: L.name }));
  }

  // ---------- 레이어 ----------
  const MAXLAY = 5;
  const kindName = (k, n) => T(k === 'line' ? 'dLineN' : 'dColorN', { n });
  function addLayer(kind) {
    kind = kind === 'line' ? 'line' : 'color';
    if (layers.length >= MAXLAY) { tip(T('dLayerMax', { n: MAXLAY })); return }
    const b = snapLayers(); let n = layers.filter(L => L.kind === kind).length + 1; const names = new Set(layers.map(L => L.name));
    while (names.has(kindName(kind, n))) n++;
    layers.splice(active + 1, 0, mkLayer(kindName(kind, n), kind)); active++;
    pushSt(b); renderLayers(); render();
  }
  function delLayer(i) {
    if (layers.length <= 1) { tip(T('dLayerMin')); return }
    const b = snapLayers(); layers.splice(i, 1); active = Math.max(0, Math.min(active - (i < active ? 1 : 0), layers.length - 1));
    pushSt(b); renderLayers(); render();
  }
  function moveLayer(i, d) {
    const j = i + d; if (j < 0 || j >= layers.length) return;
    const b = snapLayers(); [layers[i], layers[j]] = [layers[j], layers[i]];
    if (active === i) active = j; else if (active === j) active = i;
    pushSt(b); renderLayers(); render();
  }
  // 종류 표를 누르면 선↔색. 이름이 '선 2'처럼 기본 이름이면 이름도 따라 바꾼다
  function toggleKind(i) {
    const b = snapLayers(), L = layers[i], to = L.kind === 'line' ? 'color' : 'line';
    const m = L.name.match(/(\d+)$/), isDef = [1, 2, 3, 4, 5, 6].some(n => L.name === kindName(L.kind, n));
    L.kind = to;
    if (isDef) { const names = new Set(layers.filter(x => x !== L).map(x => x.name)); let n = m ? +m[1] : 1; while (names.has(kindName(to, n))) n++; L.name = kindName(to, n) }
    pushSt(b); renderLayers(); render(); tip(T(to === 'line' ? 'dNowLine' : 'dNowColor', { n: L.name }), 3200);
  }
  function toggleLayer(i) { const b = snapLayers(); layers[i].hidden = !layers[i].hidden; pushSt(b); renderLayers(); render() }
  function renderLayers() {
    const rows = [];
    for (let i = layers.length - 1; i >= 0; i--) {
      const L = layers[i], r = el('div', 'dl k-' + L.kind + '-row' + (i === active ? ' on' : '') + (L.hidden ? ' off' : ''));
      r.onclick = e => { if (e.target.closest('button')) return; if (active !== i) { active = i; renderLayers(); if (tool === 'fill' && isLineLayer()) tip(T('dTipFill'), 4200) } };
      const eye = btn('eye', '', L.hidden ? 'eyeOff' : 'eye', () => toggleLayer(i)); eye.setAttribute('aria-label', T(L.hidden ? 'dShow' : 'dHide', { n: L.name })); eye.setAttribute('aria-pressed', !L.hidden);
      const th = el('canvas'); th.width = th.height = 88; L.th = th;
      const kb = el('button', 'kind k-' + L.kind, T(L.kind === 'line' ? 'dKindLine' : 'dKindColor')); kb.type = 'button'; kb.onclick = () => toggleKind(i);
      kb.setAttribute('aria-label', T('dKindSwap', { n: L.name })); kb.title = T('dKindSwap', { n: L.name });
      const nmw = el('div', 'nmw');
      const nm = el('input', 'nm'); nm.type = 'text'; nm.maxLength = 8; nm.value = L.name; nm.setAttribute('aria-label', T('dLayerName'));
      nm.onfocus = () => { if (active !== i) { active = i; renderLayers(); const n2 = layBox.querySelector('.dl.on .nm'); n2 && n2.focus() } };
      nm.onchange = () => { L.name = nm.value.trim() || L.name; nm.value = L.name; dirty = true };
      const ops = el('div', 'ops');
      const up = btn('', '', 'up', () => moveLayer(i, 1)); up.setAttribute('aria-label', T('dUp')); up.disabled = i === layers.length - 1;
      const dn = btn('', '', 'down', () => moveLayer(i, -1)); dn.setAttribute('aria-label', T('dDown')); dn.disabled = i === 0;
      const del = btn('', '', 'trash', () => delLayer(i)); del.setAttribute('aria-label', T('dDelLayer')); del.disabled = layers.length <= 1;
      ops.append(up, dn, del);
      nmw.append(kb, nm); r.append(eye, th, nmw, ops); rows.push(r);
    }
    layBox.replaceChildren(...rows);
    for (const ab of ov.querySelectorAll('[data-add]')) ab.disabled = layers.length >= MAXLAY;
    updThumbs(true);
  }
  let thT = 0;
  function updThumbs(now) {
    const go = () => { for (const L of layers) if (L.th) { const c = L.th.getContext('2d'); c.clearRect(0, 0, 88, 88); c.drawImage(L.cv, 0, 0, 88, 88) } };
    clearTimeout(thT); if (now) go(); else thT = setTimeout(go, 120);
  }

  // ---------- 단축키 ----------
  function onKey(e) {
    if (e.key === 'Escape' && dlg) { e.preventDefault(); e.stopPropagation(); dlg.cancel(); return }
    if (!ov || ov.hidden) { if (e.key === 'Escape' && listOv && !listOv.hidden) { e.stopPropagation(); listOv.hidden = true } return }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); tryClose(); return }
    if (dlg) return;
    const typing = e.target.tagName === 'INPUT' && e.target.type === 'text';
    if (e.key === ' ' && !typing) { spaceDown = e.type === 'keydown'; e.preventDefault(); return }
    if ((e.ctrlKey || e.metaKey) && !typing) {
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo() } else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo() }
      return;
    }
    if (typing || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 'b') setTool('brush'); else if (k === 'e') setTool('eraser'); else if (k === 'g') setTool('fill');
    else if (k === '[' || k === ']') { if (tool !== 'fill') { sizes[tool] = Math.max(2, Math.min(64, sizes[tool] + (k === ']' ? 2 : -2))); sizeIn.value = sizes[tool]; updDot() } }
    else if (k === '0') { fit(); render() }
  }
  addEventListener('keyup', e => { if (e.key === ' ') spaceDown = false });

  // ---------- 작은 물음 창 ----------
  // opts: [{v, label, note, main, input:{ph, value}}]. 고르면 {v, text}로 끝난다. 닫으면 null
  function ask({ title, body, pv, opts, host }) {
    return new Promise(done => {
      const box = el('div', 'box'), wrapD = el('div', 'ddlg');
      wrapD.setAttribute('role', 'alertdialog'); wrapD.setAttribute('aria-modal', 'true');
      const h = el('h3', '', title); h.id = 'ddlgT' + Date.now(); wrapD.setAttribute('aria-labelledby', h.id); box.append(h);
      if (body) box.append(el('p', '', body));
      if (pv && pv.length) { const f = el('div', 'pv'); for (const [src, cap] of pv) { const fg = el('figure'), im = el('img'); im.src = src; im.alt = cap; fg.append(im, el('figcaption', '', cap)); f.append(fg) } box.append(f) }
      const err = el('p', 'err'); err.hidden = true;
      const finish = r => { wrapD.remove(); dlg = null; done(r) };
      let firstBtn = null;
      for (const o of opts) {
        const b = el('button', 'opt' + (o.main ? ' main' : '')); b.type = 'button';
        b.append(el('b', '', o.label)); if (o.note) b.append(el('small', '', o.note));
        b.onclick = () => {
          if (!o.input) { finish({ v: o.v }); return }
          // 낱말을 새로 적어야 하는 선택지: 버튼 아래에 입력칸을 펼친다
          let row = box.querySelector('.inrow');
          if (row && row.dataset.v === o.v) { row.querySelector('input').focus(); return }
          if (row) row.remove();
          row = el('div', 'inrow'); row.dataset.v = o.v; row.style.cssText = 'display:flex;flex-direction:column;gap:6px';
          const inp = el('input'); inp.type = 'text'; inp.placeholder = o.input.ph || ''; inp.value = o.input.value || ''; inp.setAttribute('aria-label', o.input.ph || o.label);
          const ok = el('button', 'dbtn main', T('dOk')); ok.type = 'button';
          const go = () => { const m = o.input.check ? o.input.check(inp.value.trim()) : ''; if (m) { err.textContent = m; err.hidden = false; inp.focus(); return } finish({ v: o.v, text: inp.value.trim() }) };
          ok.onclick = go; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go() } };
          const r2 = el('div', 'row2'); r2.append(ok); row.append(inp, r2); b.after(row); err.hidden = true; inp.focus(); inp.select();
        };
        box.append(b); if (!firstBtn) firstBtn = b;
      }
      box.append(err);
      const cancel = el('button', 'dbtn', T('dBack')); cancel.type = 'button'; cancel.onclick = () => finish(null);
      const r = el('div', 'row2'); r.append(cancel); box.append(r);
      wrapD.append(box); wrapD.addEventListener('click', e => { if (e.target === wrapD) finish(null) });
      (host || ov).append(wrapD);
      dlg = { cancel: () => finish(null) };
      setTimeout(() => (firstBtn || cancel).focus(), 30);
    });
  }

  // ---------- 열기·닫기·저장 ----------
  async function openEditor(pic) {
    build(); await MP.ready;
    if (!pic && MP.tix() < 1 && !MP.test) { H.toast(T('mNoTix', { k: MP.left() })); return false }
    editing = pic || null; isNew = !pic; hist = []; fut = []; dirty = false;
    if (pic) {
      layers = [];
      for (const s of pic.layers) {
        // 종류가 없는 예전 저장본: 이름으로 짐작한다
        const L = mkLayer(s.name, s.kind || (/^(선|lines?)\b/i.test(s.name) ? 'line' : 'color')); L.hidden = !!s.hidden;
        try { const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = s.data }); L.ctx.drawImage(im, 0, 0) } catch (e) {}
        layers.push(L);
      }
      active = Math.min(pic.active || 0, layers.length - 1);
      wordIn.value = pic.word;
    } else {
      layers = [mkLayer(kindName('color', 1), 'color'), mkLayer(kindName('line', 1), 'line')]; active = 1; wordIn.value = '';
    }
    wordIn.placeholder = T('dWordPh', { m: maxLen() }); wordIn.setAttribute('aria-label', T('dWordPh', { m: maxLen() })); wordIn.maxLength = maxLen() + 3;
    updLen(); setTool('brush'); setColor(COLORS[0]); updUndo(); renderLayers();
    ov.hidden = false; sizeView(); fit(); render();
    tip(isNew ? T('dTipStart') : T('dTipEdit'), 6000);
    setTimeout(() => (isNew ? wordIn : ov.querySelector('.dbtn')).focus(), 50);
    return true;
  }
  async function tryClose() {
    if (dirty) {
      const r = await ask({ title: T('dCloseAsk'), opts: [{ v: 'stay', label: T('dKeep'), main: true }, { v: 'close', label: T('dDiscard') }] });
      if (!r || r.v !== 'close') return;
    }
    close();
  }
  function close() { ov.hidden = true; layers = []; hist = []; fut = []; editing = null; if (H.onClose) H.onClose() }

  function flatten(kind) {
    const c = document.createElement('canvas'); c.width = c.height = DOC; const g = c.getContext('2d', { willReadFrequently: true });
    for (const L of layers) if (!L.hidden && (!kind || L.kind === kind)) g.drawImage(L.cv, 0, 0);
    return c;
  }
  function thumbOf(c) { const t = document.createElement('canvas'); t.width = t.height = 200; t.getContext('2d').drawImage(c, 0, 0, 200, 200); return t.toDataURL('image/png') }
  function checkWord(w, selfId) {
    if (!w) return T('dNeedWord');
    if (/\s/.test(w)) return T('dOneWord');
    if ([...w].length > maxLen()) return T('dTooLong', { m: maxLen() });
    return '';
  }

  async function save() {
    const w = wordIn.value.trim(), bad = checkWord(w);
    if (bad) { tip(bad, 4000); wordIn.focus(); return }
    const flat = flatten();
    if (!MP.trim(flat)) { tip(T('dEmpty'), 4000); return }
    if (isNew && MP.tix() < 1 && !MP.test) { tip(T('mNoTix', { k: MP.left() }), 4000); return }
    const selfId = editing && editing.id, sameWord = editing && editing.word === w;
    const mine = MP.list.filter(p => p.word === w && p.id !== selfId);
    const dict = H.dictRef ? H.dictRef(w) : null;
    let mix = editing ? !!editing.mix : false, over = [], renameOld = null;
    if (mine.length && !(sameWord && editing)) {
      const pv = [...mine.slice(0, 2).map(p => [p.thumb, T('dOld')]), [thumbOf(flat), T('dNew')]];
      const r = await ask({ title: T('dDupMine', { w }), body: T('dDupMineB'), pv, opts: [
        { v: 'change', label: T('dOptChange'), note: T('dOptChangeN') },
        { v: 'renameOld', label: T('dOptRenameOld'), note: T('dOptRenameOldN'), input: { ph: T('dOldNamePh', { m: maxLen() }), check: t => checkWord(t) || (t === w ? T('dSameName') : MP.list.some(p => p.word === t && p.id !== selfId) ? T('dTaken', { w: t }) : '') } },
        { v: 'both', label: T('dOptBoth'), note: T('dOptBothN', { w }) },
        { v: 'over', label: T('dOptOver'), note: isNew ? T('dOptOverN') : T('dOptOverE') }
      ] });
      if (!r) return;
      if (r.v === 'change') { wordIn.focus(); wordIn.select(); tip(T('dTypeNew'), 3500); return }
      if (r.v === 'renameOld') renameOld = r.text;
      if (r.v === 'both') mix = mine.some(p => p.mix);
      if (r.v === 'over') { over = mine; mix = mine.some(p => p.mix) }
    } else if (dict && !(sameWord && editing)) {
      const r = await ask({ title: T('dDupDict', { w }), body: T('dDupDictB'), pv: [[H.dictThumb ? H.dictThumb(dict) : '', T('dDictPic')], [thumbOf(flat), T('dNew')]].filter(x => x[0]), opts: [
        { v: 'change', label: T('dOptChange'), note: T('dOptChangeN') },
        { v: 'both', label: T('dOptBoth'), note: T('dOptBothN', { w }) },
        { v: 'only', label: T('dOptOnly'), note: T('dOptOnlyN', { w }) }
      ] });
      if (!r) return;
      if (r.v === 'change') { wordIn.focus(); wordIn.select(); tip(T('dTypeNew'), 3500); return }
      mix = r.v === 'both';
    }
    // 기회: 새 그림은 1개를 쓴다. 전에 그린 것을 덮어쓰면 쓰지 않는다(바꿔 끼우는 셈)
    if (isNew && !over.length && !MP.test) { if (!MP.spend()) { tip(T('mNoTix', { k: MP.left() }), 4000); return } }
    else if (isNew && !over.length && MP.test) MP.spend();
    const pic = editing || { id: MP.newId(), created: Date.now() };
    Object.assign(pic, {
      word: w, mix, active,
      layers: layers.map(L => ({ name: L.name, kind: L.kind, hidden: L.hidden, data: L.cv.toDataURL('image/png') })),
      flat: flat.toDataURL('image/png'), thumb: thumbOf(flat),
      // 선 레이어만 합친 그림(라인아트). 선 레이어가 비었으면 없음 → 게임이 합친 그림에서 테두리를 뽑는다
      lineFlat: (() => { const lf = flatten('line'); return MP.trim(lf) ? lf.toDataURL('image/png') : null })()
    });
    try {
      if (renameOld) for (const p of mine) await MP.rename(p.id, renameOld, (H.dictRef && H.dictRef(renameOld)) ? true : p.mix);
      for (const p of over) await MP.del(p.id);
      await MP.put(pic);
    } catch (e) { tip(T('dSaveFail'), 5000); return }
    dirty = false; close();
    H.toast(T(isNew ? 'dSavedNew' : 'dSavedEdit', { w }), 3800);
    if (H.onChange) H.onChange();
  }

  // ---------- 내 그림 목록 ----------
  let listOv = null;
  function buildList() {
    if (listOv) return;
    build();
    listOv = el('div', 'ov'); listOv.id = 'mine'; listOv.hidden = true;
    listOv.innerHTML = '<div class="panel wide"><div class="row" style="justify-content:space-between"><h2></h2><button class="btn" type="button" data-x></button></div><div class="mstat"></div><div class="mgrid"></div><p class="note" data-empty></p></div>';
    listOv.querySelector('[data-x]').onclick = () => { listOv.hidden = true };
    listOv.addEventListener('click', e => { if (e.target === listOv) listOv.hidden = true });
    (document.getElementById('app') || document.body).append(listOv);
  }
  async function openList() {
    buildList(); await MP.ready;
    listOv.querySelector('h2').textContent = T('mTitle');
    listOv.querySelector('[data-x]').textContent = T('close');
    const tix = MP.tix(), st = listOv.querySelector('.mstat');
    const left = MP.left(), dots = el('div', 'mtix'); dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < MP.PER; i++) { const d = el('i'); if (i < MP.PER - left) d.className = 'on'; dots.append(d) }
    const info = el('div'); info.append(el('p', '', tix > 0 ? T('mTix', { n: tix }) : T('mNoTixShort', { k: left })), el('p', 'note', T('mHow')));
    const nb = el('button', 'btn main', T('mNew')); nb.type = 'button'; nb.disabled = tix < 1 && !MP.test;
    nb.onclick = async () => { if (await openEditor(null)) listOv.hidden = true };
    const lw = el('div', 'row'); lw.append(dots, info);
    st.replaceChildren(lw, nb);
    const g = listOv.querySelector('.mgrid');
    g.replaceChildren(...MP.list.map(p => {
      const c = el('div', 'mcard'), im = el('img'); im.src = p.thumb; im.alt = T('mPicAlt', { w: p.word });
      const d = el('div'), b = el('b', '', p.word);
      const dupN = MP.list.filter(q => q.word === p.word).length;
      if (p.mix) b.append(el('small', '', T('mMix'))); else if (dupN > 1) b.append(el('small', '', T('mMixMine', { n: dupN })));
      const r = el('div', 'row');
      const eb = el('button', 'btn', T('mEdit')); eb.type = 'button'; eb.onclick = async () => { if (await openEditor(p)) listOv.hidden = true };
      const xb = el('button', 'btn', T('del')); xb.type = 'button';
      xb.onclick = async () => {
        const a = await ask({ title: T('mDelAsk', { w: p.word }), body: T('mDelB'), pv: [[p.thumb, p.word]], host: listOv, opts: [{ v: 'del', label: T('mDelYes') }] });
        if (a && a.v === 'del') { await MP.del(p.id); if (H.onChange) H.onChange(); openList() }
      };
      r.append(eb, xb); d.append(b, r); c.append(im, d); return c;
    }));
    const em = listOv.querySelector('[data-empty]'); em.textContent = T('mEmpty'); em.hidden = MP.list.length > 0;
    listOv.hidden = false; setTimeout(() => listOv.querySelector('[data-x]').focus(), 30);
  }

  window.Draw = {
    setup(h) { H = h },
    openEditor, openList,
    isOpen: () => !!(ov && !ov.hidden) || !!(listOv && !listOv.hidden),
    // 시험용: 바깥에서 붓질·통 채우기를 흉내 낸다
    _t: {
      stroke(points, opt = {}) {
        if (opt.tool) setTool(opt.tool); if (opt.color) setColor(opt.color); if (opt.size) { sizes[tool] = opt.size; sizeIn.value = opt.size }
        const L = layers[active], before = L.ctx.getImageData(0, 0, DOC, DOC), e = { pointerType: 'mouse' };
        stroke = { L, before, x0: points[0][0], y0: points[0][1], x1: points[0][0], y1: points[0][1], last: { x: points[0][0], y: points[0][1] }, n: 0, t0: 0, maxW: 0 };
        dab({ x: points[0][0], y: points[0][1] }, e); for (const [x, y] of points.slice(1)) segment({ x, y }, e); endStroke();
      },
      fill(x, y, c) { setTool('fill'); if (c) setColor(c); bucket(x, y) },
      undo, redo, addLayer, delLayer, moveLayer, toggleLayer, toggleKind, setActive(i) { active = i; renderLayers() },
      state: () => ({ layers: layers.map(L => ({ name: L.name, kind: L.kind, hidden: L.hidden, px: L.ctx.getImageData(0, 0, DOC, DOC).data.reduce((s, v, i) => s + (i % 4 === 3 && v > 0 ? 1 : 0), 0) })), active, hist: hist.length, fut: fut.length, tool, word: wordIn && wordIn.value }),
      word(w) { wordIn.value = w; updLen() }, save, close: () => close(), pick: v => { const b = [...document.querySelectorAll('.ddlg .opt')].find(x => x.querySelector('b').textContent === v); b && b.click(); return !!b }
    }
  };
})();
