/* Login and rights, through Firebase's web addresses (no library to download).
   A person logs in once with internet; after that the app also opens without it. */
(function () {
  'use strict';
  var CFG = window.USC_CLOUD_CONFIG || {}, KEY = 'usc-session-v1';
  var AUTH = CFG.authHost || 'https://identitytoolkit.googleapis.com';
  var TOKEN = CFG.tokenHost || 'https://securetoken.googleapis.com';
  var DOCS = (CFG.dbHost || 'https://firestore.googleapis.com') + '/v1/projects/' + CFG.projectId + '/databases/(default)/documents';
  var session = read();

  function read() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { return null; } }
  function keep(s) {
    session = s;
    try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch (e) { /* stays logged in only until the app closes */ }
  }
  function fail(code, message) { var e = new Error(message); e.code = code; return e; }
  var MESSAGES = {
    INVALID_LOGIN_CREDENTIALS: 'Wrong ID or password', INVALID_PASSWORD: 'Wrong ID or password', EMAIL_NOT_FOUND: 'Wrong ID or password',
    INVALID_EMAIL: 'This ID is not written correctly', USER_DISABLED: 'This login has been stopped',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many wrong tries. Wait a few minutes and try again',
    EMAIL_EXISTS: 'This ID is already taken. Choose another', WEAK_PASSWORD: 'Password must have at least 6 letters or numbers'
  };
  function call(url, options) {
    var stop = window.AbortController ? new AbortController() : null, timer = stop && setTimeout(function () { stop.abort(); }, 20000);
    return fetch(url, Object.assign({ signal: stop ? stop.signal : undefined }, options)).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (body) {
        clearTimeout(timer);
        if (r.ok) return body;
        var code = String((body.error && (body.error.message || body.error.status)) || r.status).split(' ')[0], status = body.error && body.error.status;
        throw fail(r.status === 403 || status === 'PERMISSION_DENIED' ? 'DENIED' : r.status === 404 ? 'NOT_FOUND' : r.status >= 500 ? 'OFFLINE' : code, MESSAGES[code] || 'The server refused: ' + code);
      });
    }, function () { clearTimeout(timer); throw fail('OFFLINE', 'No internet. Check the connection and try again'); });
  }
  function post(url, data) { return call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); }

  // A munshi may have a plain ID such as "ramesh" instead of an email. ".invalid" can never belong to anyone.
  function toEmail(login) { var v = String(login).trim().toLowerCase(); return v.indexOf('@') < 0 ? v + '@munshi.invalid' : v; }

  function idToken() {
    if (!session) return Promise.reject(fail('SIGNED_OUT', 'Please log in'));
    if (session.token && session.until > Date.now() + 60000) return Promise.resolve(session.token);
    var asked = session;
    return call(TOKEN + '/v1/token?key=' + encodeURIComponent(CFG.apiKey), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(session.refresh) }).then(function (r) {
      if (session === asked) keep(Object.assign({}, session, { token: r.id_token, refresh: r.refresh_token, until: Date.now() + r.expires_in * 1000 }));
      return r.id_token;
    }, function (e) {
      if (/^(TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN)$/.test(e.code)) e.code = 'SIGNED_OUT';
      throw e;
    });
  }
  function docs(path, method, fields) {
    return idToken().then(function (t) {
      return call(DOCS + path, { method: method || 'GET', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: fields ? JSON.stringify({ fields: fields }) : undefined });
    });
  }
  function toMember(d) {
    var f = d.fields || {}, s = function (k) { return f[k] ? f[k].stringValue || '' : ''; };
    return { uid: d.name.split('/').pop(), name: s('name'), login: s('login'), role: s('role'), active: !!(f.active && f.active.booleanValue) };
  }
  function memberFields(m) { return { name: { stringValue: m.name }, login: { stringValue: m.login }, role: { stringValue: m.role }, active: { booleanValue: m.active } }; }
  function createMember(uid, m) { return docs('/members/' + uid + '?currentDocument.exists=false', 'PATCH', memberFields(m)); }

  window.USCCloud = {
    enabled: !!(CFG.apiKey && CFG.projectId),
    session: function () { return session; },
    reread: function () { session = read(); return session; },
    signIn: function (login, password) {
      var email = toEmail(login);
      return post(AUTH + '/v1/accounts:signInWithPassword?key=' + encodeURIComponent(CFG.apiKey), { email: email, password: password, returnSecureToken: true }).then(function (r) {
        // not kept on the device until the server has confirmed the person's rights
        session = { uid: r.localId, login: String(login).trim(), token: r.idToken, refresh: r.refreshToken, until: Date.now() + r.expiresIn * 1000 };
        return docs('/members/' + r.localId).then(toMember, function (e) {
          if (e.code !== 'NOT_FOUND') throw e;
          var me = { name: String(login).trim().split('@')[0], login: String(login).trim(), role: 'malik', active: true };
          return createMember(r.localId, me).then(function () { return me; }, function (e2) { throw e2.code === 'DENIED' ? fail('NO_RIGHTS', 'This login is not added to the register. Ask the Malik') : e2; });
        });
      }).then(function (m) {
        if (!m.active) throw fail('STOPPED', 'The Malik has stopped this login');
        keep(Object.assign({}, session, { name: m.name, role: m.role }));
        return session;
      }).catch(function (e) { keep(null); throw e; });
    },
    signOut: function () { keep(null); },
    // Asks the server whether this person may still use the app. Resolves '' or the reason they may not.
    recheck: function () {
      if (!session) return Promise.resolve('');
      var uid = session.uid;
      return docs('/members/' + uid).then(toMember).then(function (m) {
        if (!session || session.uid !== uid) return '';
        if (!m.active) { keep(null); return 'The Malik has stopped this login'; }
        if (m.role !== session.role || m.name !== session.name) keep(Object.assign({}, session, { role: m.role, name: m.name }));
        return '';
      }).catch(function (e) {
        if (e.code === 'SIGNED_OUT' || e.code === 'NOT_FOUND') { keep(null); return 'Please log in again'; }
        return ''; // no internet: carry on with the rights last confirmed
      });
    },
    resetPassword: function (email) { return post(AUTH + '/v1/accounts:sendOobCode?key=' + encodeURIComponent(CFG.apiKey), { requestType: 'PASSWORD_RESET', email: String(email).trim() }); },
    members: function () { return docs('/members?pageSize=100').then(function (r) { return (r.documents || []).map(toMember); }); },
    addMember: function (m, password) {
      return post(AUTH + '/v1/accounts:signUp?key=' + encodeURIComponent(CFG.apiKey), { email: toEmail(m.login), password: password, returnSecureToken: true })
        .then(function (r) { return createMember(r.localId, { name: m.name, login: m.login, role: m.role, active: true }); });
    },
    setActive: function (uid, on) { return docs('/members/' + uid + '?updateMask.fieldPaths=active&currentDocument.exists=true', 'PATCH', { active: { booleanValue: on } }); }
  };
})();
