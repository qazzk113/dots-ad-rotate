// DOTS-AD 标注坐标修正（页面世界）
// 画面旋转/平移/缩放后，标注工具按原始布局算鼠标位置会错位。
// 模式关闭时拦截画布上的鼠标/指针事件，把坐标逆变换回原始布局再重新派发，
// 这样保持旋转状态也能正常点选、画线、拖顶点。
// 必须在页面世界跑：隔离世界里给事件改的 offsetX 页面读不到。
(function () {
  'use strict';
  if (window.__drCorrectInjected) return;
  window.__drCorrectInjected = true;

  function state() {
    try { return JSON.parse(document.documentElement.dataset.drState || 'null'); }
    catch (e) { return null; }
  }
  function isPristine(st) { return st.angle === 0 && st.tx === 0 && st.ty === 0 && st.userScale === 1; }
  function eventInCanvas(e, st) {
    var node = e.target;
    while (node && node !== document.body) {
      if (node.dataset && (node.dataset.drTarget || node.dataset.drWrap)) return true;
      if (node.id === 'dots-rot-panel') return false;
      node = node.parentElement;
    }
    // 目标是覆盖层等其他元素：坐标落在旋转后画布包围框内也算
    var els = document.querySelectorAll('[data-dr-target]');
    if (els.length) {
      var r = els[0].getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return true;
    }
    return false;
  }
  var TYPES = ['mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'pointerdown', 'pointermove', 'pointerup', 'wheel', 'contextmenu'];
  TYPES.forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (e.__drCorrected) return;
      var st = state();
      if (!st || st.dragOn || isPristine(st) || !st.rects || !st.rects.length) return;
      if (st.native && st.correctNative === false) return;
      if (!eventInCanvas(e, st)) return;
      var main = st.rects[0];
      var cx = main.left + main.width / 2, cy = main.top + main.height / 2;
      // 逆变换：visual = center + T + R*S*(orig-center)
      var vx = e.clientX - cx - st.tx, vy = e.clientY - cy - st.ty;
      var rad = -st.angle * Math.PI / 180;
      var cos = Math.cos(rad), sin = Math.sin(rad);
      var ox = cx + (vx * cos - vy * sin) / st.userScale;
      var oy = cy + (vx * sin + vy * cos) / st.userScale;
      // 只停传播不 preventDefault：取消 pointerdown 会吞掉后续 mousedown
      e.stopPropagation(); e.stopImmediatePropagation();
      var init = {
        bubbles: true, cancelable: true, composed: true, view: window,
        clientX: ox, clientY: oy,
        screenX: e.screenX + (ox - e.clientX), screenY: e.screenY + (oy - e.clientY),
        button: e.button, buttons: e.buttons, detail: e.detail,
        ctrlKey: e.ctrlKey, altKey: e.altKey, shiftKey: e.shiftKey, metaKey: e.metaKey,
        movementX: e.movementX || 0, movementY: e.movementY || 0
      };
      var ev;
      if (type === 'wheel' && window.WheelEvent) {
        init.deltaX = e.deltaX; init.deltaY = e.deltaY; init.deltaMode = e.deltaMode;
        ev = new WheelEvent(type, init);
      } else if (type.indexOf('pointer') === 0 && window.PointerEvent) {
        init.pointerId = e.pointerId; init.pointerType = e.pointerType;
        init.pressure = e.pressure; init.isPrimary = e.isPrimary;
        ev = new PointerEvent(type, init);
      } else {
        ev = new MouseEvent(type, init);
      }
      ev.__drCorrected = true;
      var targetRect = main;
      var els = document.querySelectorAll('[data-dr-target]');
      for (var i = 0; i < els.length && i < st.rects.length; i++) {
        if (els[i] === e.target) targetRect = st.rects[i];
      }
      try {
        Object.defineProperty(ev, 'offsetX', { value: ox - targetRect.left });
        Object.defineProperty(ev, 'offsetY', { value: oy - targetRect.top });
        Object.defineProperty(ev, 'pageX', { value: ox + window.scrollX });
        Object.defineProperty(ev, 'pageY', { value: oy + window.scrollY });
        Object.defineProperty(ev, 'layerX', { value: ox - targetRect.left });
        Object.defineProperty(ev, 'layerY', { value: oy - targetRect.top });
        Object.defineProperty(ev, 'x', { value: ox });
        Object.defineProperty(ev, 'y', { value: oy });
      } catch (err) {}
      document.documentElement.dataset.drLastClick = JSON.stringify({
        type: type, visual: [Math.round(e.clientX), Math.round(e.clientY)],
        corrected: [Math.round(ox), Math.round(oy)],
        offset: [Math.round(ox - targetRect.left), Math.round(oy - targetRect.top)],
        angle: Math.round(st.angle), tx: st.tx, ty: st.ty, userScale: +st.userScale.toFixed(3)
      });
      e.target.dispatchEvent(ev);
    }, true);
  });

  // ---------- 原生旋转：直接改 Fabric 画布 viewportTransform ----------
  // 页面自己旋转，标注工具的坐标换算原生正确，落点不会错位。
  var fabricCanvas = null, origVpt = null, lastApplied = null;
  function isFabricCanvas(o) {
    return o && typeof o === 'object' && o.lowerCanvasEl && o.upperCanvasEl &&
      Array.isArray(o.viewportTransform) && o.viewportTransform.length === 6 &&
      (typeof o.requestRenderAll === 'function' || typeof o.renderAll === 'function');
  }
  function scanForFabric() {
    var found = [];
    var seen = new WeakSet();
    function walk(o, depth) {
      if (!o || typeof o !== 'object' || depth > 6 || seen.has(o)) return;
      seen.add(o);
      if (isFabricCanvas(o)) { found.push(o); return; }
      var keys;
      try { keys = Object.keys(o); } catch (e) { return; }
      for (var i = 0; i < keys.length && i < 200; i++) {
        var k = keys[i];
        if (k === 'ownerDocument' || k === 'parentNode' || k === 'children' || k === '_element') continue;
        try { walk(o[k], depth + 1); } catch (e) {}
        if (found.length > 4) return;
      }
    }
    // 1) React fiber：从画布元素往上找
    var els = document.querySelectorAll('[data-dr-target]');
    for (var i = 0; i < els.length; i++) {
      var node = els[i];
      for (var up = 0; node && up < 6; up++, node = node.parentElement) {
        for (var k in node) {
          if (k.indexOf('__reactFiber') === 0 || k.indexOf('__reactProps') === 0) {
            var fiber = node[k], hops = 0;
            while (fiber && hops++ < 60) {
              walk(fiber.memoizedState, 0); walk(fiber.memoizedProps, 0);
              if (fiber.stateNode) walk(fiber.stateNode, 0);
              var queue = [fiber.child], seenF = 0;
              while (queue.length && seenF++ < 400) {
                var f = queue.shift();
                if (!f) continue;
                walk(f.memoizedState, 0); walk(f.memoizedProps, 0);
                if (f.stateNode) walk(f.stateNode, 0);
                if (f.child) queue.push(f.child);
                if (f.sibling) queue.push(f.sibling);
                if (found.length > 4) break;
              }
              fiber = fiber.return;
            }
          }
        }
      }
      if (els[i].__fabricCanvas) walk(els[i].__fabricCanvas, 0);
    }
    // 2) dva store
    try { if (window.g_app && window.g_app._store) walk(window.g_app._store.getState(), 0); } catch (e) {}
    // 3) window 全局
    if (!found.length) {
      for (var g in window) {
        try { if (isFabricCanvas(window[g])) found.push(window[g]); } catch (e) {}
      }
    }
    if (!found.length) return null;
    // 选 lowerCanvasEl 面积最大的（主 BEV）
    found.sort(function (a, b) {
      var ra = a.lowerCanvasEl.getBoundingClientRect(), rb = b.lowerCanvasEl.getBoundingClientRect();
      return rb.width * rb.height - ra.width * ra.height;
    });
    return found[0];
  }
  function matMul(m, n) { // m ∘ n
    return [
      m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]
    ];
  }
  function matInv(m) {
    var det = m[0] * m[3] - m[1] * m[2];
    if (!det) return [1, 0, 0, 1, 0, 0];
    return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det,
      (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
  }
  function composeMat(st, fc) {
    var w = fc.width || fc.lowerCanvasEl.clientWidth, h = fc.height || fc.lowerCanvasEl.clientHeight;
    var cx = w / 2, cy = h / 2;
    var rad = st.angle * Math.PI / 180;
    var cos = Math.cos(rad) * st.userScale, sin = Math.sin(rad) * st.userScale;
    // T(center+pan) * R*S * T(-center)
    return [cos, sin, -sin, cos,
      cx + st.tx - (cos * cx - sin * cy), cy + st.ty - (sin * cx + cos * cy)];
  }
  function sameMat(a, b) {
    if (!a || !b) return false;
    for (var i = 0; i < 6; i++) if (Math.abs(a[i] - b[i]) > 1e-6) return false;
    return true;
  }

  // ---------- 底层解除：拦截 viewportTransform 赋值 ----------
  // 页面任何代码想把角度重置掉，赋值瞬间就被改写：吸收它的缩放/平移，
  // 旋转角度坚持插件的。不靠轮询顶回去，限制在源头失效。
  var hookedCanvas = null;
  function hookViewport(fc) {
    if (hookedCanvas === fc) return;
    hookedCanvas = fc;
    var stored = fc.viewportTransform.slice();
    try {
      Object.defineProperty(fc, 'viewportTransform', {
        configurable: true, enumerable: true,
        get: function () { return stored; },
        set: function (v) {
          var st = state();
          if (!st || !st.native || isPristine(st) || !Array.isArray(v)) { stored = v; return; }
          var compose = composeMat(st, fc);
          var desired = matMul(compose, origVpt || v);
          if (sameMat(v, desired)) { stored = v; return; }
          // 外部赋值：只吸收缩放/平移，角度用插件的
          var os = Math.hypot(v[0], v[1]) / (st.userScale || 1);
          var inv = matInv([compose[0], compose[1], compose[2], compose[3], 0, 0]);
          var oe = inv[0] * (v[4] - compose[4]) + inv[2] * (v[5] - compose[5]);
          var of = inv[1] * (v[4] - compose[4]) + inv[3] * (v[5] - compose[5]);
          origVpt = [os, 0, 0, os, oe, of];
          stored = matMul(compose, origVpt);
          lastApplied = stored;
        }
      });
    } catch (e) {}
    // 常见视图方法包一层，调用后立即重申旋转
    ['setViewportTransform', 'absolutePan', 'relativePan', 'zoomToPoint', 'setZoom'].forEach(function (name) {
      if (typeof fc[name] !== 'function' || fc[name].__drWrapped) return;
      var orig = fc[name];
      var wrapped = function () {
        var r = orig.apply(this, arguments);
        applyNative();
        return r;
      };
      wrapped.__drWrapped = true;
      try { fc[name] = wrapped; } catch (e) {}
    });
  }
  function applyNative() {
    var st = state();
    if (!st) return;
    if (!st.native) {
      // 切回整图模式：把原生视图变换还原，别让页面留着旋转残影
      if (fabricCanvas && origVpt && lastApplied) {
        fabricCanvas.viewportTransform = origVpt.slice();
        if (fabricCanvas.requestRenderAll) fabricCanvas.requestRenderAll();
        else if (fabricCanvas.renderAll) fabricCanvas.renderAll();
        lastApplied = null;
        document.documentElement.dataset.drNative = 'restored';
      }
      return;
    }
    if (!fabricCanvas || !document.contains(fabricCanvas.lowerCanvasEl)) {
      fabricCanvas = scanForFabric();
      origVpt = null; lastApplied = null;
    }
    if (!fabricCanvas) {
      document.documentElement.dataset.drNative = 'notfound';
      document.documentElement.dataset.drNativeDiag = JSON.stringify({
        fabric: false, href: location.pathname,
        canvases: Array.prototype.map.call(document.querySelectorAll('canvas'), function (c) {
          var r = c.getBoundingClientRect();
          return { cls: c.className, w: Math.round(r.width), h: Math.round(r.height) };
        }),
        hasDva: !!(window.g_app && window.g_app._store),
        dvaKeys: (window.g_app && window.g_app._store) ? Object.keys(window.g_app._store.getState()) : [], rotationKeys: rotationKeys
      });
      return;
    }
    if (!origVpt) {
      var cand = fabricCanvas.viewportTransform.slice();
      var cw = fabricCanvas.width || 1172, ch = fabricCanvas.height || 742;
      if (Math.abs(cand[4]) > cw * 1.5 || Math.abs(cand[5]) > ch * 1.5 || Math.hypot(cand[0], cand[1]) > 2) {
        cand = [Math.min(Math.hypot(cand[0], cand[1]), 0.5), 0, 0, Math.min(Math.hypot(cand[0], cand[1]), 0.5), 0, 0];
      }
      origVpt = cand;
    }
    hookViewport(fabricCanvas);
    var compose = composeMat(st, fabricCanvas);
    var cur = fabricCanvas.viewportTransform;
    // 应用自己改了 vpt（缩放/切帧/重置角度）：只吸收它的缩放和平移，
    // 旋转角度坚持用我们的——否则应用一重置，旋转就被吸收没了（真实页已实测）
    if (lastApplied && !sameMat(cur, lastApplied) && !isPristine(st)) {
      var os = Math.hypot(cur[0], cur[1]) / (st.userScale || 1);
      var inv = matInv([compose[0], compose[1], compose[2], compose[3], 0, 0]);
      var oe = inv[0] * (cur[4] - compose[4]) + inv[2] * (cur[5] - compose[5]);
      var of = inv[1] * (cur[4] - compose[4]) + inv[3] * (cur[5] - compose[5]);
      origVpt = [os, 0, 0, os, oe, of];
    }
    var desired = isPristine(st) ? origVpt.slice() : matMul(compose, origVpt);
    if (!sameMat(cur, desired)) {
      fabricCanvas.viewportTransform = desired;
      if (fabricCanvas.requestRenderAll) fabricCanvas.requestRenderAll();
      else if (fabricCanvas.renderAll) fabricCanvas.renderAll();
    }
    lastApplied = desired;
    document.documentElement.dataset.drNative = 'applied';
    document.documentElement.dataset.drNativeDiag = JSON.stringify({
      fabric: true, vpt: fabricCanvas.viewportTransform.map(function (n) { return +n.toFixed(4); }),
      width: fabricCanvas.width, height: fabricCanvas.height,
      objects: fabricCanvas._objects ? fabricCanvas._objects.length : null, rotationKeys: rotationKeys,
      hooked: hookedCanvas === fabricCanvas,
      methods: ['setViewportTransform','absolutePan','relativePan','zoomToPoint','setZoom','getZoom','requestRenderAll'].filter(function (n) { return typeof fabricCanvas[n] === 'function'; })
    });
  }
  setInterval(applyNative, 120);
  // ---------- 解除页面不能旋转的设定 ----------
  // 扫描 dva store / React 状态里与旋转相关的开关：lock/disable 类置 false，
  // enable/allow/can 类置 true；其余旋转字段只记录进诊断，不乱改。
  var rotationKeys = [];
  function unlockRotation() {
    rotationKeys = [];
    var seen = new WeakSet();
    function walk(o, depth, path) {
      if (!o || typeof o !== 'object' || depth > 7 || seen.has(o)) return;
      seen.add(o);
      var keys;
      try { keys = Object.keys(o); } catch (e) { return; }
      for (var i = 0; i < keys.length && i < 300; i++) {
        var k = keys[i];
        if (/rotat|angle/i.test(k)) {
          var v;
          try { v = o[k]; } catch (e) { continue; }
          if (typeof v === 'boolean' || typeof v === 'number') {
            var entry = { path: path + '.' + k, value: v };
            if (typeof v === 'boolean') {
              if (/(lock|disable|forbid|ban)/i.test(k) && v === true) { try { o[k] = false; entry.flippedTo = false; } catch (e) {} }
              else if (/(enable|allow|can|support)/i.test(k) && v === false) { try { o[k] = true; entry.flippedTo = true; } catch (e) {} }
            }
            if (rotationKeys.length < 60 && !/(inputData|followData|_objects|allFollowObjects|allFrameData|allImageInfo)/.test(entry.path)) rotationKeys.push(entry);
          }
        }
        if (k === 'ownerDocument' || k === 'parentNode' || k === 'children') continue;
        try { walk(o[k], depth + 1, path + '.' + k); } catch (e) {}
      }
    }
    try { if (window.g_app && window.g_app._store) walk(window.g_app._store.getState(), 0, 'dva'); } catch (e) {}
    var els = document.querySelectorAll('[data-dr-target]');
    for (var i = 0; i < els.length; i++) {
      var node = els[i];
      for (var up = 0; node && up < 6; up++, node = node.parentElement) {
        for (var k in node) {
          if (k.indexOf('__reactFiber') === 0) {
            var fiber = node[k], hops = 0;
            while (fiber && hops++ < 40) {
              walk(fiber.memoizedState, 0, 'fiber.state');
              walk(fiber.memoizedProps, 0, 'fiber.props');
              fiber = fiber.return;
            }
          }
        }
      }
    }
    // Fabric 对象级旋转锁一并解除（只改锁标志，不动坐标）
    if (fabricCanvas && fabricCanvas._objects) {
      fabricCanvas._objects.forEach(function (obj) {
        if (obj.lockRotation) obj.lockRotation = false;
      });
    }
    return rotationKeys;
  }
  setInterval(function () {
    var st = state();
    if (st && st.native) unlockRotation();
  }, 2000);

})();
