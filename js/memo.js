// 運営メモ（司会だけが見られる）。文字のメモに画像・PDF・そのほかのファイルを添付できる。
// memos/{id}: { title, body, at, order（並び。入れ替えるまで無し）, files/{fid}: { name, type, size, at } }
// memoFiles/{fid}: dataURL（本体。開くときだけ読む）  memoThumbs/{fid}: 画像のサムネ（360px）
// ファイルは Firebase に置く（Public のリポジトリには入れない）
import { esc } from './common.js?v=my9sb4x7';
import { openDraw } from './draw.js?v=my9sb4x7';
import { toast, shrinkImage } from './ui.js?v=my9sb4x7';

const MAX_RAW = 7 * 1024 * 1024; // 1ファイル 7MB まで（base64 で 10MB 未満に収める）
const $ = (s, r = document) => r.querySelector(s);

export function initMemo(db) {
  const root = $('#memoList'); if (!root) return;
  const M = { memos: null, thumbs: {} };
  const timers = {};
  let dirty = false;
  let drag = null; let stick = null; // drag＝つかんで動かしている間。stick＝↑↓で動かしたカードを同じ高さに留める

  db.sub('memos', (v) => { M.memos = v || {}; render(); });
  db.sub('memoThumbs', (v) => { M.thumbs = v || {}; render(); });

  const list = () => Object.entries(M.memos || {}).map(([id, m]) => ({ id, ...m })).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (b.at || 0) - (a.at || 0)); // 新しく作ったメモ（order 無し）はいちばん上
  async function moveTo(id, to) { // to 番目へ
    const L = list().map((m) => m.id); const i = L.indexOf(id); if (i < 0 || to < 0 || to >= L.length || i === to) return;
    L.splice(i, 1); L.splice(to, 0, id); await db.update('memos', Object.fromEntries(L.map((x, k) => [`${x}/order`, k + 1])));
  }
  const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
  const kind = (f) => (f.type?.startsWith('image/') ? 'img' : f.type === 'application/pdf' || /\.pdf$/i.test(f.name) ? 'pdf' : 'file');

  const filesHTML = (m) => {
    const fs = Object.entries(m.files || {}).map(([fid, f]) => ({ fid, ...f })).sort((a, b) => (a.at || 0) - (b.at || 0));
    for (const f of fs.filter((x) => x.src)) { const o = fs.findIndex((x) => x.fid === f.src); if (o < 0) continue; fs.splice(fs.indexOf(f), 1); let i = fs.findIndex((x) => x.fid === f.src) + 1; while (fs[i]?.src === f.src) i++; fs.splice(i, 0, f); } // 手書きのコピーは元の写真のすぐ隣に
    return fs.length ? `<div class="memo-files">${fs.map((f) => { const k = kind(f); const th = M.thumbs[f.fid];
      return `<div class="mf ${k}"><button class="mf-open" data-memo-act="open" data-fid="${f.fid}" data-id="${m.id}" title="${esc(f.name)}">${k === 'img' && th ? `<img src="${th}" alt="">` : `<span class="mf-ic">${k === 'pdf' ? 'PDF' : esc((f.name.split('.').pop() || 'FILE').slice(0, 4).toUpperCase())}</span>`}<span class="mf-n">${esc(f.name)}</span><small>${kb(f.size || 0)}</small></button><button class="mf-x" data-memo-act="rmfile" data-fid="${f.fid}" data-id="${m.id}" aria-label="添付を消す">×</button></div>`; }).join('')}</div>` : '';
  };
  const cardHTML = (m, i, L) => `<div class="card memo" data-memo="${m.id}">
        <div class="row gap memo-h">${L.length > 1 ? `<span class="memo-grip" data-id="${m.id}" title="ドラッグで入れ替える" aria-hidden="true"><svg viewBox="0 0 10 16" width="10" height="16"><g fill="currentColor"><circle cx="2.5" cy="3" r="1.3"/><circle cx="7.5" cy="3" r="1.3"/><circle cx="2.5" cy="8" r="1.3"/><circle cx="7.5" cy="8" r="1.3"/><circle cx="2.5" cy="13" r="1.3"/><circle cx="7.5" cy="13" r="1.3"/></g></svg></span>` : ''}<input class="memo-t" data-id="${m.id}" value="${esc(m.title || '')}" placeholder="タイトル" maxlength="60">${L.length > 1 ? `<button class="btn sm ghost memo-mv" data-memo-act="up" data-id="${m.id}" aria-label="前へ動かす" ${i ? '' : 'disabled'}>↑</button><button class="btn sm ghost memo-mv" data-memo-act="down" data-id="${m.id}" aria-label="後ろへ動かす" ${i < L.length - 1 ? '' : 'disabled'}>↓</button>` : ''}<button class="btn sm ghost ngt" data-memo-act="del" data-id="${m.id}">削除</button></div>
        <textarea class="memo-b" data-id="${m.id}" rows="${Math.min(14, Math.max(3, (m.body || '').split('\n').length + 1))}" placeholder="メモ（自動で保存）">${esc(m.body || '')}</textarea>
        <div class="memo-fw">${filesHTML(m)}</div>
        <div class="row gap memo-foot"><label class="btn sm">画像・PDFを添付<input type="file" class="memo-file" data-id="${m.id}" multiple accept="image/*,application/pdf,.pdf,.xlsx,.xls,.docx,.doc,.pptx,.csv,.txt" hidden></label><span class="hint">ここにファイルをドロップ・画像の貼り付け（Ctrl+V）もOK。1ファイル7MBまで</span></div>
      </div>`;

  function render() {
    if (drag) { dirty = true; return; }
    const L = list();
    $('#memoCount').textContent = L.length ? `${L.length}件` : '';
    const fc = root.contains(document.activeElement) && document.activeElement.matches('input, textarea') ? document.activeElement.closest('.memo') : null;
    const ids = [...root.querySelectorAll('.memo')].map((e) => e.dataset.memo).join();
    if (fc) {
      // 打っている最中はそのカードの文字は触らず、添付だけ書き換える（ほかのカードは描き直す）
      if (ids !== L.map((m) => m.id).join()) { dirty = true; return; }
      L.forEach((m, i) => { const c = root.querySelector(`[data-memo="${m.id}"]`); if (c === fc) c.querySelector('.memo-fw').innerHTML = filesHTML(m); else c.outerHTML = cardHTML(m, i, L); });
      return;
    }
    dirty = false; const card = () => stick && Date.now() < stick.until && root.querySelector(`[data-memo="${stick.id}"]`); const y = card() ? card().getBoundingClientRect().top : null;
    root.innerHTML = L.length ? L.map(cardHTML).join('') : '<p class="hint">まだメモがありません。「メモを追加」で作ってね。</p>';
    if (y != null && card()) { scrollBy(0, card().getBoundingClientRect().top - y); const b = card().querySelector(`[data-memo-act=${stick.a}]`); (b.disabled ? card().querySelector('.memo-mv:not(:disabled)') : b)?.focus({ preventScroll: true }); }
  }

  // 追加・削除・開く
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-memo-act]'); if (!b) return;
    const { id, fid } = b.dataset; const a = b.dataset.memoAct;
    try {
      if (a === 'add') {
        const k = db.key(); await db.set(`memos/${k}`, { title: '', body: '', at: db.TS });
        setTimeout(() => $(`.memo-t[data-id="${k}"]`)?.focus(), 150);
      } else if (a === 'up' || a === 'down') {
        stick = { id, a, until: Date.now() + 1500 }; await moveTo(id, list().findIndex((m) => m.id === id) + (a === 'up' ? -1 : 1));
      } else if (a === 'del') {
        const m = M.memos?.[id]; if (!m) return;
        if (!confirm(`「${m.title || '無題のメモ'}」を消す？（添付も消える）`)) return;
        for (const k of ['title', 'body']) clearTimeout(timers[id + k]); // 打った直後に消すと、あとから自動保存が書いて復活してしまう
        const u = { [`memos/${id}`]: null }; for (const f of Object.keys(m.files || {})) { u[`memoFiles/${f}`] = null; u[`memoThumbs/${f}`] = null; }
        await db.update('', u);
      } else if (a === 'rmfile') {
        const f = M.memos?.[id]?.files?.[fid]; if (!f || !confirm(`「${f.name}」を消す？`)) return;
        await db.update('', { [`memos/${id}/files/${fid}`]: null, [`memoFiles/${fid}`]: null, [`memoThumbs/${fid}`]: null });
      } else if (a === 'open') {
        const f = M.memos?.[id]?.files?.[fid]; if (!f) return;
        await openFile(fid, f, id);
      }
    } catch (err) { toast('できへんかった: ' + (err?.message || err)); }
  });

  // 入れ替え：左のつまみをドラッグ。落とした先のカードの場所に入る（端まで持っていくと画面が送られる）
  root.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('.memo-grip'); if (!h || e.button > 0 || drag) return; e.preventDefault();
    if (root.contains(document.activeElement)) document.activeElement.blur(); // 打っている途中の文字は、そのまま自動で保存される
    const c = h.closest('.memo'); const g = document.createElement('span'); g.className = 'chip drag-ghost'; g.textContent = c.querySelector('.memo-t').value || '無題のメモ'; document.body.append(g); c.classList.add('dragging');
    drag = { id: h.dataset.id, pt: e.pointerId, g, c, to: null, x: e.clientX, y: e.clientY }; dragStep();
  });
  function dragStep() {
    const d = drag; if (!d) return;
    d.g.style.transform = `translate(${d.x - d.g.offsetWidth / 2}px, ${d.y - d.g.offsetHeight / 2}px)`;
    const v = d.y < 130 ? d.y - 130 : d.y > innerHeight - 70 ? d.y - innerHeight + 70 : 0; if (v) scrollBy(0, Math.max(-30, Math.min(30, v / 2.5)));
    const t = document.elementFromPoint(d.x, d.y)?.closest('#memoList .memo') || null; const to = t === d.c ? null : t;
    if (to !== d.to) { d.to?.classList.remove('drop-on'); to?.classList.add('drop-on'); d.to = to; }
    d.raf = requestAnimationFrame(dragStep);
  }
  document.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.pt) { e.preventDefault(); drag.x = e.clientX; drag.y = e.clientY; } }, { passive: false });
  const dragEnd = async (e) => {
    const d = drag; if (!d || e.pointerId !== d.pt) return; cancelAnimationFrame(d.raf); drag = null; d.g.remove(); d.c.classList.remove('dragging'); d.to?.classList.remove('drop-on');
    const to = e.type === 'pointerup' ? d.to?.dataset.memo : null; if (dirty) render(); if (!to) return;
    try { await moveTo(d.id, list().findIndex((m) => m.id === to)); setTimeout(() => root.querySelector(`[data-memo="${d.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60); } catch (err) { toast('動かせへんかった: ' + (err?.message || err)); }
  };
  document.addEventListener('pointerup', dragEnd); document.addEventListener('pointercancel', dragEnd);

  // 文字は打ったら自動保存（0.6秒止まったら）
  root.addEventListener('input', (e) => {
    const t = e.target; const id = t.dataset.id; if (!id) return;
    const key = t.classList.contains('memo-t') ? 'title' : t.classList.contains('memo-b') ? 'body' : null; if (!key) return;
    clearTimeout(timers[id + key]);
    timers[id + key] = setTimeout(() => db.set(`memos/${id}/${key}`, t.value).catch((err) => toast('保存できへんかった: ' + err.message)), 600);
  });
  root.addEventListener('focusout', () => setTimeout(() => { if (dirty) render(); }, 700));

  // 添付：ボタン・ドロップ・貼り付け
  root.addEventListener('change', (e) => { const t = e.target; if (t.classList?.contains('memo-file')) { addFiles(t.dataset.id, [...t.files]); t.value = ''; } });
  root.addEventListener('dragover', (e) => { const c = e.target.closest('.memo'); if (!c || !e.dataTransfer?.types?.includes('Files')) return; e.preventDefault(); c.classList.add('drop-on'); });
  root.addEventListener('dragleave', (e) => { const c = e.target.closest('.memo'); if (c && !c.contains(e.relatedTarget)) c.classList.remove('drop-on'); });
  root.addEventListener('drop', (e) => { const c = e.target.closest('.memo'); if (!c) return; e.preventDefault(); c.classList.remove('drop-on'); addFiles(c.dataset.memo, [...(e.dataTransfer?.files || [])]); });
  root.addEventListener('paste', (e) => {
    const c = e.target.closest('.memo'); if (!c) return;
    const fs = [...(e.clipboardData?.files || [])]; if (!fs.length) return;
    e.preventDefault(); addFiles(c.dataset.memo, fs.map((f, i) => (f.name && f.name !== 'image.png' ? f : new File([f], `貼り付け${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}${i ? '-' + i : ''}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type }))));
  });

  async function addFiles(id, files) {
    if (!id || !files.length) return;
    for (const file of files) {
      try {
        const isImg = file.type.startsWith('image/') && file.type !== 'image/gif' && file.type !== 'image/svg+xml';
        let data; let thumb = null; let type = file.type || 'application/octet-stream'; let name = file.name || 'ファイル';
        if (isImg) {
          try {
            data = await shrinkImage(file, 2400, 0.9, 4000000); thumb = await shrinkImage(file, 360, 0.8, 120000);
            type = 'image/jpeg'; if (!/\.jpe?g$/i.test(name)) name = name.replace(/\.[^.]*$/, '') + '.jpg';
          } catch { data = null; }
        }
        if (!data) {
          if (file.size > MAX_RAW) { toast(`「${name}」は大きすぎる（${kb(file.size)}）。7MBまでにしてね`, 4000); continue; }
          data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('読み込めへん')); r.readAsDataURL(file); });
        }
        toast(`「${name}」をアップロード中…`, 8000);
        const fid = db.key();
        const u = { [`memoFiles/${fid}`]: data, [`memos/${id}/files/${fid}`]: { name: name.slice(0, 80), type: type.slice(0, 80), size: Math.round(data.length * 0.75), at: db.TS } };
        if (thumb) u[`memoThumbs/${fid}`] = thumb;
        await db.update('', u);
        toast(`「${name}」を添付しました`);
      } catch (err) {
        toast(/permission|denied/i.test(err?.message || '') ? 'Firebase のルールを最新に張り替えてな（運営メモがまだ入ってへん）' : `添付できへんかった: ${err?.message || err}`, 5000);
      }
    }
  }

  // 開く：画像はその場で大きく、PDF はこの画面の中で見る（新しいタブ・保存も）。画像は手書きして、同じメモにコピーとして残せる
  const box = $('#memoView'); const drawBtn = $('#memoViewDraw'); let now = null; let draw = null; let opening = 0;
  const revoke = () => { if (box.dataset.url) URL.revokeObjectURL(box.dataset.url); delete box.dataset.url; };
  function endDraw() { draw?.close(); draw = null; box.classList.remove('drawing'); }
  async function openFile(fid, f, id) {
    const n = ++opening; endDraw(); revoke(); now = null; drawBtn.hidden = true;
    box.hidden = false; $('#memoViewTitle').textContent = f.name; const body = $('#memoViewBody'); body.innerHTML = '<p class="hint">読み込み中…</p>';
    let data; try { data = await db.get(`memoFiles/${fid}`); } catch (err) { if (n === opening) body.innerHTML = '<p class="hint">読み込めへんかった。閉じてもう一回開いてみてね。</p>'; throw err; }
    if (n !== opening) return; // 読み込み中に閉じた・ほかを開いた
    if (!data) { body.innerHTML = '<p class="hint">ファイルが見つからへん</p>'; return; }
    const blob = await (await fetch(data)).blob(); if (n !== opening) return;
    const url = URL.createObjectURL(new Blob([blob], { type: f.type || blob.type }));
    box.dataset.url = url; now = { fid, f, id, url };
    $('#memoViewNew').href = url; $('#memoViewDl').href = url; $('#memoViewDl').download = f.name;
    showFile();
  }
  function showFile() {
    const { f, url } = now; const k = kind(f);
    $('#memoViewBody').innerHTML = k === 'img' ? `<img src="${url}" alt="">` : k === 'pdf' ? `<iframe src="${url}" title="${esc(f.name)}"></iframe>` : `<p class="hint">この形式はここでは表示できへん。「保存」で開いてね。</p>`;
    drawBtn.hidden = k !== 'img';
  }
  const okToLeave = () => { if (!draw) return true; if (draw.saving()) { toast('保存中…少し待ってね'); return false; } return !draw.dirty() || confirm('書いた手書きを保存せずに閉じる？'); };
  drawBtn.addEventListener('click', async () => {
    if (!now || draw || box.classList.contains('drawing')) return; const t = now; box.classList.add('drawing');
    try {
      const d = await openDraw($('#memoViewBody'), t.url, { onSave: (c) => saveCopy(t, c), onCancel: () => { if (okToLeave()) { endDraw(); showFile(); } } });
      if (now !== t) return d.close(); draw = d;
    } catch { if (now === t) { box.classList.remove('drawing'); showFile(); toast('この写真には書き込めへんかった'); } }
  });
  async function saveCopy(t, c) {
    const m = M.memos?.[t.id]; if (!m) return toast('このメモは消されてる。保存できへん', 4000);
    try {
      const blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('画像にできへん'))), 'image/jpeg', 0.95));
      const data = await shrinkImage(blob, 2400, 0.9, 4000000); const thumb = await shrinkImage(blob, 360, 0.8, 120000);
      const src = t.f.src || t.fid; const base = (m.files?.[src]?.name || t.f.name).replace(/\.[^.]*$/, '').replace(/_手書き\d*$/, '').slice(0, 60);
      const used = new Set(Object.values(m.files || {}).map((x) => x.name)); let k = 1; let name; do { name = `${base}_手書き${k > 1 ? k : ''}.jpg`; k++; } while (used.has(name));
      const fid = db.key(); const f = { name, type: 'image/jpeg', size: Math.round(data.length * 0.75), at: db.TS, src };
      await db.update('', { [`memoFiles/${fid}`]: data, [`memoThumbs/${fid}`]: thumb, [`memos/${t.id}/files/${fid}`]: f });
      toast('手書きのコピーを同じメモに保存しました（元の写真はそのまま）', 3500);
      if (now === t) await openFile(fid, f, t.id);
    } catch (err) { toast('保存できへんかった。書いた分は残ってるから、もう一回押してね（' + (err?.message || err) + '）', 5000); }
  }
  const closeView = () => { if (!okToLeave()) return; opening++; endDraw(); now = null; box.hidden = true; $('#memoViewBody').innerHTML = ''; revoke(); };
  $('#memoViewClose').addEventListener('click', closeView);
  box.addEventListener('click', (e) => { if (e.target === box && !draw) closeView(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !box.hidden) closeView(); });
  addEventListener('beforeunload', (e) => { if (draw?.dirty()) e.preventDefault(); });
}
