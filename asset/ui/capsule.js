/* ============================================================================
   胶囊按钮 / 胶囊导航框 —— 行为层
   ----------------------------------------------------------------------------
   纯原生、零依赖、非 module（用 <script src> 引入即可，file:// 直接打开也能跑）。
   样式在同目录的 capsule.css 里，两者合起来才是一个完整组件。

   暴露 window.Capsule：
     Capsule.create(opts)        新建一个胶囊（返回 api，元素在 api.el）
     Capsule.bind(el, opts)      给已有的 <a>/<button> 挂行为，返回同一个 api
     Capsule.get(el)             取回已绑定的 api，没绑过返回 null
     Capsule.enhance(root)       渐进增强：扫描 [data-cap] 自动绑定

   opts（全部可省）：
     label        主文字，可为空
     meta         右侧副文字，可为空
     href         有值就建 <a>，否则建 <button>（也可以显式给 tag）
     variant      'nav' | 'sm' | 'lg'，对应 cap--nav / cap--sm / cap--lg
     className    额外类名
     id / ariaLabel / title
     selectable   true → 点击后自动切 is-active / aria-pressed
     selected     初始选中态
     disabled     初始禁用态
     payload      任意数据，会原样回传给每个回调

   四个回调（接入位置就是这个文件里标注的调用点）：
     onClick(ev, payload)              原生点击；禁用态不触发，<a href> 照常跳转
     onHoverChange(isHovered, payload) 鼠标进 / 出（触屏不算，避免"点完卡在亮态"）
     onSelect(ev, payload)             语义化的"选中"，在 onClick 之后
     onStateChange(state, payload)     任一状态位变化都会调，state = 只读快照

   api：
     el / payload / state / setSelected(bool) / setDisabled(bool)
     setLabel(text) / setMeta(text) / getState() / destroy()
   ========================================================================== */
