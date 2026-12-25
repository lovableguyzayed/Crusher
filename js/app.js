/* Uttaranchal Stone Crusher — sale, stock & collection register.
   Plain JavaScript, no build step. All data lives in this browser (IndexedDB, see store.js);
   use Settings → Backup to move it between devices. */
(function () {
  'use strict';

  var STORE_KEY = 'usc-data-v1';    // where the register was kept before store.js; left in place as a safety copy
  var PING_KEY = 'usc-ping';        // tells other windows that something changed
  var DEVICE_KEY = 'usc-device';
  var THEME_KEY = 'usc-theme';
  var DRAFT_KEY = 'usc-draft-v1';   // the unfinished new entry, apart from the register itself
  var BACKUP_KEY = 'usc-backup-v1'; // when the last backup was taken
  var U = window.USC, S = window.USCStore, C = window.USCCloud, L = window.USCLang;

  // ---------- data ----------
  function defaults() {
    return {
      settings: {
        company: 'Uttaranchal Stone Crusher',
        tagline: 'Quality Aggregates for a Stronger Tomorrow',
        address: 'Uttarakhand',
        gstin: '',
        phone: '',
        user: 'Admin'
      },
      materials: U.MATERIALS.map(function (m) { return { name: m, rate: 0, opening: 0 }; }),
      parties: ['ASHU', 'GANESH', 'MAHAVEER', 'ANAS TRADERS', '3311 SARDAR JI', 'ANKURCHAUHAN', 'PARDEEP', 'RAJPAL GOSAIN', 'RK BANSAL', 'TAHIR', 'CASH SALE']
        .map(function (n) { return { id: uid(), name: n, phone: '', address: '', opening: 0 }; }),
      drivers: [],
      entries: [],
      production: [],
      payments: [],
      expenses: [],
      nextToken: 1
    };
  }

  var damaged = null;      // unreadable saved text; while set, nothing is written over it
  var damagedKept = false; // the unreadable text has been downloaded
  var saveFailed = false;
  var loaded = false;      // the register has been read; nothing can be saved before that
  var openError = '';      // why the register could not be opened
  var noStore = false;     // the person chose to look around without saving
  var db = defaults();

  // Turns saved text into data; throws if it is not a complete register.
  function parseData(raw) {
    var d = JSON.parse(raw), base = defaults();
    if (!d || typeof d !== 'object' || !Array.isArray(d.entries)) throw new Error('Not a register file');
    Object.keys(base).forEach(function (k) {
      if (d[k] === undefined) d[k] = base[k];
      if (Array.isArray(base[k]) && !Array.isArray(d[k])) throw new Error('Damaged list: ' + k);
    });
    d.settings = Object.assign(base.settings, d.settings);
    return d;
  }

  // ---------- records ----------
  // In memory db holds plain lists. In storage every item is its own record, so two windows (and later
  // two phones) can change different items without overwriting each other. Entries and payments are stored
  // with the party's permanent id; in memory they carry its name, so renaming a party is one small change.
  var LISTS = ['materials', 'parties', 'drivers', 'entries', 'production', 'payments', 'expenses'];
  var base = {};       // record key → text as stored
  var order = {};      // record key → position
  var nextOrder = 1;
  var pending = {};    // record key → writes not yet confirmed
  var lastSeq = 0;     // last change this window knows about
  var device = '';

  function keyOf(list, x) { return list + '/' + (list === 'materials' ? x.name : x.id); }
  function hasPartyName(list) { return list === 'entries' || list === 'payments'; }
  // Calls each(key, text) for everything in d.
  function eachRecord(d, each) {
    var ids = {}; d.parties.forEach(function (p) { if (!(p.name in ids)) ids[p.name] = p.id; });
    each('settings/main', JSON.stringify(d.settings));
    each('counter/nextToken', JSON.stringify(d.nextToken));
    LISTS.forEach(function (list) {
      d[list].forEach(function (x) {
        if (!hasPartyName(list) || ids[x.party] === undefined) { each(keyOf(list, x), JSON.stringify(x)); return; }
        // written with the id in place of the name; swapped on the item itself because copying every item is slow
        var name = x.party; x.party = undefined; x.partyId = ids[name];
        var text = JSON.stringify(x);
        x.party = name; x.partyId = undefined;
        each(keyOf(list, x), text);
      });
    });
  }
  function toRecords(d) { var out = []; eachRecord(d, function (k, v) { out.push({ k: k, n: out.length + 1, v: v }); }); return out; }
  // Old registers and backups: gives every item its own id and every party name a party.
  function normalise(d) {
    var names = {}, have = {};
    d.materials = d.materials.filter(function (m) { if (names[m.name]) return false; names[m.name] = 1; return true; });
    LISTS.forEach(function (list) {
      if (list === 'materials') return;
      var seen = {};
      d[list].forEach(function (x) { if (!x.id || seen[x.id]) x.id = uid(); seen[x.id] = 1; });
    });
    d.parties.forEach(function (p) { have[p.name] = 1; });
    d.entries.concat(d.payments).forEach(function (x) { if (x.party && !have[x.party]) { have[x.party] = 1; d.parties.push({ id: uid(), name: x.party, phone: '', address: '', opening: 0 }); } });
    return d;
  }
  // Puts records into db: [{ k, v }], v null = deleted. Used for loading, for other windows' changes and for undoing a failed save.
  function applyRecords(list) {
    var by = {}, renamed = {}, anyRename = false, names = null;
    list.forEach(function (r) { var i = r.k.indexOf('/'), c = r.k.slice(0, i); (by[c] = by[c] || []).push({ k: r.k, id: r.k.slice(i + 1), v: r.v, n: r.n }); });
    if (by.settings) { db.settings = Object.assign(defaults().settings, JSON.parse(by.settings[0].v)); base['settings/main'] = by.settings[0].v; }
    if (by.counter) { db.nextToken = JSON.parse(by.counter[0].v); base['counter/nextToken'] = by.counter[0].v; }
    LISTS.forEach(function (c) {
      if (!by[c]) return;
      if (hasPartyName(c) && !names) { names = {}; db.parties.forEach(function (p) { names[p.id] = p.name; }); }
      var at = {}, gone = {}, added = false;
      db[c].forEach(function (x, i) { at[keyOf(c, x)] = i; });
      by[c].forEach(function (r) {
        if (r.v === null) { gone[r.k] = 1; delete base[r.k]; return; }
        var x = JSON.parse(r.v);
        if (x.partyId !== undefined && names && names[x.partyId] !== undefined) { x.party = names[x.partyId]; x.partyId = undefined; }
        base[r.k] = r.v; if (r.n) order[r.k] = r.n; if (order[r.k] >= nextOrder) nextOrder = order[r.k] + 1;
        if (at[r.k] === undefined) { at[r.k] = db[c].length; db[c].push(x); added = true; return; }
        var old = db[c][at[r.k]];
        if (c === 'parties' && old.name !== x.name) { renamed[old.name] = x.name; anyRename = true; }
        db[c][at[r.k]] = x;
      });
      if (Object.keys(gone).length) db[c] = db[c].filter(function (x) { return !gone[keyOf(c, x)]; });
      if (added) db[c].sort(function (a, b) { return order[keyOf(c, a)] - order[keyOf(c, b)]; });
      if (c === 'parties' && anyRename) db.entries.concat(db.payments).forEach(function (x) { if (Object.prototype.hasOwnProperty.call(renamed, x.party)) x.party = renamed[x.party]; });
    });
  }
  function adopt(r) {
    var d = defaults(); LISTS.forEach(function (c) { d[c] = []; });
    db = d; base = {}; order = {}; nextOrder = 1; pending = {};
    applyRecords(r.recs); lastSeq = r.seq;
  }
  function totals(d) { return [LISTS.map(function (c) { return d[c].length; }).join('/'), round2(sum(d.entries, function (e) { return e.amount; })), round2(sum(d.entries, function (e) { return e.weight; })), round2(sum(d.payments, function (p) { return p.amount; })), d.nextToken].join(' '); }

  // Opens the register; the first time, copies it from the old place and checks the copy.
  function openRegister() {
    var old = null;
    return Promise.resolve().then(S.open).then(S.loadAll).then(function (r) {
      if (r.ready) return r;
      var raw = null;
      try { raw = localStorage.getItem(STORE_KEY); } catch (e) { /* blocked: start empty */ }
      if (raw === null) old = defaults();
      else { try { old = normalise(parseData(raw)); } catch (e) { damaged = raw; return null; } }
      return S.install(toRecords(old)).then(function (x) { if (!x.installed) old = null; return S.loadAll(); });
    }).then(function (r) {
      if (!r) return;
      try { adopt(r); } catch (e) { damaged = JSON.stringify(r.recs); return; }
      if (old && totals(old) !== totals(db)) throw new Error('The copied register does not match the old one');
      loaded = true;
    });
  }

  // Picks up changes made in another window. Always finish this before changing db. Resolves true if something changed.
  function sync() {
    if (!loaded || noStore) return Promise.resolve(false);
    return S.changesSince(lastSeq).then(function (r) {
      if (r.seq <= lastSeq) return false;
      if (r.reset) return S.loadAll().then(function (all) { adopt(all); return true; });
      lastSeq = r.seq;
      var news = r.recs.filter(function (x) { return !pending[x.k] && (x.v === null ? base[x.k] !== undefined : base[x.k] !== x.v); });
      applyRecords(news);
      return news.length > 0;
    }).catch(function () { return false; });
  }
  function tellOthers() { try { localStorage.setItem(PING_KEY, Date.now() + '-' + Math.random()); } catch (e) { /* they also look when they come to the front */ } }
  function info(act) { return { who: userName(), dev: device, act: act }; }

  // Stores what changed in db. Resolves true only when it is really stored; otherwise the change is undone.
  function save(act) {
    if (!loaded) return Promise.resolve(false);
    var changes = [], seen = {};
    eachRecord(db, function (k, v) { seen[k] = 1; if (base[k] !== v) changes.push({ k: k, v: v, b: base[k] }); });
    Object.keys(base).forEach(function (k) { if (!seen[k]) changes.push({ k: k, v: null, b: base[k] }); });
    if (!changes.length) return Promise.resolve(true);
    changes.forEach(function (c) {
      if (c.v === null) delete base[c.k]; else { base[c.k] = c.v; c.n = order[c.k] = order[c.k] || nextOrder++; }
      pending[c.k] = (pending[c.k] || 0) + 1;
    });
    var release = function () { changes.forEach(function (c) { if (!--pending[c.k]) delete pending[c.k]; }); };
    return (noStore ? Promise.reject() : S.write(changes, info(act))).then(function (r) {
      release(); saveFailed = false;
      if (r.seq === lastSeq + 1) lastSeq = r.seq; else sync();
      tellOthers(); measureStorage();
      return true;
    }, function () {
      release();
      applyRecords(changes.filter(function (c) { return (c.v === null ? undefined : c.v) === base[c.k]; }).map(function (c) { return { k: c.k, v: c.b === undefined ? null : c.b }; }));
      saveFailed = true;
      toast(NOT_SAVED, 6000); // also replaces an earlier "saved" message still on screen
      return false;
    });
  }
  // Replaces the whole register and its change history (delete all, or starting again after damage).
  function replaceAll(d) {
    var recs = toRecords(normalise(d));
    return S.replace(recs, info()).then(function (r) {
      adopt({ recs: recs, seq: r.seq }); damaged = null; loaded = true; saveFailed = false;
      tellOthers(); return true;
    }, function () { saveFailed = true; toast(NOT_SAVED, 6000); return false; });
  }
  var NOT_SAVED = 'NOT SAVED — storage on this device is full or blocked';
  function downloadText(text, name) {
    var url = URL.createObjectURL(new Blob([text], { type: 'application/json' })), link = document.createElement('a');
    link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/,/g, '')); return isFinite(n) ? n : 0; }
  // True for a plain positive number: 28.5, 11970, 1,00,000. "28,5", "abc" and "-5" are not.
  function isNumber(v) { return /^(\d+\.?\d*|\.\d+|\d{1,3}(,\d{2,3})*,\d{3}(\.\d*)?)$/.test(String(v).trim()); }
  function round2(n) { return Math.round(n * 100) / 100; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return isoDate(new Date()); }
  function nowTime() { var d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function parseDate(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = parseDate(s); d.setDate(d.getDate() + n); return isoDate(d); }
  function fmtDate(s) { if (!s) return ''; var p = s.split('-'); return p[2] + '-' + p[1] + '-' + p[0]; }
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function fmtLong(s) { var d = parseDate(s); return d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ', ' + DAYS[d.getDay()]; }
  function shortDay(s) { var d = parseDate(s); return d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function ton(n) { return round2(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function inr(n) { return U.formatINR(round2(n), Math.abs(n % 1) > 0.001 ? 2 : 0); }
  function shiftOf(time) { var h = parseInt((time || '12').split(':')[0], 10); return h >= 7 && h < 19 ? 'DAY' : 'NIGHT'; }
  // Register date: a Night-shift entry made between midnight and 7 AM belongs to the previous day's
  // register, as in the Excel sheets where the whole night shift sits on the day it started.
  function regDateOf(date, time, shift) {
    var h = parseInt((time || '12').split(':')[0], 10);
    return shift === 'NIGHT' && h < 7 && date ? addDays(date, -1) : date;
  }
  function regDate(e) { return regDateOf(e.date, e.time, e.shift); }
  function currentRegDate() { var t = nowTime(); return regDateOf(today(), t, shiftOf(t)); }
  function byDateTime(a, b) { return (a.date + a.time).localeCompare(b.date + b.time); }
  function isCredit(e) { return e.mode === 'Credit'; }
  function rateOf(material) { var m = db.materials.find(function (x) { return x.name === material; }); return m ? num(m.rate) : 0; }
  function inRange(d, from, to) { return d >= from && d <= to; }
  function sum(list, f) { return list.reduce(function (a, x) { return a + num(f(x)); }, 0); }
  function by(list, key, val) { var o = {}; list.forEach(function (x) { var k = key(x); o[k] = (o[k] || 0) + num(val(x)); }); return o; }

  // ---------- ledger maths ----------
  // ---------- party names ----------
  function cleanName(v) { return String(v == null ? '' : v).trim().replace(/\s+/g, ' ').toUpperCase(); }
  // The saved spelling when this party exists, otherwise the tidied new name.
  function resolveParty(v) {
    var n = cleanName(v), p = db.parties.find(function (x) { return cleanName(x.name) === n; });
    return p ? p.name : n;
  }
  function hasParty(name) { return db.parties.some(function (p) { return p.name === name; }); }
  function addParty(name) { if (!hasParty(name)) db.parties.push({ id: uid(), name: name, phone: '', address: '', opening: 0 }); }
  function editDistance(a, b) {
    var row = [], i, j;
    for (j = 0; j <= b.length; j++) row[j] = j;
    for (i = 1; i <= a.length; i++) {
      var diag = row[0]; row[0] = i;
      for (j = 1; j <= b.length; j++) { var up = row[j]; row[j] = Math.min(up + 1, row[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1)); diag = up; }
    }
    return row[b.length];
  }
  function closeWord(a, b, minPrefix) {
    if (a === b) return true;
    var len = Math.min(a.length, b.length);
    if (len >= minPrefix && (a.indexOf(b) === 0 || b.indexOf(a) === 0)) return true;
    return len >= 5 && a[0] === b[0] && editDistance(a, b) <= (len >= 8 ? 2 : 1);
  }
  // Probably one party spelled two ways: SHARMA CONST / SHARMA CONSTRUCTION / SHARMA CONSTRUCTON
  function similarName(a, b) {
    var words = function (n) { return cleanName(n).replace(/\bM\/S\b\.?/g, ' ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().split(' '); };
    var x = words(a), y = words(b), digits = function (w) { return w.join(' ').replace(/[^0-9]+/g, ' ').trim(); };
    if (!x[0] || !y[0] || digits(x) !== digits(y)) return false; // SITE 1 and SITE 2 are different
    var jx = x.join(''), jy = y.join('');
    if (jx === jy || (Math.min(jx.length, jy.length) >= 6 && editDistance(jx, jy) <= 1)) return true;
    var s = x.length <= y.length ? x : y, l = s === x ? y : x;
    return closeWord(s[0], l[0], 4) && s.slice(1).every(function (w) { return l.slice(1).some(function (v) { return closeWord(w, v, 3); }); });
  }
  function similarParties(name) {
    return db.parties.map(function (p) { return p.name; }).filter(function (n) { return n !== name && n !== 'CASH SALE' && similarName(n, name); }).slice(0, 3);
  }
  function usePartyButtons(names) {
    return '<div class="form-actions" style="margin-top:8px">' + names.map(function (n) { return '<button class="usc-btn" type="button" data-action="use-party" data-name="' + esc(n) + '">Use ' + esc(n) + '</button>'; }).join('') + '</div>';
  }

  function partyLedger(name) {
    var p = db.parties.find(function (x) { return x.name === name; }) || { opening: 0 };
    var sales = db.entries.filter(function (e) { return e.party === name; });
    var credit = sales.filter(isCredit);
    var billed = sum(credit, function (e) { return e.amount; }) + num(p.opening);
    var paid = sum(db.payments.filter(function (x) { return x.party === name; }), function (x) { return x.amount; });
    return { billed: billed, paid: paid, balance: billed - paid, cashSales: sum(sales.filter(function (e) { return !isCredit(e); }), function (e) { return e.amount; }), trips: sales.length, qty: sum(sales, function (e) { return e.weight; }) };
  }
  // What customers owe us, and what they have paid ahead. Kept apart: one party's advance does not reduce another's debt.
  function dues() {
    var bal = {}, out = { due: 0, advance: 0 };
    db.parties.forEach(function (p) { bal[p.name] = num(p.opening); });
    db.entries.forEach(function (e) { if (isCredit(e) && e.party in bal) bal[e.party] += num(e.amount); });
    db.payments.forEach(function (x) { if (x.party in bal) bal[x.party] -= num(x.amount); });
    Object.keys(bal).forEach(function (k) { var b = round2(bal[k]); if (b > 0) out.due += b; else out.advance -= b; });
    return out;
  }
  function dueStat(caption) { var d = dues(); return stat('doc', 'Outstanding', money(d.due), d.advance ? 'Advance with us ' + U.formatINRShort(d.advance) : caption, true); }
  function balanceText(b) { return b < -0.005 ? inr(-b) + ' advance' : inr(b); }
  // Notes in the drawer; everything else (GPay, UPI, bank, cheque) is in an account.
  function isCash(x) { return x.mode === 'Cash'; }
  function stockOf(material) {
    var m = db.materials.find(function (x) { return x.name === material; }) || { opening: 0 };
    var inward = sum(db.production.filter(function (x) { return x.material === material; }), function (x) { return x.qty; });
    var outward = sum(db.entries.filter(function (x) { return x.material === material; }), function (x) { return x.weight; });
    return { opening: num(m.opening), inward: inward, outward: outward, stock: num(m.opening) + inward - outward };
  }

  // ---------- icons ----------
  function icon(name, size) {
    var s = size || 20;
    var p = {
      dashboard: '<rect x="3" y="3" width="7" height="9"/><rect x="14" y="3" width="7" height="5"/><rect x="14" y="12" width="7" height="9"/><rect x="3" y="16" width="7" height="5"/>',
      truck: '<path d="M1 6h13v10H1zM14 10h4l3 3v3h-7"/><circle cx="5.5" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>',
      stack: '<path d="M2 20l6-9 4 5 3-4 7 8z"/>',
      users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c3 0 5 2 5 5"/>',
      driver: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M12 14v7M10 12H3M14 12h7"/>',
      wallet: '<rect x="2" y="5" width="20" height="15" rx="2"/><path d="M16 12h3M2 9h20"/>',
      receipt: '<path d="M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
      report: '<path d="M6 2h9l5 5v15H6z"/><path d="M9 17v-4M12 17v-7M15 17v-2"/>',
      price: '<path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
      settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
      rupee: '<path d="M6 4h12M6 9h12M6 4h3a5 5 0 0 1 0 10H6l8 7"/>',
      doc: '<path d="M6 2h9l5 5v15H6z"/><path d="M9 12h8M9 16h8"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
      moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
      calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
      home: '<path d="M3 11l9-8 9 8v10h-6v-6H9v6H3z"/>',
      more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
      excel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 8l8 8M16 8l-8 8"/>',
      download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
      upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
      history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
      chat: '<path d="M21 11.5a8.5 8.5 0 0 1-12.6 7.4L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5z"/>',
      print: '<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-7 8-7s8 3 8 7"/>'
    }[name] || '';
    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
  }
  function logo(size) {
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 40 40" aria-hidden="true"><path d="M2 34 15 10l7 12 5-8 11 20z" fill="#f7931e"/><path d="M15 10l4 7-3 2-1-3-2 3-2-1z" fill="#f2f5f9"/><path d="M27 14l3 5-2 1-1-2-1 1z" fill="#f2f5f9"/></svg>';
  }

  // ---------- routing ----------
  var NAV = [
    ['dashboard', 'Dashboard', 'dashboard'],
    ['entry', 'Vehicle Entry', 'truck'],
    ['sales', 'Dispatch / Sales', 'doc'],
    ['stock', 'Stock Management', 'stack'],
    ['parties', 'Customers / Parties', 'users'],
    ['drivers', 'Drivers / Transporters', 'driver'],
    ['payments', 'Payments', 'wallet'],
    ['expenses', 'Expenses', 'receipt'],
    ['reports', 'Reports', 'report'],
    ['prices', 'Price List (Material)', 'price'],
    ['history', 'Change Record', 'history'],
    ['settings', 'Settings', 'settings']
  ];
  var TITLES = {}; NAV.forEach(function (n) { TITLES[n[0]] = n[1]; });
  TITLES.party = 'Customer Ledger'; TITLES.challan = 'Challan';

  var state = { salesDate: currentRegDate(), salesShift: 'ALL', reportRange: 'today', reportFrom: '', reportTo: '', editId: null, draft: null, warned: '' };

  function route() {
    var h = (location.hash || '#dashboard').slice(1).split('/');
    return { page: TITLES[h[0]] ? h[0] : 'dashboard', arg: h[1] ? decodeURIComponent(h.slice(1).join('/')) : '' };
  }

  function viewDamaged() {
    return '<main class="recovery usc-card"><div class="usc-band">Saved data could not be read</div><div class="usc-card-body">' +
      '<p><b>Nothing has been deleted.</b> The app has stopped so that it does not write over your old data.</p>' +
      '<p>1. Download the damaged file and keep it safe.<br>2. Restore your last backup.</p>' +
      '<div class="form-actions"><button class="usc-btn usc-btn-primary" data-action="save-damaged">' + icon('download') + 'Download damaged file</button>' +
      '<button class="usc-btn" data-action="restore">' + icon('upload') + 'Restore Backup</button></div>' +
      (damagedKept ? '<p class="small muted">No backup? You can start with an empty register. The damaged data will be removed from this device.</p><button class="usc-btn" data-action="start-empty" style="color:var(--danger)">Start with an empty register</button>' : '') +
      '</div></main>';
  }
  function viewOpenError() {
    return '<main class="recovery usc-card"><div class="usc-band">The register could not be opened</div><div class="usc-card-body">' +
      '<p><b>Nothing has been deleted.</b> This browser did not let the app read its saved data.</p>' +
      '<p>1. Close other tabs of this app and press Try again.<br>2. If it still fails, free some space on the phone and restart it.<br>3. Do not use a private / incognito window.</p>' +
      '<p class="small muted">' + esc(openError) + '</p>' +
      '<div class="form-actions"><button class="usc-btn usc-btn-primary" data-action="retry-open">Try again</button><button class="usc-btn" data-action="no-store">Look around without saving</button></div></div></main>';
  }
  function readSmall(key) { try { return JSON.parse(localStorage.getItem(key)) || null; } catch (e) { return null; } }
  function writeSmall(key, v) { try { if (v === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* only a convenience copy */ } }

  // ---------- opening without internet ----------
  var app = { possible: false, reg: null, ready: false, fresh: false, installer: null, checked: 0 };
  function appChanged() { var el = document.getElementById('offline-card'); if (el) el.innerHTML = offlineText(); if (app.fresh && route().page === 'dashboard' && loaded && !dlg.open) render(); }
  function startOffline() {
    if (!navigator.serviceWorker || !document.querySelector('link[rel="manifest"]') || location.protocol === 'file:') return;
    app.possible = true;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
      app.reg = reg; app.checked = Date.now();
      var look = function () { app.fresh = !!(reg.waiting && reg.active); appChanged(); };
      reg.addEventListener('updatefound', function () { var w = reg.installing; if (w) w.addEventListener('statechange', look); });
      navigator.serviceWorker.ready.then(function () { app.ready = true; look(); });
    }).catch(function () { app.possible = false; appChanged(); }); // the app still works, only not without internet
  }
  // An installed app can stay open for days, so it also looks for a new version when it is brought back.
  function lookForUpdate() { if (app.reg && Date.now() - app.checked > 36e5) { app.checked = Date.now(); app.reg.update().catch(function () { /* no internet */ }); } }
  function useNewVersion() {
    if (!app.reg || !app.reg.waiting) return location.reload();
    navigator.serviceWorker.addEventListener('controllerchange', function () { location.reload(); }, { once: true });
    app.reg.waiting.postMessage('use-new-version');
  }
  window.addEventListener('beforeinstallprompt', function (ev) { ev.preventDefault(); app.installer = ev; appChanged(); });
  window.addEventListener('appinstalled', function () { app.installer = null; appChanged(); });
  function offlineText() {
    if (!app.possible) return '<p style="margin:0">Not available here. It works when the app is opened from its own https link.</p>';
    var installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    return '<p style="margin-top:0"><b>' + (app.ready ? 'Ready: this app opens without internet' : 'Not ready yet: open the app once with internet') + '</b></p>' +
      (app.fresh ? '<p><button class="usc-btn usc-btn-primary" data-action="new-version">Use new version</button></p>' : '') +
      (installed ? '' : app.installer ? '<button class="usc-btn" data-action="install">' + icon('plus') + 'Add to Home screen</button>' : '<p class="small muted" style="margin-bottom:0">To get an icon on the phone: open the browser menu and choose “Add to Home screen”.</p>');
  }

  // ---------- language ----------
  function ask(question) { return window.confirm(L.text(question)); }
  function langButtons() {
    return '<div class="toolbar" role="group" aria-label="Language" data-keep>' + [['hi', 'हिन्दी'], ['en', 'English']].map(function (x) {
      return '<button type="button" class="usc-btn' + (L.get() === x[0] ? ' usc-btn-primary' : '') + '" aria-pressed="' + (L.get() === x[0]) + '" data-action="lang" data-lang="' + x[0] + '" lang="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div>';
  }

  // ---------- login and rights ----------
  function userName() { return C.enabled && C.session() ? C.session().name : db.settings.user; }
  // Without a Firebase project there is no login and everyone may do everything, as before.
  function isMalik() { return !C.enabled || !!(C.session() && C.session().role === 'malik'); }
  function mayEdit(e) { return isMalik() || regDate(e) === currentRegDate(); }
  var MALIK_ONLY = ['del-entry', 'del-production', 'del-payment', 'del-expense', 'del-driver', 'del-material', 'add-material', 'merge-party', 'restore', 'import', 'demo', 'undemo', 'wipe', 'add-login', 'login-active', 'bring-back'];
  function mayDo(action, id) { return isMalik() || (MALIK_ONLY.indexOf(action) < 0 && !(action === 'edit-party' && id)); }
  var loginNote = '';
  function viewLogin() {
    return '<main class="recovery usc-card"><div class="usc-band">' + esc(db.settings.company) + '</div><form id="login-form" class="usc-card-body" novalidate>' +
      langButtons() + (loginNote ? '<p class="danger-text">' + esc(loginNote) + '</p>' : '') +
      '<div class="usc-stack" style="padding:0">' + field('Email or ID', input('login', '', 'autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"')) +
      field('Password', input('password', '', 'type="password" autocomplete="current-password"')) +
      '<label class="small"><input type="checkbox" data-show-password> Show password</label></div>' +
      '<div class="usc-hint danger-text" data-err role="alert" style="margin-top:8px"></div>' +
      '<div class="form-actions"><button class="usc-btn usc-btn-primary" type="submit">Log in</button></div>' +
      '<p class="small muted">Internet is needed only for the first login on this phone. Forgot the password? A munshi should ask the Malik. The Malik can write their email above and <button type="button" class="link-btn" data-action="forgot">get a reset email</button>.</p></form></main>';
  }
  // The reason a person was sent back to the login screen is shown there.
  function checkRights() {
    if (!C.enabled || !C.session()) return;
    var before = C.session().role + C.session().name;
    C.recheck().then(function (why) {
      if (why) { loginNote = why; if (dlg.open) dlg.close(); render(); return; }
      var now = C.session(); if (now && now.role + now.name !== before && !dlg.open) render();
    });
  }
  function accountCard() {
    if (!C.enabled) return '';
    var me = C.session();
    if (isMalik()) setTimeout(loadMembers, 0);
    return card('Login', '<div class="usc-card-body"><p style="margin-top:0"><b>' + esc(me.name) + '</b> · ' + (me.role === 'malik' ? 'Malik' : 'Munshi') + ' <span class="muted">(' + esc(me.login) + ')</span></p><button class="usc-btn" data-action="sign-out">Log out</button></div>' +
      (isMalik() ? '<div id="members"><div class="empty">Loading the people list…</div></div>' : ''), isMalik() ? '<button class="usc-btn usc-btn-sm usc-btn-primary" data-action="add-login">' + icon('plus', 16) + 'Add Person</button>' : '');
  }
  function loadMembers() {
    C.members().then(function (list) {
      var box = document.getElementById('members'), me = C.session(); if (!box || !me) return;
      box.innerHTML = table(['Person', ''], list.map(function (m) {
        return '<tr><td><b>' + esc(m.name) + '</b> · ' + (m.role === 'malik' ? 'Malik' : 'Munshi') + (m.active ? '' : ' · <span class="danger-text">Stopped</span>') + '<br><span class="muted small" style="overflow-wrap:anywhere;white-space:normal">' + esc(m.login) + '</span></td><td><div class="row-actions">' +
          (m.uid === me.uid ? '' : '<button class="usc-btn" data-action="login-active" data-id="' + esc(m.uid) + '" data-on="' + (m.active ? '' : '1') + '" data-name="' + esc(m.name) + '">' + (m.active ? 'Stop login' : 'Allow again') + '</button>') + '</div></td></tr>';
      }));
    }, function (e) { var box = document.getElementById('members'); if (box) box.innerHTML = '<div class="empty">' + esc(e.message) + '</div>'; });
  }
  function loginDialog() {
    openDialog('Add Person', field('Name', input('name', ''), 'full') + field('ID for login (e.g. ramesh)', input('login', '', 'autocapitalize="none" autocomplete="off" spellcheck="false"')) + field('Password (6 or more)', input('password', '', 'autocomplete="off" autocapitalize="none"')) +
      field('Work', select('role', [['munshi', 'Munshi — enters, cannot delete'], ['malik', 'Malik — can do everything']], 'munshi'), 'full'),
      function (d) {
        d.login = d.login.toLowerCase();
        if (!d.name) return 'MISSING: Name';
        if (!/^[a-z0-9._-]{3,30}$/.test(d.login) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.login)) return 'ID must be 3 or more English letters or numbers, without spaces';
        if (d.password.length < 6) return 'Password must have at least 6 letters or numbers';
        return C.addMember(d, d.password);
      }, function (d) { return d.name + ' can now log in with ID ' + d.login; });
  }

  // ---------- backup reminder and storage ----------
  function recordCount(d) { return [d.entries, d.payments, d.expenses, d.production, d.parties].map(function (x) { return x.length; }).join('/'); }
  function markBackup() { writeSmall(BACKUP_KEY, { at: new Date().toISOString(), count: recordCount(db) }); }
  function backupState() {
    var b = readSmall(BACKUP_KEY), at = b && b.at ? new Date(b.at) : null;
    var fresh = at ? db.entries.filter(function (e) { return (e.createdAt || '') > b.at; }).length : db.entries.length;
    return { at: at, fresh: fresh, changed: at ? fresh > 0 || b.count !== recordCount(db) : fresh > 0, days: at ? Math.round((parseDate(today()) - parseDate(isoDate(at))) / 864e5) : null, later: b && b.later === today() };
  }
  function backupLine() {
    var b = backupState();
    if (!b.at) return 'No backup taken on this device yet.';
    return 'Last backup: ' + fmtDate(isoDate(b.at)) + ', ' + pad(b.at.getHours()) + ':' + pad(b.at.getMinutes()) + (b.fresh ? ' · ' + b.fresh + (b.fresh === 1 ? ' new entry' : ' new entries') + ' since then' : b.changed ? ' · changes since then' : ' · nothing new since then');
  }
  var room = null; // { used, limit } in bytes, as the browser reports it
  function measureStorage() {
    if (!navigator.storage || !navigator.storage.estimate) return Promise.resolve();
    return navigator.storage.estimate().then(function (e) {
      room = e.quota ? { used: e.usage || 0, limit: e.quota } : null;
      var el = document.getElementById('storage-line'); if (el) el.textContent = storageLine();
    }).catch(function () { /* only information */ });
  }
  function dropOldCopy() { try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ } }
  function hasOldCopy() { try { return localStorage.getItem(STORE_KEY) !== null; } catch (e) { return false; } }
  function storageLine() {
    if (!room) return '';
    var mb = function (n) { return n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : (n / 1e6).toFixed(1) + ' MB'; };
    return 'Storage used: ' + mb(room.used) + ' of ' + mb(room.limit);
  }
  function reminders() {
    var out = app.fresh ? '<div class="save-banner is-note no-print"><div><b>A new version of the app is ready.</b> Your data stays as it is.</div><button class="usc-btn usc-btn-primary" data-action="new-version">Use new version</button></div>' : '', b = backupState(), used = room ? room.used / room.limit : 0, btn = '<button class="usc-btn" data-action="backup">' + icon('download') + 'Download Backup</button>';
    if (used >= 0.8) out += '<div class="save-banner no-print" role="alert"><div><b>Storage is ' + Math.min(100, Math.floor(used * 100)) + '% full.</b> Take a backup now and free some space on this device.</div>' + btn + '</div>';
    else if (b.changed && !b.later && (b.at ? b.days >= 1 : b.fresh >= 10)) {
      out += '<div class="save-banner ' + (b.at && b.days < 3 ? 'is-note ' : '') + 'no-print"><div><b>' + (b.at ? 'Last backup was ' + b.days + (b.days === 1 ? ' day' : ' days') + ' ago.' : 'No backup yet.') + '</b> ' + (b.fresh ? b.fresh + (b.fresh === 1 ? ' entry is' : ' entries are') + ' only on this device.' : 'Newer changes are only on this device.') + '</div>' + btn + '<button class="usc-btn" data-action="backup-later">Later</button></div>';
    }
    if (hasDemo()) out += '<div class="save-banner is-note no-print"><div><b>Demo data is in this register.</b> ' + (hasReal() ? 'Totals are mixed with your own entries.' : 'Remove it before real work.') + '</div>' + (isMalik() ? '<button class="usc-btn" data-action="undemo">Remove Demo Data</button>' : '') + '</div>';
    return out;
  }

  // ---------- unfinished entry ----------
  function hasTyping(d) { return ['vehicle', 'party', 'weight', 'amount', 'royalty', 'dala', 'driver', 'remarks'].some(function (k) { return d[k]; }); }
  function keepDraft() {
    if (state.editId || !state.draft) return;
    state.restoredAsIs = false;
    if (hasTyping(state.draft)) writeSmall(DRAFT_KEY, { at: new Date().toISOString(), draft: state.draft }); else dropDraft(state.draft);
  }
  // Another window may hold its own unfinished entry; only this one is removed.
  function dropDraft(d) { var k = readSmall(DRAFT_KEY); if (d && k && k.draft && k.draft.did === d.did) writeSmall(DRAFT_KEY, null); }
  function restoreDraft() {
    var k = readSmall(DRAFT_KEY);
    if (!k || !k.draft || typeof k.draft !== 'object') return;
    state.draft = Object.assign(blankEntry(), k.draft); state.restored = k.at; state.restoredAsIs = true;
  }

  function saveBanner() {
    if (noStore) return '<div class="save-banner no-print" role="alert"><div><b>Nothing is being saved.</b> This browser is not letting the app store data. Do not enter real work here.</div></div>';
    return saveFailed ? '<div class="save-banner no-print" role="alert"><div><b>' + NOT_SAVED + '.</b> Your last change was not kept. Download a backup now.</div><button class="usc-btn" data-action="backup">' + icon('download') + 'Download Backup</button></div>' : '';
  }

  function render() {
    if (damaged !== null) { document.getElementById('app').innerHTML = viewDamaged(); return; }
    if (openError) { document.getElementById('app').innerHTML = viewOpenError(); return; }
    if (!loaded) { document.getElementById('app').innerHTML = '<main class="recovery empty">Opening the register…</main>'; return; }
    if (C.enabled && !C.session()) { document.getElementById('app').innerHTML = viewLogin(); return; }
    document.documentElement.setAttribute('data-role', isMalik() ? 'malik' : 'munshi');
    var r = route();
    var views = { dashboard: viewDashboard, entry: viewEntry, sales: viewSales, stock: viewStock, parties: viewParties, party: viewParty, drivers: viewDrivers, payments: viewPayments, expenses: viewExpenses, reports: viewReports, prices: viewPrices, history: viewHistory, settings: viewSettings, challan: viewChallan };
    var active = r.page === 'party' ? 'parties' : r.page === 'challan' ? 'sales' : r.page;
    var shift = shiftOf(nowTime());
    var theme = document.documentElement.getAttribute('data-theme');
    var html =
      '<aside class="sidebar" aria-label="Main">' +
        '<div class="brand">' + logo(40) + '<div class="usc-wordmark" style="font-size:22px"><b>Uttaranchal</b><span>Stone Crusher</span></div></div>' +
        '<nav class="usc-nav">' + NAV.map(function (n) {
          return '<a class="usc-nav-item" href="#' + n[0] + '"' + (active === n[0] ? ' aria-current="page"' : '') + '>' + icon(n[2]) + n[1] + '</a>';
        }).join('') + '</nav>' +
        '<div class="sidebar-foot">' + icon('user', 28) + '<div><b>' + esc(userName()) + '</b><span class="muted small">' + esc(C.enabled ? (isMalik() ? 'Malik' : 'Munshi') : db.settings.company) + '</span></div></div>' +
      '</aside>' +
      '<div class="scrim" data-action="close-nav"></div>' +
      '<div class="main">' +
        '<header class="topbar">' +
          '<button class="icon-btn menu-btn" data-action="open-nav" aria-label="Open menu">' + icon('menu') + '</button>' +
          '<div><h1>' + esc(TITLES[r.page]) + '</h1>' + (r.page === 'dashboard' ? '<div class="sub hide-sm">Welcome back. Here is today’s overview.</div>' : '') + '</div>' +
          '<div class="spacer"></div>' +
          '<span class="chip hide-sm">' + icon('calendar', 16) + fmtLong(today()) + '</span>' +
          '<span class="usc-badge usc-badge-' + (shift === 'DAY' ? 'day' : 'night') + '" style="height:32px;padding:0 12px">' + icon(shift === 'DAY' ? 'sun' : 'moon', 16) + (shift === 'DAY' ? 'Day Shift' : 'Night Shift') + '</span>' +
          '<button class="icon-btn" data-action="theme" aria-label="Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' theme">' + icon(theme === 'dark' ? 'sun' : 'moon') + '</button>' +
        '</header>' +
        '<main class="content" id="content">' + saveBanner() + (r.page === 'dashboard' && !saveFailed ? reminders() : '') + views[r.page](r.arg) + '</main>' +
      '</div>' +
      '<nav class="tabbar" aria-label="Quick">' +
        '<a href="#dashboard"' + (active === 'dashboard' ? ' aria-current="page"' : '') + '>' + icon('home') + 'Home</a>' +
        '<a href="#entry"' + (active === 'entry' ? ' aria-current="page"' : '') + '>' + icon('plus') + 'Entry</a>' +
        '<a href="#reports"' + (active === 'reports' ? ' aria-current="page"' : '') + '>' + icon('report') + 'Reports</a>' +
        '<button data-action="open-nav">' + icon('more') + 'More</button>' +
      '</nav>';
    document.getElementById('app').innerHTML = html;
    document.getElementById('app').classList.remove('nav-open');
    afterRender(r);
  }

  // ---------- shared bits ----------
  function money(n) { return '<span class="v-full">' + inr(n) + '</span><span class="v-short">' + U.formatINRShort(n) + '</span>'; }
  function stat(ic, label, value, caption, danger) {
    return '<div class="usc-stat"><div class="usc-stat-icon">' + icon(ic, 22) + '</div><div style="min-width:0"><div class="usc-stat-label">' + label + '</div><div class="usc-stat-value">' + value + '</div><div class="usc-stat-caption' + (danger ? ' is-danger' : '') + '">' + caption + '</div></div></div>';
  }
  function card(title, body, tools) {
    return '<section class="usc-card"><div class="usc-card-head"><h2 class="usc-card-title">' + title + '</h2>' + (tools ? '<div class="toolbar">' + tools + '</div>' : '') + '</div>' + body + '</section>';
  }
  function field(label, inner, cls) { return '<label class="usc-field ' + (cls || '') + '"><span class="usc-label">' + label + '</span>' + inner + '</label>'; }
  function input(name, value, attrs) { return '<input ' + (/class=/.test(attrs) ? '' : 'class="usc-input" ') + 'name="' + name + '" value="' + esc(value) + '" ' + (attrs || '') + '>'; }
  function select(name, options, value, attrs) {
    return '<select class="usc-input" name="' + name + '" ' + (attrs || '') + '>' + options.map(function (o) {
      var v = typeof o === 'string' ? o : o[0], l = typeof o === 'string' ? o : o[1];
      return '<option value="' + esc(v) + '"' + (String(v) === String(value) ? ' selected' : '') + '>' + esc(l) + '</option>';
    }).join('') + '</select>';
  }
  // On a phone a wide table is shown as cards. `cols` says where each column goes on the card (see "Cards" in app.css):
  // title/amount = first line, sub/side = second line, info = the rest, acts = buttons, hide = not shown.
  // A "+" after the place also shows the column's name.
  function table(head, rows, foot, emptyText, cols) {
    if (!rows.length) return '<div class="empty">' + (emptyText || 'Nothing here yet.') + '</div>';
    if (cols) {
      cols = cols.split(' ');
      var place = function (row, isFoot) {
        var i = 0;
        return row.replace(/<td( colspan="(\d+)")?/g, function (tag, x, span) {
          var c = cols[i].replace('+', ''), label = cols[i] !== c, name = head[i].replace(/^#/, '').replace(/ \(.*\)$/, '');
          if (isFoot) { if (!i) { c = 'title'; label = false; } else if (c === 'amount' && label) c = 'info'; }
          i += +span || 1;
          return tag + ' data-place="' + c + '"' + (label ? ' data-label="' + name + '"' : '');
        });
      };
      rows = rows.map(function (r) { return place(r); }); foot = foot && place(foot, true);
    }
    return '<div class="usc-table-wrap"><table class="usc-table' + (cols ? ' as-cards' : '') + '"><thead><tr>' + head.map(function (h) {
      return '<th' + (h.charAt(0) === '#' ? ' class="num"' : '') + '>' + h.replace(/^#/, '') + '</th>';
    }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody>' + (foot ? '<tfoot>' + foot + '</tfoot>' : '') + '</table></div>';
  }
  function shiftBadge(s) { return '<span class="usc-badge usc-badge-' + (s === 'DAY' ? 'day' : 'night') + '">' + (s === 'DAY' ? 'Day' : 'Night') + '</span>'; }
  function modeBadge(m) { return '<span class="usc-badge' + (m === 'Credit' ? ' usc-badge-danger' : '') + '">' + esc(m === 'Credit' ? 'Credit (Bill)' : m) + '</span>'; }
  function partyNames() { return db.parties.map(function (p) { return p.name; }).sort(); }
  function materialNames() { return db.materials.map(function (m) { return m.name; }); }
  function datalist(id, list) { return '<datalist id="' + id + '">' + list.map(function (v) { return '<option value="' + esc(v) + '">'; }).join('') + '</datalist>'; }

  // ---------- charts ----------
  function isEmpty(vals) { return !vals.some(function (v) { return v; }); }
  function barChart(labels, a, b, opts) {
    if (isEmpty(a) && isEmpty(b)) return '<div class="empty">Nothing to show for these days yet.</div>';
    var W = 560, H = 230, L = 44, B = 24, T = 10, max = Math.max.apply(null, a.concat(b).concat([1]));
    var step = niceStep(max), top = Math.ceil(max / step) * step, n = labels.length, gw = (W - L - 8) / n, bw = Math.min(18, gw / 3);
    var y = function (v) { return T + (H - T - B) * (1 - v / top); };
    var g = '';
    for (var v = 0; v <= top + 1e-9; v += step) g += '<line class="grid-line" x1="' + L + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + shortNum(v) + '</text>';
    labels.forEach(function (lab, i) {
      var cx = L + gw * i + gw / 2;
      g += '<rect class="bar-a" x="' + (cx - bw - 1) + '" y="' + y(a[i]) + '" width="' + bw + '" height="' + (H - B - y(a[i])) + '" rx="2"><title>' + opts.a + ' ' + lab + ': ' + ton(a[i]) + '</title></rect>';
      g += '<rect class="bar-b" x="' + (cx + 1) + '" y="' + y(b[i]) + '" width="' + bw + '" height="' + (H - B - y(b[i])) + '" rx="2"><title>' + opts.b + ' ' + lab + ': ' + ton(b[i]) + '</title></rect>';
      g += '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + lab + '</text>';
    });
    return '<div class="legend" style="padding:12px 16px 0">' + (isEmpty(a) ? '' : '<span><i style="background:var(--blue)"></i>' + opts.a + '</span>') + '<span><i style="background:var(--orange)"></i>' + opts.b + '</span></div><svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + opts.a + ' vs ' + opts.b + '">' + g + '</svg>';
  }
  function lineChart(labels, vals, label) {
    if (isEmpty(vals)) return '<div class="empty">Nothing to show for these days yet.</div>';
    var W = 560, H = 200, L = 52, B = 24, T = 10, max = Math.max.apply(null, vals.concat([1]));
    var step = niceStep(max), top = Math.ceil(max / step) * step, n = labels.length;
    var x = function (i) { return L + (n === 1 ? (W - L) / 2 : (W - L - 12) * i / (n - 1)); };
    var y = function (v) { return T + (H - T - B) * (1 - v / top); };
    var g = '';
    for (var v = 0; v <= top + 1e-9; v += step) g += '<line class="grid-line" x1="' + L + '" x2="' + W + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + shortNum(v) + '</text>';
    g += '<polyline class="line-b" points="' + vals.map(function (v, i) { return x(i) + ',' + y(v); }).join(' ') + '"/>';
    var every = Math.ceil(n / 8);
    vals.forEach(function (v, i) {
      g += '<circle class="dot-b" cx="' + x(i) + '" cy="' + y(v) + '" r="3"><title>' + labels[i] + ': ' + inr(v) + '</title></circle>';
      if (i % every === 0) g += '<text x="' + x(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + labels[i] + '</text>';
    });
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + label + '">' + g + '</svg>';
  }
  function niceStep(max) { var raw = max / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
  function shortNum(v) { return v >= 1e7 ? (v / 1e7) + 'Cr' : v >= 1e5 ? (v / 1e5) + 'L' : v >= 1e3 ? (v / 1e3) + 'K' : String(Math.round(v * 100) / 100); }
  function meters(obj, unit) {
    var keys = Object.keys(obj).sort(function (a, b) { return obj[b] - obj[a]; }), max = Math.max.apply(null, keys.map(function (k) { return obj[k]; }).concat([1]));
    if (!keys.length) return '<div class="empty">No sales yet today.</div>';
    return '<div class="usc-stack">' + keys.map(function (k) {
      return '<div class="usc-meter"><span>' + esc(k) + '</span><div class="usc-meter-track"><div class="usc-meter-fill" style="width:' + Math.max(2, obj[k] / max * 100) + '%"></div></div><span class="usc-meter-value">' + ton(obj[k]) + ' ' + unit + '</span></div>';
    }).join('') + '</div>';
  }
  function hero() {
    return '<div class="hero"><svg viewBox="0 0 600 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<rect width="600" height="220" fill="#13263d"/><path d="M0 150 90 70l70 50 90-90 110 100 80-60 160 110v40H0z" fill="#1d3554"/>' +
      '<path d="M0 190 120 120l80 40 110-70 120 90 70-30 100 60v10H0z" fill="#26405f"/>' +
      '<path d="M360 220 450 120l100 100z" fill="#3d5a7d"/><path d="M450 120l22 24-12 6-10-11-9 11-12-6z" fill="#9fb0c4"/>' +
      '<g fill="#f7931e"><rect x="470" y="70" width="120" height="10" rx="3" transform="rotate(28 470 70)"/><rect x="440" y="52" width="44" height="36" rx="3"/><rect x="452" y="88" width="6" height="50"/><rect x="468" y="88" width="6" height="50"/></g>' +
      '<path d="M520 220 560 160l40 60z" fill="#4d5f75"/>' +
      '<rect width="600" height="220" fill="url(#hg)"/><defs><linearGradient id="hg" x1="0" x2="0" y1="0" y2="1"><stop offset=".3" stop-color="#0a1522" stop-opacity="0"/><stop offset="1" stop-color="#0a1522" stop-opacity=".85"/></linearGradient></defs></svg>' +
      '<div class="hero-text"><b>' + esc(companyLine(0)) + '</b><span>' + esc(companyLine(1)) + '</span><em>' + esc(db.settings.tagline) + '</em></div></div>';
  }
  function companyLine(i) {
    var words = db.settings.company.toUpperCase().split(' ');
    return i === 0 ? words[0] : words.slice(1).join(' ');
  }

  // ---------- views ----------
  function viewDashboard() {
    var t = currentRegDate(), es = db.entries.filter(function (e) { return regDate(e) === t; });
    var cap = t === today() ? 'Today' : 'Register ' + shortDay(t) + ' (night)';
    var qty = sum(es, function (e) { return e.weight; }), sales = sum(es, function (e) { return e.amount; });
    var mat = by(es, function (e) { return e.material; }, function (e) { return e.weight; });
    var days = [], prod = [], sold = [];
    for (var i = 5; i >= 0; i--) {
      var d = addDays(t, -i); days.push(shortDay(d));
      prod.push(sum(db.production.filter(function (x) { return x.date === d; }), function (x) { return x.qty; }));
      sold.push(sum(db.entries.filter(function (x) { return regDate(x) === d; }), function (x) { return x.weight; }));
    }
    var recent = db.entries.slice().sort(function (a, b) { return (b.date + b.time).localeCompare(a.date + a.time); }).slice(0, 6);
    return '<div class="kpis">' +
        stat('truck', 'Total Vehicles', es.length, cap) +
        stat('stack', 'Total Quantity', ton(qty) + ' <span class="small">TON</span>', cap) +
        stat('rupee', 'Total Sales', money(sales), cap) +
        dueStat('Pending') +
      '</div>' +
      '<a class="usc-btn usc-btn-primary tiles-cta" href="#entry" style="justify-content:center;text-decoration:none">' + icon('plus') + 'New Vehicle Entry</a>' +
      '<div class="tiles">' + [['entry', 'Vehicle Entry', 'truck'], ['stock', 'Stock', 'stack'], ['parties', 'Customers', 'users'], ['payments', 'Payments', 'wallet'], ['expenses', 'Expenses', 'receipt'], ['reports', 'Reports', 'report']].map(function (x) {
        return '<a class="tile" href="#' + x[0] + '">' + icon(x[2], 28) + x[1] + '</a>';
      }).join('') + '</div>' +
      '<div class="grid wide-left">' + hero() + card('Today’s Material Sales', '<div class="usc-card-body">' + meters(mat, 'TON') + '</div>') + '</div>' +
      '<div class="grid two">' +
        card('Daily Production vs Sales (TON)', barChart(days, prod, sold, { a: 'Production', b: 'Sales' })) +
        card('Recent Vehicle Entries', table(['Time', 'Vehicle No', 'Material', '#Qty (TON)', 'Party'], recent.map(function (e) {
          return '<tr><td>' + (e.date === today() ? '' : shortDay(e.date) + ' ') + esc(e.time) + '</td><td class="usc-plate">' + esc(e.vehicle) + '</td><td>' + esc(e.material) + '</td><td class="num">' + ton(e.weight) + '</td><td>' + esc(e.party) + '</td></tr>';
        }), '', 'No entries yet. Add the first vehicle from <a href="#entry">Vehicle Entry</a>.', 'info title sub amount+ info'), '<a class="usc-btn usc-btn-sm usc-btn-ghost" href="#sales">View All</a>') +
      '</div>';
  }

  function blankEntry() {
    var t = nowTime();
    return { did: uid(), date: today(), time: t, shift: 'AUTO', token: db.nextToken, vehicle: '', place: 'LOCAL', party: '', material: db.materials[0] ? db.materials[0].name : '', weight: '', royalty: '', mode: 'Cash', rate: '', dala: '', amount: '', driver: '', remarks: '' };
  }

  // Draft flags: timeSet / rateSet / tokenSet are true once the person has typed their own value.
  // Until then the time follows the clock, the rate the Price List and the token the next free number.
  function draftFromEntry(x) {
    var d = Object.assign({}, x, { timeSet: true, tokenSet: true, rateSet: !!(num(x.rate) || num(x.amount)) });
    if (x.shift === shiftOf(x.time)) d.shift = 'AUTO';
    // an amount that is simply TON × rate stays blank, so it is worked out again when TON or rate changes
    if (Math.abs(num(x.amount) - round2(num(x.weight) * num(x.rate))) < 0.01) d.amount = '';
    return d;
  }
  // Keeps a value that is no longer in the list, so opening an old entry never changes it.
  function withCurrent(list, v) { return v && list.indexOf(v) < 0 ? list.concat([v]) : list; }
  function followClock(d) {
    if (d.timeSet) return false;
    var dt = today(), t = nowTime(), moved = d.date !== dt || d.time !== t;
    d.date = dt; d.time = t;
    return moved;
  }

  // Leaves editing and brings back the new entry that was being typed before it.
  function endEdit() { state.editId = null; state.draft = state.parked || null; state.parked = null; }

  function viewEntry(arg) {
    state.warned = '';
    var e = state.draft;
    if (arg) {
      var found = db.entries.find(function (x) { return x.id === arg; });
      if (found && !mayEdit(found)) return '<div class="empty">Only the Malik can change an entry of an earlier day. <a href="#sales">Back to the register</a></div>';
      if (found && state.editId !== arg) { if (!state.editId) state.parked = state.draft; state.editId = arg; e = state.draft = draftFromEntry(found); }
    } else if (state.editId) { endEdit(); e = state.draft; }
    if (!e) e = state.draft = blankEntry();
    if (!e.tokenSet) e.token = db.nextToken;
    followClock(e);
    var rate = e.rateSet ? e.rate : rateOf(e.material) || '';
    var autoShift = shiftOf(e.time);
    var reg = regDateOf(e.date, e.time, e.shift === 'AUTO' || !e.shift ? shiftOf(e.time) : e.shift);
    var todays = db.entries.filter(function (x) { return regDate(x) === reg; }).sort(function (a, b) { return byDateTime(b, a); }).slice(0, 8);
    var form =
      '<form id="entry-form" class="usc-card-body" novalidate>' +
        (!state.editId && state.restored ? '<p class="restored">Unfinished entry brought back, typed ' + fmtDate(isoDate(new Date(state.restored))) + ' at ' + pad(new Date(state.restored).getHours()) + ':' + pad(new Date(state.restored).getMinutes()) + '. Check it and save, or press Reset.</p>' : '') +
        '<div class="form-grid">' +
          field('Vehicle Number *', input('vehicle', e.vehicle, 'class="usc-input usc-plate" list="dl-vehicles" autocomplete="off" required placeholder="UK07CA1234"'), 'req full-phone') +
          field('Party / Customer *', input('party', e.party, 'list="dl-parties" autocomplete="off" required'), 'req full-phone') +
          field('Material *', select('material', withCurrent(materialNames(), e.material), e.material), 'req') +
          field('Quantity / Weight (TON) *', input('weight', e.weight, 'inputmode="decimal" required'), 'req') +
          field('Payment Type *', select('mode', withCurrent(U.PAYMENT_MODES, e.mode).map(function (m) { return [m, m === 'Credit' ? 'Credit (Bill)' : m]; }), e.mode), 'req') +
          field('Amount (₹) *', input('amount', e.amount, 'inputmode="decimal" placeholder="TON × rate"'), 'req') +
          '<div class="usc-hint full" id="amount-hint"></div>' +
          '<button class="usc-btn more-btn full" type="button" data-action="more-fields" aria-expanded="' + !!state.moreOpen + '" aria-controls="more-fields"><span><b>More details</b><span id="more-summary"></span></span><i aria-hidden="true">▾</i></button>' +
          '<div class="more-fields' + (state.moreOpen ? ' open' : '') + '" id="more-fields">' +
          field('Rate (₹ per TON)', input('rate', rate, 'inputmode="decimal"')) +
          field('Date', input('date', e.date, 'type="date" required') + '<span class="usc-hint" id="reg-hint">' + (reg !== e.date ? 'Goes in the register of ' + fmtDate(reg) + ' (night shift)' : '') + '</span>') +
          field('Time', input('time', e.time, 'type="time" required')) +
          field('Shift', select('shift', [['AUTO', 'Auto (' + (autoShift === 'DAY' ? 'Day' : 'Night') + ')'], ['DAY', 'Day Shift'], ['NIGHT', 'Night Shift']], e.shift || 'AUTO'), '') +
          field('Token No.', input('token', e.token, 'inputmode="numeric" class="usc-input usc-plate"')) +
          field('Place / Destination', select('place', withCurrent(U.PLACES, e.place), e.place)) +
          field('Royalty (TON)', input('royalty', e.royalty, 'inputmode="decimal" placeholder="Same as weight"')) +
          field('Dala (₹)', input('dala', e.dala, 'inputmode="decimal"')) +
          field('Driver Name', input('driver', e.driver, 'list="dl-drivers" autocomplete="off"')) +
          field('Remarks', input('remarks', e.remarks)) +
          '</div>' +
        '</div>' +
        '<div class="entry-actions"><div class="usc-hint" id="entry-status" role="status"></div>' +
        '<div class="form-actions"><button class="usc-btn usc-btn-primary" type="submit">' + saveLabel() + '</button>' +
        '<button class="usc-btn" type="button" data-action="reset-entry">' + (state.editId ? 'Cancel' : 'Reset') + '</button></div></div>' +
        datalist('dl-parties', partyNames()) + datalist('dl-drivers', db.drivers.map(function (d) { return d.name; })) +
        datalist('dl-vehicles', unique(db.entries.map(function (x) { return x.vehicle; }).concat(db.drivers.map(function (d) { return d.vehicle; }))).filter(Boolean)) +
      '</form>';
    return '<div class="grid wide-left">' +
      '<section class="usc-card"><div class="usc-band">' + (state.editId ? 'Edit Vehicle Entry' : 'New Vehicle Entry') + '</div>' + form + '</section>' +
      card('Register of ' + fmtDate(reg), table(['Time', 'Vehicle', 'Material', '#TON', '#Amount', ''], todays.map(function (x) {
        return '<tr><td>' + esc(x.time) + ' ' + shiftBadge(x.shift) + '</td><td class="usc-plate"><a href="#entry/' + x.id + '" title="Edit this entry">' + esc(x.vehicle) + '</a></td><td>' + esc(x.material) + '</td><td class="num">' + ton(x.weight) + '</td><td class="num">' + inr(x.amount) + '</td><td><div class="row-actions"><a class="usc-btn" href="#challan/' + x.id + '">Challan</a></div></td></tr>';
      }), '', 'No entries for this date yet.', 'info title sub side+ amount acts'), '<a class="usc-btn usc-btn-sm usc-btn-ghost" href="#sales">All entries</a>') +
    '</div>';
  }
  function unique(a) { return a.filter(function (v, i) { return a.indexOf(v) === i; }); }

  function readEntryForm(f) {
    var g = function (n) { return f.elements[n].value.trim(); };
    return { date: g('date'), time: g('time'), shift: g('shift'), token: g('token'), vehicle: g('vehicle').toUpperCase().replace(/\s+/g, ''), place: g('place'), party: resolveParty(g('party')), material: g('material'), weight: g('weight'), royalty: g('royalty'), rate: g('rate'), mode: g('mode'), dala: g('dala'), amount: g('amount'), driver: g('driver'), remarks: g('remarks') };
  }
  function entryComputed(d) {
    var w = num(d.weight), r = num(d.rate);
    return round2(w * r);
  }
  // Phones show six fields; the rest sit behind "More details", which says in one line what they hold.
  function openMore() {
    state.moreOpen = true;
    document.getElementById('more-fields').classList.add('open');
    document.querySelector('.more-btn').setAttribute('aria-expanded', 'true');
  }
  function updateEntryHints() {
    var f = document.getElementById('entry-form'); if (!f) return;
    var d = readEntryForm(f), calc = entryComputed(d), hint = document.getElementById('amount-hint');
    var autoOpt = f.elements.shift.options[0]; autoOpt.textContent = 'Auto (' + (shiftOf(d.time) === 'DAY' ? 'Day' : 'Night') + ')';
    var reg = regDateOf(d.date, d.time, d.shift === 'AUTO' ? shiftOf(d.time) : d.shift), rh = document.getElementById('reg-hint');
    if (rh) rh.textContent = reg !== d.date ? 'Goes in the register of ' + fmtDate(reg) + ' (night shift)' : '';
    var sh = d.shift === 'AUTO' ? shiftOf(d.time) : d.shift;
    document.getElementById('more-summary').textContent = [d.date ? shortDay(d.date) : 'No date', d.time + (sh === 'DAY' ? ' Day' : ' Night'), 'Token ' + (d.token || '—'), 'Rate ' + (d.rate ? '₹ ' + d.rate : 'not set')].concat(reg !== d.date ? ['Register ' + shortDay(reg)] : []).join(' · ');
    f.elements.amount.placeholder = calc ? calc.toFixed(2) : 'TON × rate';
    hint.textContent = d.amount && calc && Math.abs(num(d.amount) - calc) >= 0.01 ? 'TON × rate = ' + inr(calc) + ' — clear this box to use it' : d.mode === 'Credit' ? 'Bill sale: TON × rate = ' + inr(calc) + (d.amount ? '' : ' (used if left blank)') : (d.amount ? '' : calc ? 'Leave blank to use TON × rate = ' + inr(calc) : 'Type the amount received');
    state.draft = Object.assign(state.draft || {}, d);
  }
  var MAX_TON = 1000;
  // Unusual but possible values: the person is asked once, then can save anyway.
  function entryWarnings(d) {
    var w = [], calc = entryComputed(d), amt = d.amount === '' ? calc : num(d.amount), ton0 = num(d.weight);
    var old = state.editId && db.entries.find(function (x) { return x.id === state.editId; });
    if (d.date > today()) w.push('Date is in the future (' + fmtDate(d.date) + ').');
    else if (!old && d.date < addDays(today(), -31)) w.push('Date is more than a month old (' + fmtDate(d.date) + ').');
    if (!old || num(old.weight) !== ton0) {
      var recent = db.entries.slice(-50).map(function (x) { return num(x.weight); }).sort(function (a, b) { return a - b; });
      var usual = recent.length >= 10 ? recent[Math.floor(recent.length / 2)] : 0;
      if (usual ? ton0 > usual * 3 || ton0 < usual / 5 : ton0 > 500) w.push('Weight ' + ton(ton0) + ' TON' + (usual ? ', but most vehicles are around ' + ton(usual) : ' is very high') + '.');
    }
    if (!amt) w.push('Amount is ₹ 0.');
    else if (old && calc && d.amount !== '' && num(old.amount) === amt && Math.abs(calc - amt) >= 0.01 && (num(old.weight) !== ton0 || num(old.rate) !== num(d.rate) || old.material !== d.material)) w.push('Amount is still the old ' + inr(amt) + ', but TON × rate is now ' + inr(calc) + '.');
    else if (!old && calc && (amt > calc * 2 || amt < calc / 2)) w.push('Amount is ' + inr(amt) + ', but TON × rate is ' + inr(calc) + '.');
    var reg = function (x) { return regDateOf(x.date, x.time, x.shift === 'AUTO' ? shiftOf(x.time) : x.shift); };
    if (d.token && (!old || String(old.token) !== d.token || regDate(old) !== reg(d))) {
      var twin = db.entries.find(function (x) { return x.id !== state.editId && String(x.token) === d.token && regDate(x) === reg(d); });
      if (twin) w.push('Token ' + d.token + ' is already used by ' + twin.vehicle + ' in this register.');
      else if (!old && db.entries.length && parseInt(d.token, 10) > db.nextToken + 50) w.push('Token ' + d.token + ' is far ahead of the next number, ' + db.nextToken + '.');
    }
    if (!hasParty(d.party) && similarParties(d.party).length) w.push(d.party + ' is a new name. Is it the same as ' + similarParties(d.party).join(' or ') + '?');
    return w.join(' ');
  }
  function saveLabel() { return state.editId ? 'Update Entry' : 'Save Entry'; }
  function clearWarning(f) {
    if (!state.warned) return;
    state.warned = ''; document.getElementById('entry-status').textContent = '';
    f.querySelector('button[type=submit]').textContent = saveLabel();
  }
  function validateEntry(d) {
    var miss = [['vehicle', 'Vehicle Number'], ['party', 'Party Name'], ['material', 'Material'], ['weight', 'Weight'], ['mode', 'Payment Mode']].find(function (x) { return !d[x[0]]; });
    if (!d.date) return { field: 'date', msg: 'MISSING: Date' };
    if (!d.time) return { field: 'time', msg: 'MISSING: Time' };
    if (d.date < '2000-01-01') return { field: 'date', msg: 'Check the year in the date' };
    if (miss) return { field: miss[0], msg: 'MISSING: ' + miss[1] };
    var bad = [['weight', 'Weight'], ['royalty', 'Royalty'], ['rate', 'Rate'], ['dala', 'Dala'], ['amount', 'Amount']].find(function (x) { return d[x[0]] && !isNumber(d[x[0]]); });
    if (bad) return { field: bad[0], msg: bad[1] + ' is not a correct number. Write it like 28.5' };
    if (!(num(d.weight) > 0)) return { field: 'weight', msg: 'Weight must be more than 0' };
    if (num(d.weight) > MAX_TON) return { field: 'weight', msg: 'Weight is too high. Write TON, not KG' };
    if (!d.amount && !entryComputed(d)) return { field: d.mode === 'Credit' ? 'rate' : 'amount', msg: d.mode === 'Credit' ? 'MISSING: rate for this material — set it here or in Price List' : 'MISSING: Amount' };
    return null;
  }
  // Puts the present time in an open form whose date and time the person has not touched.
  function refreshClock(f) {
    if (!followClock(state.draft)) return;
    f.elements.date.value = state.draft.date; f.elements.time.value = state.draft.time;
    updateEntryHints();
  }
  function refreshToken(f) {
    if (state.draft.tokenSet || String(state.draft.token) === String(db.nextToken)) return;
    f.elements.token.value = state.draft.token = db.nextToken;
  }
  var saving = false; // stops a second tap from saving twice
  function saveEntry(f) {
    if (saving) return;
    saving = true;
    var done = function () { saving = false; };
    sync().then(function () { if (document.contains(f)) return saveEntryNow(f); }).then(done, function (e) { done(); throw e; });
  }
  function saveEntryNow(f) {
    document.getElementById('toast').classList.remove('show'); // an earlier "saved" must not sit beside a new CHECK
    refreshClock(f);
    refreshToken(f);
    var d = readEntryForm(f);
    f.querySelectorAll('.usc-field').forEach(function (x) { x.classList.remove('is-error'); });
    var err = validateEntry(d), status = document.getElementById('entry-status');
    if (state.editId) { var was = db.entries.find(function (x) { return x.id === state.editId; }); if (was && !mayEdit(was)) err = { field: 'date', msg: 'Only the Malik can change an entry of an earlier day' }; }
    if (err) {
      var el = f.elements[err.field]; if (el.closest('.more-fields')) openMore(); el.closest('.usc-field').classList.add('is-error');
      status.className = 'usc-hint danger-text'; status.textContent = err.msg; el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center' }); return;
    }
    var warn = entryWarnings(d);
    if (warn && state.warned !== warn) {
      state.warned = warn;
      if (/Date is|Token \d/.test(warn)) openMore();
      status.className = 'usc-hint danger-text'; status.innerHTML = esc('CHECK: ' + warn + ' To save it as written, press Save anyway.') + (hasParty(d.party) ? '' : usePartyButtons(similarParties(d.party)));
      f.querySelector('button[type=submit]').textContent = 'Save anyway'; return;
    }
    var i = state.editId ? db.entries.findIndex(function (x) { return x.id === state.editId; }) : -1;
    if (state.editId && i < 0) { status.className = 'usc-hint danger-text'; status.textContent = 'NOT SAVED — this entry was deleted in another window'; return; }
    var rec = {
      id: state.editId || uid(), date: d.date, time: d.time, shift: d.shift === 'AUTO' ? shiftOf(d.time) : d.shift,
      token: d.token, vehicle: d.vehicle, place: d.place, party: d.party, material: d.material,
      weight: round2(num(d.weight)), royalty: round2(d.royalty === '' ? num(d.weight) : num(d.royalty)),
      mode: d.mode, rate: num(d.rate), dala: num(d.dala), amount: d.amount === '' ? entryComputed(d) : round2(num(d.amount)),
      driver: d.driver, remarks: d.remarks, createdAt: new Date().toISOString()
    };
    var newParty = !hasParty(rec.party); addParty(rec.party);
    if (rec.driver && !db.drivers.some(function (x) { return x.name.toUpperCase() === rec.driver.toUpperCase(); })) db.drivers.push({ id: uid(), name: rec.driver, phone: '', vehicle: rec.vehicle, transporter: '' });
    if (state.editId) {
      rec.createdAt = db.entries[i].createdAt; db.entries[i] = rec;
    } else {
      db.entries.push(rec);
      var t = parseInt(rec.token, 10); if (isFinite(t) && t >= db.nextToken) db.nextToken = t + 1;
    }
    var wasEdit = !!state.editId;
    return save().then(function (ok) {
      if (!ok) { status.className = 'usc-hint danger-text'; status.textContent = NOT_SAVED + '. The form is still filled; download a backup from Settings.'; return; }
      entrySaved(rec, wasEdit, newParty);
    });
  }
  function entrySaved(rec, wasEdit, newParty) {
    if (wasEdit) endEdit(); else { dropDraft(state.draft); state.draft = null; state.restored = ''; }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { /* optional */ }); // ask the browser not to clear our data when space is low
    toast((wasEdit ? 'Entry updated — ' : 'Entry saved — ') + rec.vehicle + ', ' + ton(rec.weight) + ' TON, ' + inr(rec.amount) + (newParty ? '. New customer added: ' + rec.party : ''), newParty ? 5000 : 0);
    if (wasEdit) location.hash = '#sales'; else render();
  }

  function viewSales() {
    var d = state.salesDate, es = db.entries.filter(function (e) { return regDate(e) === d && (state.salesShift === 'ALL' || e.shift === state.salesShift); });
    var groups = [['DAY', 'Credit', '☀ Day Shift — Bill Sale (Credit)'], ['DAY', 'Cash', '☀ Day Shift — Cash / GPay / UPI'], ['NIGHT', 'Credit', '☾ Night Shift — Bill Sale (Credit)'], ['NIGHT', 'Cash', '☾ Night Shift — Cash / GPay / UPI']];
    var sections = groups.map(function (g) {
      var rows = es.filter(function (e) { return e.shift === g[0] && (g[1] === 'Credit' ? isCredit(e) : !isCredit(e)); }).sort(byDateTime);
      if (!rows.length) return '';
      return '<section class="usc-card"><div class="section-title ' + g[0].toLowerCase() + '">' + g[2] + '<span class="usc-badge" style="margin-left:auto">' + rows.length + (rows.length === 1 ? ' trip' : ' trips') + '</span></div>' +
        table(['S.No', 'Time', 'Token', 'Vehicle No.', 'Place', 'Party', 'Material', '#Weight (TON)', '#Royalty', g[1] === 'Credit' ? '#Dala (₹)' : 'Mode', '#Amount (₹)', ''], rows.map(function (e, i) {
          return '<tr><td>' + (i + 1) + '</td><td>' + esc(e.time) + '</td><td class="usc-plate">' + esc(e.token) + '</td><td class="usc-plate">' + esc(e.vehicle) + '</td><td>' + esc(e.place) + '</td><td>' + esc(e.party) + '</td><td>' + esc(e.material) + '</td><td class="num">' + ton(e.weight) + '</td><td class="num">' + ton(e.royalty) + '</td>' +
            (g[1] === 'Credit' ? '<td class="num">' + inr(e.dala) + '</td>' : '<td>' + modeBadge(e.mode) + '</td>') + '<td class="num">' + inr(e.amount) + '</td>' +
            '<td><div class="row-actions"><a class="usc-btn" href="#challan/' + e.id + '">Challan</a>' + (mayEdit(e) ? '<a class="usc-btn" href="#entry/' + e.id + '">Edit</a>' : '') + '<button class="usc-btn" data-action="del-entry" data-id="' + e.id + '">Delete</button></div></td></tr>';
        }), '<tr><td colspan="7">Total</td><td class="num">' + ton(sum(rows, function (e) { return e.weight; })) + '</td><td class="num">' + ton(sum(rows, function (e) { return e.royalty; })) + '</td><td class="num">' + (g[1] === 'Credit' ? inr(sum(rows, function (e) { return e.dala; })) : '') + '</td><td class="num">' + inr(sum(rows, function (e) { return e.amount; })) + '</td><td></td></tr>', '', 'hide info info+ title info sub info info+ info+ ' + (g[1] === 'Credit' ? 'side+' : 'side') + ' amount acts') + '</section>';
    }).join('');
    var pay = by(es, function (e) { return e.mode; }, function (e) { return e.amount; });
    var snap = [
      ['Total Entries', es.length], ['Day Entries', es.filter(function (e) { return e.shift === 'DAY'; }).length], ['Night Entries', es.filter(function (e) { return e.shift === 'NIGHT'; }).length],
      ['Total Weight (TON)', ton(sum(es, function (e) { return e.weight; }))], ['Total Dala', inr(sum(es, function (e) { return e.dala; }))],
      ['Bill Sale (Credit)', inr(sum(es.filter(isCredit), function (e) { return e.amount; }))], ['Cash / GPay / UPI', inr(sum(es.filter(function (e) { return !isCredit(e); }), function (e) { return e.amount; }))]
    ];
    return '<div class="toolbar no-print">' +
        field('Date', input('salesDate', d, 'type="date" data-bind="salesDate"')) +
        field('Shift', select('salesShift', [['ALL', 'Both shifts'], ['DAY', 'Day Shift'], ['NIGHT', 'Night Shift']], state.salesShift, 'data-bind="salesShift"')) +
        '<button class="usc-btn" data-action="day-prev">‹ Prev day</button><button class="usc-btn" data-action="day-next">Next day ›</button>' +
        '<a class="usc-btn usc-btn-primary" href="#entry">' + icon('plus') + 'New Entry</a>' +
        '<button class="usc-btn" data-action="export-day">' + icon('download') + 'Export Excel</button>' +
        '<button class="usc-btn" data-action="print">' + icon('print') + 'Print</button>' +
      '</div>' +
      '<div class="grid two day-summary" style="align-items:start">' + card('Daily Snapshot — ' + fmtLong(d), table(['Item', '#Value'], snap.map(function (s) { return '<tr><td>' + s[0] + '</td><td class="num">' + s[1] + '</td></tr>'; }))) +
      card('Payment Summary', table(['Mode', '#Amount'], Object.keys(pay).map(function (k) { return '<tr><td>' + modeBadge(k) + '</td><td class="num">' + inr(pay[k]) + '</td></tr>'; }), '', 'No payments.')) + '</div>' +
      (sections || card('Daily Sale Register — ' + fmtDate(d), '<div class="empty">No entries for ' + fmtLong(d) + '.</div>'));
  }

  function viewStock() {
    var rows = db.materials.map(function (m) {
      var s = stockOf(m.name);
      return '<tr><td><b>' + esc(m.name) + '</b></td><td class="num">' + ton(s.opening) + '</td><td class="num">' + ton(s.inward) + '</td><td class="num">' + ton(s.outward) + '</td><td class="num ' + (s.stock < 0 ? 'danger-text' : 'success-text') + '">' + ton(s.stock) + '</td></tr>';
    });
    var tot = db.materials.reduce(function (a, m) { var s = stockOf(m.name); a[0] += s.opening; a[1] += s.inward; a[2] += s.outward; a[3] += s.stock; return a; }, [0, 0, 0, 0]);
    var days = [], series = {};
    for (var i = 6; i >= 0; i--) days.push(addDays(today(), -i));
    var prodRows = db.production.slice().sort(function (a, b) { return b.date.localeCompare(a.date); }).slice(0, 30).map(function (p) {
      return '<tr><td>' + fmtDate(p.date) + '</td><td>' + esc(p.material) + '</td><td class="num">' + ton(p.qty) + '</td><td>' + esc(p.note) + '</td><td><div class="row-actions"><button class="usc-btn" data-action="del-production" data-id="' + p.id + '">Delete</button></div></td></tr>';
    });
    var prodSeries = days.map(function (d) { return sum(db.production.filter(function (x) { return x.date === d; }), function (x) { return x.qty; }); });
    var saleSeries = days.map(function (d) { return sum(db.entries.filter(function (x) { return regDate(x) === d; }), function (x) { return x.weight; }); });
    return '<div class="grid wide-left" style="align-items:start">' +
      card('Material Stock (TON)', table(['Material', '#Opening', '#Inward (Production)', '#Outward (Sales)', '#Stock'], rows,
        '<tr><td>Total</td><td class="num">' + ton(tot[0]) + '</td><td class="num">' + ton(tot[1]) + '</td><td class="num">' + ton(tot[2]) + '</td><td class="num">' + ton(tot[3]) + '</td></tr>', '', 'title info+ info+ info+ amount'),
        '<button class="usc-btn usc-btn-sm usc-btn-primary" data-action="add-production">' + icon('plus', 16) + 'Add Production</button>') +
      card('Stock Trend — last 7 days (TON)', barChart(days.map(shortDay), prodSeries, saleSeries, { a: 'Inward', b: 'Outward' })) +
      '</div>' +
      card('Production / Inward Log', table(['Date', 'Material', '#Qty (TON)', 'Note', ''], prodRows, '', 'No production recorded. Use “Add Production” to record crushed output; opening stock is set in Price List.', 'sub title amount+ info acts'));
  }

  function viewParties() {
    var list = db.parties.map(function (p) { return { p: p, l: partyLedger(p.name) }; }).sort(function (a, b) { return b.l.balance - a.l.balance; });
    var tot = list.reduce(function (a, x) { a[0] += x.l.billed; a[1] += x.l.paid; a[2] += x.l.balance; return a; }, [0, 0, 0]);
    var d = dues();
    return '<div class="kpis">' + stat('doc', 'Outstanding', money(d.due), 'To receive', true) + stat('wallet', 'Advance', money(d.advance), 'Paid ahead by customers') + '</div>' +
      card('Customer Ledger', table(['Customer', 'Phone', '#Trips', '#Qty (TON)', '#Billed (₹)', '#Paid (₹)', '#Balance (₹)', ''], list.map(function (x) {
      return '<tr><td><a href="#party/' + encodeURIComponent(x.p.name) + '"><b>' + esc(x.p.name) + '</b></a></td><td>' + esc(x.p.phone) + '</td><td class="num">' + x.l.trips + '</td><td class="num">' + ton(x.l.qty) + '</td><td class="num">' + inr(x.l.billed) + '</td><td class="num">' + inr(x.l.paid) + '</td><td class="num ' + (x.l.balance > 0.5 ? 'danger-text' : '') + '">' + balanceText(x.l.balance) + '</td>' +
        '<td><div class="row-actions"><button class="usc-btn" data-action="receive" data-party="' + esc(x.p.name) + '">Receive</button><button class="usc-btn" data-action="edit-party" data-id="' + x.p.id + '">Edit</button></div></td></tr>';
    }), '<tr><td colspan="4">Total (outstanding − advance)</td><td class="num">' + inr(tot[0]) + '</td><td class="num">' + inr(tot[1]) + '</td><td class="num">' + balanceText(tot[2]) + '</td><td></td></tr>', '', 'title info info+ info+ info+ info+ amount acts'),
      (db.parties.length > 1 ? '<button class="usc-btn usc-btn-sm" data-action="merge-party">Merge Duplicates</button>' : '') + '<button class="usc-btn usc-btn-sm usc-btn-primary" data-action="edit-party">' + icon('plus', 16) + 'Add Customer</button>') +
      '<p class="muted small">Billed = opening balance + Credit (Bill Sale) entries. Cash, GPay and UPI sales are paid on the spot and do not add to the balance.</p>';
  }

  function viewParty(name) {
    var p = db.parties.find(function (x) { return x.name === name; });
    if (!p) return '<div class="empty">Customer not found. <a href="#parties">Back to customers</a></div>';
    var l = partyLedger(name);
    var rows = [];
    if (num(p.opening)) rows.push({ date: '', text: 'Opening balance', debit: num(p.opening), credit: 0 });
    db.entries.filter(function (e) { return e.party === name; }).forEach(function (e) {
      rows.push({ date: e.date, time: e.time, text: e.material + ' · ' + ton(e.weight) + ' TON · ' + e.vehicle + (isCredit(e) ? '' : ' · ' + e.mode + ' (paid)'), debit: isCredit(e) ? e.amount : 0, credit: 0, id: e.id });
    });
    db.payments.filter(function (x) { return x.party === name; }).forEach(function (x) {
      rows.push({ date: x.date, time: '', text: 'Payment — ' + x.mode + (x.remark ? ' · ' + x.remark : ''), debit: 0, credit: x.amount });
    });
    rows.sort(function (a, b) { return (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')); });
    var bal = 0;
    var body = rows.map(function (r) {
      bal += r.debit - r.credit;
      return '<tr><td>' + fmtDate(r.date) + '</td><td>' + esc(r.text) + '</td><td class="num">' + (r.debit ? inr(r.debit) : '') + '</td><td class="num">' + (r.credit ? inr(r.credit) : '') + '</td><td class="num">' + balanceText(bal) + '</td><td>' + (r.id ? '<div class="row-actions"><a class="usc-btn" href="#challan/' + r.id + '">Challan</a></div>' : '') + '</td></tr>';
    });
    return '<div class="toolbar no-print"><a class="usc-btn" href="#parties">‹ All customers</a><button class="usc-btn usc-btn-primary" data-action="receive" data-party="' + esc(name) + '">' + icon('plus') + 'Receive Payment</button>' + (db.parties.length > 1 ? '<button class="usc-btn" data-action="merge-party" data-party="' + esc(name) + '">Merge</button>' : '') + '<button class="usc-btn" data-action="export-party" data-party="' + esc(name) + '">' + icon('download') + 'Export Excel</button><button class="usc-btn" data-action="print">' + icon('print') + 'Print</button></div>' +
      '<div class="kpis">' + stat('users', 'Customer', '<span class="wrap">' + esc(name) + '</span>', esc(p.phone || 'No phone')) + stat('rupee', 'Total Billed', money(l.billed), 'Credit sales') + stat('wallet', 'Paid', money(l.paid), 'Payments received') + stat('doc', l.balance < -0.5 ? 'Advance' : 'Balance', money(Math.abs(l.balance)), l.balance > 0.5 ? 'Pending' : l.balance < -0.5 ? 'Paid ahead' : 'Settled', l.balance > 0.5) + '</div>' +
      card('Ledger — ' + esc(name), table(['Date', 'Particulars', '#Debit (₹)', '#Credit (₹)', '#Balance (₹)', ''], body, '<tr><td colspan="2">Closing balance</td><td class="num">' + inr(l.billed) + '</td><td class="num">' + inr(l.paid) + '</td><td class="num">' + balanceText(l.balance) + '</td><td></td></tr>', 'No transactions yet.', 'sub title amount+ amount+ side+ acts'));
  }

  function viewDrivers() {
    return card('Drivers / Transporters', table(['Name', 'Phone', 'Vehicle', 'Transporter', '#Trips', ''], db.drivers.map(function (d) {
      var trips = db.entries.filter(function (e) { return e.driver && e.driver.toUpperCase() === d.name.toUpperCase(); }).length;
      return '<tr><td><b>' + esc(d.name) + '</b></td><td>' + esc(d.phone) + '</td><td class="usc-plate">' + esc(d.vehicle) + '</td><td>' + esc(d.transporter) + '</td><td class="num">' + trips + '</td><td><div class="row-actions"><button class="usc-btn" data-action="edit-driver" data-id="' + d.id + '">Edit</button><button class="usc-btn" data-action="del-driver" data-id="' + d.id + '">Delete</button></div></td></tr>';
    }), '', 'No drivers yet. They are also added automatically when you type a new driver name in a vehicle entry.', 'title info amount info info+ acts'),
      '<button class="usc-btn usc-btn-sm usc-btn-primary" data-action="edit-driver">' + icon('plus', 16) + 'Add Driver</button>');
  }

  function viewPayments() {
    var list = db.payments.slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
    var month = today().slice(0, 7), mt = sum(list.filter(function (x) { return x.date.slice(0, 7) === month; }), function (x) { return x.amount; });
    return '<div class="kpis">' + stat('wallet', 'Received this month', money(mt), 'Payments') + dueStat('All customers') + '</div>' +
      card('Payments Received', table(['Date', 'Customer', 'Mode', '#Amount (₹)', 'Remark', ''], list.map(function (x) {
        return '<tr><td>' + fmtDate(x.date) + '</td><td><a href="#party/' + encodeURIComponent(x.party) + '">' + esc(x.party) + '</a></td><td>' + modeBadge(x.mode) + '</td><td class="num">' + inr(x.amount) + '</td><td>' + esc(x.remark) + '</td><td><div class="row-actions"><button class="usc-btn" data-action="del-payment" data-id="' + x.id + '">Delete</button></div></td></tr>';
      }), '', 'No payments recorded yet.', 'sub title side amount info acts'), '<button class="usc-btn usc-btn-sm usc-btn-primary" data-action="receive">' + icon('plus', 16) + 'Receive Payment</button>');
  }

  var EXPENSE_CATS = ['Diesel', 'Electricity', 'Wages / Labour', 'Machine Repair', 'Royalty / Govt Fees', 'Transport', 'Office', 'Other'];
  function viewExpenses() {
    var list = db.expenses.slice().sort(function (a, b) { return b.date.localeCompare(a.date); });
    var month = today().slice(0, 7), ml = list.filter(function (x) { return x.date.slice(0, 7) === month; });
    var cat = by(ml, function (x) { return x.category; }, function (x) { return x.amount; });
    return '<div class="kpis">' + stat('receipt', 'Expenses this month', inr(sum(ml, function (x) { return x.amount; })), 'Spent') + stat('receipt', 'Today', inr(sum(list.filter(function (x) { return x.date === today(); }), function (x) { return x.amount; })), 'Spent') + '</div>' +
      '<div class="grid wide-left" style="align-items:start">' +
      card('Expenses', table(['Date', 'Category', 'Mode', '#Amount (₹)', 'Note', ''], list.map(function (x) {
        return '<tr><td>' + fmtDate(x.date) + '</td><td>' + esc(x.category) + '</td><td>' + esc(x.mode) + '</td><td class="num">' + inr(x.amount) + '</td><td>' + esc(x.note) + '</td><td><div class="row-actions"><button class="usc-btn" data-action="del-expense" data-id="' + x.id + '">Delete</button></div></td></tr>';
      }), '', 'No expenses recorded yet.', 'sub title side amount info acts'), '<button class="usc-btn usc-btn-sm usc-btn-primary" data-action="add-expense">' + icon('plus', 16) + 'Add Expense</button>') +
      card('This month by category', table(['Category', '#Amount (₹)'], Object.keys(cat).sort(function (a, b) { return cat[b] - cat[a]; }).map(function (k) { return '<tr><td>' + esc(k) + '</td><td class="num">' + inr(cat[k]) + '</td></tr>'; }), '', 'Nothing this month.')) +
      '</div>';
  }

  function reportData(from, to) {
    var es = db.entries.filter(function (e) { return inRange(regDate(e), from, to); });
    var ex = db.expenses.filter(function (e) { return inRange(e.date, from, to); });
    var pay = db.payments.filter(function (e) { return inRange(e.date, from, to); });
    var daily = [], d = from, guard = 0;
    while (d <= to && guard++ < 400) {
      var dd = d;
      daily.push({ date: dd, qty: sum(es.filter(function (e) { return regDate(e) === dd; }), function (e) { return e.weight; }), sales: sum(es.filter(function (e) { return regDate(e) === dd; }), function (e) { return e.amount; }), trips: es.filter(function (e) { return regDate(e) === dd; }).length });
      d = addDays(d, 1);
    }
    var amt = function (e) { return e.amount; }, split = function (list) { var c = sum(list.filter(isCash), amt); return { cash: c, online: sum(list, amt) - c }; };
    var got = split(es.filter(function (e) { return !isCredit(e); })), paid = split(pay), spent = split(ex);
    return {
      got: got, paid: paid, spent: spent,
      net: { cash: got.cash + paid.cash - spent.cash, online: got.online + paid.online - spent.online },
      es: es, ex: ex, pay: pay, daily: daily,
      qty: sum(es, function (e) { return e.weight; }), sales: sum(es, function (e) { return e.amount; }),
      credit: sum(es.filter(isCredit), function (e) { return e.amount; }), cash: sum(es.filter(function (e) { return !isCredit(e); }), function (e) { return e.amount; }),
      dala: sum(es, function (e) { return e.dala; }), expenses: sum(ex, function (e) { return e.amount; }), received: sum(pay, function (e) { return e.amount; }),
      byMatQty: by(es, function (e) { return e.material; }, function (e) { return e.weight; }), byMatAmt: by(es, function (e) { return e.material; }, function (e) { return e.amount; }),
      byPartyQty: by(es, function (e) { return e.party; }, function (e) { return e.weight; }), byPartyAmt: by(es, function (e) { return e.party; }, function (e) { return e.amount; }),
      byMode: by(es, function (e) { return e.mode; }, function (e) { return e.amount; }),
      byShift: by(es, function (e) { return e.shift; }, function (e) { return e.weight; })
    };
  }
  // "Today" and the other range buttons follow the register day: until 7 AM the running night shift is still yesterday's.
  function applyRange() {
    var r = state.reportRange, td = currentRegDate();
    if (r === 'today') { state.reportFrom = state.reportTo = td; }
    if (r === 'week') { state.reportFrom = addDays(td, -6); state.reportTo = td; }
    if (r === 'month') { state.reportFrom = td.slice(0, 8) + '01'; state.reportTo = td; }
    if (r === 'lastmonth') { var d0 = parseDate(td.slice(0, 8) + '01'); d0.setDate(0); state.reportTo = isoDate(d0); state.reportFrom = isoDate(d0).slice(0, 8) + '01'; }
  }

  function viewReports() {
    applyRange();
    var f = state.reportFrom, t = state.reportTo, r = reportData(f, t);
    var mats = Object.keys(r.byMatQty).sort(function (a, b) { return r.byMatQty[b] - r.byMatQty[a]; });
    var parties = Object.keys(r.byPartyQty).sort(function (a, b) { return r.byPartyAmt[b] - r.byPartyAmt[a]; });
    return '<div class="toolbar no-print">' +
        field('From', input('reportFrom', f, 'type="date" data-bind="reportFrom"')) + field('To', input('reportTo', t, 'type="date" data-bind="reportTo"')) +
        '<button class="usc-btn" data-action="range" data-range="today">Today</button><button class="usc-btn" data-action="range" data-range="week">Last 7 days</button><button class="usc-btn" data-action="range" data-range="month">This month</button><button class="usc-btn" data-action="range" data-range="lastmonth">Last month</button>' +
        '<button class="usc-btn usc-btn-primary" data-action="export-report">' + icon('download') + 'Export Excel</button><button class="usc-btn" data-action="print">' + icon('print') + 'Print / PDF</button>' +
      '</div>' +
      '<h2 class="usc-card-title">Sales Report · ' + fmtDate(f) + (f !== t ? ' to ' + fmtDate(t) : '') + '</h2>' +
      '<div class="kpis">' + stat('truck', 'Total Vehicles', r.es.length, 'Trips') + stat('stack', 'Total Quantity', ton(r.qty) + ' <span class="small">TON</span>', 'Dispatched') + stat('rupee', 'Total Sales', money(r.sales), 'Bill ' + U.formatINRShort(r.credit) + ' · Paid now ' + U.formatINRShort(r.cash)) + stat('receipt', 'Expenses', money(r.expenses), 'Net ' + inr(r.cash + r.received - r.expenses), r.expenses > r.cash + r.received) + '</div>' +
      card('Cash and Online', table(['', '#Cash (₹)', '#Online / Bank (₹)'], [['Sales paid at once', r.got, 1], ['Payments received', r.paid, 1], ['Expenses', r.spent, -1]].map(function (x) {
        return '<tr><td>' + x[0] + '</td><td class="num">' + inr(x[2] * x[1].cash || 0) + '</td><td class="num">' + inr(x[2] * x[1].online || 0) + '</td></tr>';
      }), '<tr><td>Net for these days</td><td class="num">' + inr(r.net.cash) + '</td><td class="num">' + inr(r.net.online) + '</td></tr>')) +
      '<p class="muted small">Match the Cash column with the drawer: money already in it at the start of these days + this net. GPay, UPI, PhonePe, Paytm, bank and cheque are under Online / Bank.</p>' +
      '<div class="grid two">' +
        card('Material-wise Sales', table(['Material', '#Qty (TON)', '#Amount (₹)'], mats.map(function (m) { return '<tr><td>' + esc(m) + '</td><td class="num">' + ton(r.byMatQty[m]) + '</td><td class="num">' + inr(r.byMatAmt[m]) + '</td></tr>'; }), '', 'No sales in this period.')) +
        card(r.daily.length > 1 ? 'Daily Sales (₹)' : 'Shift-wise Quantity (TON)', r.daily.length > 1 ? '<div class="usc-card-body">' + lineChart(r.daily.map(function (x) { return shortDay(x.date); }), r.daily.map(function (x) { return x.sales; }), 'Daily sales') + '</div>' : '<div class="usc-card-body">' + meters(r.byShift.DAY || r.byShift.NIGHT ? { 'Day Shift': r.byShift.DAY || 0, 'Night Shift': r.byShift.NIGHT || 0 } : {}, 'TON') + '</div>') +
      '</div>' +
      '<div class="grid two">' +
        card('Party-wise Sales', table(['Party', '#Qty (TON)', '#Amount (₹)'], parties.map(function (p) { return '<tr><td>' + esc(p) + '</td><td class="num">' + ton(r.byPartyQty[p]) + '</td><td class="num">' + inr(r.byPartyAmt[p]) + '</td></tr>'; }), '', 'No sales in this period.')) +
        card('Sales by Payment Type', table(['Item', '#Amount (₹)'], [
          ['Bill Sale (Credit)', r.credit], ['Paid at once', r.cash]].concat(Object.keys(r.byMode).filter(function (k) { return k !== 'Credit'; }).map(function (k) { return ['&nbsp;&nbsp;· ' + esc(k), r.byMode[k]]; }))
          .concat([['Total sales', r.sales], ['Dala (not in the amounts above)', r.dala]]).map(function (x) {
            return '<tr><td>' + x[0] + '</td><td class="num">' + inr(x[1]) + '</td></tr>';
          }))) +
      '</div>' +
      card('Day-by-day', table(['Date', '#Trips', '#Qty (TON)', '#Sales (₹)'], r.daily.map(function (x) { return '<tr><td>' + fmtDate(x.date) + '</td><td class="num">' + x.trips + '</td><td class="num">' + ton(x.qty) + '</td><td class="num">' + inr(x.sales) + '</td></tr>'; }),
        '<tr><td>Total</td><td class="num">' + r.es.length + '</td><td class="num">' + ton(r.qty) + '</td><td class="num">' + inr(r.sales) + '</td></tr>'));
  }

  function viewPrices() {
    return card('Price List (₹ per TON) & Opening Stock', '<form id="price-form">' + table(['Material', 'Sale Rate (₹ / TON)', 'Opening Stock (TON)', ''], db.materials.map(function (m, i) {
      return '<tr><td><b>' + esc(m.name) + '</b></td><td>' + input('rate-' + i, m.rate, 'inputmode="decimal" style="max-width:160px" aria-label="Rate for ' + esc(m.name) + '"') + '</td><td>' + input('open-' + i, m.opening, 'inputmode="decimal" style="max-width:160px" aria-label="Opening stock for ' + esc(m.name) + '"') + '</td><td><div class="row-actions"><button class="usc-btn" type="button" data-action="del-material" data-name="' + esc(m.name) + '">Remove</button></div></td></tr>';
    }), '', '', 'title half+ half+ amount') + '<div class="usc-card-body form-actions" style="margin:0"><button class="usc-btn usc-btn-primary" type="submit">Save Prices</button><button class="usc-btn" type="button" data-action="add-material">' + icon('plus') + 'Add Material</button></div></form>') +
      '<p class="muted small">Bill sale (Credit) amount = Weight (TON) × this rate, as in the Excel register. Cash entries can type their own amount.</p>';
  }

  // ---------- change record ----------
  // Every save wrote down what each item was before it. Reading that newest first also gives what it became.
  var FIELDS = {
    date: 'Date', time: 'Time', shift: 'Shift', token: 'Token', vehicle: 'Vehicle', party: 'Party', category: 'Category', name: 'Name', phone: 'Phone', address: 'Address', transporter: 'Transporter',
    material: 'Material', weight: 'Weight', royalty: 'Royalty', qty: 'Quantity', mode: 'Mode', rate: 'Rate', dala: 'Dala', amount: 'Amount', opening: 'Opening', place: 'Place', driver: 'Driver', remarks: 'Remarks', remark: 'Remark', note: 'Note',
    company: 'Company Name', tagline: 'Tagline', gstin: 'GSTIN', user: 'Signed-in name'
  };
  var KINDS = { entries: 'Entry', payments: 'Payment', expenses: 'Expense', production: 'Production', parties: 'Customer', drivers: 'Driver', materials: 'Material', settings: 'Settings' };
  var ACTS = { added: 'Added', changed: 'Changed', deleted: 'Deleted', back: 'Brought back' };
  var hist = { all: false, find: '', show: 40, run: 0 };
  function fieldText(list, key, v) {
    if (v === undefined || v === null || v === '') return '—';
    if (key === 'date') return fmtDate(v);
    if (key === 'shift') return v === 'DAY' ? 'Day' : 'Night';
    if (key === 'mode') return v === 'Credit' ? 'Credit (Bill)' : v;
    if (key === 'amount' || key === 'rate' || key === 'dala' || (key === 'opening' && list === 'parties')) return inr(num(v));
    if (key === 'weight' || key === 'royalty' || key === 'qty' || key === 'opening') return ton(num(v));
    return String(v);
  }
  function historyTitle(list, x) {
    return ({ entries: [x.vehicle, x.party, inr(num(x.amount))], payments: [x.party, inr(num(x.amount))], expenses: [x.category, inr(num(x.amount))], production: [x.material, ton(num(x.qty)) + ' TON'] }[list] || [x.name]).filter(Boolean);
  }
  // Goes back through the log until enough lines are found. Resolves { lines, more }.
  function readHistory() {
    var later = {}, names = {}, out = [], want = hist.show, find = hist.find.trim().toUpperCase();
    var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
    db.parties.forEach(function (p) { names[p.id] = p.name; });
    var item = function (text) { if (text === null) return null; var x = JSON.parse(text); if (x.partyId !== undefined) x.party = names[x.partyId] || '?'; return x; };
    var line = function (l) {
      if (l.reset) return { at: l.at, who: l.who, reset: true, items: [] };
      l.ch.forEach(function (c) { if (c.b && c.k.indexOf('parties/') === 0 && !has(names, c.k.slice(8))) names[c.k.slice(8)] = JSON.parse(c.b).name; });
      var items = [];
      l.ch.forEach(function (c) {
        var i = c.k.indexOf('/'), list = c.k.slice(0, i), last = !has(later, c.k), now = last ? (base[c.k] === undefined ? null : base[c.k]) : later[c.k], was = c.b === undefined ? null : c.b;
        later[c.k] = was;
        if (!KINDS[list] || (was === null && now === null)) return;
        var act = was === null ? (l.act === 'back' ? 'back' : 'added') : now === null ? 'deleted' : 'changed';
        if (act === 'added' && !hist.all) return;
        var a = item(was), b = item(now), diff = [];
        if (act === 'changed') Object.keys(FIELDS).forEach(function (k) { var x = fieldText(list, k, a[k]), y = fieldText(list, k, b[k]); if (x !== y) diff.push([FIELDS[k], x, y]); });
        if (act === 'changed' && !diff.length) return;
        var it = { key: c.k, list: list, act: act, title: list === 'settings' ? [] : historyTitle(list, a || b), diff: diff, back: act === 'deleted' && last && list !== 'parties', was: a };
        if (find && [it.title.join(' '), diff.map(function (d) { return d[1] + ' ' + d[2]; }).join(' '), l.who].join(' ').toUpperCase().replace(/,/g, '').indexOf(find.replace(/,/g, '')) < 0) return;
        items.push(it);
      });
      return items.length ? { at: l.at, who: l.who, items: items } : null;
    };
    var step = function (to) {
      if (to < 1 || out.length > want) return { lines: out.slice(0, want), more: out.length > want };
      return S.history(to, 500).then(function (list) {
        list.forEach(function (l) { if (out.length <= want) { var x = line(l); if (x) out.push(x); } });
        return step(to - 500);
      });
    };
    return sync().then(function () { return step(lastSeq); });
  }
  function historyLine(l) {
    var at = new Date(l.at), few = l.items.slice(0, 5);
    var head = '<div class="log-head"><span>' + pad(at.getHours()) + ':' + pad(at.getMinutes()) + '</span><b data-keep>' + esc(l.who || '—') + '</b></div>';
    if (l.reset) return '<li>' + head + '<p>The whole register was replaced here. Older changes are not kept.</p></li>';
    return '<li>' + head + few.map(function (it) {
      return '<div class="log-item"><div class="log-title"><span class="usc-badge' + (it.act === 'deleted' ? ' usc-badge-danger' : '') + '">' + ACTS[it.act] + '</span><span class="muted">' + KINDS[it.list] + '</span><b class="wrap">' + it.title.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join(' · ') + '</b></div>' +
        (it.diff.length ? '<dl>' + it.diff.map(function (d) { return '<dt>' + d[0] + '</dt><dd class="wrap"><s>' + esc(d[1]) + '</s> <span aria-hidden="true">→</span> <b>' + esc(d[2]) + '</b></dd>'; }).join('') + '</dl>' : '') +
        (it.back ? '<button class="usc-btn" data-action="bring-back" data-id="' + esc(it.key) + '">Bring back</button>' : '') + '</div>';
    }).join('') + (l.items.length > few.length ? '<p class="muted small">and ' + (l.items.length - few.length) + ' more in the same save</p>' : '') + '</li>';
  }
  function fillHistory() {
    var run = ++hist.run;
    return readHistory().then(function (r) {
      var box = document.getElementById('history-list'); if (!box || run !== hist.run) return;
      hist.found = {}; r.lines.forEach(function (l) { l.items.forEach(function (it) { if (it.back) hist.found[it.key] = it; }); });
      var day = '';
      box.innerHTML = r.lines.length ? '<ul class="log">' + r.lines.map(function (l) {
        var d = isoDate(new Date(l.at)), h = d === day ? '' : '<li class="log-day">' + fmtLong(d) + '</li>'; day = d; return h + historyLine(l);
      }).join('') + '</ul>' + (r.more ? '<div class="form-actions" style="padding:0 16px 16px"><button class="usc-btn" data-action="history-more">Show older</button></div>' : '') : '<div class="empty">' + (hist.find ? 'Nothing found.' : 'No changes yet.') + '</div>';
    }).catch(function (e) { var box = document.getElementById('history-list'); if (box && run === hist.run) box.innerHTML = '<div class="empty">The change record could not be read.</div>'; if (window.console) console.error(e); });
  }
  function viewHistory() {
    if (!isMalik()) return '<div class="empty">Only the Malik can do this</div>';
    setTimeout(fillHistory, 0);
    return '<div class="toolbar no-print">' + field('Show', select('histAll', [['', 'Changed and deleted'], ['1', 'Everything, also new entries']], hist.all ? '1' : '')) +
      field('Find', input('histFind', hist.find, 'type="search" placeholder="Vehicle, party, amount" autocomplete="off"')) + '</div>' +
      card('Change Record', '<div id="history-list"><div class="empty">Loading…</div></div>') +
      (C.enabled ? '' : '<p class="muted small">Without login every change carries the name written in Settings. To see who really did it, login has to be turned on.</p>');
  }
  function bringBack(key) {
    var it = hist.found && hist.found[key]; if (!it) return;
    sync().then(function () {
      if (base[key] !== undefined) { toast('It is already in the register'); return fillHistory(); }
      var x = Object.assign({}, it.was);
      if (hasPartyName(it.list)) { x.partyId = undefined; addParty(x.party); }
      db[it.list].push(x);
      return save('back').then(function (ok) { if (ok) { toast('Brought back'); return fillHistory(); } render(); });
    });
  }

  function viewSettings() {
    var s = db.settings;
    return '<div class="grid two" style="align-items:start">' +
      card('Language', '<div class="usc-card-body">' + langButtons() + '<p class="small muted" style="margin-bottom:0">Only for this phone or browser. Excel files, the challan and the WhatsApp message stay in English.</p></div>') +
      card('Use without internet', '<div class="usc-card-body" id="offline-card">' + offlineText() + '</div>') +
      accountCard() + (!isMalik() ? '' : card('Company Details', '<form id="settings-form" class="usc-card-body"><div class="form-grid">' +
        field('Company Name', input('company', s.company), 'full') + field('Tagline', input('tagline', s.tagline), 'full') +
        field('Address', input('address', s.address), 'full') + field('GSTIN', input('gstin', s.gstin)) + field('Phone', input('phone', s.phone)) +
        (C.enabled ? '' : field('Signed-in name', input('user', s.user))) + field('Next Token No.', input('nextToken', db.nextToken, 'inputmode="numeric"')) +
        '</div><div class="form-actions"><button class="usc-btn usc-btn-primary" type="submit">Save Settings</button></div></form>')) +
      card('Excel Import / Export', '<div class="usc-card-body usc-stack" style="padding:16px">' +
        '<p class="small" style="margin:0">Import your existing register: the daily-sheet workbook (sheets named <b>01-Aug</b>, <b>02-Aug</b>…) or a simple sheet with one row per vehicle. Use the template for the simple format.</p>' +
        '<button class="usc-btn usc-btn-primary" data-action="import">' + icon('upload') + 'Import Excel</button>' +
        '<button class="usc-btn" data-action="template">' + icon('download') + 'Download Excel Template</button>' +
        '<button class="usc-btn" data-action="export-all">' + icon('excel') + 'Export Current Data</button>' +
        '<hr style="border:0;border-top:1px solid var(--line);width:100%">' +
        '<p class="small muted" style="margin:0">Data is stored in this browser only. Download a backup to move it to another phone or laptop.</p>' +
        '<p class="small" style="margin:0"><b id="backup-line">' + backupLine() + '</b><br><span class="muted" id="storage-line">' + storageLine() + '</span></p>' +
        '<button class="usc-btn" data-action="backup">' + icon('download') + 'Download Backup (.json)</button>' +
        (hasOldCopy() ? '<button class="usc-btn" data-action="old-copy">' + icon('download') + 'Download copy from before the update</button>' : '') +
        '<button class="usc-btn" data-action="restore">' + icon('upload') + 'Restore Backup</button>' +
        (hasDemo() ? '<button class="usc-btn" data-action="undemo">Remove Demo Data</button>' : hasReal() ? '' : '<button class="usc-btn" data-action="demo">Load Demo Data</button>') +
        '<button class="usc-btn" data-action="wipe" style="color:var(--danger)">Delete All Data</button>' +
      '</div>') + '</div>';
  }

  function amountWords(n) {
    var a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    var b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    function two(x) { return x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : ''); }
    function three(x) { return (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : ''); }
    var r = Math.floor(n), p = Math.round((n - r) * 100), out = [];
    if (r === 0) out.push('Zero');
    var cr = Math.floor(r / 1e7); r %= 1e7; var la = Math.floor(r / 1e5); r %= 1e5; var th = Math.floor(r / 1e3); r %= 1e3;
    if (cr) out.push(three(cr) + ' Crore'); if (la) out.push(two(la) + ' Lakh'); if (th) out.push(two(th) + ' Thousand'); if (r) out.push(three(r));
    return 'Rupees ' + out.join(' ') + (p ? ' and ' + two(p) + ' Paise' : '') + ' Only';
  }
  // The first usable mobile number in what was typed, the way WhatsApp wants it (country code, digits only), or ''.
  function whatsappNumber(text) {
    return String(text || '').split(/[,;\/&\n]|\bor\b/i).map(function (part) {
      var abroad = /^\s*(\+|00)/.test(part), n = part.replace(/\D/g, '').replace(/^0+/, '');
      if (/^[6-9]\d{9}$/.test(n) && !abroad) return '91' + n;
      if (/^91[6-9]\d{9}$/.test(n)) return n;
      return abroad && !/^91/.test(n) && n.length >= 8 && n.length <= 15 ? n : '';
    }).find(Boolean) || '';
  }
  function challanNo(e) { return 'USC-' + e.date.replace(/-/g, '') + '-' + (e.token || db.entries.indexOf(e) + 1); }
  function challanText(e) {
    return [
      ['*' + db.settings.company.toUpperCase() + '*', (isCredit(e) ? 'Credit' : 'Cash') + ' Challan ' + challanNo(e)],
      ['Date: ' + fmtDate(e.date) + ' ' + e.time, 'Vehicle: *' + e.vehicle + '*', e.token && 'Token: ' + e.token, 'Party: ' + e.party, e.place && 'Destination: ' + e.place],
      ['Material: ' + e.material, 'Weight: *' + ton(e.weight) + ' TON*', e.rate && 'Rate: ' + inr(e.rate) + ' / TON', 'Amount: *' + inr(e.amount) + '*', e.dala && 'Dala: ' + inr(e.dala), 'Payment: ' + (isCredit(e) ? 'Credit (Bill)' : e.mode)],
      [db.settings.phone && 'Ph: ' + db.settings.phone]
    ].map(function (part) { return part.filter(Boolean).join('\n'); }).filter(Boolean).join('\n\n');
  }
  // Opens WhatsApp with the message written; the person presses Send there.
  function whatsappBar(e) {
    var p = db.parties.find(function (x) { return x.name === e.party; }), to = whatsappNumber(p && p.phone), text = '?text=' + encodeURIComponent(challanText(e));
    var link = function (number, label, main) { return '<a class="usc-btn' + (main ? ' usc-btn-primary' : '') + '" target="_blank" rel="noopener" href="https://wa.me/' + number + text + '">' + (main ? icon('chat') : '') + label + '</a>'; };
    return '<div class="usc-card usc-card-body no-print"><div class="toolbar">' + link(to, 'Send on WhatsApp', true) + (to ? link('', 'Send to someone else') : p && isMalik() ? '<button class="usc-btn" data-action="edit-party" data-id="' + p.id + '">Add number</button>' : '') + '</div>' +
      '<p class="small muted" style="margin:8px 0 0">' + (to ? 'Goes to ' + esc(e.party) + ' (+' + to + ').' : (p && p.phone ? 'The number saved for ' + esc(e.party) + ' (' + esc(p.phone) + ') is not a correct mobile number.' : 'No number is saved for ' + esc(e.party) + '.') + ' WhatsApp will ask whom to send it to.') + '</p></div>';
  }
  function viewChallan(id) {
    var e = db.entries.find(function (x) { return x.id === id; });
    if (!e) return '<div class="empty">Entry not found. <a href="#sales">Back to sales</a></div>';
    var s = db.settings, no = challanNo(e);
    return '<div class="toolbar no-print"><a class="usc-btn" href="#sales">‹ Back</a><button class="usc-btn" data-action="print">' + icon('print') + 'Print / Save PDF</button></div>' + whatsappBar(e) +
      '<article class="challan">' +
        '<h2>' + esc(s.company.toUpperCase()) + '</h2>' +
        '<div class="addr">' + esc(s.address) + (s.gstin ? ' · GSTIN: ' + esc(s.gstin) : '') + (s.phone ? ' · Ph: ' + esc(s.phone) : '') + '</div>' +
        '<span class="tag">' + (isCredit(e) ? 'CREDIT CHALLAN' : 'CASH CHALLAN') + '</span>' +
        '<dl><dt>Challan No.</dt><dd>' + esc(no) + '</dd><dt>Date / Time</dt><dd>' + fmtDate(e.date) + ' ' + esc(e.time) + '</dd>' +
        '<dt>Vehicle No.</dt><dd>' + esc(e.vehicle) + '</dd><dt>Token No.</dt><dd>' + esc(e.token) + '</dd>' +
        '<dt>Party Name</dt><dd>' + esc(e.party) + '</dd><dt>Destination</dt><dd>' + esc(e.place) + '</dd>' +
        '<dt>Driver</dt><dd>' + esc(e.driver || '—') + '</dd><dt>Shift / Mode</dt><dd>' + (e.shift === 'DAY' ? 'Day' : 'Night') + ' · ' + esc(e.mode) + '</dd>' +
        (e.dala ? '<dt>Dala</dt><dd>' + inr(e.dala) + '</dd>' : '') + '</dl>' +
        '<table><thead><tr><th>S.No</th><th>Material</th><th class="num">Qty (TON)</th><th class="num">Royalty (TON)</th><th class="num">Rate (₹)</th><th class="num">Amount (₹)</th></tr></thead><tbody>' +
        '<tr><td>1</td><td>' + esc(e.material) + '</td><td class="num">' + ton(e.weight) + '</td><td class="num">' + ton(e.royalty) + '</td><td class="num">' + (e.rate ? ton(e.rate) : '—') + '</td><td class="num">' + ton(e.amount) + '</td></tr>' +
        '<tr><td></td><td><b>Total</b></td><td class="num"><b>' + ton(e.weight) + '</b></td><td></td><td></td><td class="num"><b>' + inr(e.amount) + '</b></td></tr></tbody></table>' +
        '<div class="words"><b>Amount in words:</b> ' + amountWords(round2(e.amount)) + '</div>' +
        (e.remarks ? '<div class="words"><b>Remarks:</b> ' + esc(e.remarks) + '</div>' : '') +
        '<div class="signs"><div>Receiver’s Sign</div><div>For ' + esc(s.company) + '<br>Authorised Sign</div></div>' +
      '</article>';
  }

  // ---------- dialogs ----------
  var dlg = document.getElementById('dialog');
  function openDialog(title, bodyHtml, onSubmit, doneMsg) {
    dlg.innerHTML = '<div class="usc-card-head"><h2 class="usc-card-title">' + title + '</h2><button class="icon-btn" data-close aria-label="Close">✕</button></div><form method="dialog" novalidate><div class="form-grid">' + bodyHtml + '</div><div class="usc-hint danger-text" data-err style="margin-top:8px"></div><div class="form-actions"><button class="usc-btn usc-btn-primary" type="submit">Save</button><button class="usc-btn" type="button" data-close>Cancel</button></div></form>';
    var form = dlg.querySelector('form'), busy = false, show = function (err) { dlg.querySelector('[data-err]').innerHTML = err.html || esc(err); };
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (busy) return;
      busy = true;
      var data = {}; Array.prototype.forEach.call(form.elements, function (el) { if (el.name) data[el.name] = el.value.trim(); });
      var free = function () { busy = false; };
      sync().then(function () {
        if (!dlg.contains(form) || !dlg.open) return;
        var wrong = ['amount', 'qty', 'rate', 'opening'].find(function (k) { return data[k] && !isNumber(k === 'opening' ? data[k].replace(/^-/, '') : data[k]); });
        var err = (data.date === '' ? 'MISSING: Date' : wrong ? '"' + data[wrong] + '" is not a correct number' : '') || onSubmit(data);
        if (err && err.then) return err.then(function () { dlg.close(); render(); toast(doneMsg(data), 6000); }, function (e) { show(e.message); });
        if (err) { show(err); return; }
        return save().then(function (ok) {
          if (!ok) { show(NOT_SAVED); return; }
          dlg.close(); render(); if (doneMsg) toast(doneMsg(data));
        });
      }).then(free, function (e) { free(); throw e; });
    });
    dlg.querySelectorAll('[data-close]').forEach(function (b) { b.addEventListener('click', function () { dlg.close(); }); });
    dlg.showModal();
    var first = form.querySelector('input:not([type=date]),select'); if (first) first.focus();
  }
  function receiveDialog(party) {
    var asked = '';
    openDialog('Receive Payment',
      field('Date', input('date', today(), 'type="date"')) + field('Customer', input('party', party || '', 'list="dl-p2" autocomplete="off"') + datalist('dl-p2', partyNames())) +
      field('Amount (₹)', input('amount', '', 'inputmode="decimal"')) + field('Mode', select('mode', U.PAYMENT_MODES.filter(function (m) { return m !== 'Credit'; }).concat(['Cheque']), 'Cash')) +
      field('Remark', input('remark', ''), 'full'),
      function (d) {
        d.party = resolveParty(d.party);
        if (!d.party) return 'MISSING: Customer';
        if (!(num(d.amount) > 0)) return 'MISSING: Amount';
        var like = hasParty(d.party) || asked === d.party ? [] : similarParties(d.party);
        if (like.length) { asked = d.party; return { html: esc('CHECK: ' + d.party + ' is a new name. Is it the same as ' + like.join(' or ') + '? If it is a new customer, press Save again.') + usePartyButtons(like) }; }
        addParty(d.party);
        db.payments.push({ id: uid(), date: d.date, party: d.party, amount: round2(num(d.amount)), mode: d.mode, remark: d.remark });
      }, function (d) { return 'Payment of ' + inr(num(d.amount)) + ' received from ' + d.party; });
  }
  function partyDialog(id) {
    var p = db.parties.find(function (x) { return x.id === id; }) || { name: '', phone: '', address: '', opening: 0 };
    var asked = '';
    openDialog(id ? 'Edit Customer' : 'Add Customer',
      field('Name', input('name', p.name), 'full') + field('Phone', input('phone', p.phone, 'inputmode="tel"')) + field('Opening Balance (₹)', input('opening', p.opening, 'inputmode="decimal"')) + field('Address', input('address', p.address), 'full'),
      function (d) {
        var name = cleanName(d.name);
        if (!name) return 'MISSING: Name';
        if (id && !(p = db.parties.find(function (x) { return x.id === id; }))) return 'This record was deleted in another window';
        if (db.parties.some(function (x) { return cleanName(x.name) === name && x.id !== id; })) return 'A customer with this name already exists' + (id ? '. To join the two, use Merge Duplicates' : '');
        var like = id || asked === name ? [] : similarParties(name);
        if (like.length) { asked = name; return 'CHECK: this looks like ' + like.join(' or ') + ', which already exists. If it is a different customer, press Save again.'; }
        if (id) {
          if (p.name !== name) {
            db.entries.forEach(function (e) { if (e.party === p.name) e.party = name; });
            db.payments.forEach(function (e) { if (e.party === p.name) e.party = name; });
          }
          Object.assign(p, { name: name, phone: d.phone, address: d.address, opening: num(d.opening) });
        } else db.parties.push({ id: uid(), name: name, phone: d.phone, address: d.address, opening: num(d.opening) });
      });
  }
  // Joins two ledgers: every entry and payment of one customer moves to the other.
  function mergeDialog(from) {
    var asked = '', names = partyNames(), like = from ? similarParties(from) : [], opts = function (first) { return [['', first]].concat(names); };
    openDialog('Merge Duplicate Customers',
      field('Wrong name (will be removed)', select('from', opts('Choose…'), from || ''), 'full') + field('Correct name (will stay)', select('into', opts('Choose…'), like[0] || ''), 'full') +
      '<div class="full small" data-preview></div><div class="full"><button class="usc-btn" type="button" data-action="backup">' + icon('download') + 'Download Backup first</button></div>',
      function (d) {
        var a = db.parties.find(function (x) { return x.name === d.from; }), b = db.parties.find(function (x) { return x.name === d.into; });
        if (!a || !b) return 'MISSING: choose both names';
        if (a === b) return 'Choose two different customers';
        if (asked !== d.from + '|' + d.into) { asked = d.from + '|' + d.into; return 'This cannot be undone. Press Merge again to remove ' + a.name + '.'; }
        db.entries.forEach(function (e) { if (e.party === a.name) e.party = b.name; });
        db.payments.forEach(function (x) { if (x.party === a.name) x.party = b.name; });
        b.opening = round2(num(b.opening) + num(a.opening)); b.phone = b.phone || a.phone; b.address = b.address || a.address;
        db.parties = db.parties.filter(function (x) { return x !== a; });
      }, function (d) {
        [state.draft, state.parked].forEach(function (x) { if (x && x.party === d.from) x.party = d.into; });
        if (route().page === 'party') location.hash = '#party/' + encodeURIComponent(d.into);
        return d.from + ' merged into ' + d.into;
      });
    var form = dlg.querySelector('form');
    form.querySelector('button[type=submit]').textContent = 'Merge';
    var preview = function () {
      var f = form.elements.from.value, t = form.elements.into.value, line = function (n, l) { return '<div>' + esc(n) + ': ' + l.trips + ' trips, balance <b>' + inr(l.balance) + '</b></div>'; };
      dlg.querySelector('[data-err]').textContent = ''; asked = '';
      if (!f || !t || f === t) { dlg.querySelector('[data-preview]').innerHTML = ''; return; }
      var a = partyLedger(f), b = partyLedger(t);
      dlg.querySelector('[data-preview]').innerHTML = line(f, a) + line(t, b) + '<div style="margin-top:4px">After merge → ' + esc(t) + ': ' + (a.trips + b.trips) + ' trips, balance <b>' + inr(a.balance + b.balance) + '</b></div>';
    };
    form.addEventListener('change', preview); preview();
  }
  function driverDialog(id) {
    var p = db.drivers.find(function (x) { return x.id === id; }) || { name: '', phone: '', vehicle: '', transporter: '' };
    openDialog(id ? 'Edit Driver' : 'Add Driver',
      field('Name', input('name', p.name)) + field('Phone', input('phone', p.phone, 'inputmode="tel"')) + field('Vehicle No.', input('vehicle', p.vehicle, 'class="usc-input usc-plate"')) + field('Transporter', input('transporter', p.transporter)),
      function (d) {
        if (!d.name) return 'MISSING: Name';
        if (id && !(p = db.drivers.find(function (x) { return x.id === id; }))) return 'This record was deleted in another window';
        d.vehicle = d.vehicle.toUpperCase().replace(/\s+/g, '');
        if (id) Object.assign(p, d); else db.drivers.push(Object.assign({ id: uid() }, d));
      });
  }
  function productionDialog() {
    openDialog('Add Production (Inward)',
      field('Date', input('date', today(), 'type="date"')) + field('Material', select('material', materialNames(), '')) + field('Quantity (TON)', input('qty', '', 'inputmode="decimal"')) + field('Note', input('note', '')),
      function (d) {
        if (!(num(d.qty) > 0)) return 'MISSING: Quantity';
        db.production.push({ id: uid(), date: d.date, material: d.material, qty: round2(num(d.qty)), note: d.note });
      });
  }
  function expenseDialog() {
    openDialog('Add Expense',
      field('Date', input('date', today(), 'type="date"')) + field('Category', select('category', EXPENSE_CATS, 'Diesel')) + field('Amount (₹)', input('amount', '', 'inputmode="decimal"')) + field('Paid by', select('mode', ['Cash', 'GPay', 'UPI', 'Bank Transfer', 'Cheque'], 'Cash')) + field('Note', input('note', ''), 'full'),
      function (d) {
        if (!(num(d.amount) > 0)) return 'MISSING: Amount';
        db.expenses.push({ id: uid(), date: d.date, category: d.category, amount: round2(num(d.amount)), mode: d.mode, note: d.note });
      });
  }
  function materialDialog() {
    openDialog('Add Material',
      field('Material Name', input('name', '', 'placeholder="e.g. 6MM"')) + field('Rate (₹ / TON)', input('rate', '', 'inputmode="decimal"')) + field('Opening Stock (TON)', input('opening', '', 'inputmode="decimal"')),
      function (d) {
        var n = d.name.toUpperCase().replace(/\s+/g, ' ');
        if (!n) return 'MISSING: Material Name';
        if (db.materials.some(function (m) { return m.name === n; })) return 'This material already exists';
        db.materials.push({ name: n, rate: num(d.rate), opening: num(d.opening) });
      });
  }

  // ---------- Excel ----------
  // The Excel library is large, so it is loaded the first time it is needed.
  var excel = null;
  function withExcel(work) {
    if (!excel) excel = window.XLSX ? Promise.resolve() : new Promise(function (ok, no) {
      var el = document.createElement('script'); el.src = 'js/vendor/xlsx.full.min.js';
      el.onload = function () { if (window.XLSX) ok(); else no(); }; el.onerror = no;
      document.head.appendChild(el);
    });
    return excel.then(work, function () { excel = null; toast('Excel library did not load — check the internet connection and try again', 6000); });
  }
  var ENTRY_HEAD = ['Date', 'Time', 'Shift', 'Token No', 'Vehicle No', 'Place', 'Party', 'Material', 'Weight (TON)', 'Royalty (TON)', 'Payment Mode', 'Rate', 'Dala', 'Amount', 'Driver', 'Remarks', 'Register Date'];
  function entryRow(e) { return [fmtDate(e.date), e.time, e.shift === 'DAY' ? 'Day' : 'Night', e.token, e.vehicle, e.place, e.party, e.material, e.weight, e.royalty, e.mode, e.rate, e.dala, e.amount, e.driver, e.remarks, fmtDate(regDate(e))]; }
  function sheet(rows, widths) { var ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = (widths || rows[0].map(function () { return 14; })).map(function (w) { return { wch: w }; }); return ws; }
  function sortEntries(list) { return list.slice().sort(byDateTime); }
  function exportFile(wb, name) { XLSX.writeFile(wb, name); toast('Downloaded ' + name); }

  function exportAll() {
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet([ENTRY_HEAD].concat(sortEntries(db.entries).map(entryRow))), 'Vehicle Entries');
    XLSX.utils.book_append_sheet(wb, sheet([['Customer', 'Phone', 'Address', 'Opening', 'Billed', 'Paid', 'Balance']].concat(db.parties.map(function (p) { var l = partyLedger(p.name); return [p.name, p.phone, p.address, num(p.opening), l.billed, l.paid, l.balance]; }))), 'Customers');
    XLSX.utils.book_append_sheet(wb, sheet([['Date', 'Customer', 'Amount', 'Mode', 'Remark']].concat(db.payments.map(function (x) { return [fmtDate(x.date), x.party, x.amount, x.mode, x.remark]; }))), 'Payments');
    XLSX.utils.book_append_sheet(wb, sheet([['Date', 'Category', 'Amount', 'Mode', 'Note']].concat(db.expenses.map(function (x) { return [fmtDate(x.date), x.category, x.amount, x.mode, x.note]; }))), 'Expenses');
    XLSX.utils.book_append_sheet(wb, sheet([['Material', 'Rate', 'Opening', 'Inward', 'Outward', 'Stock']].concat(db.materials.map(function (m) { var s = stockOf(m.name); return [m.name, num(m.rate), s.opening, s.inward, s.outward, s.stock]; }))), 'Stock');
    XLSX.utils.book_append_sheet(wb, sheet([['Date', 'Material', 'Qty (TON)', 'Note']].concat(db.production.map(function (x) { return [fmtDate(x.date), x.material, x.qty, x.note]; }))), 'Production');
    XLSX.utils.book_append_sheet(wb, sheet([['Name', 'Phone', 'Vehicle', 'Transporter']].concat(db.drivers.map(function (x) { return [x.name, x.phone, x.vehicle, x.transporter]; }))), 'Drivers');
    exportFile(wb, 'StoneCrusher_AllData_' + today() + '.xlsx');
  }
  function exportDay() {
    var es = sortEntries(db.entries.filter(function (e) { return regDate(e) === state.salesDate; }));
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet([ENTRY_HEAD].concat(es.map(entryRow))), fmtDate(state.salesDate));
    exportFile(wb, 'DailySales_' + state.salesDate + '.xlsx');
  }
  function exportReport() {
    var r = reportData(state.reportFrom, state.reportTo), wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet([['Sales Report', fmtDate(state.reportFrom) + ' to ' + fmtDate(state.reportTo)], [], ['Total Vehicles', r.es.length], ['Total Quantity (TON)', round2(r.qty)], ['Total Sales', r.sales], ['Bill Sale (Credit)', r.credit], ['Paid at once', r.cash], ['Dala', r.dala], [], ['', 'Cash', 'Online / Bank'], ['Sales paid at once', r.got.cash, r.got.online], ['Payments received', r.paid.cash, r.paid.online], ['Expenses', -r.spent.cash, -r.spent.online], ['Net for these days', r.net.cash, r.net.online]], [26, 24, 18]), 'Summary');
    XLSX.utils.book_append_sheet(wb, sheet([['Material', 'Qty (TON)', 'Amount']].concat(Object.keys(r.byMatQty).map(function (k) { return [k, round2(r.byMatQty[k]), r.byMatAmt[k]]; }))), 'Material-wise');
    XLSX.utils.book_append_sheet(wb, sheet([['Party', 'Qty (TON)', 'Amount']].concat(Object.keys(r.byPartyQty).map(function (k) { return [k, round2(r.byPartyQty[k]), r.byPartyAmt[k]]; }))), 'Party-wise');
    XLSX.utils.book_append_sheet(wb, sheet([['Date', 'Trips', 'Qty (TON)', 'Sales']].concat(r.daily.map(function (x) { return [fmtDate(x.date), x.trips, round2(x.qty), x.sales]; }))), 'Daily');
    XLSX.utils.book_append_sheet(wb, sheet([ENTRY_HEAD].concat(sortEntries(r.es).map(entryRow))), 'Entries');
    exportFile(wb, 'Report_' + state.reportFrom + '_to_' + state.reportTo + '.xlsx');
  }
  function exportParty(name) {
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet([ENTRY_HEAD].concat(sortEntries(db.entries.filter(function (e) { return e.party === name; })).map(entryRow))), 'Sales');
    XLSX.utils.book_append_sheet(wb, sheet([['Date', 'Amount', 'Mode', 'Remark']].concat(db.payments.filter(function (x) { return x.party === name; }).map(function (x) { return [fmtDate(x.date), x.amount, x.mode, x.remark]; }))), 'Payments');
    exportFile(wb, 'Ledger_' + name.replace(/[^A-Za-z0-9]+/g, '_') + '.xlsx');
  }
  function downloadTemplate() {
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet([ENTRY_HEAD, [fmtDate(today()), '10:32', 'Day', 1001, 'UK07CA1234', 'LOCAL', 'SHARMA CONSTRUCTION', '20MM', 28.5, 28.5, 'Cash', 420, 0, 11970, 'Rakesh Singh', '']]), 'Vehicle Entries');
    exportFile(wb, 'StoneCrusher_Import_Template.xlsx');
  }

  function excelDate(v, fallbackYear) {
    if (v == null || v === '') return '';
    if (v instanceof Date) return isoDate(v);
    if (typeof v === 'number') { var d = new Date(Math.round((v - 25569) * 864e5)); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
    var s = String(v).trim(), m;
    if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/))) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + pad(+m[2]) + '-' + pad(+m[1]);
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]);
    if ((m = s.match(/^(\d{1,2})[-\s]([A-Za-z]{3})/))) { var mi = MONTHS.map(function (x) { return x.toLowerCase(); }).indexOf(m[2].toLowerCase()); if (mi >= 0) return (fallbackYear || new Date().getFullYear()) + '-' + pad(mi + 1) + '-' + pad(+m[1]); }
    return '';
  }
  function excelTime(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'number') { var mins = Math.round((v % 1) * 1440); return pad(Math.floor(mins / 60) % 24) + ':' + pad(mins % 60); }
    var m = String(v).match(/(\d{1,2}):(\d{2})/); return m ? pad(+m[1]) + ':' + m[2] : '';
  }
  function normMode(v) {
    var s = String(v || '').trim().toLowerCase();
    var hit = U.PAYMENT_MODES.find(function (m) { return m.toLowerCase() === s; });
    if (hit) return hit;
    if (/credit|bill/.test(s)) return 'Credit';
    if (/bank|neft|rtgs|imps/.test(s)) return 'Bank Transfer';
    if (/g ?pay|google/.test(s)) return 'GPay';
    if (/phone/.test(s)) return 'PhonePe';
    if (/paytm/.test(s)) return 'Paytm';
    if (/upi|online/.test(s)) return 'UPI';
    if (/cheque|check/.test(s)) return 'Bank Transfer';
    return 'Cash';
  }

  // rows indexed by absolute column (A = 0) even when the sheet's used range starts later
  function absRows(ws) {
    var start = ws['!ref'] ? XLSX.utils.decode_range(ws['!ref']).s.c : 0, lead = [];
    for (var i = 0; i < start; i++) lead.push('');
    return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }).map(function (r) { return lead.concat(r); });
  }
  function importWorkbook(wb) {
    var added = [], year = new Date().getFullYear();
    if (wb.Sheets.COVER) { var yc = wb.Sheets.COVER.D13; if (yc && +yc.v > 2000) year = +yc.v; }
    // Rates from MASTER DATA (I:J)
    if (wb.Sheets['MASTER DATA']) {
      var md = absRows(wb.Sheets['MASTER DATA']);
      md.forEach(function (row) {
        var name = String(row[8] || '').trim().toUpperCase(), rate = num(row[9]);
        if (!name || name === 'MATERIAL' || name.length > 20) return;
        var m = db.materials.find(function (x) { return x.name === name; });
        if (!m) db.materials.push(m = { name: name, rate: 0, opening: 0 });
        if (rate) m.rate = rate;
      });
    }
    var daily = wb.SheetNames.filter(function (n) { return /^\d{1,2}-[A-Za-z]{3}$/.test(n.trim()); });
    if (daily.length) {
      daily.forEach(function (n) {
        var date = excelDate(n.trim(), year);
        var rows = absRows(wb.Sheets[n]);
        var shift = 'DAY', credit = true;
        rows.forEach(function (row) {
          var b = String(row[1] || '').toUpperCase();
          if (/SHIFT/.test(b)) { shift = /NIGHT/.test(b) ? 'NIGHT' : 'DAY'; credit = /BILL|CREDIT/.test(b); return; }
          var veh = String(row[3] || '').trim().toUpperCase().replace(/\s+/g, '');
          if (!veh || /VEHICLE/.test(veh) || !(num(row[7]) > 0)) return;
          var weight = round2(num(row[7])), mat = String(row[6] || '').trim().toUpperCase();
          var mode = credit ? 'Credit' : normMode(row[9]), rate = rateOf(mat);
          var amount = num(row[10]) || (credit ? round2(weight * rate) : 0);
          added.push({ date: date, time: shift === 'DAY' ? '12:00' : '22:00', shift: shift, token: String(row[2] || '').replace(/\.0$/, ''), vehicle: veh, place: String(row[4] || 'LOCAL').trim().toUpperCase() || 'LOCAL', party: String(row[5] || '').trim().toUpperCase() || 'CASH SALE', material: mat, weight: weight, royalty: round2(num(row[8]) || weight), mode: mode, rate: rate, dala: credit ? num(row[9]) : 0, amount: amount, driver: '', remarks: 'Imported from ' + n });
        });
      });
    } else {
      wb.SheetNames.forEach(function (n) {
        var rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { raw: true, defval: '' });
        rows.forEach(function (r) {
          var k = {}; Object.keys(r).forEach(function (key) { k[key.toLowerCase().replace(/[^a-z]/g, '')] = r[key]; });
          var g = function () { for (var i = 0; i < arguments.length; i++) if (k[arguments[i]] !== undefined && k[arguments[i]] !== '') return k[arguments[i]]; return ''; };
          var veh = String(g('vehicleno', 'vehiclenumber', 'vehicle')).toUpperCase().replace(/\s+/g, '');
          var weight = round2(num(g('weightton', 'qtymt', 'qtyton', 'quantity', 'quantityton', 'weight', 'qty')));
          if (!veh || !(weight > 0)) return;
          var time = excelTime(g('time')) || '12:00', mat = String(g('material')).trim().toUpperCase();
          var mode = normMode(g('paymentmode', 'paymenttype', 'mode')), rate = num(g('rate', 'rateperton', 'ratepermt')) || rateOf(mat);
          var sh = String(g('shift')).toUpperCase();
          added.push({ date: excelDate(g('date')) || today(), time: time, shift: /NIGHT/.test(sh) ? 'NIGHT' : /DAY/.test(sh) ? 'DAY' : shiftOf(time), token: String(g('tokenno', 'token')), vehicle: veh, place: String(g('place', 'destination') || 'LOCAL').toUpperCase(), party: resolveParty(g('party', 'partycustomer', 'customer', 'partyname') || 'CASH SALE'), material: mat, weight: weight, royalty: round2(num(g('royaltyton', 'royalty')) || weight), mode: mode, rate: rate, dala: num(g('dala')), amount: round2(num(g('amount')) || weight * rate), driver: String(g('driver', 'drivername')), remarks: String(g('remarks', 'remark')) });
        });
      });
    }
    // de-duplicate against existing entries (same date + vehicle + token + weight)
    var keyOf = function (e) { return [e.date, e.vehicle, e.token, e.weight].join('|'); };
    var seen = {}; db.entries.forEach(function (e) { seen[keyOf(e)] = 1; });
    var fresh = added.filter(function (e) { var k = keyOf(e); if (seen[k]) return false; seen[k] = 1; return true; });
    fresh.forEach(function (e) {
      e.id = uid(); e.createdAt = new Date().toISOString(); db.entries.push(e);
      if (e.material && !db.materials.some(function (m) { return m.name === e.material; })) db.materials.push({ name: e.material, rate: 0, opening: 0 });
      addParty(e.party);
      var t = parseInt(e.token, 10); if (isFinite(t) && t >= db.nextToken) db.nextToken = t + 1;
    });
    return save().then(function (ok) {
    if (!ok) { render(); toast('Import ' + NOT_SAVED, 6000); return; }
    var noRate = fresh.filter(function (e) { return isCredit(e) && !e.amount; }).length;
    toast('Imported ' + fresh.length + ' entries' + (added.length - fresh.length ? ' (' + (added.length - fresh.length) + ' duplicates skipped)' : '') + (noRate ? ' — ' + noRate + ' bill sales have no rate yet; set rates in Price List' : ''), 6000);
    if (fresh.length) { state.salesDate = regDate(fresh[fresh.length - 1]); }
    render();
    });
  }

  var fileInput = document.getElementById('file-input'), fileMode = 'import';
  fileInput.addEventListener('change', function () {
    var f = fileInput.files[0]; if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        if (fileMode === 'restore') {
          var d = normalise(parseData(reader.result));
          if (!ask('Replace all data in this browser with the backup (' + d.entries.length + ' entries)?')) return;
          var finish = function (ok) { if (ok) { markBackup(); toast('Backup restored'); } else toast('Backup ' + NOT_SAVED, 6000); render(); };
          if (damaged !== null) replaceAll(d).then(finish);
          else sync().then(function () { db = d; return save(); }).then(finish);
        } else {
          var file = new Uint8Array(reader.result);
          withExcel(function () {
            var wb = XLSX.read(file, { type: 'array', cellDates: true });
            return sync().then(function () { return importWorkbook(wb); });
          }).catch(function (err) { toast('Could not read the file: ' + err.message, 6000); });
        }
      } catch (err) { toast('Could not read the file: ' + err.message, 6000); }
      fileInput.value = '';
    };
    if (fileMode === 'restore') reader.readAsText(f); else reader.readAsArrayBuffer(f);
  });

  // ---------- demo data ----------
  // Demo items have their own kind of id, so they can be told apart from real ones and removed again.
  function demoId() { return 'demo-' + uid(); }
  function isDemo(x) { return String(x.id).indexOf('demo-') === 0; }
  function hasDemo() { return ['entries', 'production', 'payments', 'expenses'].some(function (c) { return db[c].some(isDemo); }); }
  function hasReal() { return ['entries', 'production', 'payments', 'expenses'].some(function (c) { return db[c].some(function (x) { return !isDemo(x); }); }); }
  function loadDemo() {
    if (hasReal() || hasDemo()) { toast('Demo data can be added only to an empty register'); return; }
    var parties = ['SHARMA CONSTRUCTION', 'MITTAL TRADERS', 'RANA BUILDCON', 'VERMA INFRA', 'SAINI TRADERS', 'ASHU', 'GANESH'];
    var rates = { '40MM': 380, '20MM': 420, '10MM': 450, 'DUST': 300, 'SAND': 520, 'GSB': 260, 'STONE DUST': 280, 'PANGI': 350, '10+20': 430 };
    var was = { next: db.nextToken, materials: {} };
    db.materials.forEach(function (m) { var o = {}; if (!m.rate) o.rate = m.rate = rates[m.name] || 400; if (!m.opening) o.opening = m.opening = 800; was.materials[m.name] = o; });
    db.settings.demo = was;
    parties.forEach(function (n) { if (!db.parties.some(function (p) { return p.name === n; })) db.parties.push({ id: demoId(), name: n, phone: '98' + Math.floor(10000000 + Math.random() * 89999999), address: 'Dehradun', opening: 0 }); });
    var drivers = ['Rakesh Singh', 'Mohan Lal', 'Suresh Kumar', 'Imran Khan', 'Gurpreet Singh'];
    drivers.forEach(function (n, i) { if (!db.drivers.some(function (d) { return d.name === n; })) db.drivers.push({ id: demoId(), name: n, phone: '97' + (10000000 + i * 1234567), vehicle: 'UK07CA' + (1200 + i * 111), transporter: i % 2 ? 'Doon Transport' : 'Self' }); });
    var mats = ['40MM', '20MM', '10MM', 'DUST', 'SAND', 'GSB'], prefixes = ['UK07CA', 'UK17TA', 'UP15BT', 'UK08TA', 'HR38AD', 'UK16CA'];
    var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var day = 9; day >= 0; day--) {
      var d = addDays(today(), -day), n = 14 + Math.floor(rnd() * 10);
      for (var i = 0; i < n; i++) {
        var hr = 6 + Math.floor(rnd() * 18) % 24, time = pad(hr % 24) + ':' + pad(Math.floor(rnd() * 60));
        var mat = mats[Math.floor(rnd() * mats.length)], w = round2(20 + rnd() * 15), credit = rnd() < 0.55;
        var party = credit ? parties[Math.floor(rnd() * 5)] : (rnd() < 0.5 ? 'CASH SALE' : parties[5 + Math.floor(rnd() * 2)]);
        var rate = rateOf(mat);
        db.entries.push({ id: demoId(), date: d, time: time, shift: shiftOf(time), token: String(db.nextToken++), vehicle: prefixes[Math.floor(rnd() * 6)] + (1000 + Math.floor(rnd() * 8999)), place: rnd() < 0.8 ? 'LOCAL' : 'OUTSTATION', party: party, material: mat, weight: w, royalty: w, mode: credit ? 'Credit' : ['Cash', 'GPay', 'UPI', 'PhonePe'][Math.floor(rnd() * 4)], rate: rate, dala: credit ? [0, 50, 100][Math.floor(rnd() * 3)] : 0, amount: round2(w * rate), driver: drivers[Math.floor(rnd() * drivers.length)], remarks: '', createdAt: new Date().toISOString() });
      }
      mats.forEach(function (m) { db.production.push({ id: demoId(), date: d, material: m, qty: round2(60 + rnd() * 80), note: 'Plant output' }); });
      if (day % 3 === 0) parties.slice(0, 5).forEach(function (p) { if (rnd() < 0.6) db.payments.push({ id: demoId(), date: d, party: p, amount: Math.round(20000 + rnd() * 60000), mode: rnd() < 0.5 ? 'Bank Transfer' : 'Cash', remark: rnd() < 0.3 ? 'Advance' : 'Payment' }); });
      db.expenses.push({ id: demoId(), date: d, category: 'Diesel', amount: Math.round(8000 + rnd() * 6000), mode: 'Cash', note: 'Loader + crusher' });
      if (day % 4 === 1) db.expenses.push({ id: demoId(), date: d, category: 'Wages / Labour', amount: 18000, mode: 'Cash', note: 'Weekly wages' });
    }
    was.last = db.nextToken;
    return save().then(function (ok) { if (ok) toast('Demo data loaded'); render(); });
  }
  // Takes out only what the demo put in. Rates and stock that were changed by hand since then stay.
  function removeDemo() {
    var was = db.settings.demo || { materials: {} }, used = {};
    ['entries', 'production', 'payments', 'expenses'].forEach(function (c) { db[c] = db[c].filter(function (x) { return !isDemo(x); }); });
    db.entries.concat(db.payments).forEach(function (x) { used[x.party] = 1; });
    db.parties = db.parties.filter(function (p) { return !isDemo(p) || used[p.name] || num(p.opening); });
    db.drivers = db.drivers.filter(function (x) { return !isDemo(x) || db.entries.some(function (e) { return String(e.driver).toUpperCase() === x.name.toUpperCase(); }); });
    db.materials.forEach(function (m) { var o = was.materials[m.name] || {}; if (o.rate && m.rate === o.rate) m.rate = 0; if (o.opening && m.opening === o.opening) m.opening = 0; });
    if (was.next && db.nextToken === was.last) db.nextToken = was.next;
    delete db.settings.demo;
    return save().then(function (ok) { if (ok) toast('Demo data removed'); render(); });
  }

  // ---------- events ----------
  function removeRow(list, id) { sync().then(function () { db[list] = db[list].filter(function (x) { return x.id !== id; }); return save(); }).then(render); }
  // Fields the person changed; untouched ones must not write old values over another window's change.
  function changed(el) { return !!el && el.value !== el.defaultValue; }
  window.addEventListener('storage', function (ev) {
    if (ev.key === DRAFT_KEY && !ev.newValue && state.restoredAsIs) { // the same unfinished entry was saved or cleared in another window
      state.restored = ''; state.restoredAsIs = false;
      if (state.editId) state.parked = null; else { state.draft = null; if (route().page === 'entry') render(); }
    }
    if (ev.key === PING_KEY) catchUp();
    if (ev.key === 'usc-session-v1') { C.reread(); if (dlg.open) dlg.close(); render(); }
  });
  function catchUp() {
    sync().then(function (news) {
      if (!news) return;
      var ef = document.getElementById('entry-form'); if (ef) refreshToken(ef);
      // do not redraw under someone who is typing; their save picks the new data up
      if (route().page === 'history') { fillHistory(); return; }
      if (!dlg.open && ['entry', 'prices', 'settings'].indexOf(route().page) < 0) render();
    });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { catchUp(); checkRights(); lookForUpdate(); } });
  window.addEventListener('pageshow', function (ev) { if (ev.persisted) catchUp(); });
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-action]'); if (!t) return;
    var a = t.getAttribute('data-action'), id = t.getAttribute('data-id');
    var appEl = document.getElementById('app');
    if (!mayDo(a, id)) { toast('Only the Malik can do this'); return; }
    switch (a) {
      case 'open-nav': appEl.classList.add('nav-open'); break;
      case 'close-nav': appEl.classList.remove('nav-open'); break;
      case 'theme': setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); render(); break;
      case 'reset-entry': var wasEdit = !!state.editId; if (wasEdit) endEdit(); else { dropDraft(state.draft); state.draft = null; state.restored = ''; } if (wasEdit) location.hash = '#entry'; else render(); break;
      case 'del-entry': if (ask('Delete this entry?')) removeRow('entries', id); break;
      case 'del-production': removeRow('production', id); break;
      case 'del-payment': if (ask('Delete this payment?')) removeRow('payments', id); break;
      case 'del-expense': if (ask('Delete this expense?')) removeRow('expenses', id); break;
      case 'del-driver': if (ask('Delete this driver?')) removeRow('drivers', id); break;
      case 'del-material':
        var m = db.materials.find(function (x) { return x.name === t.getAttribute('data-name'); });
        if (!m) { render(); break; }
        if (db.entries.some(function (e) { return e.material === m.name; })) { toast(m.name + ' has sales entries and cannot be removed'); break; }
        if (ask('Remove ' + m.name + '?')) sync().then(function () { db.materials = db.materials.filter(function (x) { return x.name !== m.name; }); return save(); }).then(render); break;
      case 'add-material': materialDialog(); break;
      case 'add-production': productionDialog(); break;
      case 'add-expense': expenseDialog(); break;
      case 'receive': receiveDialog(t.getAttribute('data-party')); break;
      case 'edit-party': partyDialog(id); break;
      case 'more-fields':
        if (state.moreOpen) { state.moreOpen = false; document.getElementById('more-fields').classList.remove('open'); t.setAttribute('aria-expanded', 'false'); } else openMore();
        break;
      case 'merge-party': mergeDialog(t.getAttribute('data-party')); break;
      case 'use-party':
        var pf = t.closest('form'); pf.elements.party.value = t.getAttribute('data-name');
        if (pf.id === 'entry-form') { clearWarning(pf); updateEntryHints(); saveEntry(pf); } else pf.querySelector('button[type=submit]').click();
        break;
      case 'edit-driver': driverDialog(id); break;
      case 'day-prev': state.salesDate = addDays(state.salesDate, -1); render(); break;
      case 'day-next': state.salesDate = addDays(state.salesDate, 1); render(); break;
      case 'range':
        state.reportRange = t.getAttribute('data-range'); render(); break;
      case 'print': window.print(); break;
      case 'export-day': withExcel(exportDay); break;
      case 'export-report': withExcel(exportReport); break;
      case 'export-party': var of = t.getAttribute('data-party'); withExcel(function () { exportParty(of); }); break;
      case 'export-all': withExcel(exportAll); break;
      case 'template': withExcel(downloadTemplate); break;
      case 'import': fileMode = 'import'; fileInput.accept = '.xlsx,.xls,.csv'; fileInput.click(); break;
      case 'restore': fileMode = 'restore'; fileInput.accept = '.json'; fileInput.click(); break;
      case 'backup':
        sync().then(function () {
        downloadText(JSON.stringify(db, null, 1), 'StoneCrusher_Backup_' + today() + '.json');
        markBackup(); toast('Backup file made. Check it is in Downloads, then send a copy to WhatsApp or Drive.', 6000);
        var bl = document.getElementById('backup-line'); if (bl) bl.textContent = backupLine();
        if (route().page === 'dashboard') render();
        });
        break;
      case 'backup-later': writeSmall(BACKUP_KEY, Object.assign(readSmall(BACKUP_KEY) || {}, { later: today() })); render(); break;
      case 'demo': sync().then(loadDemo); break;
      case 'undemo': if (ask('Remove all demo data? Your own entries stay.')) sync().then(removeDemo); break;
      case 'wipe': if (ask('Delete ALL entries, customers, payments and expenses from this browser? Download a backup first if unsure.') && ask('This cannot be undone. Delete everything?')) replaceAll(defaults()).then(function (ok) { if (ok) { writeSmall(DRAFT_KEY, null); dropOldCopy(); state.draft = state.parked = null; state.restored = ''; toast('All data deleted'); } render(); }); break;
      case 'save-damaged': downloadText(damaged, 'StoneCrusher_Damaged_' + today() + '.json'); damagedKept = true; render(); break;
      case 'start-empty': if (ask('Start with an empty register? The damaged data will be removed from this device.')) replaceAll(defaults()).then(function (ok) { if (ok) dropOldCopy(); render(); }); break;
      case 'bring-back': t.disabled = true; bringBack(id); break;
      case 'history-more': hist.show += 40; fillHistory(); break;
      case 'new-version': t.disabled = true; useNewVersion(); break;
      case 'install': if (app.installer) { app.installer.prompt(); app.installer = null; } break;
      case 'lang': L.set(t.getAttribute('data-lang')); render(); break;
      case 'sign-out': if (ask('Log out from this phone? The register stays saved on it.')) { C.signOut(); loginNote = ''; render(); } break;
      case 'add-login': loginDialog(); break;
      case 'login-active':
        var on = !!t.getAttribute('data-on');
        if (on || ask('Stop the login of ' + t.getAttribute('data-name') + '?')) { t.disabled = true; C.setActive(id, on).then(function () { toast(on ? 'Login allowed again' : 'Login stopped'); loadMembers(); }, function (e) { t.disabled = false; toast(e.message, 6000); }); }
        break;
      case 'forgot':
        var lf = document.getElementById('login-form'), le = lf.querySelector('[data-err]'), mail = lf.elements.login.value.trim();
        if (mail.indexOf('@') < 0) { le.textContent = 'Write your email above first'; break; }
        C.resetPassword(mail).then(function () { le.textContent = 'If this email is registered, a reset email has been sent.'; }, function (e) { le.textContent = e.code === 'EMAIL_NOT_FOUND' ? 'If this email is registered, a reset email has been sent.' : e.message; });
        break;
      case 'old-copy': downloadText(localStorage.getItem(STORE_KEY), 'StoneCrusher_BeforeUpdate.json'); break;
      case 'retry-open': location.reload(); break;
      case 'no-store':
        var seen = defaults();
        try { seen = normalise(parseData(localStorage.getItem(STORE_KEY))); } catch (e) { /* nothing readable: show an empty register */ }
        adopt({ recs: toRecords(seen), seq: 0 }); openError = ''; noStore = loaded = true; render(); break;
    }
  });
  document.addEventListener('change', function (ev) {
    if (ev.target.hasAttribute && ev.target.hasAttribute('data-show-password')) { ev.target.closest('form').elements.password.type = ev.target.checked ? 'text' : 'password'; return; }
    if (ev.target.name === 'histAll') { hist.all = !!ev.target.value; hist.show = 40; fillHistory(); return; }
    var b = ev.target.getAttribute && ev.target.getAttribute('data-bind');
    if (b) { state[b] = ev.target.value; if (b.indexOf('report') === 0) state.reportRange = ''; if (b === 'reportFrom' && state.reportTo < state.reportFrom) state.reportTo = state.reportFrom; if (b === 'reportTo' && state.reportFrom > state.reportTo) state.reportFrom = state.reportTo; render(); return; }
    if (ev.target.form && ev.target.form.id === 'entry-form') {
      touched(ev.target);
      if (ev.target.name === 'material') { state.draft.rateSet = false; ev.target.form.elements.rate.value = rateOf(ev.target.value) || ''; }
      if (ev.target.name === 'date') { updateEntryHints(); keepDraft(); var y = window.scrollY; render(); window.scrollTo(0, y); return; }
      updateEntryHints(); keepDraft();
    }
  });
  function touched(el) {
    if (el.name === 'date' || el.name === 'time') state.draft.timeSet = true;
    if (el.name === 'rate') state.draft.rateSet = true;
    if (el.name === 'token') state.draft.tokenSet = true;
    clearWarning(el.form);
  }
  document.addEventListener('input', function (ev) {
    if (ev.target.name === 'histFind') { hist.find = ev.target.value; hist.show = 40; clearTimeout(hist.wait); hist.wait = setTimeout(fillHistory, 250); return; }
    if (ev.target.form && ev.target.form.id === 'entry-form') {
      touched(ev.target);
      if (ev.target.name === 'vehicle') { var known = db.drivers.find(function (d) { return d.vehicle === ev.target.value.toUpperCase().replace(/\s+/g, ''); }); if (known && !ev.target.form.elements.driver.value) ev.target.form.elements.driver.value = known.name; }
      var fld = ev.target.closest('.usc-field'); if (fld) fld.classList.remove('is-error');
      updateEntryHints(); keepDraft();
    }
  });
  document.addEventListener('submit', function (ev) {
    var f = ev.target;
    if (f.id === 'login-form') {
      ev.preventDefault();
      var btn = f.querySelector('[type=submit]'), out = f.querySelector('[data-err]');
      if (btn.disabled) return;
      if (!f.elements.login.value.trim() || !f.elements.password.value) { out.textContent = 'Write your ID and password'; return; }
      btn.disabled = true; btn.textContent = 'Checking…'; out.textContent = '';
      C.signIn(f.elements.login.value, f.elements.password.value).then(function () { loginNote = ''; location.hash = '#dashboard'; render(); }, function (e) { btn.disabled = false; btn.textContent = 'Log in'; out.textContent = e.message; });
      return;
    }
    if ((f.id === 'price-form' || f.id === 'settings-form') && !isMalik()) { ev.preventDefault(); toast('Only the Malik can do this'); return; }
    if (f.id === 'entry-form') { ev.preventDefault(); saveEntry(f); }
    if (f.id === 'price-form') {
      ev.preventDefault();
      var wrong = Array.prototype.find.call(f.querySelectorAll('input'), function (x) { return x.value.trim() && !isNumber(x.name.indexOf('open-') === 0 ? x.value.trim().replace(/^-/, '') : x.value); });
      if (wrong) { toast('NOT SAVED — "' + wrong.value + '" is not a correct number', 6000); wrong.focus(); return; }
      var edits = {};
      f.querySelectorAll('[data-name]').forEach(function (b, i) { edits[b.getAttribute('data-name')] = [f.elements['rate-' + i], f.elements['open-' + i]]; });
      sync().then(function () {
      db.materials.forEach(function (m) {
        var el = edits[m.name] || [];
        if (changed(el[0])) m.rate = num(el[0].value);
        if (changed(el[1])) m.opening = num(el[1].value);
      });
      // bill sales saved (or imported) before a rate existed get priced now, like the Excel register's formula
      var priced = 0;
      db.entries.forEach(function (e) { var r = rateOf(e.material); if (isCredit(e) && !e.amount && r) { e.rate = r; e.amount = round2(e.weight * r); priced++; } });
      return save().then(function (ok) { if (ok) toast('Prices saved' + (priced ? ' — ' + priced + ' unpriced bill sales updated' : '')); render(); });
      });
    }
    if (f.id === 'settings-form') {
      ev.preventDefault();
      sync().then(function () {
      ['company', 'tagline', 'address', 'gstin', 'phone', 'user'].forEach(function (k) { if (f.elements[k] && changed(f.elements[k])) db.settings[k] = f.elements[k].value.trim(); });
      if (changed(f.elements.nextToken)) db.nextToken = Math.max(1, parseInt(f.elements.nextToken.value, 10) || db.nextToken);
      return save().then(function (ok) { if (ok) toast('Settings saved'); render(); });
      });
    }
  });

  function afterRender(r) {
    if (r.page === 'entry' && document.getElementById('entry-form')) updateEntryHints();
    if (r.page === 'prices' && !isMalik()) document.querySelectorAll('#price-form input').forEach(function (x) { x.readOnly = true; });
    window.scrollTo(0, 0);
  }

  // ---------- theme, print, toast ----------
  function setTheme(t) { document.documentElement.setAttribute('data-theme', t); try { localStorage.setItem(THEME_KEY, t); } catch (e) { /* ignore */ } }
  var printTheme = null;
  window.addEventListener('beforeprint', function () { printTheme = document.documentElement.getAttribute('data-theme'); document.documentElement.setAttribute('data-theme', 'light'); });
  window.addEventListener('afterprint', function () { if (printTheme) document.documentElement.setAttribute('data-theme', printTheme); });
  var toastTimer;
  function toast(msg, ms) {
    var el = document.getElementById('toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || 3000);
  }

  try { var saved = localStorage.getItem(THEME_KEY); if (saved) document.documentElement.setAttribute('data-theme', saved); } catch (e) { /* ignore */ }
  device = (readSmall(DEVICE_KEY) || {}).id || uid(); writeSmall(DEVICE_KEY, { id: device });
  window.addEventListener('hashchange', render);
  render();
  openRegister().then(measureStorage).catch(function (e) { openError = (e && (e.message || e.name)) || 'Unknown error'; }).then(function () { if (loaded) { restoreDraft(); state.salesDate = currentRegDate(); } render(); checkRights(); });
  startOffline();
  window.addEventListener('online', checkRights);
  setInterval(checkRights, 10 * 60 * 1000);
  // keep the shift badge honest across 7 AM / 7 PM
  setInterval(function () { var f = document.getElementById('entry-form'); if (f && ['date', 'time'].indexOf((document.activeElement || {}).name) < 0) refreshClock(f); }, 20 * 1000);
  setInterval(function () { var b = document.querySelector('.topbar .usc-badge'); if (b && !document.querySelector('dialog[open]') && route().page === 'dashboard') render(); }, 5 * 60 * 1000);
})();
