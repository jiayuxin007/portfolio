/* ============================================================================
   胶囊 · 组合皮肤 COMBO —— 自动挂件
   ----------------------------------------------------------------------------
   组合皮肤（capsule-combo.css）除了按钮底面，还要一层 <i class="fx"> 承载
   全息虹彩和故障切片。纯 CSS 造不出元素，这里按需补上，页面 HTML 不用手写：

     <button class="cap cap--nav">…</button>
       ↓ 本文件运行后
     <button class="cap cap--nav">…<i class="fx" aria-hidden="true"></i></button>

   规则：
     · 只挂 .cap，不挂 .cap-group 里的"段"（EN / IT 那种），
       分段开关的玻璃本体是外框，段里再叠一层就是双层玻璃。
     · 已经手写过 .fx 的不重复挂；不想要这一层的给元素加 data-cap-no-fx。
     · 后建的胶囊（Capsule.create）也会自动带上 —— 包了一层 create 而已。
     · 纯装饰：.fx 是 aria-hidden 的 <i>，不参与排版、不接收指针事件。

   用法（放在 capsule.css 之后、capsule.js 之后）：
     <link rel="stylesheet" href="asset/ui/capsule-combo.css">
     <script src="asset/ui/capsule.js"></script>
     <script src="asset/ui/capsule-combo.js"></script>
   ========================================================================== */
(function (global) {
  'use strict';

  var FX = 'fx';

  /* 只认直接子元素：嵌套的胶囊（理论上不会有）不该抢别人的层 */
  function hasFx(el) {
    for (var i = 0; i < el.children.length; i++) {
      if (el.children[i].classList.contains(FX)) return true;
    }
    return false;
  }

  function decorateOne(el) {
    if (!el || !el.classList || !el.classList.contains('cap')) return false;
    if (el.hasAttribute('data-cap-no-fx')) return false;

    /* 分段开关里的段：玻璃长在外框上，段里不再叠层 */
    var parent = el.parentElement;
    if (parent && parent.classList.contains('cap-group')) return false;

    if (hasFx(el)) return false;

    var fx = document.createElement('i');
    fx.className = FX;
    fx.setAttribute('aria-hidden', 'true');
    el.appendChild(fx);
    return true;
  }

  /* root 可以是 document，也可以是某颗胶囊 / 某个容器 */
  function decorate(root) {
    var scope = root || document;
    var count = 0;

    if (scope.classList && scope.classList.contains('cap') && decorateOne(scope)) count++;

    var list = scope.querySelectorAll ? scope.querySelectorAll('.cap') : [];
    Array.prototype.forEach.call(list, function (el) {
      if (decorateOne(el)) count++;
    });
    return count;
  }

  /* 组件自己 new 出来的胶囊也要带上：只包一层 create，不动内部逻辑 */
  function hook() {
    var C = global.Capsule;
    if (!C || C.__comboHooked || typeof C.create !== 'function') return;

    var create = C.create;
    C.create = function () {
      var api = create.apply(this, arguments);
      if (api && api.el) decorateOne(api.el);
      return api;
    };
    C.__comboHooked = true;
  }

  function start() {
    hook();
    decorate(document);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }

  global.CapsuleCombo = {
    decorate: decorate,
    decorateOne: decorateOne,
    version: '1.0.0',
  };
})(typeof window !== 'undefined' ? window : this);
