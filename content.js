// DOTS-AD 点云旋转 —— 只做旋转（用户 2026-12-16 定：不要拖拽平移，只要旋转；贴地先放下）
// 对 BEV 点云画布层做 CSS rotate 显示变换，不动标注坐标数据。
(function () {
  'use strict';
  if (document.getElementById('dots-rot-panel')) return;

  var panel = document.createElement('div');
  panel.id = 'dots-rot-panel';
  panel.innerHTML =
    '<div id="dr-head"><span>煤球 · 点云旋转 <span id="dr-dot" title="原生引擎状态">●</span></span><button id="dr-min" title="收起">–</button></div>' +
    '<div id="dr-body">' +
    '  <div id="dr-status">开启旋转拖拽模式，或拖滑杆/点按钮调角度</div>' +
    '  <div class="dr-row dr-slider"><span>角度</span>' +
    '  <input id="dr-rot" type="range" min="-180" max="180" step="1" value="0">' +
    '  <input id="dr-num" type="number" min="-360" max="360" step="1" value="0" title="输入角度回车"><span>°</span></div>' +
    '  <div class="dr-row"><button data-step="-90">-90°</button><button data-step="-15">-15°</button>' +
    '  <button data-step="15">+15°</button><button data-step="90">+90°</button></div>' +
    '  <div class="dr-row"><button id="dr-drag" class="dr-main">开启旋转拖拽模式</button></div>' +
    '  <div class="dr-row"><button id="dr-mode">原生旋转：开（标注落点准）</button></div>' +
    '  <div class="dr-row"><button id="dr-correct">坐标修正：开（落点偏就关）</button></div>' +
    '  <div class="dr-row"><button id="dr-fit">看全</button><button id="dr-reset">复位</button><button id="dr-diag">复制诊断信息</button></div>' +
    '  <div class="dr-row"><button id="dr-update">检查更新</button></div>' +
    '  <div class="dr-note">按 F 键开关（或点上面按钮）：左键拖动旋转、右键拖动平移、滚轮放大缩小，Esc 关闭。只动显示、不动标注坐标；原生旋转=页面自己转、标注落点准；关掉则整图 CSS 旋转+坐标修正。</div>' +
    '</div>';
  var style = document.createElement('style');
  style.textContent =
    '#dots-rot-panel{position:fixed;right:14px;bottom:14px;z-index:2147483647;width:264px;' +
    'background:#17181c;color:#f2f2f2;border:1px solid #3a3b42;border-radius:12px;' +
    'font:13px/1.5 "PingFang SC","Microsoft YaHei",sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.45);user-select:none}' +
    '#dr-head{display:flex;justify-content:space-between;align-items:center;padding:9px 12px;cursor:move;' +
    'font-weight:700;border-bottom:1px solid #2c2d34}' +
    '#dr-head button{background:none;border:none;color:#aaa;font-size:16px;cursor:pointer;padding:0 4px}' +
    '#dr-body{padding:10px 12px 12px}' +
    '#dr-status{background:#22232a;border-radius:8px;padding:7px 9px;margin-bottom:9px;min-height:20px}' +
    '.dr-row{display:flex;gap:8px;align-items:center;margin:7px 0}' +
    '.dr-row button{flex:1;background:#2b2c34;color:#f2f2f2;border:1px solid #45464f;border-radius:8px;' +
    'padding:8px 6px;cursor:pointer;font-size:13px}' +
    '.dr-row button:hover{background:#36373f}' +
    '.dr-row button.dr-main{background:#e8641c;border-color:#e8641c;font-weight:700}' +
    '.dr-note{color:#9a9ba3;font-size:11.5px;margin:4px 0}' +
    '.dr-slider input[type=range]{flex:1;min-width:0;accent-color:#e8641c}' +
    '.dr-slider span{white-space:nowrap}' +
    '.dr-row button{white-space:nowrap}' +
    '.dr-row button.dr-on{background:#1c7c4d;border-color:#1c7c4d;font-weight:700}' +
    '#dr-dot{color:#888;font-size:11px}' +
    '#dr-num{width:58px;background:#22232a;color:#f2f2f2;border:1px solid #45464f;border-radius:6px;padding:3px 6px}' +
    '#dr-hint{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;background:rgba(23,24,28,.92);color:#f2f2f2;border:1px solid #3a3b42;border-radius:999px;padding:7px 16px;font:13px/1.4 "PingFang SC","Microsoft YaHei",sans-serif;pointer-events:none}' +
    '#dr-overlay{position:fixed;z-index:2147483646;cursor:grab;background:transparent}' +
    '#dr-overlay:active{cursor:grabbing}' +
    '';
  document.documentElement.appendChild(style);
  document.documentElement.appendChild(panel);

  var $ = function (id) { return panel.querySelector('#' + id); };
  var statusEl = $('dr-status');
  function setStatus(t) { statusEl.textContent = t; }

  // 面板本身可拖动位置（不是拖拽平移点云）
  var dragP = null;
  $('dr-head').addEventListener('mousedown', function (e) {
    if (e.target.id === 'dr-min') return;
    var r = panel.getBoundingClientRect();
    dragP = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    e.preventDefault();
  });
  window.addEventListener('mousemove', function (e) {
    if (!dragP) return;
    panel.style.left = (e.clientX - dragP.dx) + 'px';
    panel.style.top = (e.clientY - dragP.dy) + 'px';
    panel.style.right = 'auto'; panel.style.bottom = 'auto';
  });
  window.addEventListener('mouseup', function () { dragP = null; });
  $('dr-min').addEventListener('click', function () {
    var b = $('dr-body');
    var hide = b.style.display !== 'none';
    b.style.display = hide ? 'none' : '';
    this.textContent = hide ? '+' : '–';
  });

  // ---------- 旋转 ----------
  var angle = 0, tx = 0, ty = 0, userScale = 1;
  var nativeMode = true;
  var correctNative = true; // 原生模式坐标修正开关，落点偏时可关掉对比 // 默认原生旋转：页面自己转，标注落点原生正确
  var cachedRects = null;
  var correctScript = document.createElement('script');
  correctScript.src = chrome.runtime.getURL('correct.js');
  (document.head || document.documentElement).appendChild(correctScript);
  correctScript.onload = function () { correctScript.remove(); syncState(); };
  function syncState() {
    document.documentElement.dataset.drState = JSON.stringify({
      angle: angle, tx: tx, ty: ty, userScale: userScale, native: nativeMode, correctNative: correctNative,
      dragOn: typeof dragOn !== 'undefined' ? dragOn : false,
      rects: cachedRects ? cachedRects.map(function (r) {
        return { left: r.left, top: r.top, width: r.width, height: r.height };
      }) : null
    });
  }
  var targets = []; // {el, origTransform, origOrigin, origOverflow, ancestors:[{el,origOverflow}]}

  function findCanvases() {
    var cvs = Array.prototype.slice.call(document.querySelectorAll('canvas'))
      .map(function (c) { return { el: c, r: c.getBoundingClientRect() }; })
      .filter(function (o) { return o.r.width > 200 && o.r.height > 200; })
      .sort(function (a, b) { return b.r.width * b.r.height - a.r.width * a.r.height; });
    if (!cvs.length) return [];
    var main = cvs[0];
    // 与主画布大面积重叠的画布层（Fabric lower/upper、标签层等）一起转，避免线图分离
    return cvs.filter(function (o) {
      var ix = Math.max(0, Math.min(o.r.right, main.r.right) - Math.max(o.r.left, main.r.left));
      var iy = Math.max(0, Math.min(o.r.bottom, main.r.bottom) - Math.max(o.r.top, main.r.top));
      var smaller = Math.min(o.r.width * o.r.height, main.r.width * main.r.height);
      return ix * iy > smaller * 0.4;
    }).map(function (o) { return o.el; });
  }
  function ensureTargets() {
    if (targets.length && targets.every(function (o) { return document.contains(o.el); })) return true;
    var els = findCanvases();
    if (!els.length) return false;
    targets = els.map(function (el) {
      el.dataset.drTarget = '1';
      if (el.parentElement) el.parentElement.dataset.drWrap = '1';
      // 记录祖先 overflow，旋转时放开裁切，复位时还原
      var ancestors = [], node = el.parentElement, depth = 0;
      while (node && node !== document.body && depth++ < 6) {
        ancestors.push({ el: node, origOverflow: node.style.overflow || '' });
        node = node.parentElement;
      }
      return { el: el, origTransform: el.style.transform || '', origOrigin: el.style.transformOrigin || '', origPosition: el.style.position || '', origZIndex: el.style.zIndex || '', ancestors: ancestors };
    });
    return true;
  }
  function measureRects() {
    var saved = targets.map(function (o) { return o.el.style.transform; });
    targets.forEach(function (o) { o.el.style.transform = 'none'; });
    var rects = targets.map(function (o) { return o.el.getBoundingClientRect(); });
    targets.forEach(function (o, i) { o.el.style.transform = saved[i]; });
    return rects;
  }
  function apply() {
    if (!ensureTargets()) { setStatus('⚠️ 没找到点云画布'); return; }
    // 不改变画布大小：不做 fit 缩小，旋转/平移时画布原尺寸，溢出部分完整显示不裁切
    var rects = measureRects();
    cachedRects = rects;
    var main = rects[0];
    var mcx = main.left + main.width / 2, mcy = main.top + main.height / 2;
    var pristine = angle === 0 && tx === 0 && ty === 0 && userScale === 1;
    if (nativeMode) {
      // 原生模式：清掉 CSS 变换，由页面画布引擎自己旋转
      targets.forEach(function (o) {
        o.el.style.transform = o.origTransform;
        o.el.style.transformOrigin = o.origOrigin;
        o.el.style.position = o.origPosition;
        o.el.style.zIndex = o.origZIndex;
        o.ancestors.forEach(function (a) { a.el.style.overflow = a.origOverflow; });
      });
      var norm2 = ((angle + 180) % 360 + 360) % 360 - 180;
      $('dr-rot').value = norm2;
      $('dr-num').value = Math.round(((angle + 180) % 360 + 360) % 360 - 180);
      setStatus(pristine ? '已复位' : '原生旋转 ' + Math.round(angle) + '° · 缩放 ' + Math.round(userScale * 100) + '%，关模式后直接标注');
      syncState();
      setTimeout(function () {
        if (nativeMode && document.documentElement.dataset.drNative === 'notfound') {
          setStatus('⚠️ 没找到页面画布引擎，原生旋转未生效，可关原生模式用整图旋转');
        }
      }, 400);
      if (typeof positionOverlay === 'function') positionOverlay();
      return;
    }
    targets.forEach(function (o, i) {
      var r = rects[i];
      // 所有图层绕主画布中心同一个原点转，线图不分离
      o.el.style.transformOrigin = (mcx - r.left).toFixed(1) + 'px ' + (mcy - r.top).toFixed(1) + 'px';
      o.el.style.transform = pristine ? o.origTransform
        : 'translate(' + tx + 'px,' + ty + 'px) rotate(' + angle + 'deg) scale(' + userScale.toFixed(4) + ')';
      if (pristine) {
        o.el.style.transformOrigin = o.origOrigin;
        o.el.style.position = o.origPosition;
        o.el.style.zIndex = o.origZIndex;
      } else {
        if (getComputedStyle(o.el).position === 'static') o.el.style.position = 'relative';
        o.el.style.zIndex = '999';
      }
      o.ancestors.forEach(function (a) {
        a.el.style.overflow = pristine ? a.origOverflow : 'visible';
      });
    });
    var norm = ((angle + 180) % 360 + 360) % 360 - 180;
    $('dr-rot').value = norm;
    $('dr-num').value = Math.round(((angle + 180) % 360 + 360) % 360 - 180);
    setStatus(pristine ? '已复位' : '旋转 ' + Math.round(angle) + '° · 缩放 ' + Math.round(userScale * 100) + '%（编辑前先复位）');
    syncState();
    if (typeof positionOverlay === 'function') positionOverlay();
  }
  function setAngle(a) { angle = a; apply(); }

  $('dr-rot').addEventListener('input', function () { setAngle(Number(this.value)); });
  panel.querySelectorAll('[data-step]').forEach(function (btn) {
    btn.addEventListener('click', function () { setAngle(angle + Number(btn.getAttribute('data-step'))); });
  });
  $('dr-correct').addEventListener('click', function () {
    correctNative = !correctNative;
    this.textContent = correctNative ? '坐标修正：开（落点偏就关）' : '坐标修正：关（落点偏就开）';
    syncState();
    setStatus('坐标修正已' + (correctNative ? '开' : '关') + '，关 F 后点一下试落点');
  });
  $('dr-mode').addEventListener('click', function () {
    nativeMode = !nativeMode;
    this.textContent = nativeMode ? '原生旋转：开（标注落点准）' : '原生旋转：关（整图旋转）';
    apply();
  });
  $('dr-diag').addEventListener('click', function () {
    var diag = {
      version: '3.0.0', nativeMode: nativeMode, angle: angle, tx: tx, ty: ty, userScale: userScale,
      drNative: document.documentElement.dataset.drNative || null,
      nativeDiag: null
    };
    try { diag.nativeDiag = JSON.parse(document.documentElement.dataset.drNativeDiag || 'null'); } catch (e) {}
    try { diag.lastClick = JSON.parse(document.documentElement.dataset.drLastClick || 'null'); } catch (e) {}
    diag.rects = cachedRects ? cachedRects.map(function (r) {
      return { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
    }) : null;
    diag.time = new Date().toISOString();
    var text = JSON.stringify(diag, null, 1);
    if (navigator.clipboard) navigator.clipboard.writeText(text);
    setStatus('诊断信息已复制，粘贴发给煤球');
  });
  $('dr-num').addEventListener('change', function () { setAngle(Number(this.value) || 0); });
  $('dr-num').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { setAngle(Number(this.value) || 0); this.blur(); }
  });
  $('dr-fit').addEventListener('click', function () {
    if (!ensureTargets()) return;
    var r = measureRects()[0];
    var rad = angle * Math.PI / 180;
    var cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
    userScale = Math.min(1, r.width / (r.width * cos + r.height * sin), r.height / (r.width * sin + r.height * cos));
    tx = 0; ty = 0; apply();
  });

  var UPDATE_URL = 'https://raw.githubusercontent.com/qazzk113/dots-ad-rotate/main/version.json';
  var DOWNLOAD_URL = 'https://github.com/qazzk113/dots-ad-rotate/archive/refs/heads/main.zip';
  function cmpVer(a, b) {
    var pa = a.split('.').map(Number), pb = b.split('.').map(Number);
    for (var i = 0; i < 3; i++) { if ((pa[i]||0) !== (pb[i]||0)) return (pa[i]||0) - (pb[i]||0); }
    return 0;
  }
  $('dr-update').addEventListener('click', function () {
    var btn = this;
    if (btn.dataset.ready) return; // 已有新版时点击只走下载，不重复检查
    btn.textContent = '检查中…';
    fetch(UPDATE_URL + '?t=' + Date.now()).then(function (r) { return r.json(); }).then(function (info) {
      var cur = chrome.runtime.getManifest().version;
      if (cmpVer(info.version, cur) > 0) {
        btn.textContent = '有新版 v' + info.version + '，点我下载';
        btn.dataset.ready = '1';
        btn.onclick = function () { window.open(info.download || DOWNLOAD_URL, '_blank'); };
        setStatus('新版 v' + info.version + '：下载解压覆盖原文件夹，再到 chrome://extensions 点刷新');
      } else {
        btn.textContent = '已是最新 v' + cur;
        setStatus('已是最新版本 v' + cur);
      }
    }).catch(function () {
      btn.textContent = '检查更新';
      setStatus('⚠️ 检查更新失败，网络或仓库未就绪');
    });
  });
  $('dr-reset').addEventListener('click', function () { tx = 0; ty = 0; userScale = 1; setAngle(0); });

  // ---------- 左键拖拽旋转（绕画布中心转，360° 自由） ----------
  var overlay = null, dragOn = false;
  function canvasRect() {
    var els = findCanvases();
    if (!els.length) return null;
    var saved = targets.map(function (o) { return o.el.style.transform; });
    targets.forEach(function (o) { o.el.style.transform = 'none'; });
    var r = els[0].getBoundingClientRect();
    targets.forEach(function (o, i) { o.el.style.transform = saved[i]; });
    return r;
  }
  function positionOverlay() {
    if (!overlay || !targets.length) return;
    var r = targets[0].el.getBoundingClientRect(); // 变换后包围框
    overlay.style.left = r.left + 'px'; overlay.style.top = r.top + 'px';
    overlay.style.width = r.width + 'px'; overlay.style.height = r.height + 'px';
  }
  function setDrag(on) {
    dragOn = on;
    var btn = $('dr-drag');
    btn.textContent = on ? '关闭旋转拖拽模式' : '开启旋转拖拽模式';
    btn.classList.toggle('dr-on', on);
    if (on) {
      if (!ensureTargets()) { setStatus('⚠️ 没找到点云画布'); setDrag(false); return; }
      overlay = document.createElement('div');
      overlay.id = 'dr-overlay';
      document.documentElement.appendChild(overlay);
      var hint = document.createElement('div');
      hint.id = 'dr-hint';
      hint.textContent = '左键拖旋转（Shift吸附15°）· 右键拖移动 · 滚轮缩放 · Q/E转15° · F/Esc关闭';
      document.documentElement.appendChild(hint);
      positionOverlay();
      var drag = null;
      overlay.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      overlay.addEventListener('mousedown', function (e) {
        var r = canvasRect();
        if (!r) return;
        var cx = r.left + r.width / 2 + tx, cy = r.top + r.height / 2 + ty;
        if (e.button === 0) {
          drag = { mode: 'rotate', cx: cx, cy: cy, lastPointer: Math.atan2(e.clientY - cy, e.clientX - cx), startAngle: angle, acc: 0 };
        } else if (e.button === 2) {
          drag = { mode: 'pan', x: e.clientX, y: e.clientY, tx: tx, ty: ty };
        } else return;
        e.preventDefault();
      });
      window.addEventListener('mousemove', function (e) {
        if (!drag) return;
        if (drag.mode === 'rotate') {
          var cur = Math.atan2(e.clientY - drag.cy, e.clientX - drag.cx);
          var delta = cur - drag.lastPointer;
          // 跨 ±180° 边界展开，绕圈累计不跳变
          while (delta > Math.PI) delta -= 2 * Math.PI;
          while (delta < -Math.PI) delta += 2 * Math.PI;
          drag.lastPointer = cur;
          drag.acc += delta * 180 / Math.PI;
          var na = drag.startAngle + drag.acc;
          if (e.shiftKey) na = Math.round(na / 15) * 15;
          setAngle(na);
        } else {
          var rr = canvasRect();
          var limX = rr ? rr.width : 1200, limY = rr ? rr.height : 800;
          tx = Math.max(-limX, Math.min(limX, drag.tx + (e.clientX - drag.x)));
          ty = Math.max(-limY, Math.min(limY, drag.ty + (e.clientY - drag.y)));
          apply();
        }
      });
      overlay.addEventListener('wheel', function (e) {
        e.preventDefault();
        var oldScale = userScale;
        userScale = Math.max(0.2, Math.min(3, userScale * (e.deltaY < 0 ? 1.1 : 0.9)));
        var ratio = userScale / oldScale;
        var r = canvasRect();
        if (r && ratio !== 1) {
          var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          tx += (1 - ratio) * (e.clientX - cx - tx);
          ty += (1 - ratio) * (e.clientY - cy - ty);
          tx = Math.max(-r.width, Math.min(r.width, tx));
          ty = Math.max(-r.height, Math.min(r.height, ty));
        }
        apply();
      }, { passive: false });
      overlay.addEventListener('dblclick', function () { $('dr-fit').click(); });
      window.addEventListener('mouseup', function () { if (drag) { drag = null; positionOverlay(); } });
      overlay.addEventListener('mouseleave', function () { drag = null; });
      setStatus('模式已开：左键拖旋转、右键拖平移、滚轮缩放');
    } else if (overlay) {
      overlay.remove(); overlay = null;
      var hintEl = document.getElementById('dr-hint');
      if (hintEl) hintEl.remove();
      setStatus('模式已关，当前 ' + Math.round(angle) + '°');
    }
    syncState();
  }
  $('dr-drag').addEventListener('click', function () { setDrag(!dragOn); });
  window.addEventListener('keydown', function (e) {
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'f' || e.key === 'F') { setDrag(!dragOn); e.preventDefault(); e.stopPropagation(); }
    else if (e.key === 'Escape' && dragOn) { setDrag(false); }
    else if (dragOn && (e.key === 'q' || e.key === 'Q')) { setAngle(angle - 15); e.preventDefault(); }
    else if (dragOn && (e.key === 'e' || e.key === 'E')) { setAngle(angle + 15); e.preventDefault(); }
    else if (dragOn && e.key === '0') { tx = 0; ty = 0; userScale = 1; setAngle(0); e.preventDefault(); }
  }, true);
  window.addEventListener('resize', function () { cachedRects = null; positionOverlay(); });
  window.addEventListener('scroll', function () { cachedRects = null; }, true);


  // 画布尺寸/帧切换后若已旋转，重新贴合新画布
  setInterval(function () {
    if (angle !== 0 && targets.length && !targets.every(function (o) { return document.contains(o.el); })) {
      targets = []; apply();
    }
  }, 2000);

  setInterval(function () {
    var dot = document.getElementById('dr-dot');
    if (!dot) return;
    var st = document.documentElement.dataset.drNative;
    dot.style.color = !nativeMode ? '#888' : st === 'applied' ? '#35c759' : st === 'notfound' ? '#ff453a' : '#888';
    dot.title = !nativeMode ? '整图旋转模式' : st === 'applied' ? '原生引擎已接管' : st === 'notfound' ? '未找到页面画布引擎' : '原生引擎检测中';
  }, 600);
})();
