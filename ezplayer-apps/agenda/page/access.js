/* The "Access" setting on the visitors' page: when the host opened this app only on the show's Wi-Fi (or only through
 * the show's page on the internet) and the phone is on the other one, a note covers the page and says where to open it.
 * Reads the public document "access" ({ mode: 'both' | 'lan' | 'cloud' }) that the app writes; checked again every 20 s. */
(function () {
  'use strict';
  if (!window.EZApp || typeof EZApp.connect !== 'function') return;
  var app = EZApp.connect(), box = null;
  var WORDS = {
    lan: ['🏠', 'Only on the show\'s Wi-Fi', 'This one is open only to phones on the show\'s own Wi-Fi network. Join it, then open the address shown at the show.'],
    cloud: ['🌍', 'Open it from the show\'s page', 'This one is open through the show\'s page on the internet. Scan the show\'s QR code to open it there.']
  };
  function show(m) {
    if (!m) { if (box) { box.remove(); box = null; } return; }
    if (box && box.dataset.m === m) return;
    if (box) box.remove();
    var w = WORDS[m];
    box = document.createElement('div');
    box.dataset.m = m;
    box.setAttribute('role', 'alert');
    box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(10,12,22,.96);color:#fff;font:18px/1.45 system-ui,sans-serif;text-align:center';
    var inner = document.createElement('div');
    inner.style.cssText = 'max-width:420px';
    var big = document.createElement('div'); big.style.cssText = 'font-size:56px;margin-bottom:8px'; big.textContent = w[0];
    var h = document.createElement('h2'); h.style.cssText = 'margin:0 0 10px;font-size:24px;color:#ffd23f'; h.textContent = w[1];
    var p = document.createElement('p'); p.style.cssText = 'margin:0'; p.textContent = w[2];
    inner.append(big, h, p); box.append(inner);
    document.body.append(box);
  }
  function check() {
    app.get('public', 'access').then(function (d) {
      var m = d && typeof d === 'object' ? d.mode : 'both';
      var here = app.mode;   // 'lan' or 'cloud'
      show((m === 'lan' && here === 'cloud') ? 'lan' : (m === 'cloud' && here === 'lan') ? 'cloud' : null);
    }, function () {}).then(function () { setTimeout(check, 20000); });
  }
  if (document.body) check(); else document.addEventListener('DOMContentLoaded', check);
})();
