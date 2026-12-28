/*! Cafe Knotted - Mochi Cheesecake pre-order: menu link and pop-up (loads on every page of the site). Files 2026.12.27-5 */
(function () {
  'use strict';

  var PAGE = '/mochi-cheesecake-pre-order';
  var LABEL = 'Mochi Cheesecake Pre-Order';
  var STARTS = Date.UTC(2026, 11, 28, 18, 0, 0);   // Mon Dec 28, 2026, 10:00 AM Pacific: ordering opens
  var ENDS = Date.UTC(2027, 0, 29, 8, 0, 0);       // Fri Jan 29, 2027, 12:00 AM Pacific. The last day to order is Thu Jan 28.
  var COMING_SOON = true;                          // before STARTS: true shows the menu link and a "Coming Soon" pop-up; false keeps both hidden
  var SOON_BUTTON = 'Coming Soon';
  var SOON_NOTE = ['Pre-orders open Monday, December\u00a028 at 10\u00a0AM', 'First pick-up day: Sunday, January\u00a03'];
  var OPEN_BUTTON = 'Pre-Order Now';
  var OPEN_NOTE = ['Pick-ups January\u00a03\u00a0\u2013\u00a031 \u00b7 Arts District'];
  var EVERY_HOURS = 24;                            // once a visitor closes it, it stays away this long
  var DELAY_MS = 1200;
  var LABEL_SHORT = 'Pre-Order';                    // used in the desktop menu when the screen is too narrow for the full label
  var LOGO_CLEAR = 36;                             // px kept free between the logo and the nearest menu link
  var MIN_GAP = { one: 40, two: 30, short: 12 };   // least space between menu links for each way of writing the label

  var script = document.currentScript;
  var BASE = script && script.src ? script.src.replace(/[^\/]*$/, '') : '';
  // For checking the pop-up at any time: add ?popup=soon or ?popup=open to a page address (?popup=preview shows the current one).
  var asked = (/[?&]popup=(preview|soon|open)(&|$)/.exec(window.location.search) || [])[1] || '';
  var forced = !!asked;
  var lastFocus = null;

  /** 'soon' before ordering opens, 'open' while it runs, 'off' once it is over (and beforehand when COMING_SOON is false). */
  function phase() {
    var now = Date.now();
    if (now >= ENDS) return 'off';
    if (now >= STARTS) return 'open';
    return COMING_SOON ? 'soon' : 'off';
  }

  /** Which pop-up to draw. */
  function kind() {
    if (asked === 'soon' || asked === 'open') return asked;
    return phase() === 'soon' ? 'soon' : 'open';
  }

  function seen(set) {
    var key = kind() === 'soon' ? 'kmp.seen.soon' : 'kmp.seen';   // closing "Coming Soon" does not hide "Pre-Order Now" once ordering opens
    try {
      if (set) { window.localStorage.setItem(key, String(Date.now())); return true; }
      var t = Number(window.localStorage.getItem(key) || 0);
      return t > 0 && Date.now() - t < EVERY_HOURS * 3600000;
    } catch (e) { return false; }
  }

  function shouldShow() {
    if (forced) return true;
    if (phase() === 'off') return false;
    if (window.self !== window.top) return false;                          // inside the Squarespace editor
    if (window.location.pathname.replace(/\/+$/, '') === PAGE) return false; // already on the order page
    return !seen();
  }

  function close() {
    var el = document.getElementById('kmp');
    if (!el) return;
    seen(true);
    el.parentNode.removeChild(el);
    document.removeEventListener('keydown', onKey, true);
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
  }

  function onKey(e) {
    var el = document.getElementById('kmp');
    if (!el) return;
    if (e.key === 'Escape' || e.keyCode === 27) { e.preventDefault(); close(); return; }
    if (e.key === 'Tab' || e.keyCode === 9) {
      var f = el.querySelectorAll('a[href],button');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      else if (!el.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    }
  }

  function show() {
    if (document.getElementById('kmp') || !shouldShow()) return;
    var css = '#kmp{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(20,10,6,.62);opacity:0;transition:opacity .25s ease;font-family:"Be Vietnam Pro",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}' +
      '#kmp.kmp-in{opacity:1}' +
      '#kmp *{box-sizing:border-box}' +
      '#kmp .kmp-card{position:relative;width:min(420px,100%,max(240px,calc((100vh - 190px)*.75)));background:#1d120d;border-radius:16px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.5);transform:translateY(10px);transition:transform .25s ease}' +
      '#kmp.kmp-in .kmp-card{transform:none}' +
      '#kmp .kmp-pic{display:block;margin:0;padding:0;line-height:0}' +
      '#kmp .kmp-pic img{display:block;width:100%;height:auto;max-width:none;margin:0;border:0;border-radius:0!important}' +
      '#kmp .kmp-x{position:absolute;top:10px;right:10px;width:40px;height:40px;min-width:0;min-height:0;border-radius:50%;border:0;margin:0;padding:0;background:rgba(20,10,6,.68);color:#fff;font:400 22px/1 Arial,sans-serif;cursor:pointer;-webkit-appearance:none;appearance:none}' +
      '#kmp .kmp-x:hover{background:rgba(20,10,6,.9)}' +
      '#kmp .kmp-x:focus-visible,#kmp .kmp-btn:focus-visible{outline:3px solid #ffd9a8;outline-offset:2px}' +
      '#kmp .kmp-cta{padding:14px}' +
      '#kmp .kmp-btn{display:block;width:100%;margin:0;background:#f3e6d6;color:#1d120d;border:0;border-radius:999px;padding:14px 18px;font:inherit;font-weight:600;font-size:16px;line-height:1.3;letter-spacing:normal;text-transform:none;text-align:center;text-decoration:none;cursor:pointer}' +
      '#kmp .kmp-btn:hover{background:#fff}' +
      '#kmp .kmp-sub{margin:8px 0 0;padding:0;text-align:center;color:#cdb9a6;font-size:12.5px;line-height:1.4;letter-spacing:normal;text-transform:none}' +
      '@media (prefers-reduced-motion:reduce){#kmp,#kmp .kmp-card{transition:none}}';
    var st = document.getElementById('kmp-style');
    if (!st) { st = document.createElement('style'); st.id = 'kmp-style'; st.textContent = css; document.head.appendChild(st); }
    var soon = kind() === 'soon';
    var el = document.createElement('div');
    el.id = 'kmp';
    el.setAttribute('data-kmp', soon ? 'soon' : 'open');
    el.innerHTML = '<div class="kmp-card" role="dialog" aria-modal="true" aria-label="' + (soon ? 'Mochi cheesecake pre-orders are coming soon' : 'Mochi cheesecake pre-orders are open') + '">' +
      '<a class="kmp-pic" href="' + PAGE + '" tabindex="-1" aria-hidden="true"><img src="' + BASE + 'promo.jpg" width="900" height="1200" alt=""></a>' +
      '<button type="button" class="kmp-x" aria-label="Close">\u00d7</button>' +
      '<div class="kmp-cta"><a class="kmp-btn" href="' + PAGE + '">' + (soon ? SOON_BUTTON : OPEN_BUTTON) + '</a>' +
      '<p class="kmp-sub">' + (soon ? SOON_NOTE : OPEN_NOTE).join('<br>') + '</p></div></div>';
    el.addEventListener('click', function (e) {
      if (e.target === el || (e.target.closest && e.target.closest('.kmp-x'))) { close(); return; }
      if (e.target.closest && e.target.closest('a[href]')) seen(true);
    });
    lastFocus = document.activeElement;
    document.body.appendChild(el);
    document.addEventListener('keydown', onKey, true);
    // Wait for the picture so the pop-up never appears half-drawn.
    var img = el.querySelector('img');
    var reveal = function () { el.className = 'kmp-in'; var b = el.querySelector('.kmp-btn'); if (b) { try { b.focus({ preventScroll: true }); } catch (e) {} } };
    if (img.complete && img.naturalWidth) reveal(); else { img.onload = reveal; img.onerror = function () { if (el.parentNode) el.parentNode.removeChild(el); document.removeEventListener('keydown', onKey, true); }; }
  }

  /**
   * The menu link. It shows while the pop-up does: from "Coming Soon" until the last day to order.
   * - The site's own (Squarespace) menu already holds the page. After the end time this script hides it there (and
   *   so does the snippet in the site header, so it never flashes). With COMING_SOON off it is hidden before the start too.
   * - The custom desktop menu (the "knotted-nav" code block on each page) gets the link added here, right after Contact.
   */
  function menu() {
    var on = phase() !== 'off', html = document.documentElement;
    if (!on) { if (!/(^|\s)kmc-nav-off(\s|$)/.test(html.className)) html.className += ' kmc-nav-off'; return; }
    var navs = document.querySelectorAll('.knotted-nav--right'), added = false;
    for (var i = 0; i < navs.length; i++) {
      if (navs[i].querySelector('a[href="' + PAGE + '"]')) continue;
      var a = document.createElement('a');
      a.href = PAGE; a.className = 'knotted-preorder-link';
      if (window.location.pathname.replace(/\/+$/, '') === PAGE) a.setAttribute('aria-current', 'page');
      label(a, 'one');
      navs[i].appendChild(a);
      added = true;
    }
    if (!added) return;
    fit();
    var timer = 0;
    window.addEventListener('resize', function () { window.clearTimeout(timer); timer = window.setTimeout(fit, 100); });
    window.addEventListener('load', fit);
    try { if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); } catch (e) {}
  }

  /** The three ways the link can be written: on one line, on two lines, or shortened. */
  function label(a, how) {
    if (a.getAttribute('data-kmc-label') === how) return;
    a.setAttribute('data-kmc-label', how);
    if (how === 'two') {
      a.innerHTML = 'Mochi Cheesecake<br>Pre-Order';
      a.style.cssText = 'white-space:nowrap;text-align:center;line-height:1.2;margin-top:-0.7em;margin-bottom:-0.7em';
    } else {
      a.textContent = how === 'short' ? LABEL_SHORT : LABEL;
      a.style.cssText = 'white-space:nowrap';
    }
    if (how === 'short') a.setAttribute('aria-label', LABEL); else a.removeAttribute('aria-label');
  }

  /**
   * Makes room for the extra link in the custom desktop menu. The link sits to the right of the centred logo, so the
   * space between the links on that side is reduced until everything stays clear of the logo. When the full label
   * cannot fit on one line it goes on two lines, and on narrow screens it is shortened. The links left of the logo
   * are only moved closer together if they would otherwise touch the logo.
   */
  function fit() {
    var navs = document.querySelectorAll('.knotted-nav--right');
    for (var i = 0; i < navs.length; i++) {
      var nav = navs[i], a = nav.querySelector('a.knotted-preorder-link'), head = nav.parentNode;
      var logo = head ? head.querySelector('.knotted-logo-link') : null, left = head ? head.querySelector('.knotted-nav--left') : null;
      if (!a || !logo) continue;
      nav.style.columnGap = '';
      if (left) left.style.columnGap = '';
      var usual = parseFloat(window.getComputedStyle(nav).columnGap) || 0;
      var usualLeft = left ? parseFloat(window.getComputedStyle(left).columnGap) || 0 : 0;
      label(a, 'short');
      nav.style.columnGap = '0px';                                         // measure with nothing spilling out of the header
      if (left) left.style.columnGap = '0px';
      var box = nav.getBoundingClientRect(), mark = logo.getBoundingClientRect();
      if (!box.width || !mark.width) {                                     // this menu is not on screen (phone layout)
        nav.style.columnGap = ''; if (left) left.style.columnGap = ''; label(a, 'one'); continue;
      }
      var room = box.right - mark.right - LOGO_CLEAR, ways = ['one', 'two', 'short'], gap = 0;
      for (var w = 0; w < ways.length; w++) {
        label(a, ways[w]);
        gap = (room - widths(nav)) / Math.max(1, nav.children.length - 1);
        if (gap >= MIN_GAP[ways[w]]) break;
      }
      nav.style.columnGap = Math.max(6, Math.min(usual, Math.floor(gap))) + 'px';
      if (left) {
        var leftGap = (mark.left - LOGO_CLEAR - left.getBoundingClientRect().left - widths(left)) / Math.max(1, left.children.length - 1);
        left.style.columnGap = leftGap < usualLeft ? Math.max(6, Math.floor(leftGap)) + 'px' : '';
      }
    }
  }
  function widths(nav) {
    var kids = nav.children, used = 0;
    for (var k = 0; k < kids.length; k++) used += kids[k].getBoundingClientRect().width;
    return used;
  }

  function arm() { menu(); window.setTimeout(show, forced ? 0 : DELAY_MS); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm); else arm();
})();
