/* Keeps the app's own files on the device so that it opens without internet.
   The register is not here: it is in IndexedDB and this file never touches it.
   FILES is written by tools/stamp.js. Run that after every change to the app, or devices stay on the old version. */
'use strict';
/* FILES:START */
var FILES = {
  "index.html": "a9550392843309f0d44c1e1724c5f3b6585052ba45595973fc83f96ff1de089e",
  "manifest.webmanifest": "375880b8d7ec7eb3574134be3b1aac4f2b89d98c680ecc01a8f6ddac8eda12ed",
  "css/app.css": "1119006a09384b65fb420184eefe5eabfcd5eaf5edcab9e4dd54233c0bf28bfe",
  "css/components.css": "b6c34e12a053b953467938d6ea6522d4de5aaa267c2c1ccf5b8e49313c57000f",
  "css/fonts.css": "8a47c9c44666936962bce0e7adad35dc5784ffefe856b91c2391feeb4a8a2f52",
  "css/tokens.css": "f87a5fc76a823765227887d85ca669d716b21112c2c955c48384e9551ac34856",
  "fonts/Barlow-400-latin-ext.woff2": "122b24bc2a90b0abe189f5229768bf2e9ba641324fe2459b48850079625934f1",
  "fonts/Barlow-400-latin.woff2": "b0a8ad37ac45f5fb22ced461576db72e44e295107aad7a9c8a7a4bad728fd03b",
  "fonts/Barlow-500-latin-ext.woff2": "3facdf66b60778c7e64693013be7799e6686b2488dad65525b4036e211ab03e0",
  "fonts/Barlow-500-latin.woff2": "cd759df8ef9efc98fee14307b4eb5ba27f08b1f8f2f3ad2872432e25c89907a8",
  "fonts/Barlow-600-latin-ext.woff2": "b7f099c421968b583734bc631e6706bff8fc23908112a219f5f0e37f59b03b32",
  "fonts/Barlow-600-latin.woff2": "4b52ddd4836b592df0e4832b8286956883cdc651b015126bdd18f184b7f90cc3",
  "fonts/Barlow-700-latin-ext.woff2": "88c786d5fa8700a201615bc7b8ede09d209ec5d08cc3dd0a30ea1c4baff3476f",
  "fonts/Barlow-700-latin.woff2": "2d797dd8b35dcb3413e1af9d7052b3f4f8c341a147cdcb01f4f06af80db53289",
  "fonts/BarlowCondensed-600-latin-ext.woff2": "aef7edf54f79a5329fbca9c065b56dcec3852c680d58cf89a9ef2db6940ca4b3",
  "fonts/BarlowCondensed-600-latin.woff2": "215a93c696f442034a46fbb382958f753fda60e30490683aeea6b235fcbb2b66",
  "fonts/BarlowCondensed-700-latin-ext.woff2": "9d351bd9222bfab90f943850f8039aa73cdb40e0a6cfe4127308a48bef59d5f5",
  "fonts/BarlowCondensed-700-latin.woff2": "3787a5a419171630e6890cfa47c4da067474d005cd0ff8dc11ec090fdc3ee2b8",
  "fonts/JetBrainsMono-500-latin-ext.woff2": "879df9319f1cbf633bee1dd489e376a9e1e8c458f4abddcfe381cb83b5e6b027",
  "fonts/JetBrainsMono-500-latin.woff2": "cb182feeed4d798ff6961d3c79f7026279448fca0676438aaecb21f3fc39553a",
  "icons/apple-180.png": "e92dbd929df47cabe70c3f7a7062fb499267c3021f39f3b797f049263d859e7d",
  "icons/icon-192.png": "6233bb26a57bdb43b3bfb32a5f75d15cda8f6469be36885bd6e5bd902142956f",
  "icons/icon-512.png": "bb3c4c7be39949a53ea4b9b0c9939ce45d60b63de14490a5199a9b33dfc88794",
  "icons/maskable-512.png": "4a2b1f3ce2adf98403934ef3b777846e34f6ac42cdf8b79c1b3676da83103d45",
  "js/app.js": "97ade15e06256f935a86de6f1bc5102257299582f8efb0b7597d113f17672d1f",
  "js/cloud.js": "7a4f58c61ec239d3132f077e29ffd795f574c76a81ea441b33e4953575e102b0",
  "js/config.js": "55bc7117d893cb70094257fcf3c511326b64665d81d136b5cb08772a4b682158",
  "js/lang.js": "6939cf9f19335803ff57a0bb3363af52956bdda4422bafcad9536994015f0289",
  "js/store.js": "64a6a4ed21c903a71fa4e3dd4b3f88d111e9303f722c7e270cdc6f7baa88e641",
  "js/usc.js": "91b2b8a0792d7a848dc9509539a9b049bd76aed01864c3b4c3b777dba6883dda",
  "js/vendor/xlsx.full.min.js": "c9506197caf809a075b6dee1da0d36fb19da7158ffe8a88e7b0c96c5d8623c99"
};
/* FILES:END */
var PREFIX = 'usc-app-', CACHE = PREFIX + FILES['js/app.js'].slice(0, 8) + '-' + sum(JSON.stringify(FILES));

function sum(text) { var h = 5381; for (var i = 0; i < text.length; i++) h = (h * 33 ^ text.charCodeAt(i)) >>> 0; return h.toString(36); }
function url(path) { return new URL(path, self.registration.scope).href; }
// A file is accepted only if it is exactly the one this version was made with, so old and new files never mix.
function store(cache, path) {
  return fetch(url(path) + '?v=' + FILES[path].slice(0, 12), { cache: 'no-store' }).then(function (r) {
    if (!r.ok) throw new Error(path + ': ' + r.status);
    var type = r.headers.get('Content-Type') || '';
    return r.arrayBuffer().then(function (body) {
      return crypto.subtle.digest('SHA-256', body).then(function (d) {
        var hex = Array.prototype.map.call(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
        if (hex !== FILES[path]) throw new Error(path + ' is not the expected version');
        return cache.put(url(path), new Response(body, { headers: { 'Content-Type': type } }));
      });
    });
  });
}

self.addEventListener('install', function (ev) {
  ev.waitUntil(caches.open(CACHE).then(function (cache) {
    return Promise.all(Object.keys(FILES).map(function (path) { return store(cache, path); }));
  }).catch(function (e) { return caches.delete(CACHE).then(function () { throw e; }); }));
});
self.addEventListener('activate', function (ev) {
  ev.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('message', function (ev) { if (ev.data === 'use-new-version') self.skipWaiting(); });
self.addEventListener('fetch', function (ev) {
  var r = ev.request, at = new URL(r.url);
  if (r.method !== 'GET' || at.href.indexOf(self.registration.scope) !== 0) return;
  var path = at.origin + at.pathname;
  if (path === self.registration.scope) path = url('index.html');
  ev.respondWith(caches.open(CACHE).then(function (c) { return c.match(path); }).then(function (hit) { return hit || fetch(r); }));
});