(function (global) {
  'use strict';

  var bindings = new WeakMap();   // el -> api

  var DEFAULTS = {
    label: '',
    meta: '',
    href: null,
    tag: null,
    variant: 'nav',
    className: '',
    id: null,
    ariaLabel: null,
    title: '',
    selectable: false,
    selected: false,
    disabled: false,
    payload: null,
    onClick: null,
    onHoverChange: null,
    onSelect: null,
    onStateChange: null,
  };

  /* --------------------------------------------------------------- 内部工具 */

  /* 状态快照：回调拿到的永远是拷贝，外部改不动组件内部状态 */
  function snapshot(s) {
    return {
      hovered: s.hovered,
      pressed: s.pressed,
      focused: s.focused,
      selected: s.selected,
      disabled: s.disabled,
    };
  }

  function setAttr(el, name, value) {
    if (value == null || value === '') el.removeAttribute(name);
    else el.setAttribute(name, value);
  }

  /* 一个胶囊里只有一行，行里最多两个槽：主文字 + 右侧副文字。
     槽是空的就 :empty → display:none，所以"只有左侧"或"只有右侧"都不会歪。 */
  function buildRow(el, label, meta) {
    var row = el.querySelector('.cap__row');
    if (!row) {
      row = document.createElement('span');
      row.className = 'cap__row';
      el.appendChild(row);
    }
    var labelEl = row.querySelector('.cap__label');
    if (!labelEl) {
      labelEl = document.createElement('span');
      labelEl.className = 'cap__label';
      row.insertBefore(labelEl, row.firstChild);
    }
    labelEl.textContent = label == null ? '' : String(label);

    var metaEl = row.querySelector('.cap__meta');
    if (meta == null || meta === '') {
      if (metaEl) metaEl.remove();
    } else {
      if (!metaEl) {
        metaEl = document.createElement('span');
        metaEl.className = 'cap__meta';
        row.appendChild(metaEl);
      }
      metaEl.textContent = String(meta);
    }
  }


  /* ------------------------------------------------------------------ bind */
  function bind(el, opts) {
    var cached = bindings.get(el);
    if (cached) return cached;

    var o = Object.assign({}, DEFAULTS, opts || {});

    /* 手写 HTML 里已经带了 is-active / aria-pressed / disabled 的，
       不能被 bind 抹掉 —— 组件要能接管现成标记，而不是只认 JS 建的。 */
    var domSelected = el.classList.contains('is-active') ||
      el.getAttribute('aria-pressed') === 'true';
    var domDisabled = el.hasAttribute('disabled') ||
      el.getAttribute('aria-disabled') === 'true';

    var state = {
      hovered: false,
      pressed: false,
      focused: false,
      selected: !!o.selected || domSelected,
      disabled: !!o.disabled || domDisabled,
    };

    el.classList.add('cap');
    String(o.className || '').split(/\s+/).filter(Boolean).forEach(function (c) {
      el.classList.add(c);
    });

    /* 禁用的 <a> 没有 disabled 属性：用 aria-disabled + 拦点击来表达，
       链接仍能获得焦点（读屏用户听得到"不可用"），但点不动。
       没禁用时不写 aria-disabled="false"，省得每颗按钮都挂一条噪音属性。 */
    function applyDisabled() {
      if (el.tagName === 'BUTTON') {
        el.disabled = state.disabled;
      } else if (state.disabled) {
        el.setAttribute('aria-disabled', 'true');
      } else {
        el.removeAttribute('aria-disabled');
      }
      el.classList.toggle('is-disabled', state.disabled);
    }

    function applySelected() {
      el.classList.toggle('is-active', state.selected);
      if (o.selectable || el.hasAttribute('aria-pressed')) {
        el.setAttribute('aria-pressed', state.selected ? 'true' : 'false');
      }
    }

    /* 所有状态变化都从这里过：先比对快照，真变了才通知 */
    function emit(prev) {
      if (!o.onStateChange) return;
      var next = snapshot(state);
      if (prev &&
          prev.hovered === next.hovered &&
          prev.pressed === next.pressed &&
          prev.focused === next.focused &&
          prev.selected === next.selected &&
          prev.disabled === next.disabled) return;
      o.onStateChange(next, o.payload);          // ← onStateChange 接入点
    }

    function patch(part, onChange) {
      var prev = snapshot(state);
      Object.keys(part).forEach(function (k) { state[k] = part[k]; });
      if (onChange) onChange();
      emit(prev);
    }

    /* —— 指针 —— */
    /* 触屏没有真正的 hover：pointerenter 只认 mouse，否则移动端点一下就会
       留下一个永不消退的亮态（触屏上的 pointerleave 不可靠）。 */
    function onPointerEnter(ev) {
      if (ev.pointerType && ev.pointerType !== 'mouse') return;
      if (state.disabled) return;
      patch({ hovered: true });
      if (o.onHoverChange) o.onHoverChange(true, o.payload);      // ← 悬停回调
    }

    function onPointerLeave(ev) {
      if (ev.pointerType && ev.pointerType !== 'mouse') return;
      patch({ hovered: false, pressed: false });
      if (o.onHoverChange) o.onHoverChange(false, o.payload);
    }

    function onPointerDown() {
      if (state.disabled) return;
      patch({ pressed: true });
    }

    function onPointerUp() {
      if (!state.pressed) return;
      patch({ pressed: false });
    }

    /* —— 键盘焦点：和 hover 分开，focus 不冒充 hover —— */
    function onFocus() { patch({ focused: true }); }
    function onBlur()  { patch({ focused: false, pressed: false }); }

    /* —— 激活 —— */
    function onClick(ev) {
      if (state.disabled) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        return;
      }
      if (o.onClick) o.onClick(ev, o.payload);                    // ← onClick 接入点

      if (o.selectable && !state.selected) {
        patch({ selected: true }, applySelected);
      }
      if (o.onSelect) o.onSelect(ev, o.payload);                  // ← onSelect 接入点
    }

    /* 非原生按钮（role="button" 的 div）补键盘激活；<a>/<button> 有原生行为 */
    function onKeyDown(ev) {
      if (el.tagName === 'BUTTON' || el.tagName === 'A') return;
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      el.click();
    }

    el.addEventListener('pointerenter', onPointerEnter);
    el.addEventListener('pointerleave', onPointerLeave);
    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointerup', onPointerUp);
    el.addEventListener('pointercancel', onPointerUp);
    el.addEventListener('focus', onFocus);
    el.addEventListener('blur', onBlur);
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKeyDown);

    /* 初始态先落到 DOM 上，再交给页面（不然首帧会和 HTML 里写的不一致） */
    applyDisabled();
    applySelected();

    var api = {
      el: el,
      payload: o.payload,
      setSelected: function (on) { patch({ selected: !!on }, applySelected); return api; },
      setDisabled: function (on) { patch({ disabled: !!on }, applyDisabled); return api; },
      /* 换文案：只改文字槽，不动结构（宽度变化由 CSS 自己撑开） */
      setLabel: function (text) { o.label = text; buildRow(el, text, o.meta); return api; },
      setMeta: function (text) { o.meta = text; buildRow(el, o.label, text); return api; },
      getState: function () { return snapshot(state); },
      destroy: function () {
        el.removeEventListener('pointerenter', onPointerEnter);
        el.removeEventListener('pointerleave', onPointerLeave);
        el.removeEventListener('pointerdown', onPointerDown);
        el.removeEventListener('pointerup', onPointerUp);
        el.removeEventListener('pointercancel', onPointerUp);
        el.removeEventListener('focus', onFocus);
        el.removeEventListener('blur', onBlur);
        el.removeEventListener('click', onClick);
        el.removeEventListener('keydown', onKeyDown);
        el.classList.remove('is-disabled');
        bindings.delete(el);
      },
    };

    /* state 也给一个只读视图，方便外部在回调之外读当前状态 */
    Object.defineProperty(api, 'state', { get: function () { return snapshot(state); } });

    bindings.set(el, api);
    return api;
  }

  /* ---------------------------------------------------------------- create */
  function create(opts) {
    var o = Object.assign({}, DEFAULTS, opts || {});
    var tag = o.tag || (o.href ? 'a' : 'button');
    var el = document.createElement(tag);

    el.className = ['cap', 'cap--' + (o.variant || 'nav')]
      .concat(String(o.className || '').split(/\s+/).filter(Boolean))
      .join(' ');
    if (o.id) el.id = o.id;

    if (tag === 'a') {
      el.href = o.href || '#';
    } else if (tag === 'button') {
      el.type = 'button';
    }

    setAttr(el, 'aria-label', o.ariaLabel);
    setAttr(el, 'title', o.title);
    buildRow(el, o.label, o.meta);

    return bind(el, o);
  }

  /* --------------------------------------------------------------- enhance
     给 HTML 里已经写好的胶囊挂行为（不必在 JS 里重建 DOM）：
       <button class="cap cap--nav" data-cap="works" data-cap-payload='{"id":3}'>
     绑定后组件往外抛 DOM 事件，任何地方都能监听，不需要知道内部实现：
       cap:click / cap:select / cap:statechange                               */
  function parsePayload(raw) {
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return raw; }
  }

  function enhance(root) {
    var scope = root || document;
    var list = scope.querySelectorAll ? scope.querySelectorAll('[data-cap]') : [];
    Array.prototype.forEach.call(list, function (el) {
      if (bindings.has(el)) return;
      var payload = parsePayload(el.getAttribute('data-cap-payload')) || el.getAttribute('data-cap');
      bind(el, {
        payload: payload,
        selectable: el.getAttribute('data-cap-selectable') !== null,
        selected: el.getAttribute('aria-pressed') === 'true',
        onClick: function (ev) {
          el.dispatchEvent(new CustomEvent('cap:click', {
            bubbles: true, detail: { payload: payload, event: ev },
          }));
        },
        onSelect: function (ev) {
          el.dispatchEvent(new CustomEvent('cap:select', {
            bubbles: true, detail: { payload: payload, event: ev },
          }));
        },
        onStateChange: function (state) {
          el.dispatchEvent(new CustomEvent('cap:statechange', {
            bubbles: true, detail: { state: state, payload: payload },
          }));
        },
      });
    });
    return list.length;
  }

  global.Capsule = {
    create: create,
    bind: bind,
    get: function (el) { return bindings.get(el) || null; },
    enhance: enhance,
    version: '1.0.0',
  };
})(typeof window !== 'undefined' ? window : this);
