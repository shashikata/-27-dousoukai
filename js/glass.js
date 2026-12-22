/* ==== glass_kit v1 ==== 画面の切り替えのガラスの動き（2026-12-22。授業DB の glass.js を、どのアプリでも使える 1 つの部品にしたもの）
   押した所（無ければ見出し）からすりガラスの枠が広がり、着く少し前から中身が左から右へ出る。文字だけの所は、ふわっと飛び出す。
   使い方：const Glass = GlassKit({root, title, pane, text, …}) を 1 回。画面を切り替える関数の先頭で Glass.go()。
     go() のあと、root の中に中身が入った（または隠れていた区画が出た）瞬間に自動で始まる。読み込みを待つ画面でもそのままでよい
   動かさないもの：go() を呼ばない描き替え（選ぶ・消す・続きの読み込み）・「視差効果を減らす」の設定・画面が隠れているとき
   触る・キー・スクロールで、すぐ止まった画面になる。終わると何も残らない */
function GlassKit(o){
  const SPRING = "cubic-bezier(.16,1,.3,1)", SWEEP = "cubic-bezier(.3,.3,.6,1)", CIRC = "cubic-bezier(.65,0,.25,1)";
  const MOVE = 850, WIPE = 760, OPEN = 720, WAIT = 6000, MAX = o.max || 220;    // 速さは授業DB と同じ。MAX＝一度に動かす数の上限
  const DIAG = [{clipPath: "polygon(-40px -40px, 60px -40px, -40px 60px)"}, {clipPath: "polygon(-40px -40px, calc(200% + 120px) -40px, -40px calc(200% + 120px))"}];
  const PANE = o.pane, TXT = o.text || "", LIGHT = o.light || "", BOX = o.box || {};
  const $1 = s => document.querySelector(s), html = document.documentElement, root = $1(o.root), reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const scroller = o.scroller ? $1(o.scroller) : null, scrollY0 = () => scroller ? scroller.scrollTop : scrollY;
  let tap = null, armed = 0, first = o.open !== false, seen = new WeakSet(), live = [], y0 = 0, hushT = 0;
  const css = `.glx{position:fixed;inset:0;z-index:60;pointer-events:none;contain:strict}
.glx>i{position:absolute;display:block;box-sizing:border-box;transform-origin:0 0;border:1px solid rgba(127,127,127,.16);-webkit-backdrop-filter:blur(14px) saturate(1.4);backdrop-filter:blur(14px) saturate(1.4);box-shadow:0 1px 0 rgba(255,255,255,.35) inset,0 8px 24px rgba(0,0,0,.06)}
.glx>i.c{-webkit-backdrop-filter:none;backdrop-filter:none;box-shadow:0 1px 0 rgba(255,255,255,.35) inset}`;
  try{ const s = new CSSStyleSheet(); s.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; }   // CSP で <style> が止まるアプリでも入る
  catch(e){ const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); }
  const ok = () => !reduce.matches && !document.hidden && typeof Element.prototype.animate === "function";
  const unhush = () => { clearTimeout(hushT); if(html.dataset.nav === "glass") delete html.dataset.nav; };
  const hush = () => { html.dataset.nav = "glass"; clearTimeout(hushT); hushT = setTimeout(unhush, 2000); };   // 共通の動き（fuwa.js）を重ねない
  const stop = () => { const l = live; live = []; l.forEach(f => f()); };
  const off = () => { armed = 0; stop(); unhush(); };
  const boxOf = el => { for(const k in BOX) if(el.matches(k)) return el.querySelector(BOX[k]) || el; return el; };
  function origin(){
    if(tap && performance.now() - tap.t < WAIT) return tap.r;
    const t = $1(o.title), r = t ? t.getBoundingClientRect() : {left: 16, top: 16, width: 48, height: 32};
    return {left: r.left, top: r.top, width: Math.max(r.width, 48), height: Math.max(r.height, 20)};
  }
  function view(){                                                    // 中身が見えている範囲（スクロールする箱があればその中）
    const r = (scroller || root).getBoundingClientRect();
    return {top: Math.max(r.top, 0), bottom: scroller ? Math.min(r.bottom, innerHeight) : innerHeight};
  }
  function collect(){                                                 // 見えている枠と文字（枠の中の枠・一度動かしたものは取らない）
    const v = view(), out = [];
    for(const el of root.querySelectorAll(TXT ? PANE + "," + TXT : PANE)){
      if(out.length >= MAX) break;
      if(seen.has(el) || el.parentElement.closest(PANE)) continue;
      const box = boxOf(el), r = box.getBoundingClientRect();
      if(!r.width || !r.height || r.bottom <= v.top || r.top >= v.bottom) continue;
      seen.add(el);
      out.push({el, box, r, txt: !el.matches(PANE), light: !!LIGHT && el.matches(LIGHT)});
    }
    return out;
  }
  function run(anims, end, extra){                                    // 始めて、終わったら必ず元に戻す（終わりの知らせが来なくても）
    const as = anims.map(([el, k, t]) => el.animate(k, t)); y0 = scrollY0();
    let over = false;
    const done = () => { if(over) return; over = true; clearTimeout(t); as.forEach(a => a.cancel()); if(extra) extra.remove(); live = live.filter(x => x !== done); };
    const t = setTimeout(done, end + 60); live.push(done);
  }
  function play(){
    const list = collect(); if(!list.length) return false;
    hush();
    if(first){ first = false; armed = 0; circle(list); return false; }
    const from = origin(), step = Math.min(24, 480 / list.length), anims = [], layer = document.createElement("div");
    layer.className = "glx"; layer.setAttribute("aria-hidden", "true"); layer.dataset.nofuwa = "1";
    const looks = list.map(p => { if(p.txt) return null; const s = getComputedStyle(p.box); return {bg: s.backgroundColor, rad: s.borderRadius}; });
    let end = 0;
    list.forEach((p, i) => {
      const lag = Math.min(i * 22, 200), open = lag + MOVE * .5 + i * step, r = p.r;
      if(p.txt){
        anims.push([p.el, [{opacity: 0, transform: "scale(.96) translateY(6px)"}, {opacity: 1, transform: "none"}], {delay: open, duration: 460, easing: SPRING, fill: "backwards"}]);
        end = Math.max(end, open + 460); return;
      }
      const g = document.createElement("i"); if(p.light) g.className = "c";                 // 枚数の多いもの（写真のコマ・行）は、ぼかしを掛けない
      Object.assign(g.style, {left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", borderRadius: looks[i].rad, backgroundColor: looks[i].bg});
      layer.appendChild(g);
      anims.push([g, [{transform: `translate(${from.left - r.left}px,${from.top - r.top}px) scale(${from.width / r.width},${from.height / r.height})`}, {transform: "none"}], {delay: lag, duration: MOVE, easing: SPRING, fill: "both"}]);
      // 枠の濃さは 1 つの動きにまとめる（WebKit は、終わった動きの fill: forwards を忘れて、消えた枠がもう一度出る）
      const T = Math.max(MOVE, open - lag + 300);
      anims.push([g, [{opacity: .5, offset: 0}, {opacity: 1, offset: (open - lag) * .5 / T}, {opacity: 1, offset: (open - lag + 100) / T}, {opacity: 0, offset: (open - lag + 280) / T}, {opacity: 0, offset: 1}], {delay: lag, duration: T, fill: "both"}]);
      anims.push([p.el, [{opacity: 0}, {opacity: 1}], {delay: open, duration: 160, fill: "backwards"}]);
      // このアプリだけの変更：中身は左上から右下へ順に出す（元は左から右。light の枠も同じ）
      anims.push([p.el, DIAG, {delay: open, duration: WIPE, easing: SWEEP, fill: "backwards"}]);
      end = Math.max(end, open + WIPE);
    });
    document.body.appendChild(layer);
    run(anims, end, layer);
    return true;
  }
  function circle(list){                                              // アプリを開いたとき：見出しから円で広がる
    const b = root.getBoundingClientRect(), t = origin(), h = Math.min(b.height, innerHeight * 1.5);
    const x = t.left + 24 - b.left, y = t.top + t.height / 2 - b.top, R = Math.hypot(b.width, h + 80) + 60, step = Math.min(42, 420 / list.length);
    const anims = [[root, [{clipPath: `circle(0px at ${x}px ${y}px)`}, {clipPath: `circle(${R}px at ${x}px ${y}px)`}], {duration: OPEN, easing: CIRC}]];
    list.forEach((p, i) => anims.push([p.el, [{opacity: 0, transform: "translateY(10px)"}, {opacity: 1, transform: "none"}], {duration: 500, delay: OPEN * .35 + i * step, easing: SPRING, fill: "backwards"}]));
    list.forEach((p, i) => { if(!p.txt) anims.push([p.el, DIAG, {duration: WIPE, delay: OPEN * .35 + i * step, easing: SWEEP, fill: "backwards"}]); });   // 開いたときも左上から順に
    run(anims, OPEN * .35 + 420 + WIPE);
  }
  new MutationObserver(() => {
    if(!armed) return;
    if(performance.now() - armed > WAIT || !ok()){ armed = 0; return; }
    if(play()) armed = Math.min(armed, performance.now() - WAIT + 2500);     // 始まったら、あとから届く分は 2.5 秒だけ待つ
  }).observe(root, {childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden"]});
  addEventListener("pointerdown", off, true);
  addEventListener("keydown", off, true);
  addEventListener("wheel", off, {capture: true, passive: true});
  (scroller || window).addEventListener("scroll", () => { if(live.length && Math.abs(scrollY0() - y0) > 4) off(); }, {passive: true});
  document.addEventListener("visibilitychange", () => { if(document.hidden) off(); });
  addEventListener("click", e => {                                    // 押した場所を覚える（描き替えで消えても使える）
    const b = e.target instanceof Element && o.tap && e.target.closest(o.tap); if(!b) return;
    const r = boxOf(b).getBoundingClientRect();
    tap = o.back && b.matches(o.back) ? null : {r: {left: r.left, top: r.top, width: r.width, height: r.height}, t: performance.now()};
  }, true);
  return {off, go(){
    stop();
    if(!ok()){ first = false; armed = 0; return; }
    seen = new WeakSet(); armed = performance.now(); hush();
  }};
}
/* ==== /glass_kit ==== */
export { GlassKit };
