/* The register's storage (IndexedDB). Knows nothing about sales or parties:
   it keeps small text records and a log of every change.

   rec   { k: 'entries/<id>', n: order, v: JSON text }
   log   { at, who, dev, ch: [{ k, b: text before the change }] }, numbered 1, 2, 3…; act: 'back' = a deleted item brought back
         or { reset: true } when everything was replaced
   meta  'ready' is set once the register has been moved here completely

   Every write is one transaction: records and log are stored together or not at all. */
(function () {
  'use strict';
  var NAME = 'usc-register', idb = null;

  function open() {
    return new Promise(function (resolve, reject) {
      var rq = indexedDB.open(NAME, 1);
      rq.onupgradeneeded = function () {
        rq.result.createObjectStore('rec', { keyPath: 'k' });
        rq.result.createObjectStore('log', { autoIncrement: true });
        rq.result.createObjectStore('meta');
      };
      rq.onerror = function () { reject(rq.error); };
      rq.onsuccess = function () {
        idb = rq.result;
        idb.onversionchange = function () { idb.close(); };
        resolve();
      };
    });
  }
  // Runs work(tx) and resolves with what it put in `out` only after the data is really stored.
  function run(mode, work) {
    return new Promise(function (resolve, reject) {
      if (!idb) { reject(new Error('Storage is not open')); return; }
      var tx, out = {};
      try { tx = idb.transaction(['rec', 'log', 'meta'], mode, { durability: 'strict' }); } catch (e) { reject(e); return; }
      tx.oncomplete = function () { resolve(out); };
      tx.onabort = function () { reject(tx.error || out.error || new Error('Not stored')); };
      try { work(tx, out); } catch (e) { out.error = e; try { tx.abort(); } catch (x) { reject(e); } }
    });
  }
  function lastSeq(tx, out) {
    tx.objectStore('log').openKeyCursor(null, 'prev').onsuccess = function (ev) { out.seq = ev.target.result ? ev.target.result.key : 0; };
  }

  window.USCStore = {
    open: open,
    // Everything: { ready, seq, recs } with recs in their original order.
    loadAll: function () {
      return run('readonly', function (tx, out) {
        tx.objectStore('meta').get('ready').onsuccess = function (ev) { out.ready = ev.target.result || null; };
        tx.objectStore('rec').getAll().onsuccess = function (ev) { out.recs = ev.target.result.sort(function (a, b) { return a.n - b.n; }); };
        lastSeq(tx, out);
      });
    },
    // First move into this storage. Reads every record back before accepting; does nothing if another window was first.
    install: function (recs) {
      return run('readwrite', function (tx, out) {
        var rec = tx.objectStore('rec'), meta = tx.objectStore('meta');
        meta.get('ready').onsuccess = function (ev) {
          if (ev.target.result) return;
          rec.clear();
          recs.forEach(function (r) { rec.put(r); });
          rec.getAll().onsuccess = function (ev2) {
            var got = {}; ev2.target.result.forEach(function (r) { got[r.k] = r.v; });
            if (ev2.target.result.length !== recs.length || recs.some(function (r) { return got[r.k] !== r.v; })) { out.error = new Error('Copy does not match'); tx.abort(); return; }
            meta.put({ at: new Date().toISOString(), count: recs.length }, 'ready');
            out.installed = true;
          };
        };
      });
    },
    // changes: [{ k, n, v (null = delete), b (text before, undefined = new) }]
    write: function (changes, info) {
      return run('readwrite', function (tx, out) {
        var rec = tx.objectStore('rec');
        changes.forEach(function (c) { if (c.v === null) rec.delete(c.k); else rec.put({ k: c.k, n: c.n, v: c.v }); });
        var line = { at: new Date().toISOString(), who: info.who, dev: info.dev, ch: changes.map(function (c) { return c.b === undefined ? { k: c.k } : { k: c.k, b: c.b }; }) };
        if (info.act) line.act = info.act;
        tx.objectStore('log').add(line).onsuccess = function (ev) { out.seq = ev.target.result; };
      });
    },
    // Present state of every record changed after `seq`: { seq, reset, recs: [{ k, n, v or null }] }
    changesSince: function (seq) {
      return run('readonly', function (tx, out) {
        var keys = {}; out.seq = seq; out.reset = false; out.recs = [];
        tx.objectStore('log').openCursor(IDBKeyRange.lowerBound(seq, true)).onsuccess = function (ev) {
          var cur = ev.target.result;
          if (cur) { out.seq = cur.key; if (cur.value.reset) out.reset = true; else cur.value.ch.forEach(function (c) { keys[c.k] = 1; }); cur.continue(); return; }
          if (out.reset) return;
          Object.keys(keys).forEach(function (k) {
            tx.objectStore('rec').get(k).onsuccess = function (ev2) { out.recs.push(ev2.target.result || { k: k, v: null }); };
          });
        };
      });
    },
    // The log lines numbered to-count+1 … to, newest first.
    history: function (to, count) {
      return run('readonly', function (tx, out) {
        tx.objectStore('log').getAll(IDBKeyRange.bound(to - count + 1, to)).onsuccess = function (ev) { out.lines = ev.target.result.reverse(); };
      }).then(function (out) { return out.lines; });
    },
    // Throws away the register and its history and stores these records instead.
    replace: function (recs, info) {
      return run('readwrite', function (tx, out) {
        tx.objectStore('rec').clear(); tx.objectStore('log').clear();
        recs.forEach(function (r) { tx.objectStore('rec').put(r); });
        tx.objectStore('meta').put({ at: new Date().toISOString(), count: recs.length }, 'ready');
        tx.objectStore('log').add({ at: new Date().toISOString(), who: info.who, dev: info.dev, reset: true, ch: [] }).onsuccess = function (ev) { out.seq = ev.target.result; };
      });
    }
  };
})();
