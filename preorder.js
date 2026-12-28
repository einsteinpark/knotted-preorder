/*! Cafe Knotted - Mochi Cheesecake Pre-Order page. Files 2026.12.27-7 */
(function () {
  'use strict';

  // Address of the order system (Google Apps Script web app). No secrets live in this file.
  var API = '__API_URL__';
  var FILES = '2026.12.27-7';   // shown in the TEST MODE bar, so the owner can see which files a browser is running

  // Until ordering opens, the page says "Coming soon" straight away, and keeps saying it even if the order system
  // is not connected yet or cannot be reached. Once the order system answers, its own dates and cake details are shown.
  var OPENS = Date.UTC(2026, 11, 28, 18, 0, 0);  // Mon Dec 28, 2026, 10:00 AM Pacific: the same moment as "Ordering opens" in the sheet
  var SOON = {
    opensText: 'Monday, December 28 at 10:00 AM PT', first: '2027-01-03', help: 'hello@cafeknotted.com',
    flavors: [
      { id: 'blueberry', name: 'Blueberry Mochi Cheesecake', size: '6-inch whole cake', on: true },
      { id: 'matcha', name: 'Matcha Mochi Chocolate Cheesecake', size: '6-inch whole cake', on: true },
      { id: 'half', name: 'Half & Half', size: '6-inch whole cake', on: true }
    ]
  };

  var script = document.currentScript || document.querySelector('script[src*="preorder.js"]');
  var BASE = script && script.src ? script.src.replace(/[^\/]*$/, '') : '';
  var MOUNT_ID = 'knotted-mochi-preorder';
  var DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];

  var D = null;                 // set-up data from the order system
  var TEST = false;             // true when the order system runs on Stripe test keys
  var S = { date: null, qty: {}, time: '', busy: false };
  var M = null;                 // the order opened from the link in a confirmation email: { no, t, o: the order, form: what the change form needs }
  var root, timer = null, openTimer = null;

  // ------------------------------------------------------------------ helpers
  function $(id) { return document.getElementById('kmc-' + id); }
  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayNum(iso) { var p = iso.split('-'); return Math.round(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5); }
  function isoOf(n) { var d = new Date(n * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function longDate(iso) { var d = new Date(dayNum(iso) * 864e5); return DOW[d.getUTCDay()] + ', ' + MON[d.getUTCMonth()] + ' ' + d.getUTCDate(); }
  function shortDate(iso) { var d = new Date(dayNum(iso) * 864e5); return DOW[d.getUTCDay()].slice(0, 3) + ', ' + MON[d.getUTCMonth()].slice(0, 3) + ' ' + d.getUTCDate(); }
  function money(cents) { return '$' + (Math.round(cents) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function cutoffOf(iso) { return shortDate(isoOf(dayNum(iso) - D.leadDays)) + ' at ' + D.cutoffLabel + ' PT'; }
  function store(key, value) {
    try {
      if (value === undefined) { var v = sessionStorage.getItem('kmc.' + key); return v ? JSON.parse(v) : null; }
      if (value === null) sessionStorage.removeItem('kmc.' + key); else sessionStorage.setItem('kmc.' + key, JSON.stringify(value));
    } catch (e) {}
    return null;
  }
  function params() { try { return new URLSearchParams(window.location.search); } catch (e) { return { get: function () { return null; } }; } }
  function cleanUrl(keep) {
    var q = [];
    if (preview()) q.push('preview=' + encodeURIComponent(preview()));
    if (keep) q.push(keep);
    return window.location.pathname + (q.length ? '?' + q.join('&') : '');
  }
  function preview() { return store('preview') || ''; }

  var SETUP_NOTE = 'Set-up note (shown on the private preview link only): ';
  /**
   * The web app address as it was pasted, tidied: stray spaces and line breaks removed, and the form Google shows inside a
   * Workspace account (/a/macros/your-domain/s/...) turned into the public form, which visitors can reach without signing in.
   */
  function cleanApi(u) {
    u = String(u).replace(/\s+/g, '');
    var m = /^https:\/\/script\.google\.com\/(?:a\/macros\/[^\/]+|a\/[^\/]+\/macros|macros)\/s\/([^\/?#]+)\/exec(?:[?#].*)?$/.exec(u);
    return m ? 'https://script.google.com/macros/s/' + m[1] + '/exec' : u;
  }

  function api(method, data, tries, attempt) {
    tries = tries || 1;
    data = data || {};
    if (preview()) data.preview = preview();
    var url = API, opt = { method: method, redirect: 'follow', credentials: 'omit', cache: 'no-store' };
    if (method === 'GET') {
      var q = [];
      for (var k in data) if (Object.prototype.hasOwnProperty.call(data, k)) q.push(encodeURIComponent(k) + '=' + encodeURIComponent(data[k]));
      q.push('_=' + Date.now());
      url += (url.indexOf('?') >= 0 ? '&' : '?') + q.join('&');
    } else {
      opt.headers = { 'Content-Type': 'text/plain;charset=utf-8' };   // keeps the request "simple" so browsers send it without a preflight
      opt.body = JSON.stringify(data);
    }
    var ctl = window.AbortController ? new AbortController() : null;
    if (ctl) opt.signal = ctl.signal;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, method === 'GET' ? 20000 : 45000);
    return fetch(url, opt).then(function (r) { return r.json(); }).then(function (j) { clearTimeout(t); if (j && j.test) TEST = true; return j; }, function (err) {
      clearTimeout(t);
      if (tries > 1) {
        var wait = (attempt || 0) * 1500 + 700 + Math.random() * 900;
        return new Promise(function (res) { setTimeout(res, wait); }).then(function () { return api(method, data, tries - 1, (attempt || 0) + 1); });
      }
      throw err;
    });
  }

  // ------------------------------------------------------------------ styles
  var CSS = [
    '#kmc{--paper:#fffdf9;--ink:#2a1811;--muted:#78655a;--line:#e4d6c4;--accent:#7a3e25;--accent-ink:#fff7ec;--soft:#f6ecdd;--ok:#2f6b4a;--danger:#a3341f;',
    'max-width:1080px;margin:0 auto;padding:0;color:var(--ink);font-size:16px;line-height:1.5;text-align:left;-webkit-text-size-adjust:100%}',
    '#kmc,#kmc *,#kmc *::before,#kmc *::after{box-sizing:border-box}',
    '#kmc [hidden]{display:none!important}',
    '#kmc h1,#kmc h2,#kmc h3,#kmc p,#kmc ul,#kmc li,#kmc dl,#kmc dt,#kmc dd{margin:0;padding:0;text-transform:none;letter-spacing:normal;color:inherit;text-align:inherit;max-width:none}',
    '#kmc h1,#kmc h2,#kmc h3{line-height:1.15!important;font-weight:400}',
    '#kmc h1{font-size:34px!important}#kmc h2{font-size:26px!important}#kmc h3{font-size:17px!important}#kmc .kmc-nb{white-space:nowrap}',
    '#kmc p,#kmc li,#kmc dt,#kmc dd,#kmc label,#kmc span,#kmc div{font-size:inherit;line-height:inherit}',
    '#kmc button,#kmc input,#kmc select{font:inherit;color:inherit;margin:0;text-transform:none;letter-spacing:normal;box-shadow:none;min-height:0;min-width:0;width:auto;height:auto;line-height:1.3}',
    '#kmc a{color:var(--accent);text-decoration:underline}',
    '#kmc img{max-width:none;border:0}',
    '#kmc b{font-weight:600}',
    // banners
    '#kmc .kmc-flag{background:#fff3d9;color:#5b3d06;border:1px solid #ecd9a6;border-radius:10px;padding:9px 14px;font-size:13.5px;margin:0 0 14px;text-align:center}',
    '#kmc .kmc-flag.kmc-test{background:#1d120d;color:#ffd9a8;border-color:#1d120d;font-weight:600;letter-spacing:.03em}',
    '#kmc .kmc-flag .kmc-v{font-weight:400;opacity:.75;white-space:nowrap}',
    '#kmc .kmc-note{background:var(--soft);border-radius:10px;padding:10px 14px;font-size:14.5px;margin:0 0 16px}',
    // hero
    '#kmc .kmc-hero{padding:8px 0 4px;text-align:center}',
    '#kmc .kmc-hero h1{font-size:clamp(30px,5vw,46px)!important}',
    '#kmc .kmc-hero p{margin:10px auto 0;max-width:620px;color:var(--muted)}',
    '#kmc .kmc-grid{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:28px;padding:24px 0 8px;align-items:start}',
    '@media (max-width:880px){#kmc .kmc-grid{grid-template-columns:minmax(0,1fr)}}',
    '#kmc .kmc-step{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:22px;margin:0 0 18px}',
    '#kmc .kmc-step>header{display:flex;align-items:baseline;gap:12px;margin:0 0 14px}',
    '#kmc .kmc-n{flex:none;width:28px;height:28px;border-radius:50%;background:var(--ink);color:var(--accent-ink);display:inline-grid;place-items:center;font-size:14px;font-weight:600;transform:translateY(-2px)}',
    '#kmc .kmc-step h2{font-size:22px!important}',
    '@media (max-width:520px){#kmc .kmc-step h2{font-size:20px!important}}',
    // calendar
    '#kmc .kmc-calhead{display:flex;justify-content:space-between;align-items:baseline;margin:0 0 8px}',
    '#kmc .kmc-month{font-size:18px;font-weight:600}',
    '#kmc .kmc-tz{font-size:12px;color:var(--muted)}',
    '#kmc .kmc-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;margin:0 0 14px}',
    '#kmc .kmc-dow{text-align:center;font-size:12px;color:var(--muted);padding:2px 0 4px;text-transform:uppercase;letter-spacing:.06em}',
    '#kmc .kmc-day{position:relative;width:100%;min-width:0;height:clamp(48px,7.4vw,74px);border-radius:12px;border:1px solid var(--line);background:#fff;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;padding:7px 8px;text-align:left;cursor:pointer;-webkit-appearance:none;appearance:none}',
    '#kmc .kmc-day .kmc-num{font-weight:600;font-size:15px}',
    '#kmc .kmc-day .kmc-tag{font-size:10.5px;line-height:1.1;color:var(--muted)}',
    '#kmc .kmc-day:hover:not(:disabled){border-color:var(--accent);box-shadow:0 0 0 2px rgba(122,62,37,.12)}',
    '#kmc .kmc-day:focus-visible{outline:3px solid rgba(122,62,37,.45);outline-offset:2px}',
    '#kmc .kmc-day[aria-pressed="true"]{background:var(--ink);border-color:var(--ink);color:var(--accent-ink)}',
    '#kmc .kmc-day[aria-pressed="true"] .kmc-tag{color:#e9d6c2}',
    '#kmc .kmc-day:disabled{cursor:not-allowed;opacity:1}',
    '#kmc .kmc-day.kmc-closed,#kmc .kmc-day.kmc-out{background:transparent;border-style:dashed;color:#b6a596}',
    '#kmc .kmc-day.kmc-closed .kmc-tag,#kmc .kmc-day.kmc-out .kmc-tag{color:#b6a596}',
    '#kmc .kmc-day.kmc-soldout{background:repeating-linear-gradient(135deg,#f3e9db 0 6px,#fbf5ec 6px 12px);color:#8f7c6e}',
    '#kmc .kmc-day.kmc-soldout .kmc-num{text-decoration:line-through}',
    '#kmc .kmc-blank{visibility:hidden}',
    '@media (max-width:520px){#kmc .kmc-cal{gap:4px}#kmc .kmc-day{padding:5px 6px;border-radius:10px;justify-content:center;align-items:center}#kmc .kmc-day .kmc-tag{display:none}}',
    '#kmc .kmc-legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:12.5px;color:var(--muted);margin:0}',
    '#kmc .kmc-legend i{display:inline-block;width:14px;height:14px;border-radius:4px;border:1px solid var(--line);vertical-align:-2px;margin-right:6px;background:#fff}',
    '#kmc .kmc-legend i.kmc-s{background:repeating-linear-gradient(135deg,#f3e9db 0 4px,#fbf5ec 4px 8px)}',
    '#kmc .kmc-legend i.kmc-c{border-style:dashed;background:transparent}',
    '#kmc .kmc-cut{margin:12px 0 0;font-size:14px;background:var(--soft);border-radius:10px;padding:10px 12px}',
    // cakes
    '#kmc .kmc-cake{display:grid;grid-template-columns:96px minmax(0,1fr) auto;gap:14px;align-items:start;padding:14px 0;border-top:1px solid var(--line)}',
    '#kmc .kmc-cake:first-child{border-top:0;padding-top:0}',
    '#kmc .kmc-cake img{width:96px;height:96px;object-fit:cover;border-radius:40px!important;display:block;background:var(--soft)}',
    '#kmc .kmc-cake h3{font-size:17px!important}',
    '#kmc .kmc-d{color:var(--muted);font-size:13.5px;margin-top:3px}',
    '#kmc .kmc-d.kmc-size{color:var(--ink);font-weight:500}',
    '#kmc .kmc-a{color:#5c463a;font-size:12.5px;font-weight:600;margin-top:5px}',
    '#kmc .kmc-p{margin-top:6px;font-weight:600}',
    '#kmc .kmc-qty{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:999px;background:#fff;align-self:center}',
    '#kmc .kmc-qty button{width:38px;height:38px;border:0;background:transparent;font-size:20px;line-height:1;cursor:pointer;border-radius:50%;padding:0;color:var(--ink);-webkit-appearance:none;appearance:none}',
    '#kmc .kmc-qty button:disabled{color:#cdbfb2;cursor:not-allowed}',
    '#kmc .kmc-qty button:focus-visible{outline:3px solid rgba(122,62,37,.45)}',
    '#kmc .kmc-qty output{min-width:26px;text-align:center;font-weight:600;display:inline-block}',
    '#kmc .kmc-off{font-size:13px;color:var(--muted);align-self:center}',
    '@media (max-width:520px){#kmc .kmc-cake{grid-template-columns:72px minmax(0,1fr)}#kmc .kmc-cake img{width:72px;height:72px}#kmc .kmc-cake .kmc-qty,#kmc .kmc-cake .kmc-off{grid-column:2;justify-self:start}}',
    '#kmc .kmc-small{color:var(--muted);font-size:13.5px;margin:10px 0 0}',
    // fields
    '#kmc .kmc-pick{max-width:360px}',
    '#kmc label.kmc-l{display:block;font-size:13px;font-weight:500;margin:0 0 5px}',
    '#kmc select.kmc-in{display:block;width:100%;-webkit-appearance:none;appearance:none;border:1px solid var(--line);border-radius:10px;padding:12px 44px 12px 12px;background:#fff url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%232a1811\' stroke-width=\'2.5\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M6 9l6 6 6-6\'/%3E%3C/svg%3E") no-repeat right 14px center/16px 16px;cursor:pointer;font-size:16px}',
    '#kmc input.kmc-in{display:block;width:100%;border:1px solid var(--line);border-radius:10px;padding:11px 12px;background:#fff;font-size:16px;-webkit-appearance:none;appearance:none}',
    '#kmc .kmc-in:focus{outline:3px solid rgba(122,62,37,.3);border-color:var(--accent)}',
    '#kmc .kmc-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}',
    '#kmc .kmc-full{grid-column:1/-1}',
    '@media (max-width:520px){#kmc .kmc-fields{grid-template-columns:1fr}}',
    '#kmc .kmc-hp{position:absolute;left:-9999px;top:auto;width:1px;height:1px;overflow:hidden}',
    // summary
    '#kmc .kmc-sum{position:sticky;top:96px;background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:22px}',
    '@media (max-width:880px){#kmc .kmc-sum{position:static}}',
    '#kmc .kmc-sum h2{font-size:22px!important;margin:0 0 12px}',
    '#kmc .kmc-sum dl{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:14.5px}',
    '#kmc .kmc-sum dt{color:var(--muted)}',
    '#kmc .kmc-sum dd{text-align:right}',
    '#kmc .kmc-lines{border-top:1px solid var(--line);margin-top:14px;padding-top:12px;font-size:14.5px}',
    '#kmc .kmc-line{display:flex;justify-content:space-between;gap:12px;padding:3px 0}',
    '#kmc .kmc-line.kmc-empty{color:var(--muted)}',
    '#kmc .kmc-line.kmc-total{border-top:1px solid var(--line);margin-top:10px;padding-top:10px;font-weight:600;font-size:17px}',
    '#kmc .kmc-agree{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;margin:14px 0;cursor:pointer}',
    '#kmc .kmc-agree input{margin:3px 0 0;width:17px;height:17px;flex:none;accent-color:var(--accent);-webkit-appearance:auto;appearance:auto}',
    '#kmc .kmc-btn{display:block;width:100%;background:var(--accent);color:var(--accent-ink);border:0;border-radius:999px;padding:14px 18px;font-weight:600;font-size:16px;cursor:pointer;text-align:center;text-decoration:none;-webkit-appearance:none;appearance:none}',
    '#kmc .kmc-btn:hover:not(:disabled){background:#663320}',
    '#kmc .kmc-btn:disabled{background:#cbb9a8;cursor:not-allowed}',
    '#kmc .kmc-btn:focus-visible{outline:3px solid rgba(122,62,37,.45);outline-offset:3px}',
    '#kmc .kmc-btn.kmc-ghost{background:transparent;color:var(--ink);border:1px solid var(--line)}',
    '#kmc .kmc-btn.kmc-ghost:hover:not(:disabled){background:var(--soft)}',
    '#kmc .kmc-btn.kmc-danger{background:var(--danger)}',
    '#kmc .kmc-btn.kmc-danger:hover:not(:disabled){background:#872a18}',
    '#kmc .kmc-fine{font-size:12.5px;color:var(--muted);margin-top:10px;text-align:center}',
    '#kmc ul.kmc-todo{font-size:13px;color:var(--muted);margin:0 0 10px;padding-left:18px;list-style:disc}',
    '#kmc ul.kmc-todo li{margin:0;padding:0;list-style:disc}',
    '#kmc .kmc-err{background:#fbe9e4;color:var(--danger);border-radius:10px;padding:10px 12px;font-size:14px;margin:0 0 12px}',
    // panels
    '#kmc .kmc-panel{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:40px 24px;text-align:center;margin:24px 0 8px}',
    '#kmc .kmc-panel h2{font-size:28px!important}',
    '#kmc .kmc-panel p{color:var(--muted);max-width:520px;margin:10px auto 0}',
    '#kmc .kmc-panel .kmc-btn{max-width:260px;margin:18px auto 0}',
    '#kmc .kmc-panel p b{color:var(--ink)}',
    '#kmc .kmc-teaser{max-width:720px;margin:0 auto}',
    '#kmc .kmc-teaser .kmc-panel{margin-bottom:18px}',
    '#kmc .kmc-done{background:var(--paper);border:1px solid var(--line);border-radius:16px;padding:32px 24px;margin:24px auto 8px;max-width:640px}',
    '#kmc .kmc-ic{width:52px;height:52px;border-radius:50%;background:var(--ok);color:#fff;display:grid;place-items:center;margin:0 0 14px}',
    '#kmc .kmc-done h2{font-size:28px!important}',
    '#kmc .kmc-done p{margin:10px 0 0}',
    '#kmc .kmc-box{background:var(--soft);border-radius:12px;padding:14px 16px;margin:16px 0;font-size:15px}',
    '#kmc .kmc-box>div{display:flex;justify-content:space-between;gap:16px;padding:3px 0}',
    '#kmc .kmc-box>div>span:first-child{color:var(--muted);flex:none}',
    '#kmc .kmc-box>div>span:last-child{text-align:right}',
    '#kmc ul.kmc-ul{padding-left:20px;color:var(--muted);font-size:14.5px;list-style:disc}',
    '#kmc ul.kmc-ul li{list-style:disc;margin:4px 0}',
    '#kmc .kmc-row{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}',
    '#kmc .kmc-row .kmc-btn{flex:1 1 200px}',
    '#kmc .kmc-done>.kmc-btn{margin-top:16px}',
    '#kmc .kmc-done>.kmc-note{margin:0 0 18px}',
    '#kmc .kmc-hero+.kmc-note{margin-top:18px}',
    '#kmc .kmc-sum .kmc-btn+.kmc-btn{margin-top:10px}',
    '#kmc .kmc-sum .kmc-policy{font-size:13.5px;margin:14px 0}',
    '#kmc .kmc-line.kmc-quiet{color:var(--muted)}',
    '#kmc .kmc-spin{width:34px;height:34px;border-radius:50%;border:3px solid var(--line);border-top-color:var(--accent);margin:0 auto 14px;animation:kmc-spin .8s linear infinite}',
    '@keyframes kmc-spin{to{transform:rotate(360deg)}}',
    '@media (prefers-reduced-motion:reduce){#kmc .kmc-spin{animation-duration:2.4s}}',
    // The layout follows the width the page gives this block, not the width of the window: on a small laptop
    // Squarespace's content column is far narrower than the window. (The @media rules above stay for older browsers.)
    '@supports (container-type:inline-size){#kmc{container-type:inline-size;container-name:kmc}}',
    '@container kmc (max-width:839px){#kmc .kmc-grid{grid-template-columns:minmax(0,1fr)}#kmc .kmc-sum{position:static}}',
    '@container kmc (max-width:460px){#kmc .kmc-step h2{font-size:20px!important}#kmc .kmc-cal{gap:4px}#kmc .kmc-day{padding:5px 6px;border-radius:10px;justify-content:center;align-items:center}#kmc .kmc-day .kmc-tag{display:none}' +
      '#kmc .kmc-cake{grid-template-columns:72px minmax(0,1fr)}#kmc .kmc-cake img{width:72px;height:72px}#kmc .kmc-cake .kmc-qty,#kmc .kmc-cake .kmc-off{grid-column:2;justify-self:start}#kmc .kmc-fields{grid-template-columns:1fr}}'
  ].join('\n');

  // ------------------------------------------------------------------ views
  /**
   * "For example, order by 11:59 PM on Thu, Dec 31 for pick-up on Sun, Jan 3." The pick-up date in it is the first one that can still be
   * ordered (before ordering opens: the first pick-up day), so the example is true on whatever day the page is read.
   */
  function exampleHtml() {
    var ex = '', open = [], k;
    if (D.state === 'open') { for (k in D.dates) if (D.dates[k] === 'open') open.push(k); if (open.length) ex = open.sort()[0]; }
    else if (D.state === 'soon') ex = D.first || '';
    if (!ex) return '';
    return 'For example, order by ' + esc(D.cutoffLabel) + ' on <span class="kmc-nb">' + esc(shortDate(isoOf(dayNum(ex) - D.leadDays))) + '</span> for pick-up on <span class="kmc-nb">' + esc(shortDate(ex)) + '</span>.';
  }

  function limitText(full) {
    return 'Limit ' + D.maxPerOrder + (D.maxPerOrder === 1 ? ' cake' : ' cakes') + ' per guest per pick-up day' + (full ? ' and per transaction.' : '.');
  }

  function shell(inner, soon) {
    var flags = '';
    root.removeAttribute('data-kmc-soon');
    if (TEST && !soon) flags += '<div class="kmc-flag kmc-test" id="kmc-flag-test">TEST MODE \u00b7 practice orders only \u00b7 no real charges<span class="kmc-v" id="kmc-files"> \u00b7 files ' + FILES + '</span></div>';
    if (D && D.preview && !soon) {
      var note = D.note === undefined ? 'Private preview. The public page opens ' + D.opensText + '.' : D.note;
      if (note) flags += '<div class="kmc-flag" id="kmc-flag-preview">' + esc(note) + '</div>';
    }
    var hero = '';
    if (root.getAttribute('data-hero') !== 'off') {
      var lead = '';
      if (D && D.place && !D.manage) {
        var n = D.leadDays;
        lead = '<p>6-inch whole cakes. Pick up at ' + esc(D.place) + ', ' + esc(String(D.address).split(',').slice(0, 2).join(',')) + '.</p>' +
          '<p id="kmc-lead-order">Order by ' + esc(D.cutoffLabel) + ', ' + (WORDS[n] || n) + (n === 1 ? ' day' : ' days') + ' before your pick-up date. <span id="kmc-lead-example">' + exampleHtml() + '</span></p>' +
          ((D.state === 'open' || D.state === 'soon') && D.maxPerOrder ? '<p id="kmc-lead-limit">' + esc(limitText(true)) + '</p>' : '');
      }
      hero = '<div class="kmc-hero"><h1>Mochi Cheesecake <span class="kmc-nb">Pre-Order</span></h1>' + lead + '</div>';
    }
    root.innerHTML = '<div id="kmc">' + flags + hero + inner + '</div>';
  }

  function panel(title, text, button) {
    shell('<div class="kmc-panel" id="kmc-panel"><h2>' + esc(title) + '</h2>' + (text ? '<p>' + text + '</p>' : '') + (button ? '<button type="button" class="kmc-btn" id="kmc-retry">' + esc(button) + '</button>' : '') + '</div>');
  }

  function loading(text) {
    shell('<div class="kmc-panel" id="kmc-loading"><div class="kmc-spin" role="presentation"></div><p>' + esc(text) + '</p></div>');
  }

  function showError() {
    var hint = '';
    if (preview()) {     // whoever is setting the page up gets told where to look; customers never see this
      hint = '</p><p class="kmc-small" id="kmc-setup-hint">' + SETUP_NOTE + (/^https:\/\/script\.google\.com\/macros\/s\/[^\/?#]+\/exec$/.test(API)
        ? 'the order system did not answer. In Apps Script, open Deploy, then Manage deployments, and check that the type is Web app, that it runs as Me, and that access is Anyone.'
        : 'the order system address on this page should start with https://script.google.com/macros/s/ and end with /exec');
    }
    panel('We couldn\u2019t load the order form', 'Please check your connection and try again.' + hint, 'Try again');
    $('retry').onclick = function () { start(); };
  }

  function monthName() { return D && D.first ? MON[+D.first.split('-')[1] - 1] : ''; }
  function rangeText() {
    var a = D.first.split('-'), b = D.last.split('-');
    return a[1] === b[1] ? MON[+a[1] - 1] + ' ' + (+a[2]) + ' \u2013 ' + (+b[2]) : MON[+a[1] - 1] + ' ' + (+a[2]) + ' \u2013 ' + MON[+b[1] - 1] + ' ' + (+b[2]);
  }

  function showState() {
    clearTimeout(timer); clearTimeout(openTimer);
    if (D.state === 'soon') {
      showSoon(D, false);
      if (D.msToOpen !== undefined) openTimer = setTimeout(start, Math.min(D.msToOpen + 1500, 2147000000));   // opens by itself
      return;
    }
    if (D.state === 'setup' && D.preview) { panel('Not ready to take orders yet', 'The order system has no working Stripe key yet. In Apps Script, run \u201ccheckSetup\u201d to see what is missing.'); return; }
    if (D.state === 'ended') { panel(monthName() + ' pre-orders are now closed', 'Thank you for an incredible month. Follow @cafeknotted for what\u2019s next.'); return; }
    if (D.state !== 'open') {
      // 'setup': the opening time has come but the order system is not taking orders yet. 'paused': ordering is switched off.
      if (D.state === 'setup') panel('Pre-orders open shortly', 'We\u2019re getting the order page ready. Please check back in a little while.');
      else panel('Pre-orders are paused right now', 'Please check back soon.');
      timer = setTimeout(start, 60000);   // shows the order form by itself once ordering is on
      return;
    }
    showForm();
  }

  /**
   * Before ordering opens: when it opens, the first pick-up day, and the cakes. No prices and nothing to order yet.
   * d is the order system's reply, or the built-in SOON text while that reply is on its way or cannot be had.
   */
  function showSoon(d, builtIn) {
    var cakes = '';
    for (var i = 0; i < d.flavors.length; i++) if (d.flavors[i].on) cakes += '<div class="kmc-cake">' + cakeInfo(d.flavors[i], false) + '</div>';
    var when = String(d.opensText), cut = when.indexOf(' (');   // a note in brackets at the end, as in "12:00 AM PT (midnight Sunday night)", is not bold
    shell('<div class="kmc-teaser"><div class="kmc-panel" id="kmc-panel"><h2>Coming soon</h2>' +
      '<p>Pre-orders open <b>' + esc(cut > 0 ? when.slice(0, cut) : when) + '</b>' + esc(cut > 0 ? when.slice(cut) : '') + '.<br>The first pick-up day is <b>' + esc(longDate(d.first)) + '</b>.</p></div>' +
      (cakes ? '<section class="kmc-step" id="kmc-soon" aria-label="The cakes"><div id="kmc-cakes">' + cakes + '</div>' +
        '<p class="kmc-small" id="kmc-help">Any questions? Email ' + esc(d.help) + '.</p></section>' : '') + '</div>', true);
    root.setAttribute('data-kmc-soon', builtIn ? 'built-in' : 'live');
  }

  /** True while the page should say "Coming soon" by itself: it is before the opening time, and this is not the private preview. */
  function tooEarly() { return Date.now() < OPENS && !preview(); }

  /** Picture and description of one cake. The price is left out until ordering is open. */
  function cakeInfo(f, withPrice) {
    return '<img src="' + esc(BASE + f.id + '.jpg') + '" alt="" loading="lazy" width="96" height="96">' +
      '<div><h3>' + esc(f.name) + '</h3><div class="kmc-d kmc-size">' + esc(f.size) + '</div>' + (f.parts ? '<div class="kmc-d">' + esc(f.parts) + '</div>' : '') + (f.allergens ? '<div class="kmc-a">' + esc(f.allergens) + '</div>' : '') +
      (withPrice ? '<div class="kmc-p">' + money(f.price) + '</div>' : '') + '</div>';
  }

  function showForm() {
    var saved = store('form') || {};
    S.date = (saved.date && D.dates[saved.date] === 'open') ? saved.date : null;
    S.qty = {};
    for (var i = 0; i < D.flavors.length; i++) { var f = D.flavors[i]; S.qty[f.id] = (f.on && saved.qty && saved.qty[f.id] > 0) ? Math.min(Math.floor(saved.qty[f.id]), D.maxPerOrder) : 0; }
    while (totalQty() > D.maxPerOrder) { for (var j = 0; j < D.flavors.length && totalQty() > D.maxPerOrder; j++) if (S.qty[D.flavors[j].id] > 0) S.qty[D.flavors[j].id]--; }
    S.time = D.windows.indexOf(saved.time) >= 0 ? saved.time : '';
    S.busy = false;
    var opts = '<option value="">Select a pick-up window</option>';
    for (var w = 0; w < D.windows.length; w++) opts += '<option value="' + esc(D.windows[w]) + '">' + esc(D.windows[w]) + '</option>';
    shell(
      '<div class="kmc-note" id="kmc-notice" role="status" hidden></div>' +
      '<div class="kmc-grid" id="kmc-form"><div>' +
        '<section class="kmc-step"><header><span class="kmc-n">1</span><h2>Choose your pick-up date</h2></header>' +
          '<div id="kmc-cals"></div>' +
          '<p class="kmc-legend"><span><i></i>Available</span><span><i class="kmc-s"></i>Sold out</span><span><i class="kmc-c"></i>Ordering closed</span></p>' +
          '<div class="kmc-cut" id="kmc-cut" hidden></div></section>' +
        '<section class="kmc-step"><header><span class="kmc-n">2</span><h2>Choose your cakes</h2></header>' +
          '<div id="kmc-cakes"></div><p class="kmc-small" id="kmc-limit">' + esc(limitText()) + '</p>' +
          '<p class="kmc-small" id="kmc-help">Any questions? Email ' + esc(D.help) + '.</p></section>' +
        '<section class="kmc-step"><header><span class="kmc-n">3</span><h2>Pick-up time</h2></header>' +
          '<div class="kmc-pick"><label class="kmc-l" for="kmc-time">Pick-up window</label><select class="kmc-in" id="kmc-time">' + opts + '</select></div>' +
          '<p class="kmc-small">Pick-ups are ' + esc(D.hoursText) + ', every day.</p></section>' +
        '<section class="kmc-step"><header><span class="kmc-n">4</span><h2>Your details</h2></header>' +
          '<div class="kmc-fields">' +
            '<div><label class="kmc-l" for="kmc-name">Name for the order</label><input class="kmc-in" id="kmc-name" autocomplete="name" placeholder="First and last name" maxlength="80"></div>' +
            '<div><label class="kmc-l" for="kmc-phone">Mobile number</label><input class="kmc-in" id="kmc-phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="(213) 555-0123" maxlength="24"></div>' +
            '<div class="kmc-full"><label class="kmc-l" for="kmc-email">Email for your confirmation</label><input class="kmc-in" id="kmc-email" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" maxlength="120"></div>' +
            '<div class="kmc-hp" aria-hidden="true"><label for="kmc-website">Leave this empty</label><input id="kmc-website" tabindex="-1" autocomplete="off"></div>' +
          '</div></section>' +
      '</div>' +
      '<aside class="kmc-sum" aria-label="Your order">' +
        '<h2>Your order</h2>' +
        '<dl><dt>Pick-up</dt><dd id="kmc-sum-date">\u2014</dd><dt>Time</dt><dd id="kmc-sum-time">\u2014</dd><dt>Where</dt><dd>' + esc(D.place) + '<br>' + esc(String(D.address).split(',')[0]) + '</dd></dl>' +
        '<div class="kmc-lines" id="kmc-lines" aria-live="polite"></div>' +
        '<label class="kmc-agree"><input type="checkbox" id="kmc-agree"><span id="kmc-agree-text"></span></label>' +
        '<div class="kmc-err" id="kmc-err" role="alert" hidden></div>' +
        '<ul class="kmc-todo" id="kmc-todo"></ul>' +
        '<button type="button" class="kmc-btn" id="kmc-pay" disabled>Continue to payment</button>' +
        '<div class="kmc-fine">Secure checkout by Stripe. We hold your cakes for ' + esc(D.holdMinutes) + ' minutes while you pay.</div>' +
      '</aside></div>'
    );
    $('name').value = saved.name || ''; $('phone').value = saved.phone || ''; $('email').value = saved.email || '';
    $('time').value = S.time;
    $('time').onchange = function () { S.time = this.value; save(); renderSummary(); };
    ['name', 'phone', 'email'].forEach(function (id) { $(id).oninput = function () { save(); renderSummary(); }; });
    $('agree').onchange = renderSummary;
    $('pay').onclick = pay;
    $('cals').onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button.kmc-day') : null;
      if (!b || b.disabled) return;
      S.date = b.getAttribute('data-iso'); save(); hideError(); renderCal(); renderSummary();
    };
    $('cakes').onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button[data-f]') : null;
      if (!b || b.disabled) return;
      var id = b.getAttribute('data-f'), d = +b.getAttribute('data-d');
      var q = S.qty[id] + d;
      if (q < 0 || (d > 0 && totalQty() >= D.maxPerOrder)) return;
      S.qty[id] = q; save(); hideError(); renderCakes(); renderSummary();
      var again = root.querySelector('button[data-f="' + id + '"][data-d="' + d + '"]');
      if (again && !again.disabled) again.focus();
    };
    renderCal(); renderCakes(); renderSummary();
    timer = setTimeout(refresh, 60000);
  }

  function save() {
    store('form', { date: S.date, qty: S.qty, time: S.time, name: $('name') ? $('name').value : '', phone: $('phone') ? $('phone').value : '', email: $('email') ? $('email').value : '' });
  }
  function totalQty() { var n = 0; for (var k in S.qty) n += S.qty[k]; return n; }
  function subtotal() { var n = 0; for (var i = 0; i < D.flavors.length; i++) n += D.flavors[i].price * (S.qty[D.flavors[i].id] || 0); return n; }
  function tax() { var n = 0; if (!(D.taxPercent > 0)) return 0; for (var i = 0; i < D.flavors.length; i++) n += Math.round(D.flavors[i].price * (S.qty[D.flavors[i].id] || 0) * D.taxPercent / 100); return n; }

  function renderCal() {
    var first = D.first.split('-'), last = D.last.split('-');
    var y = +first[0], m = +first[1], html = '';
    while (y < +last[0] || (y === +last[0] && m <= +last[1])) {
      html += '<div class="kmc-calhead"><span class="kmc-month">' + MON[m - 1] + ' ' + y + '</span><span class="kmc-tz">All times Pacific</span></div><div class="kmc-cal" role="group" aria-label="' + MON[m - 1] + ' ' + y + '">';
      for (var w = 0; w < 7; w++) html += '<div class="kmc-dow" aria-hidden="true">' + DOW[w].slice(0, 3) + '</div>';
      var lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
      for (var b = 0; b < lead; b++) html += '<div class="kmc-blank"></div>';
      var days = new Date(Date.UTC(y, m, 0)).getUTCDate();
      for (var d = 1; d <= days; d++) {
        var iso = y + '-' + pad(m) + '-' + pad(d);
        var st = D.dates[iso] || 'out';
        var tag = st === 'soldout' ? 'Sold out' : (st === 'closed' ? 'Closed' : '');
        var say = longDate(iso) + (st === 'open' ? ', available' : (st === 'soldout' ? ', sold out' : ', not available'));
        html += '<button type="button" class="kmc-day kmc-' + st + '" data-iso="' + iso + '" aria-label="' + say + '"' +
          (st === 'open' ? ' aria-pressed="' + (S.date === iso) + '"' : ' disabled') + '><span class="kmc-num">' + d + '</span><span class="kmc-tag">' + tag + '</span></button>';
      }
      html += '</div>';
      m++; if (m > 12) { m = 1; y++; }
    }
    $('cals').innerHTML = html;
    var cut = $('cut');
    if (S.date) {
      cut.hidden = false;
      cut.innerHTML = '<b>' + longDate(S.date) + '</b> \u00b7 ' + (D.manage ? 'changes' : (D.changes ? 'ordering, changes' : 'ordering')) + ' and free cancellation close <b>' + esc(cutoffOf(S.date)) + '</b>.';
    }
    else if (allSoldOut()) { cut.hidden = false; cut.textContent = 'Every remaining date is sold out right now. A cake can come back on sale if someone cancels, so it is worth checking again.'; }
    else cut.hidden = true;
  }
  function allSoldOut() { var any = false; for (var k in D.dates) { if (D.dates[k] === 'open') return false; if (D.dates[k] === 'soldout') any = true; } return any; }

  function renderCakes() {
    var html = '', atMax = totalQty() >= D.maxPerOrder;
    for (var i = 0; i < D.flavors.length; i++) {
      var f = D.flavors[i], q = S.qty[f.id] || 0;
      var own = (D.manage && M) ? (M.o.qty[f.id] || 0) : 0;      // cakes of this kind already on the order being changed
      var canAdd = !atMax && (f.on || q < own);
      html += '<div class="kmc-cake">' + cakeInfo(f, true) +
        ((f.on || own > 0)
          ? '<div class="kmc-qty" role="group" aria-label="Quantity, ' + esc(f.name) + '"><button type="button" data-f="' + f.id + '" data-d="-1" aria-label="Remove one ' + esc(f.short) + '"' + (q === 0 ? ' disabled' : '') + '>\u2212</button>' +
            '<output aria-live="polite">' + q + '</output><button type="button" data-f="' + f.id + '" data-d="1" aria-label="Add one ' + esc(f.short) + '"' + (canAdd ? '' : ' disabled') + '>+</button></div>'
          : '<div class="kmc-off">Not available right now</div>') +
        '</div>';
    }
    $('cakes').innerHTML = html;
  }

  function missing() {
    var m = [];
    if (!S.date) m.push('Choose a pick-up date');
    if (totalQty() === 0) m.push('Add at least one cake');
    if (!S.time) m.push('Choose a pick-up time');
    if ($('name').value.replace(/\s+/g, ' ').replace(/^ | $/g, '').length < 2) m.push('Enter the name for the order');
    if ($('phone').value.replace(/\D/g, '').length < 10) m.push('Enter a mobile number with area code');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test($('email').value.replace(/^\s+|\s+$/g, ''))) m.push('Enter your email');
    if (!$('agree').checked) m.push('Tick the cancellation policy');
    return m;
  }

  function renderSummary() {
    $('sum-date').textContent = S.date ? shortDate(S.date) : '\u2014';
    $('sum-time').textContent = S.time || '\u2014';
    var html = '';
    for (var i = 0; i < D.flavors.length; i++) {
      var f = D.flavors[i], q = S.qty[f.id] || 0;
      if (q > 0) html += '<div class="kmc-line"><span>' + q + ' \u00d7 ' + esc(f.name) + '</span><span>' + money(f.price * q) + '</span></div>';
    }
    if (!html) html = '<div class="kmc-line kmc-empty"><span>No cakes added yet</span><span></span></div>';
    var t = tax();
    if (t > 0) html += '<div class="kmc-line"><span>Sales tax (' + esc(D.taxPercent) + '%)</span><span>' + money(t) + '</span></div>';
    html += '<div class="kmc-line kmc-total"><span>Total</span><span id="kmc-total">' + money(subtotal() + t) + '</span></div>';
    $('lines').innerHTML = html;
    $('agree-text').textContent = (D.changes ? 'You can change or cancel your order until ' : 'Free cancellation until ') + (S.date ? cutoffOf(S.date) : 'the order cutoff') + '. After that, no changes or refunds.';
    var m = missing();
    $('todo').innerHTML = m.map(function (x) { return '<li>' + x + '</li>'; }).join('');
    $('todo').hidden = m.length === 0 || S.busy;
    $('pay').disabled = m.length > 0 || S.busy;
    $('pay').textContent = S.busy ? 'Opening secure checkout\u2026' : (totalQty() > 0 ? 'Continue to payment \u00b7 ' + money(subtotal() + t) : 'Continue to payment');
  }

  function showFormError(msg) { var e = $('err'); if (e) { e.textContent = msg; e.hidden = false; } }
  function hideError() { var e = $('err'); if (e) e.hidden = true; }
  function notice(msg) { var n = $('notice'); if (n) { n.textContent = msg; n.hidden = !msg; } }

  /** Re-reads availability so sold-out dates stay current while the page is open. */
  function refresh() {
    clearTimeout(timer);
    if (!$('form') || S.busy) { timer = setTimeout(refresh, 60000); return; }
    api('GET', { a: 'init' }, 1).then(function (j) {
      if (!j || !j.ok || !$('form') || S.busy) return;
      if (j.state !== 'open') { D = j; showState(); return; }
      D.dates = j.dates;
      var example = $('lead-example');
      if (example) example.innerHTML = exampleHtml();     // the example under the title moves on as days close or sell out
      if (S.date && D.dates[S.date] !== 'open') {
        var was = S.date; S.date = null; save();
        showFormError(shortDate(was) + ' is no longer available. Please choose another date.');
      }
      renderCal(); renderSummary();
    }).catch(function () {}).then(function () { if ($('form')) timer = setTimeout(refresh, 60000); });
  }

  function pay() {
    if (S.busy || missing().length) return;
    S.busy = true; hideError(); renderSummary();
    api('POST', {
      a: 'create', date: S.date, qty: S.qty, time: S.time,
      name: $('name').value, phone: $('phone').value, email: $('email').value,
      agree: $('agree').checked === true, hp: $('website').value,
      page: window.location.origin + window.location.pathname
    }).then(function (j) {
      if (j && j.ok && j.url) {
        save();
        if (j.hold) store('pending', j.hold);
        window.location.assign(j.url);
        return;
      }
      S.busy = false;
      showFormError((j && j.message) || 'Something went wrong. Please try again.');
      renderSummary();
      if (j && (j.code === 'soldout' || j.code === 'toomany' || j.code === 'closed' || j.code === 'soon' || j.code === 'paused')) refresh();
    }).catch(function () {
      S.busy = false;
      showFormError('We couldn\u2019t reach the order system. Please check your connection and try again.');
      renderSummary();
    });
  }

  /** Lets go of cakes held by a checkout the customer walked away from. Resolves with the order system's answer (nothing if it could not be reached). */
  function releasePending(code) {
    var hold = code || store('pending');
    store('pending', null);
    if (!hold || hold.indexOf('.') < 0) return Promise.resolve();
    var i = hold.indexOf('.');
    return api('POST', { a: 'release', o: hold.slice(0, i), t: hold.slice(i + 1) }).catch(function () {});
  }

  /** What to tell a customer who came back from the payment page for a change. If the payment did go through, the order shown is already the new one. */
  function backNote(j) {
    if (j && j.status === 'paid') return 'Your payment went through. This is your order now.';
    if (j && j.status === 'void') return 'This order had already been cancelled, so it was not changed. Your payment has been refunded to your original payment method.';
    return 'No payment was taken. Your order is unchanged.';
  }

  // ------------------------------------------------------------------ after payment
  function orderBox(o, paidLabel) {
    var cakes = o.items.map(function (it) { return it.qty + ' \u00d7 ' + esc(it.name); }).join('<br>');
    return '<div class="kmc-box"><div><span>Order</span><span>' + esc(o.no) + '</span></div><div><span>Pick-up</span><span>' + esc(o.dateLong) + '</span></div>' +
      '<div><span>Window</span><span>' + esc(o.window) + '</span></div><div><span>Where</span><span>' + esc(o.place) + '<br>' + esc(o.address) + '</span></div>' +
      '<div><span>Cakes</span><span>' + cakes + '</span></div><div><span>' + paidLabel + '</span><span>' + money(o.total) + '</span></div></div>';
  }

  /** The short list under a confirmed or changed order: what to do at pick-up, and until when it can still be changed or cancelled. */
  function afterList(o) {
    return '<ul class="kmc-ul"><li>At pick-up, give the name on the order or your order number.</li>' +
      (o.canCancel
        ? (o.canChange ? '<li>Need to change or cancel? Use the link in your email any time before <b>' + esc(o.cancelBy) + '</b>.</li>'
          : '<li>Need to cancel? Use the link in your email any time before <b>' + esc(o.cancelBy) + '</b> for a full refund.</li>') + '<li>After that, no changes or refunds.</li>'
        : '<li>The cut-off for this pick-up date has passed, so there are no changes or refunds.</li>') + '</ul>';
  }

  function confirmPaid(sid, attempt) {
    if (attempt === 0) loading('Confirming your order\u2026');
    // Sent as a POST: Google's web apps turn away any address that has a parameter named "sid" or "c" in it (those two names are
    // reserved, and the answer is an error page). Inside the body of a POST the name is only text, and the order system reads it there.
    api('POST', { a: 'order', sid: sid }, 2).then(function (j) {
      if (j && j.ok && j.status === 'paid' && j.changed) {     // the payment was the price difference for a change to an order
        store('pending', null); store('change', null);
        showChanged(j.order, j.paidMore || 0, 0);
        return;
      }
      if (j && j.ok && j.status === 'void') {
        store('pending', null); store('change', null);
        panel('This change could not be made', 'Order <b>' + esc(j.order) + '</b> had already been cancelled, so it was not changed. Your payment of <b>' + money(j.amount) + '</b> has been refunded to your original payment method. ' +
          'It usually shows up within 5 to 10 business days. Questions? Email ' + esc(j.help || (D && D.help) || 'hello@cafeknotted.com') + '.', 'Back to the order page');
        $('retry').onclick = function () { window.location.assign(cleanUrl()); };
        return;
      }
      if (j && j.ok && j.status === 'paid') {
        var o = j.order;
        store('form', null); store('pending', null);
        shell('<div class="kmc-done" id="kmc-done"><div class="kmc-ic"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
          '<h2>You\u2019re all set, ' + esc(o.firstName) + '.</h2><p>Order <b>' + esc(o.no) + '</b> is confirmed and paid. A confirmation email is on its way.</p>' + orderBox(o, 'Paid') +
          afterList(o) + '<p><a href="' + esc(cleanUrl()) + '" id="kmc-again">Place another order</a></p></div>');
        scrollTop();
        return;
      }
      if (j && j.ok && j.status === 'pending' && attempt < 12) { setTimeout(function () { confirmPaid(sid, attempt + 1); }, 2500); return; }
      if (j && j.ok && j.status === 'pending') {
        panel('Your payment is still being confirmed', 'This can take a few minutes. You will get a confirmation email as soon as it is done. Questions? Email ' + esc((D && D.help) || 'hello@cafeknotted.com') + '.');
        return;
      }
      panel('We couldn\u2019t confirm that order', 'If you were charged, a confirmation email will arrive within a few minutes. If it doesn\u2019t, email ' + esc((D && D.help) || 'hello@cafeknotted.com') + ' and we will sort it out.', 'Back to the order page');
      $('retry').onclick = function () { window.location.assign(cleanUrl()); };
    }).catch(function () {
      if (attempt < 6) { setTimeout(function () { confirmPaid(sid, attempt + 1); }, 3000); return; }
      panel('We couldn\u2019t reach the order system', 'Your payment is safe. A confirmation email will arrive shortly.', 'Try again');
      $('retry').onclick = function () { confirmPaid(sid, 0); };
    });
  }

  // ------------------------------------------------------------------ the page behind the link in the confirmation email: change or cancel
  function lookup(no, t, tries) {
    return api('GET', { a: 'lookup', o: no, t: t }, tries || 1).then(function (j) {
      if (j && j.ok) M = { no: no, t: t, o: j.order, form: j.form || null };
      return j;
    });
  }

  function showCancel(code, note) {
    var i = code.indexOf('.');
    var no = i > 0 ? code.slice(0, i) : code, t = i > 0 ? code.slice(i + 1) : '';
    clearTimeout(timer);
    loading('Finding your order\u2026');
    lookup(no, t, 2).then(function (j) {
      if (!j || !j.ok) { panel('We couldn\u2019t find that order', esc((j && j.message) || 'Please use the link in your confirmation email.')); return; }
      drawCancel(j.order, no, t, false, 0, note);
    }).catch(function () {
      panel('We couldn\u2019t load your order', 'Please check your connection and try again.', 'Try again');
      $('retry').onclick = function () { showCancel(code, note); };
    });
  }

  function drawCancel(o, no, t, justCancelled, refunded, note) {
    clearTimeout(timer);
    var body;
    var canChange = !!(o.canChange && M && M.no === no && M.form);    // an order system that does not offer changes leaves only cancelling
    if (o.status === 'cancelled') {
      body = '<h2>' + (justCancelled ? 'Your order is cancelled' : 'This order is already cancelled') + '</h2>' +
        (justCancelled && refunded ? '<p>We have refunded <b>' + money(refunded) + '</b> to your original payment method. It usually shows up within 5 to 10 business days. A confirmation email is on its way.</p>' : '') +
        orderBox(o, justCancelled && refunded ? 'Refunded' : 'Order total') + '<p><a href="' + esc(cleanUrl()) + '">Back to the order page</a></p>';
    } else if (canChange) {
      body = '<h2>Your <span class="kmc-nb">pre-order</span></h2><p>You can change or cancel this order until <b>' + esc(o.cancelBy) + '</b>. After that, no changes or refunds.</p>' + orderBox(o, 'Paid') +
        '<div class="kmc-err" id="kmc-err" role="alert" hidden></div>' +
        '<button type="button" class="kmc-btn" id="kmc-do-change">Change date, time or cakes</button>' +
        '<div class="kmc-row"><button type="button" class="kmc-btn kmc-danger" id="kmc-do-cancel">Cancel order and refund ' + money(o.total) + '</button>' +
        '<a class="kmc-btn kmc-ghost" id="kmc-keep" href="' + esc(cleanUrl()) + '">Keep my order as it is</a></div>';
    } else if (o.canCancel) {
      body = '<h2>Cancel your <span class="kmc-nb">pre-order?</span></h2><p>You can cancel for a full refund until <b>' + esc(o.cancelBy) + '</b>.</p>' + orderBox(o, 'Paid') +
        '<div class="kmc-err" id="kmc-err" role="alert" hidden></div>' +
        '<div class="kmc-row"><button type="button" class="kmc-btn kmc-danger" id="kmc-do-cancel">Cancel order and refund ' + money(o.total) + '</button>' +
        '<a class="kmc-btn kmc-ghost" id="kmc-keep" href="' + esc(cleanUrl()) + '">Keep my order</a></div>';
    } else {
      body = '<h2>This order can no longer be changed or cancelled</h2><p>Changes and free cancellation ended <b>' + esc(o.cancelBy) + '</b>.</p>' + orderBox(o, 'Paid') +
        '<p>Questions? Email <a href="mailto:' + esc(o.help) + '">' + esc(o.help) + '</a>.</p>';
    }
    shell('<div class="kmc-done" id="kmc-cancel">' + (note ? '<div class="kmc-note" id="kmc-manage-note" role="status">' + esc(note) + '</div>' : '') + body + '</div>');
    var go = $('do-change');
    if (go) go.onclick = function () { showChange(); scrollTop(); };
    var btn = $('do-cancel');
    if (btn) btn.onclick = function () {
      if (btn.getAttribute('data-sure') !== '1') { btn.setAttribute('data-sure', '1'); btn.textContent = 'Yes, cancel my order'; return; }
      btn.disabled = true; btn.textContent = 'Cancelling\u2026';
      if (go) go.disabled = true;
      api('POST', { a: 'cancel', o: no, t: t }).then(function (j) {
        if (j && j.ok) { store('change', null); if (M) M.o = j.order; drawCancel(j.order, no, t, !j.already, j.refunded); scrollTop(); return; }
        btn.disabled = false; btn.removeAttribute('data-sure'); btn.textContent = 'Cancel order and refund ' + money(o.total);
        if (go) go.disabled = false;
        showFormError((j && j.message) || 'Something went wrong. Please try again.');
        if (j && j.code === 'toolate') { o.canCancel = false; o.canChange = false; drawCancel(o, no, t); }
      }).catch(function () {
        btn.disabled = false; btn.removeAttribute('data-sure'); btn.textContent = 'Cancel order and refund ' + money(o.total);
        if (go) go.disabled = false;
        showFormError('We couldn\u2019t reach the order system. Please try again.');
      });
    };
  }

  // ------------------------------------------------------------------ changing an order: new date, time or cakes
  /** The order system sends what the change form needs with the order. It becomes the page's set-up data while the form is open. */
  function adoptForm() {
    var f = M.form, o = M.o;
    D = {
      manage: true, state: 'open', changes: true,
      first: f.first, last: f.last, leadDays: f.leadDays, cutoffLabel: f.cutoffLabel, maxPerOrder: f.maxPerOrder, holdMinutes: f.holdMinutes,
      taxPercent: f.taxPercent, minCharge: f.minCharge || 0, flavors: f.flavors, windows: f.windows.slice(), hoursText: f.hoursText, dates: f.dates,
      place: o.place, address: o.address, help: o.help
    };
    if (D.windows.indexOf(o.window) < 0) D.windows.unshift(o.window);     // a pick-up time that is no longer offered can still be kept
  }

  /** Price of a set of cakes today, sales tax included. Worked out the same way as on the order form and by the order system. */
  function totalFor(qty) {
    var n = 0;
    for (var i = 0; i < D.flavors.length; i++) {
      var line = D.flavors[i].price * (qty[D.flavors[i].id] || 0);
      n += line + (D.taxPercent > 0 ? Math.round(line * D.taxPercent / 100) : 0);
    }
    return n;
  }

  /** What the change costs, in cents: above zero is paid now, below zero goes back to the card. The order system works out the same figure and checks it. */
  function changeDelta() {
    var was = totalFor(M.o.qty), will = totalFor(S.qty), paid = M.o.total;
    if (will > was) return (will - was) < D.minCharge ? 0 : will - was;
    if (will < was && was > 0) return -Math.min(paid, Math.round(paid * (was - will) / was));
    return 0;
  }

  function sameAsOrder() {
    if (S.date !== M.o.date || S.time !== M.o.window) return false;
    for (var i = 0; i < D.flavors.length; i++) if ((S.qty[D.flavors[i].id] || 0) !== (M.o.qty[D.flavors[i].id] || 0)) return false;
    return true;
  }

  function showChange(message) {
    clearTimeout(timer);
    adoptForm();
    var o = M.o, saved = store('change');
    if (!saved || saved.no !== M.no) saved = null;       // what the customer had picked before going to the payment page, if they come back
    S.date = D.dates[o.date] === 'open' ? o.date : null;
    S.qty = {}; S.time = o.window; S.busy = false;
    for (var i = 0; i < D.flavors.length; i++) S.qty[D.flavors[i].id] = o.qty[D.flavors[i].id] || 0;
    if (saved) {
      if (saved.date && D.dates[saved.date] === 'open') S.date = saved.date;
      if (D.windows.indexOf(saved.time) >= 0) S.time = saved.time;
      var n = 0, q = {}, ok = !!saved.qty;
      for (var k = 0; ok && k < D.flavors.length; k++) {
        var f = D.flavors[k], v = Math.floor(Number(saved.qty[f.id]) || 0);
        if (v < 0 || (v > (o.qty[f.id] || 0) && !f.on)) ok = false;
        q[f.id] = v; n += v;
      }
      if (ok && n >= 1 && n <= D.maxPerOrder) S.qty = q;
    }
    var opts = '';
    for (var w = 0; w < D.windows.length; w++) opts += '<option value="' + esc(D.windows[w]) + '">' + esc(D.windows[w]) + '</option>';
    var cakes = o.items.map(function (it) { return it.qty + ' \u00d7 ' + esc(it.name); }).join(', ');
    shell(
      '<div class="kmc-note" id="kmc-change-note">You are changing order <b>' + esc(o.no) + '</b>: ' + esc(o.dateLong) + ', ' + esc(o.window) + ', ' + cakes + '. Nothing changes until you save.</div>' +
      '<div class="kmc-note" id="kmc-notice" role="status" hidden></div>' +
      '<div class="kmc-grid" id="kmc-change"><div>' +
        '<section class="kmc-step"><header><span class="kmc-n">1</span><h2>Pick-up date</h2></header>' +
          '<div id="kmc-cals"></div>' +
          '<p class="kmc-legend"><span><i></i>Available</span><span><i class="kmc-s"></i>Sold out</span><span><i class="kmc-c"></i>Ordering closed</span></p>' +
          '<div class="kmc-cut" id="kmc-cut" hidden></div></section>' +
        '<section class="kmc-step"><header><span class="kmc-n">2</span><h2>Cakes</h2></header>' +
          '<div id="kmc-cakes"></div><p class="kmc-small" id="kmc-limit">' + esc(limitText()) + '</p>' +
          '<p class="kmc-small" id="kmc-help">Any questions? Email ' + esc(D.help) + '.</p></section>' +
        '<section class="kmc-step"><header><span class="kmc-n">3</span><h2>Pick-up time</h2></header>' +
          '<div class="kmc-pick"><label class="kmc-l" for="kmc-time">Pick-up window</label><select class="kmc-in" id="kmc-time">' + opts + '</select></div>' +
          '<p class="kmc-small">Pick-ups are ' + esc(D.hoursText) + ', every day.</p></section>' +
      '</div>' +
      '<aside class="kmc-sum" aria-label="Your change">' +
        '<h2>Your change</h2>' +
        '<dl><dt>Order</dt><dd>' + esc(o.no) + '</dd><dt>Pick-up</dt><dd id="kmc-sum-date">\u2014</dd><dt>Time</dt><dd id="kmc-sum-time">\u2014</dd><dt>Where</dt><dd>' + esc(D.place) + '<br>' + esc(String(D.address).split(',')[0]) + '</dd></dl>' +
        '<div class="kmc-lines" id="kmc-lines" aria-live="polite"></div>' +
        '<p class="kmc-policy" id="kmc-policy"></p>' +
        '<div class="kmc-err" id="kmc-err" role="alert" hidden></div>' +
        '<ul class="kmc-todo" id="kmc-todo"></ul>' +
        '<button type="button" class="kmc-btn" id="kmc-save" disabled>Save changes</button>' +
        '<button type="button" class="kmc-btn kmc-ghost" id="kmc-back">Back, keep my order as it is</button>' +
        '<div class="kmc-fine" id="kmc-fine"></div>' +
      '</aside></div>'
    );
    $('time').value = S.time;
    $('time').onchange = function () { S.time = this.value; keepChange(); renderChange(); };
    $('save').onclick = saveChange;
    $('back').onclick = function () { if (S.busy) return; store('change', null); drawCancel(M.o, M.no, M.t); scrollTop(); };
    $('cals').onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button.kmc-day') : null;
      if (!b || b.disabled || S.busy) return;
      S.date = b.getAttribute('data-iso'); keepChange(); hideError(); renderCal(); renderChange();
    };
    $('cakes').onclick = function (e) {
      var b = e.target.closest ? e.target.closest('button[data-f]') : null;
      if (!b || b.disabled || S.busy) return;
      var id = b.getAttribute('data-f'), d = +b.getAttribute('data-d');
      var q = S.qty[id] + d;
      if (q < 0 || (d > 0 && totalQty() >= D.maxPerOrder)) return;
      S.qty[id] = q; keepChange(); hideError(); renderCakes(); renderChange();
      var again = root.querySelector('button[data-f="' + id + '"][data-d="' + d + '"]');
      if (again && !again.disabled) again.focus();
    };
    renderCal(); renderCakes(); renderChange();
    if (message) notice(message);
    timer = setTimeout(refreshChange, 60000);
  }

  function keepChange() { store('change', { no: M.no, date: S.date, qty: S.qty, time: S.time }); }

  function changeMissing() {
    var m = [];
    if (!S.date) m.push('Choose a pick-up date');
    if (totalQty() === 0) m.push('Keep at least one cake. To drop the whole order, go back and cancel it');
    if (!S.time) m.push('Choose a pick-up time');
    if (!m.length && sameAsOrder()) m.push('Change the date, the time or the cakes');
    return m;
  }

  function renderChange() {
    var o = M.o;
    $('sum-date').textContent = S.date ? shortDate(S.date) : '\u2014';
    $('sum-time').textContent = S.time || '\u2014';
    var was = totalFor(o.qty), will = totalFor(S.qty), delta = changeDelta();
    // When what was paid is today's price of the cakes on the order, the sums are shown line by line.
    // If prices or tax were changed after the order was placed, only the result is shown.
    var plain = o.total === was;
    var html = '', t = 0;
    for (var i = 0; i < D.flavors.length; i++) {
      var f = D.flavors[i], q = S.qty[f.id] || 0;
      if (q > 0) html += '<div class="kmc-line"><span>' + q + ' \u00d7 ' + esc(f.name) + '</span><span>' + (plain ? money(f.price * q) : '') + '</span></div>';
      if (D.taxPercent > 0) t += Math.round(f.price * q * D.taxPercent / 100);
    }
    if (!html) html = '<div class="kmc-line kmc-empty"><span>No cakes on the order</span><span></span></div>';
    if (plain) {
      if (t > 0) html += '<div class="kmc-line"><span>Sales tax (' + esc(D.taxPercent) + '%)</span><span>' + money(t) + '</span></div>';
      html += '<div class="kmc-line"><span>New total</span><span id="kmc-new-total">' + money(will) + '</span></div>' +
        '<div class="kmc-line kmc-quiet"><span>Already paid</span><span id="kmc-paid">\u2212' + money(o.total) + '</span></div>';
    }
    html += '<div class="kmc-line kmc-total" id="kmc-due" data-cents="' + delta + '"><span>' + (delta > 0 ? 'To pay now' : (delta < 0 ? 'Refund to your card' : 'Nothing more to pay')) + '</span>' +
      '<span id="kmc-total">' + money(Math.abs(delta)) + '</span></div>';
    if (will > was && delta === 0) html += '<div class="kmc-fine">A difference under ' + money(D.minCharge) + ' is on us.</div>';
    else if (!plain && delta !== 0) html += '<div class="kmc-fine">' + (delta > 0 ? 'The price difference between the cakes' + (D.taxPercent > 0 ? ', sales tax included.' : '.') : 'Worked out from what you paid for this order.') + '</div>';
    $('lines').innerHTML = html;
    $('policy').textContent = 'You can change or cancel this order until ' + cutoffOf(S.date || o.date) + '. After that, no changes or refunds.';
    var m = changeMissing();
    $('todo').innerHTML = m.map(function (x) { return '<li>' + x + '</li>'; }).join('');
    $('todo').hidden = m.length === 0 || S.busy;
    $('save').disabled = m.length > 0 || S.busy;
    $('back').disabled = S.busy;
    $('save').textContent = S.busy ? (delta > 0 ? 'Opening secure checkout\u2026' : 'Saving\u2026')
      : (delta > 0 ? 'Continue to payment \u00b7 ' + money(delta) : (delta < 0 ? 'Save changes \u00b7 refund ' + money(-delta) : 'Save changes'));
    $('fine').textContent = delta > 0 ? 'Secure checkout by Stripe. Your order stays as it is unless this payment goes through.' : 'We will email you the new details.';
  }

  function saveChange() {
    if (S.busy || changeMissing().length) return;
    S.busy = true; hideError(); renderChange();
    api('POST', {
      a: 'change', o: M.no, t: M.t, date: S.date, time: S.time, qty: S.qty, expect: changeDelta(),
      page: window.location.origin + window.location.pathname
    }).then(function (j) {
      if (j && j.ok && j.status === 'pay' && j.url) {
        keepChange();
        if (j.hold) store('pending', j.hold);
        window.location.assign(j.url);
        return;
      }
      if (j && j.ok && j.status === 'changed') { store('change', null); M.o = j.order; showChanged(j.order, 0, j.refunded || 0); return; }
      S.busy = false;
      var code = j && j.code, msg = (j && j.message) || 'Something went wrong. Please try again.';
      // the order itself has moved on (cut-off passed, cancelled, already changed): show how it stands now
      if (code === 'toolate' || code === 'off' || code === 'cancelled' || code === 'same' || code === 'notfound') { store('change', null); reloadOrder(msg); return; }
      showFormError(msg); renderChange();
      if (code === 'stale' || code === 'soldout' || code === 'toomany' || code === 'closed' || code === 'limit') refreshChange();
    }).catch(function () {
      S.busy = false;
      showFormError('We couldn\u2019t reach the order system. Please check your connection and try again.');
      renderChange();
    });
  }

  /** Reads the order again and shows it, with a line saying why the customer is back here. */
  function reloadOrder(note) {
    var no = M.no, t = M.t;
    clearTimeout(timer);
    loading('Finding your order\u2026');
    lookup(no, t, 2).then(function (j) {
      if (!j || !j.ok) { panel('We couldn\u2019t find that order', esc((j && j.message) || 'Please use the link in your confirmation email.')); return; }
      drawCancel(j.order, no, t, false, 0, note);
    }).catch(function () {
      panel('We couldn\u2019t load your order', 'Please check your connection and try again.', 'Try again');
      $('retry').onclick = function () { reloadOrder(note); };
    });
  }

  function sameOrder(a, b) {
    return a.date === b.date && a.window === b.window && a.total === b.total && a.status === b.status && JSON.stringify(a.qty) === JSON.stringify(b.qty);
  }

  /** Keeps the change form current while it is open: sold-out dates, prices, and whether the order can still be changed. */
  function refreshChange() {
    clearTimeout(timer);
    if (!$('change') || S.busy) { timer = setTimeout(refreshChange, 60000); return; }
    var before = M.o, no = M.no, t = M.t;
    api('GET', { a: 'lookup', o: no, t: t }, 1).then(function (j) {
      if (!j || !j.ok || !$('change') || S.busy) return;
      M = { no: no, t: t, o: j.order, form: j.form || null };
      if (!j.order.canChange || !j.form) {
        store('change', null);
        drawCancel(j.order, no, t, false, 0, j.order.status !== 'cancelled' && j.order.canCancel ? 'This order can\u2019t be changed online right now. Questions? Email ' + j.order.help + '.' : '');
        return;
      }
      if (!sameOrder(before, j.order)) { store('change', null); drawCancel(j.order, no, t, false, 0, 'This order was changed a moment ago. This is how it stands now.'); return; }
      adoptForm();
      if (S.date && D.dates[S.date] !== 'open') {
        var gone = S.date; S.date = null; keepChange();
        showFormError(shortDate(gone) + ' is no longer available. Please choose another date.');
      }
      renderCal(); renderCakes(); renderChange();
    }).catch(function () {}).then(function () { if ($('change')) timer = setTimeout(refreshChange, 60000); });
  }

  /** The order after a change went through. paidMore / refunded: cents, either can be 0. */
  function showChanged(o, paidMore, refunded) {
    clearTimeout(timer);
    shell('<div class="kmc-done" id="kmc-updated"><div class="kmc-ic"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
      '<h2>Your order is updated, ' + esc(o.firstName) + '.</h2>' +
      '<p id="kmc-updated-text">Order <b>' + esc(o.no) + '</b> has been changed.' +
      (paidMore ? ' Your payment of <b>' + money(paidMore) + '</b> went through.' : '') +
      (refunded ? ' We have refunded <b>' + money(refunded) + '</b> to your original payment method. It usually shows up within 5 to 10 business days.' : '') +
      ' An email with the new details is on its way.</p>' + orderBox(o, 'Paid') + afterList(o) +
      '<p><a href="' + esc(cleanUrl()) + '" id="kmc-again">Back to the order page</a></p></div>');
    scrollTop();
  }

  function scrollTop() { try { root.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) { root.scrollIntoView(); } }

  // ------------------------------------------------------------------ start
  function start(message) {
    clearTimeout(timer); clearTimeout(openTimer);
    if (!D) { if (tooEarly()) showSoon(SOON, true); else loading('Loading the order form\u2026'); }
    return api('GET', { a: 'init' }, 4).then(function (j) {
      if (!j || !j.ok) { unreachable(); return; }
      D = j;
      showState();
      if (message && $('notice')) notice(message);
    }).catch(unreachable);
  }

  /** The order system did not answer. Before the opening time the page keeps saying "Coming soon" and asks again at opening; after it, it says so. */
  function unreachable() {
    if (!tooEarly()) { showError(); return; }
    showSoon(SOON, true);
    openTimer = setTimeout(start, Math.min(OPENS - Date.now() + 1500, 2147000000));
  }

  function boot() {
    root = document.getElementById(MOUNT_ID);
    if (!root) {
      root = document.createElement('div'); root.id = MOUNT_ID;
      if (script && script.parentNode) script.parentNode.insertBefore(root, script); else document.body.appendChild(root);
    }
    if (root.getAttribute('data-api')) API = cleanApi(root.getAttribute('data-api'));
    if (!document.getElementById('kmc-style')) { var st = document.createElement('style'); st.id = 'kmc-style'; st.textContent = CSS; document.head.appendChild(st); }
    if (!window.fetch || !window.Promise) { root.innerHTML = '<div id="kmc"><div class="kmc-panel"><h2>Pre-orders are not available in this browser</h2><p>Please try a current version of Safari, Chrome, Edge or Firefox.</p></div></div>'; return; }
    var q = params();
    if (q.get('preview')) store('preview', q.get('preview'));
    if (!/^https?:\/\//i.test(API)) {     // the order system is not connected to this page yet (no address, or a placeholder still in its place)
      if (tooEarly()) { showSoon(SOON, true); openTimer = setTimeout(function () { try { window.location.reload(); } catch (e) {} }, Math.min(OPENS - Date.now() + 2000, 2147000000)); }
      else root.innerHTML = '<div id="kmc"><div class="kmc-panel"><h2>Pre-orders are not set up yet</h2><p>Please check back soon.</p>' +
        (preview() ? '<p class="kmc-small" id="kmc-setup-hint">' + SETUP_NOTE + 'this page has no order system address yet. In the Code Block, put the web app URL between the quotes after data-api=</p>' : '') + '</div></div>';
      return;
    }
    var paid = q.get('paid'), back = q.get('back'), cancel = q.get('cancel');
    if (paid) {
      try { window.history.replaceState(null, '', cleanUrl()); } catch (e) {}
      confirmPaid(paid, 0);
      return;
    }
    if (cancel) {
      // Coming back from the payment page for a change without paying: the hold on any extra cakes is let go, and the order is as it was.
      var hold = back || store('pending');
      var mine = !!hold && hold.indexOf(cancel.split('.')[0] + '-C') === 0;      // a payment page for a change to this very order
      if (back) { try { window.history.replaceState(null, '', cleanUrl('cancel=' + encodeURIComponent(cancel))); } catch (e) {} }
      if (hold) { loading('Finding your order\u2026'); releasePending(hold).then(function (j) { showCancel(cancel, mine ? backNote(j) : ''); }); }
      else showCancel(cancel);
      return;
    }
    if (back) {
      try { window.history.replaceState(null, '', cleanUrl()); } catch (e) {}
      loading('Loading the order form\u2026');
      releasePending(back).then(function () { start('No payment was taken and your cakes are no longer on hold. Change anything you like and try again.'); });
      return;
    }
    if (store('pending')) { loading('Loading the order form\u2026'); releasePending().then(function () { start(); }); return; }
    start();
  }

  // Coming back with the browser's Back button can restore a frozen copy of the page: wake it up.
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted || !root || !D) return;
    if ($('form')) { S.busy = false; renderSummary(); releasePending().then(function () { refresh(); }); }
    else if ($('change') && M) {
      // back from the payment page for a change: let go of it and show the order as it stands (the picks are kept for another try)
      S.busy = false; renderChange();
      if (store('pending')) releasePending().then(function (j) { reloadOrder(backNote(j)); });
      else refreshChange();
    }
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
