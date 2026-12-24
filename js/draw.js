// 写真への手書き（運営メモ）。線は写真の座標で持つので、拡大しても・端末が違っても同じ所に残る
// openDraw(box, url, { onSave(canvas) → Promise }) → { dirty(), close() }
const COLORS = [['赤', '#ff3b30'], ['黄', '#ffd60a'], ['青', '#0a84ff'], ['緑', '#30d158'], ['黒', '#000000'], ['白', '#ffffff']];
const SIZES = [['細', 1], ['中', 2.2], ['太', 5]];
const TOOLS = [['pen', 'ペン'], ['marker', 'マーカー'], ['erase', '消しゴム']];

export async function openDraw(box, url, { onSave, onCancel }) {
  const img = new Image(); img.src = url; await img.decode();
  const W = img.naturalWidth; const H = img.naturalHeight; const unit = Math.max(W, H) / 400;
  const st = { tool: 'pen', color: COLORS[0][1], size: 1 };
  let strokes = []; let redo = []; let cur = null; let saving = false; let penSeen = false;
  let z = 1; let tx = 0; let ty = 0; let fit = { w: 1, h: 1 };
  box.innerHTML = `<div class="dw"><div class="dw-stage"><div class="dw-in"><canvas class="dw-ink"></canvas><canvas class="dw-live"></canvas></div></div>
    <div class="dw-bar"><div class="dw-g" role="group" aria-label="道具">${TOOLS.map(([k, n]) => `<button type="button" class="btn sm" data-dw="tool" data-v="${k}">${n}</button>`).join('')}</div>
      <div class="dw-g dw-cols" role="group" aria-label="色">${COLORS.map(([n, c]) => `<button type="button" class="dw-c" data-dw="color" data-v="${c}" style="--c:${c}" aria-label="${n}" title="${n}"></button>`).join('')}</div>
      <div class="dw-g" role="group" aria-label="太さ">${SIZES.map(([n], i) => `<button type="button" class="btn sm" data-dw="size" data-v="${i}">${n}</button>`).join('')}</div>
      <div class="dw-g"><button type="button" class="btn sm" data-dw="undo">1つ戻す</button><button type="button" class="btn sm" data-dw="redo">やり直す</button><button type="button" class="btn sm" data-dw="fit">全体表示</button></div>
      <div class="dw-g dw-end"><button type="button" class="btn" data-dw="cancel">やめる</button><button type="button" class="btn primary" data-dw="save">コピーとして保存</button></div></div></div>`;
  const $ = (s) => box.querySelector(s); const stage = $('.dw-stage'); const inn = $('.dw-in'); const ink = $('.dw-ink'); const live = $('.dw-live');
  inn.prepend(img); img.alt = ''; img.draggable = false;
  for (const c of [ink, live]) { c.width = W; c.height = H; }
  const ix = ink.getContext('2d'); const lx = live.getContext('2d');

  function path(x, s) {
    const p = s.pts; x.save(); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = s.color; x.lineWidth = s.w;
    if (s.tool === 'erase') x.globalCompositeOperation = 'destination-out'; else if (s.tool === 'marker') x.globalAlpha = 0.4;
    x.beginPath(); x.moveTo(p[0][0], p[0][1]);
    if (p.length < 3) x.lineTo(p.at(-1)[0] + 0.01, p.at(-1)[1]);
    else { for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); x.lineTo(p.at(-1)[0], p.at(-1)[1]); }
    x.stroke(); x.restore();
  }
  const redrawInk = () => { ix.clearRect(0, 0, W, H); for (const s of strokes) path(ix, s); };
  let raf = 0;
  const redrawLive = () => { raf ||= requestAnimationFrame(() => { raf = 0; if (!cur) return; if (cur.tool === 'erase') path(ix, cur); else { lx.clearRect(0, 0, W, H); path(lx, cur); } }); };
  const ui = () => {
    for (const b of box.querySelectorAll('[data-dw]')) { const { dw, v } = b.dataset; if (['tool', 'color', 'size'].includes(dw)) { const on = String(st[dw]) === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } }
    $('[data-dw=undo]').disabled = !strokes.length || saving; $('[data-dw=redo]').disabled = !redo.length || saving; $('[data-dw=save]').disabled = !strokes.length || saving;
    $('[data-dw=save]').textContent = saving ? '保存中…' : 'コピーとして保存'; $('.dw-cols').classList.toggle('off', st.tool === 'erase'); $('[data-dw=fit]').disabled = z === 1;
  };
  const place = () => { // はみ出しすぎて写真を見失わないようにする
    const mx = Math.max(0, (fit.w * z - stage.clientWidth) / 2); const my = Math.max(0, (fit.h * z - stage.clientHeight) / 2);
    tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty)); inn.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
  };
  const layout = () => { const k = Math.min(stage.clientWidth / W, stage.clientHeight / H); if (!(k > 0)) return; fit = { w: W * k, h: H * k }; inn.style.width = `${fit.w}px`; inn.style.height = `${fit.h}px`; place(); };
  const ro = new ResizeObserver(layout); ro.observe(stage);
  const zoomAt = (nz, cx, cy) => { nz = Math.max(1, Math.min(8, nz)); const r = stage.getBoundingClientRect(); const px = cx - r.left - r.width / 2; const py = cy - r.top - r.height / 2; tx = px - (px - tx) * nz / z; ty = py - (py - ty) * nz / z; z = nz; place(); ui(); };

  const pts = new Map(); let pinch = null;
  const at = (e) => { const r = inn.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  const drop = () => { if (!cur) return; const er = cur.tool === 'erase'; cur = null; lx.clearRect(0, 0, W, H); if (er) redrawInk(); };
  const finish = () => { if (!cur) return; const s = cur; cur = null; strokes.push(s); redo = []; lx.clearRect(0, 0, W, H); path(ix, s); ui(); };
  const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  stage.addEventListener('pointerdown', (e) => {
    if (saving || e.button > 0) return; e.preventDefault(); try { stage.setPointerCapture(e.pointerId); } catch { /* もう離れている */ }
    if (e.pointerType === 'pen' && !penSeen) { penSeen = true; pts.clear(); drop(); } // ペンを使う人は、手のひらが触れても線にしない（指は拡大・移動だけ）
    if (e.pointerType === 'touch') { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { drop(); pinch = two(); return; } if (pts.size > 2 || pinch || penSeen) return; }
    else if (cur) return;
    const w = unit * SIZES[st.size][1] * (st.tool === 'marker' ? 5 : st.tool === 'erase' ? 6 : 1);
    cur = { id: e.pointerId, tool: st.tool, color: st.color, w, pts: [at(e)] }; redrawLive();
  });
  stage.addEventListener('pointermove', (e) => {
    const old = pts.get(e.pointerId); if (old) { pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) { const n = two(); tx += n.x - pinch.x; ty += n.y - pinch.y; zoomAt(z * n.d / pinch.d, n.x, n.y); pinch = n; return; }
      if (penSeen && pts.size === 1 && !cur) { tx += e.clientX - old.x; ty += e.clientY - old.y; place(); return; } }
    if (cur?.id !== e.pointerId) return;
    const ev = e.getCoalescedEvents?.() || []; for (const c of ev.length ? ev : [e]) cur.pts.push(at(c)); redrawLive();
  });
  const up = (e) => { pts.delete(e.pointerId); if (cur?.id === e.pointerId) { if (e.type === 'pointercancel') drop(); else finish(); } if (!pts.size) pinch = null; };
  stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(z * Math.exp(-e.deltaY / 400), e.clientX, e.clientY); }, { passive: false });

  const undo = () => { if (saving || cur || !strokes.length) return; redo.push(strokes.pop()); redrawInk(); ui(); };
  const again = () => { if (saving || cur || !redo.length) return; strokes.push(redo.pop()); redrawInk(); ui(); };
  async function save() {
    if (saving || !strokes.length) return; saving = true; ui();
    try { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.drawImage(ink, 0, 0); await onSave(c); } finally { saving = false; if (inn.isConnected) ui(); }
  }
  $('.dw-bar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-dw]'); if (!b || b.disabled) return; const { dw, v } = b.dataset;
    if (dw === 'tool') st.tool = v; else if (dw === 'color') { st.color = v; if (st.tool === 'erase') st.tool = 'pen'; } else if (dw === 'size') st.size = +v;
    else if (dw === 'undo') return undo(); else if (dw === 'redo') return again(); else if (dw === 'save') return save(); else if (dw === 'cancel') return onCancel();
    else if (dw === 'fit') { z = 1; tx = ty = 0; place(); }
    ui();
  });
  const key = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) again(); else undo(); } };
  document.addEventListener('keydown', key);
  layout(); ui();
  return { dirty: () => !!strokes.length || !!cur, saving: () => saving, close: () => { ro.disconnect(); document.removeEventListener('keydown', key); cancelAnimationFrame(raf); box.innerHTML = ''; } };
}
