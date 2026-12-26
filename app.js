/* Proven Portal — interfaz. Todo el texto de usuarios se inserta como texto (nunca HTML). */
(function () {
  'use strict';
  const API = window.API;
  const root = document.getElementById('app');

  /* ---------- utilidades DOM ---------- */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    const late = [];
    if (attrs) for (const k of Object.keys(attrs)) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') late.push([k, v]);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (let i = 2; i < arguments.length; i++) add(el, arguments[i]);
    late.forEach(([k, v]) => { el[k] = v; });
    return el;
  }
  /* replaceChildren crudo convierte null en el texto "null"; esto lo filtra. */
  function fill(el, ...kids) { while (el.firstChild) el.removeChild(el.firstChild); kids.forEach((k) => add(el, k)); return el; }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach((x) => add(el, x)); return; }
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  const ICONS = {
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    send: '<path d="M4 12l16-8-6 16-3-7z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    edit: '<path d="M4 20h4l11-11-4-4L4 16z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    pin: '<path d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/>',
    down: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  };
  function ico(n, s) {
    const e = h('span', { class: 'ico', 'aria-hidden': 'true' });
    e.innerHTML = '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[n] || '') + '</svg>';
    return e;
  }
  const spin = () => h('div', { class: 'spin', role: 'status', 'aria-label': 'loading' });
  const ini = (n) => (String(n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('') || '?').toUpperCase();
  const safeUrl = (u) => (/^(https?:|data:image\/|blob:)/.test(u) ? u : '#');

  /* ---------- estado ---------- */
  function getLang() {
    try { const v = localStorage.getItem('pp_lang'); if (v === 'es' || v === 'en') return v; } catch (e) { /* ok */ }
    return (navigator.language || 'es').toLowerCase().startsWith('en') ? 'en' : 'es';
  }
  const S = { lang: getLang(), user: null, me: null, tab: null, projectId: null, ptab: 'feed', authTab: 'in', recovery: false, timers: [], ts: { mode: 'week', anchor: new Date(), person: '', project: '' }, rc: { anchor: new Date(), project: '' } };
  const t = (k, v) => window.t(S.lang, k, v);
  const setLang = (l) => { S.lang = l; try { localStorage.setItem('pp_lang', l); } catch (e) { /* ok */ } render(); };
  const clearTimers = () => { S.timers.forEach(clearInterval); S.timers = []; };
  const isStaff = () => !!S.me && (S.me.is_admin || S.me.is_office);
  const isAdmin = () => !!S.me && S.me.is_admin;
  const isFinance = () => !!S.me && (S.me.is_admin || S.me.is_finance);
  const isViewer = () => !!S.me && (S.me.is_admin || S.me.is_office || S.me.is_finance);

  /* ---------- formato ---------- */
  const loc = () => (S.lang === 'es' ? 'es-US' : 'en-US');
  const fDate = (d, o) => new Intl.DateTimeFormat(loc(), o || { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(d));
  const fTime = (d) => new Intl.DateTimeFormat(loc(), { hour: 'numeric', minute: '2-digit' }).format(new Date(d));
  const fDT = (d) => fDate(d) + ' · ' + fTime(d);
  const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(n) || 0);
  const hm = (min) => { const m = Math.max(0, Math.round(min)); return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm'; };
  const pad = (n) => String(n).padStart(2, '0');
  const dkey = (d) => { const x = new Date(d); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
  const toLocalInput = (iso) => { if (!iso) return ''; const x = new Date(iso); return dkey(x) + 'T' + pad(x.getHours()) + ':' + pad(x.getMinutes()); };
  const fromLocalInput = (v) => (v ? new Date(v).toISOString() : null);
  const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const weekStart = (d) => { const x = startOfDay(d); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); return x; };
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const mapsUrl = (a) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a);

  function entryMin(e, nowMs) {
    const now = nowMs || Date.now(); const end = e.clock_out ? +new Date(e.clock_out) : now;
    let m = (end - +new Date(e.clock_in)) / 60000;
    (e.breaks || []).forEach((b) => { m -= ((b.end_at ? +new Date(b.end_at) : end) - +new Date(b.start_at)) / 60000; });
    return Math.max(0, m);
  }
  function breakMin(e, nowMs) {
    const now = nowMs || Date.now(); const end = e.clock_out ? +new Date(e.clock_out) : now;
    return (e.breaks || []).reduce((s, b) => s + ((b.end_at ? +new Date(b.end_at) : end) - +new Date(b.start_at)) / 60000, 0);
  }
  function download(name, text) {
    const a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' })), download: name });
    document.body.append(a); a.click(); a.remove();
  }
  const csvCell = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';

  /* ---------- toast / modal / confirm ---------- */
  /* Un aviso bueno puede irse solo; un error no. Si el mensaje se
     desvanece antes de que alcances a leerlo, no sirve de nada: uno sabe
     que algo falló y no qué. Los errores se quedan hasta que los cierres,
     y su texto se puede seleccionar para copiarlo. */
  function toast(msg, bad) {
    const el = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: bad ? 'alert' : 'status' },
      h('span', null, msg),
      bad ? h('button', { class: 'tx', type: 'button', 'aria-label': t('close') }, '×') : null);
    document.body.append(el);
    setTimeout(() => el.classList.add('show'), 10);
    const cerrar = () => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); };
    if (bad) el.querySelector('.tx').addEventListener('click', cerrar);
    else setTimeout(cerrar, 3200);
  }
  function errText(e) {
    const m = String((e && e.message) || e || '');
    const map = { 'Invalid login credentials': 'err_login', 'User already registered': 'err_exists', already_clocked_in: 'err_clocked', not_member: 'err_member', full: 'err_full', closed: 'err_closed', no_access: 'err_access' };
    for (const k of Object.keys(map)) if (m.indexOf(k) >= 0) return t(map[k]);
    if (/at least \d+ char/i.test(m)) return t('err_pw');
    if (/rate limit/i.test(m)) return t('err_rate');
    return m || t('err_generic');
  }
  function modal(title, content, opts) {
    const prevFocus = document.activeElement;
    const ov = h('div', { class: 'ovl' });
    const box = h('div', { class: 'modal' + (opts && opts.wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
    const close = () => { ov.remove(); document.removeEventListener('keydown', onKey); if (prevFocus && prevFocus.focus) prevFocus.focus(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    box.append(h('div', { class: 'mh' }, h('h3', null, title), h('button', { class: 'ib', type: 'button', 'aria-label': t('close'), onclick: close }, ico('x'))), content);
    ov.append(box); ov.addEventListener('mousedown', (e) => { if (e.target === ov) close(); });
    document.addEventListener('keydown', onKey); document.body.append(ov);
    const f = box.querySelector('input,select,textarea'); if (f) f.focus();
    return { close, box };
  }
  function askConfirm(msg, okLabel) {
    return new Promise((res) => {
      let m;
      const done = (v) => { m.close(); res(v); };
      m = modal(t('confirm'), h('div', { class: 'mb' }, h('p', null, msg), h('div', { class: 'acts' },
        h('button', { class: 'btn ghost', type: 'button', onclick: () => done(false) }, t('cancel')),
        h('button', { class: 'btn danger', type: 'button', onclick: () => done(true) }, okLabel || t('delete')))));
    });
  }
  /* Texto bilingüe guardado en la base: usa la columna _en cuando el portal
     está en inglés y hay traducción; si no, cae al español. */
  const L = (row, f) => {
    if (!row) return '';
    if (S.lang === 'en') { const v = row[f + '_en']; if (v && String(v).trim()) return v; }
    return row[f] == null ? '' : row[f];
  };
  const field = (label, input, hint) => h('label', { class: 'fld' }, h('span', null, label), input, hint ? h('small', null, hint) : null);
  function busy(btn, on) { if (!btn) return; btn.disabled = !!on; btn.classList.toggle('busy', !!on); }
  async function run(btn, fn) {
    busy(btn, true);
    try { await fn(); } catch (e) { console.warn(e); toast(errText(e), true); } finally { busy(btn, false); }
  }
  const chip = (txt, cls) => h('span', { class: 'chip ' + (cls || '') }, txt);
  const statusChip = (s) => chip(t('st_' + s), s === 'active' || s === 'approved' || s === 'open' ? 'ok' : s === 'paused' || s === 'submitted' || s === 'pending' ? 'warn' : s === 'rejected' || s === 'disabled' ? 'bad' : 'mut');
  const empty = (txt, sub) => h('div', { class: 'empty' }, h('p', null, txt), sub ? h('small', null, sub) : null);
  const switchEl = (checked, onchange, label) => h('label', { class: 'sw', title: label || '' }, h('input', { type: 'checkbox', checked: !!checked, 'aria-label': label || '', onchange: (e) => onchange(e.target.checked, e.target) }), h('span'));

  /* ---------- render raíz ---------- */
  function render() {
    clearTimers(); fill(root);
    document.documentElement.lang = S.lang;
    document.title = t('title');
    if (!API.live) root.append(demoBar());
    if (S.recovery) { root.append(recoveryView()); return; }
    if (!S.me) { root.append(authView()); return; }
    if (S.me.status !== 'approved') { root.append(gateView()); return; }
    if (irAInicioPropio()) return;
    root.append(shell());
  }
  /* Inicio propio. Es solo presentacion: dice en que pantalla aterriza
     cada quien, no cambia lo que puede ver ni hacer. Si la preferencia
     no esta, no pasa nada y entra al portal de siempre.

     perms.inicio = 'obra'   -> obra.html
     perms.inicio = 'panel'  -> panel.html
     sin la llave, o 'portal' -> el portal completo, como hoy

     El enlace "portal completo" trae ?completo=1 y desde ahi no se
     vuelve a desviar en toda la sesion, para que nadie quede rebotando. */
  let yaDesvio = false, hashUsado = false;
  function irAInicioPropio() {
    if (yaDesvio || !API.live) return false;
    const destino = { obra: 'obra.html', panel: 'panel.html' }[(S.me.perms || {}).inicio];
    if (!destino) return false;
    try {
      if (new URLSearchParams(location.search).has('completo')) { sessionStorage.setItem('ps-completo', '1'); return false; }
      if (sessionStorage.getItem('ps-completo')) return false;
    } catch (e) { /* sin sessionStorage, se desvia igual */ }
    yaDesvio = true;
    location.replace(destino);
    return true;
  }
  function demoBar() {
    return h('div', { class: 'demo' }, h('b', null, t('demo_title')), ' ', t('demo_text'),
      h('button', { class: 'lnk', type: 'button', onclick: async () => { if (await askConfirm(t('demo_reset_q'), t('demo_reset'))) { API._reset(); S.me = null; S.user = null; S.tab = null; S.projectId = null; render(); } } }, t('demo_reset')));
  }
  function langToggle() {
    return h('div', { class: 'lang', role: 'group', 'aria-label': 'Language' },
      ['es', 'en'].map((l) => h('button', { type: 'button', class: S.lang === l ? 'on' : '', 'aria-pressed': S.lang === l ? 'true' : 'false', onclick: () => setLang(l) }, l.toUpperCase())));
  }

  /* ---------- autenticación ---------- */
  function authView() {
    const err = h('p', { class: 'err', role: 'alert' });
    const wrap = h('div', { class: 'auth' });
    const brand = h('div', { class: 'brand' }, h('img', { src: 'logo-blanco.png', alt: 'Proven Solutions', class: 'logo' }),
      h('h1', null, t('brand_h')), h('p', null, t('brand_p')),
      h('ul', null, h('li', null, ico('pin', 16), t('b1')), h('li', null, ico('receipt', 16), t('b2')), h('li', null, ico('clock', 16), t('b3'))));
    const card = h('div', { class: 'acard' });
    const top = h('div', { class: 'atop' }, langToggle());
    card.append(top);
    if (S.authTab === 'sent') {
      card.append(h('div', { class: 'sent' }, h('div', { class: 'okc' }, ico('check', 26)), h('h2', null, t('sent_h')), h('p', null, t('sent_p')),
        h('button', { class: 'btn', type: 'button', onclick: () => { S.authTab = 'in'; render(); } }, t('back_login'))));
    } else {
      card.append(h('div', { class: 'tabs2', role: 'tablist' },
        ['in', 'up'].map((k) => h('button', { type: 'button', role: 'tab', 'aria-selected': S.authTab === k ? 'true' : 'false', class: S.authTab === k ? 'on' : '', onclick: () => { S.authTab = k; render(); } }, t(k === 'in' ? 'tab_in' : 'tab_up')))));
      if (S.authTab === 'in') {
        const email = h('input', { type: 'email', required: true, autocomplete: 'username', placeholder: 'name@email.com' });
        const pw = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
        const btn = h('button', { class: 'btn', type: 'submit' }, t('login'));
        card.append(h('form', { class: 'frm', onsubmit: async (e) => {
          e.preventDefault(); err.textContent = ''; busy(btn, true);
          try { await API.signIn(email.value.trim(), pw.value); S.user = await API.session(); S.me = await API.myProfile(); S.tab = null; S.projectId = null; render(); }
          catch (x) { err.textContent = errText(x); busy(btn, false); }
        } }, field(t('email'), email), field(t('password'), pw), err, btn,
        h('button', { class: 'lnk', type: 'button', onclick: async () => {
          if (!email.value.trim()) { err.textContent = t('reset_need'); return; }
          try { await API.reset(email.value.trim()); toast(t('reset_sent')); } catch (x) { err.textContent = errText(x); }
        } }, t('forgot'))));
        if (API.live) card.append(h('small',{class:'hint'},'Proven · F1.1 · Integridad 4'));
        if (!API.live) card.append(h('p', { class: 'hint' }, t('demo_creds')));
      } else {
        const f = { name: h('input', { required: true, autocomplete: 'name' }), phone: h('input', { type: 'tel', required: true, autocomplete: 'tel', placeholder: '(555) 555-5555' }),
          email: h('input', { type: 'email', required: true, autocomplete: 'email' }), pw: h('input', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }) };
        let grp = 'gigs';
        const radios = ['gigs', 'crew'].map((g) => h('label', { class: 'rad' }, h('input', { type: 'radio', name: 'grp', value: g, checked: g === grp, onchange: () => { grp = g; } }), h('span', null, t('grp_' + g))));
        const btn = h('button', { class: 'btn', type: 'submit' }, t('send_req'));
        card.append(h('form', { class: 'frm', onsubmit: async (e) => {
          e.preventDefault(); err.textContent = ''; busy(btn, true);
          try { await API.signUp({ email: f.email.value.trim(), password: f.pw.value, full_name: f.name.value.trim(), phone: f.phone.value.trim(), grp, lang: S.lang }); S.authTab = 'sent'; render(); }
          catch (x) { err.textContent = errText(x); busy(btn, false); }
        } }, field(t('full_name'), f.name), field(t('phone'), f.phone), field(t('email'), f.email), field(t('password'), f.pw, t('pw_hint')),
        h('fieldset', { class: 'grp' }, h('legend', null, t('i_am')), radios), err, btn, h('p', { class: 'hint' }, t('approval_note'))));
      }
    }
    wrap.append(brand, card); return wrap;
  }
  function gateView() {
    const st = S.me.status;
    return h('div', { class: 'auth' }, h('div', { class: 'brand' }, h('img', { src: 'logo-blanco.png', alt: 'Proven Solutions', class: 'logo' })),
      h('div', { class: 'acard' }, h('div', { class: 'atop' }, langToggle()), h('div', { class: 'sent' },
        h('div', { class: 'okc ' + (st === 'pending' ? 'wait' : 'no') }, ico(st === 'pending' ? 'clock' : 'x', 26)),
        h('h2', null, t('gate_' + st + '_h')), h('p', null, t('gate_' + st + '_p')),
        h('div', { class: 'acts' }, st === 'pending' ? h('button', { class: 'btn ghost', type: 'button', onclick: async (e) => run(e.currentTarget, async () => { S.me = await API.myProfile(); render(); }) }, t('check_again')) : null,
          h('button', { class: 'btn', type: 'button', onclick: signOut }, t('logout'))))));
  }
  function recoveryView() {
    const pw = h('input', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }); const err = h('p', { class: 'err' });
    return h('div', { class: 'auth' }, h('div', { class: 'brand' }, h('img', { src: 'logo-blanco.png', alt: 'Proven Solutions', class: 'logo' })),
      h('div', { class: 'acard' }, h('form', { class: 'frm', onsubmit: async (e) => { e.preventDefault(); try { await API.setPassword(pw.value); S.recovery = false; S.user = await API.session(); S.me = await API.myProfile(); toast(t('pw_updated')); render(); } catch (x) { err.textContent = errText(x); } } },
        h('h2', null, t('new_pw')), field(t('password'), pw, t('pw_hint')), err, h('button', { class: 'btn', type: 'submit' }, t('save')))));
  }
  /* Cualquiera puede cambiar su propia clave estando adentro. Antes solo
     se podia por el correo de recuperacion, y cuando ese correo no llega,
     la persona queda encerrada afuera de su propio portal. */
  function changePw() {
    const pw = h('input', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' });
    const pw2 = h('input', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' });
    const err = h('p', { class: 'err', role: 'alert' });
    const btn = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const form = h('form', { class: 'frm', onsubmit: async (e) => {
      e.preventDefault(); err.textContent = '';
      if (pw.value !== pw2.value) { err.textContent = t('pw_nomatch'); return; }
      busy(btn, true);
      try { await API.setPassword(pw.value); m.close(); toast(t('pw_updated')); }
      catch (x) { err.textContent = errText(x); busy(btn, false); }
    } }, field(t('new_pw'), pw, t('pw_hint')), field(t('pw_again'), pw2), err, btn);
    const m = modal(t('change_pw'), form);
    setTimeout(() => pw.focus(), 60);
  }

  async function signOut() { try { await API.signOut(); } catch (e) { /* ok */ } S.me = null; S.user = null; S.tab = null; S.projectId = null; S.authTab = 'in'; render(); }

  /* ---------- estructura principal ---------- */
  function tabsFor() {
    if (isAdmin()) return ['cmd', 'projects', 'nelly', 'attendance', 'finance', 'crm', 'content', 'receipts', 'shifts', 'docs', 'pay'];
    /* Contenido es su propio interruptor, no viene pegado a Oficina ni a
       Finanzas: quien publica no tiene por que ver los numeros. */
    const can = S.me.perms || {};
    const cont = can.content ? ['content'] : [];
    /* Nelly tambien es su propio interruptor: emite documentos con numero
       y eso no se le da a alguien por el cargo que tenga, se le da a dedo. */
    const nel = can.nelly ? ['nelly'] : [];
    if (S.me.is_office) return ['projects', 'attendance'].concat(nel, cont, ['receipts', 'finance', 'shifts', 'docs']);
    if (S.me.is_finance) return ['finance'].concat(nel, ['receipts', 'projects', 'attendance'], cont);
    return ['projects', 'clock', 'shifts', 'docs', 'pay'].filter((k) => can[k]).concat(nel, cont);
  }
  function shell() {
    // Proven GIGs remains dormant until launch; hide its Shifts navigation only.
    const tabs = tabsFor().filter((tab) => tab !== 'shifts');
    /* Un enlace como ./?completo=1#finance abre directo esa pestana. Se
       lee una sola vez: despues manda lo que la persona toque. */
    if (!hashUsado) {
      hashUsado = true;
      const pedida = (location.hash || '').replace('#', '');
      if (pedida && tabs.indexOf(pedida) >= 0) S.tab = pedida;
    }
    if (!S.tab || tabs.indexOf(S.tab) < 0) S.tab = tabs[0] || null;
    const main = h('main', { id: 'main', tabindex: '-1' });
    const nav = h('nav', { class: 'nav', 'aria-label': 'Main' }, tabs.map((k) => h('button', { type: 'button', 'data-k': k, class: S.tab === k ? 'on' : '', 'aria-current': S.tab === k ? 'page' : null, onclick: () => { S.tab = k; S.projectId = null; S.ptab = 'feed'; render(); } }, t('tab_' + k))));
    const head = h('header', { class: 'top' }, h('div', { class: 'topin' }, h('img', { src: 'logo-blanco.png', alt: 'Proven Solutions', class: 'logo' }),
      h('div', { class: 'who' }, langToggle(), h('span', { class: 'me' }, h('span', { class: 'av' }, ini(S.me.full_name)), h('span', { class: 'nm' }, S.me.full_name),
        isAdmin() ? chip('Admin', 'gold') : S.me.is_office ? chip(t('office'), 'gold') : null),
      h('button', { class: 'lnk light', type: 'button', onclick: changePw }, t('change_pw')),
      h('button', { class: 'lnk light', type: 'button', onclick: signOut }, t('logout')))), tabs.length ? nav : null, isViewer() ? null : h('div', { class: 'nav', 'aria-label': 'Obra' }, h('a', { href: 'obra.html', class: 'lnk light', style: 'padding:10px 14px;display:inline-block' }, 'Obra de hoy')), (isAdmin() || S.me.is_office || S.me.is_finance) ? h('div', { class: 'nav', 'aria-label': 'Herramientas operativas' }, h('a', { href: 'obra.html', class: 'lnk light', style: 'padding:10px 14px;display:inline-block' }, 'Obra de hoy'), h('a', { href: 'bitacora.html', class: 'lnk light', style: 'padding:10px 14px;display:inline-block' }, 'Bitácora diaria'), h('a', { href: 'nomina.html', class: 'lnk light', style: 'padding:10px 14px;display:inline-block' }, 'Nómina operativa')) : null);
    const frag = h('div', { class: 'shell' }, head, main);
    if (!tabs.length) main.append(empty(t('no_modules'), t('no_modules_sub')));
    else showTab(main);
    return frag;
  }
  function showTab(main) {
    fill(main, spin());
    const v = { cmd: viewCmd, projects: viewProjects, attendance: viewAttendance, receipts: viewReceipts, shifts: viewShifts, docs: viewDocs, pay: viewPay, clock: viewClock, finance: viewFinance, crm: viewCrm, content: viewContent,
      nelly: (m) => (window.NELLY ? window.NELLY.view(m) : fill(m, empty('Nelly', 'nelly.js no cargó'))) }[S.tab];
    Promise.resolve(v(main)).catch((e) => { console.warn(e); fill(main, empty(t('err_generic'), errText(e))); });
  }
  const refresh = () => { const m = document.getElementById('main'); if (m) showTab(m); };
  const secH = (title, right) => h('div', { class: 'sech' }, h('h2', null, title), right || null);

  /* ============================ PROYECTOS ============================ */
  const weekKey = (d) => 'W' + dkey(weekStart(d));
  const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / 864e5);
  const pointItems = (items) => items.filter(s => String(s.notes || '').startsWith('POINTS_V1|'));
  const pointData = s => { try { return JSON.parse(String(s.notes).slice('POINTS_V1|'.length)); } catch(e) { return {}; } };
  const onceItems = (items) => {
    const pointRows = pointItems(items);
    if (pointRows.length) return pointRows;
    return items.filter(s => s.cadence === 'once' && (s.kind || 'phase') === 'phase');
  };
  const todoItems = (items) => items.filter(s => (s.kind || 'phase') === 'todo' && !String(s.notes || '').startsWith('POINTS_V1|'));

  // Unified summaries are never copied into local storage. Operational users keep their scope access.
  const hasValue=n=>(typeof n==='number'||typeof n==='string'&&n.trim()!=='')&&Number.isFinite(Number(n));
  const verifiedMoney=n=>hasValue(n)?money(n):'Sin verificar';
  const verifiedPct=n=>hasValue(n)&&Number(n)>=0&&Number(n)<=100?Number(n).toLocaleString('es-US',{maximumFractionDigits:2})+' %':'Sin verificar';
  function knownSum(list,pick) {
    if(!list.length||!list.every(x=>hasValue(pick(x)))) return null;
    const cents=list.reduce((s,x)=>s+Math.round(Number(pick(x))*100),0);
    return Number.isSafeInteger(cents)?cents/100:null;
  }
  function projectIntegrity(p) {
    return isFinance() && p?.id && p.integrity?.id===p.id ? p.integrity : null;
  }
  // A confirmed order is not an active job site or a grant of access.
  function displayStage(p) {
    const state=projectIntegrity(p)?.work_plan?.work_state;
    if(p.status==='paused' && state==='confirmed')return 'confirmed';
    return p.status;
  }
  function projectBadge(p){
    return displayStage(p)==='confirmed'?chip('Por programar','gold'):statusChip(p.status);
  }
  function scheduleInfo(row,detail=false){
    if(!isFinance()||!row?.work_plan)return null;
    const plan=row.work_plan, entries=Array.isArray(plan.assignments)?plan.assignments:[];
    const state=({confirmed:'Trabajo confirmado',scheduled:'Programado',completed:'Completado',paused:'En pausa',cancelled:'Cancelado'})[plan.work_state];
    return h('div',{class:'plan-ops'},h('b',null,state,plan.target_day?' · Fecha objetivo '+plan.target_day:' · Sin fecha acordada'),
      entries.length?h('p',null,'Plan de trabajo · '+entries.map(a=>a.owner).join(', ')):null,
      detail?entries.map(a=>h('p',null,a.day+' · '+a.owner+' · '+a.work)):null,
      detail?h('small',null,plan.source_ref+' · '+plan.observed+' · No acredita asistencia ni pago.'):null);
  }
  function integrityMetrics(row) {
    if(!row||!isFinance())return null;
    const valid=row.ready===true;
    const data=[
      ['Contrato',verifiedMoney(row.contract_value)],['Facturado',verifiedMoney(row.billed)],
      ['Cobrado',verifiedMoney(row.collected)],['Por cobrar',verifiedMoney(row.outstanding)],
      ['Exigible a hoy',verifiedMoney(row.due)],['Falta por facturar',verifiedMoney(row.residual)],['Costo incurrido',verifiedMoney(row.incurred)],
      ['Avance financiero',verifiedPct(row.financial_pct)],['Físico',verifiedPct(row.physical_pct)],
      ['Tareas',verifiedPct(row.task_pct)],['Ponderación operativa',verifiedPct(row.weighted_pct)],
      ['Referencia manual',verifiedPct(row.manual_pct)],['Asistencias',row.attendance_count??'Sin verificar'],
      ['Jornadas',row.shift_count??'Sin verificar'],['Asignaciones',row.assigned_count||'Sin registro'],['Materiales marcados comprados',row.materials_count?row.bought_count+' / '+row.materials_count:'Sin registro'],
      ['Última bitácora',row.log_day||'Sin registro'],['Última jornada',row.labor_day||'Sin registro'],['Última marcación',row.attendance_day||'Sin registro'],
      ['Costo laboral registrado',verifiedMoney(row.labor_cost)],['Gastos registrados sin sumar a devengos',verifiedMoney(row.recorded_expenses)],
      ['Pagos informados',verifiedMoney(row.reported_receipts)],['Hitos sin pago informado',verifiedMoney(row.milestones)],['Costo por terminar',verifiedMoney(row.ctc)],
      ['Resultado',valid?verifiedMoney(row.profit):'Sin validar'],
      ['Margen',valid&&hasValue(row.margin)?(100*Number(row.margin)).toFixed(2)+' %':'Sin validar']
    ];
    return h('div',{class:'card'},h('small',null,'Control de obra · '+row.id+' · '+(valid?'Verificado':'Parcial · revisar fuentes')),
      scheduleInfo(row,true),
      h('div',{class:'stats'},data.map(([name,value])=>h('div',{class:'stat'},h('span',null,name),h('b',null,value)))),
      h('details',null,h('summary',null,'Origen · Antes de ajustes, sin sumar al resultado'),
        [['Contrato','contract_value'],['Facturado','billed'],['Cobrado','collected'],['Por cobrar','outstanding'],['Exigible','due']]
          .map(([label,key])=>h('p',null,label+' · '+verifiedMoney(row['raw_'+key])))),
      row.tracker?h('details',null,h('summary',null,'Project Tracker · fila '+row.source_row+' · corte '+row.source_revision.slice(0,10)),
        Object.entries(row.tracker).filter(([k])=>!['ID portal','source_row'].includes(k)).map(([k,v])=>h('p',null,k+' · '+(v??'Sin dato')))):null,
      Array.isArray(row.issues)?row.issues.map(x=>h('p',{class:'warn'},String(x))):null);
  }
  function integrityOverview(projects) {
    if(!projects.some(projectIntegrity))return null;
    return h('details',{class:'card'},h('summary',null,'Control por obra · '+projects.length),
      projects.map(p=>h('details',null,h('summary',null,p.name+' · '+(projectIntegrity(p)?.ready===true?'Verificado':'Revisión pendiente')),integrityMetrics(projectIntegrity(p)))));
  }
  function progressLabel(row,items) {
    if(row) return h('div',{class:'prog'},h('div',null,
      h('b',null,'Avance físico · '+verifiedPct(row.physical_pct)),
      h('small',null,row.task_count>0?'Tareas · '+verifiedPct(row.task_pct)+' · '+(row.task_done??'—')+' / '+row.task_count:'Sin tareas registradas'),
      h('small',null,'Jornadas registradas · '+(row.shift_count??'Sin verificar'))));
    const tasks=Array.isArray(items)?todoItems(items):[];
    return h('div',{class:'prog'},h('small',null,tasks.length?'Tareas visibles completadas · '+tasks.filter(x=>x.status==='done').length+' / '+tasks.length:'Avance físico sin verificar'));
  }
  function pointAdminPane(items) {
    const pts=pointItems(items).sort((a,b)=>Number(a.sort||0)-Number(b.sort||0));
    if(!pts.length)return null;
    return h('div',{class:'card'},
      h('h3',null,'Puntos internos · ponderación provisional'),
      h('p',{class:'mut small'},'La clienta solo ve porcentajes. Actualizar los puntos de una subpartida exige revisar la evidencia y conciliar su total con el paquete. No sumar dos veces compras/instalaciones.'),
      pts.map(x=>{
        const m=pointData(x), earned=m.earned, total=x.weight;
        return h('details',{style:'border-top:1px solid #e5e7eb;padding:10px 0'},
          h('summary',null,h('b',null,x.title.replace(/^D37PM\s*\|\s*/,'')),
            h('span',{style:'margin-left:10px'},hasValue(earned)&&hasValue(total)&&total>0&&earned>=0&&Number(earned)<=Number(total)?earned+' / '+total+' puntos internos':'Puntos sin verificar')),
          (m.subscopes||[]).map(a=>h('div',{style:'display:flex;justify-content:space-between;gap:8px;padding:4px 8px'},
            h('span',null,a.title),h('b',null,a.earned+' / '+a.points))));
      }));
  }
  function dayAdminPane(items) {
    const days=items.filter(x=>String(x.notes||'').startsWith('SCHEDULE_V1|')).sort((a,b)=>String(a.starts_on).localeCompare(String(b.starts_on)));
    if(!days.length)return null;
    return h('div',{class:'card'},h('h3',null,'Plan diario de obra'),
      h('p',{class:'mut small'},'Fechas de trabajo propuestas hasta confirmar responsables, entregas, permisos y tiempos de secado.'),
      days.map(x=>{
        let d={};try{d=JSON.parse(String(x.notes).slice('SCHEDULE_V1|'.length));}catch(e){}
        return h('details',{style:'border-top:1px solid #e5e7eb;padding:8px 0'},
          h('summary',null,h('b',null,x.starts_on),h('span',{style:'margin-left:8px'},d.certainty==='proposed'?'Propuesto':'Día objetivo')),
          h('p',null,d.tasks||''),h('p',{class:'mut small'},'Equipo: '+(d.owner||'')),
          h('p',{class:'mut small'},'Dependencias: '+(d.dependency||'')));
      }));
  }
  let projFilter = 'active';
  let projTouched = false;
  async function viewProjects(main) {
    if (S.projectId) return viewProject(main, S.projectId);
    const [list, allScope] = await Promise.all([API.projects(), API.allScope().catch(() => [])]);
    if(projFilter==='confirmed'&&!list.some(p=>displayStage(p)==='confirmed'))projFilter='active';
    if(projFilter==='plan'&&!list.some(p=>projectIntegrity(p)?.work_plan))projFilter='active';
    const withMoney=list.filter(p=>{
      const r=projectIntegrity(p);
      return r && [r.outstanding,r.due,r.residual].some(n=>hasValue(n)&&Number(n)>0);
    });
    if(!withMoney.length&&projFilter==='money')projFilter='all';
    const people = isViewer() ? await API.profiles() : [];
    const pmap = {}; people.forEach((p) => { pmap[p.id] = p; });
    const filtered = projFilter === 'plan'?list.filter(p=>projectIntegrity(p)?.work_plan):projFilter === 'money' ? withMoney
      : list.filter((p) => projFilter === 'all' || displayStage(p) === projFilter);
    const cnt = (k) => k==='plan'?list.filter(p=>projectIntegrity(p)?.work_plan).length:k === 'all' ? list.length : k === 'money' ? withMoney.length : list.filter((p) => displayStage(p) === k).length;
    const keys = ['active', 'paused', 'done', 'all'];
    if(cnt('confirmed'))keys.splice(1,0,'confirmed');
    if(list.some(p=>projectIntegrity(p)?.work_plan))keys.unshift('plan');
    if (withMoney.length) keys.unshift('money');
    const chips = keys.map((k) => h('button', { type: 'button', class: 'fchip' + (projFilter === k ? ' on' : '') + (k === 'money' ? ' money' : ''),
      onclick: () => { projFilter = k; projTouched = true; refresh(); } },
      k==='confirmed'?'Por programar':k==='plan'?'Plan verificado':k==='money'?'Cobrar o facturar':t(k==='all'?'all':'st_'+k), ' ', h('span', { class: 'cnt' }, cnt(k))));
    fill(main, secH(t('tab_projects'), isStaff() ? h('button', { class: 'btn sm', type: 'button', onclick: () => projectEditor(null, people) }, ico('plus', 16), t('new_project')) : null),
      h('div', { class: 'fchips' }, chips),
      integrityOverview(filtered),
      filtered.length ? h('div', { class: 'grid' }, filtered.map((p) => {
        const fore = p.members.find((m) => m.role === 'foreman');
        const summary=projectIntegrity(p);
        return h('button', { class: 'card pcard', type: 'button', onclick: () => { S.projectId = p.id; S.ptab = 'scope'; refresh(); } },
          h('div', { class: 'row between' }, h('h3', null, p.name), projectBadge(p)),
          p.client ? h('p', { class: 'mut' }, p.client) : null,
          scheduleInfo(summary),
          progressLabel(summary,allScope.filter(s=>s.project_id===p.id)),
          summary?.issues?.length ? h('small',{class:'warn'},summary.evidence?.find(x=>x.subject==='schedule')?.text||summary.evidence?.[0]?.text||summary.issues.find(x=>/decisi[oó]n|juliana|confirmad|aprobado/i.test(x))||summary.issues[0]) : null,
          summary?h('small',null,'Por cobrar '+verifiedMoney(summary.outstanding)+' · Exigible '+verifiedMoney(summary.due)+' · Por facturar '+verifiedMoney(summary.residual)):null,
          p.address ? h('p', { class: 'addr' }, ico('pin', 14), p.address) : null,
          h('div', { class: 'row gap' }, chip(p.members.length?t('n_people', { n: p.members.length }):'Sin asignación registrada en accesos', 'mut'), fore && pmap[fore.worker_id] ? chip(t('foreman') + ': ' + pmap[fore.worker_id].full_name.split(' ')[0], 'gold') : null));
      })) : empty(t('no_projects'), isStaff() ? t('no_projects_staff') : t('no_projects_worker')));
  }

  function projectEditor(p, people) {
    const approved = people.filter((x) => x.status === 'approved' && !x.is_admin && !x.is_client);
    const cur = {}; ((p && p.members) || []).forEach((m) => { cur[m.worker_id] = m.role; });
    const f = { name: h('input', { required: true, value: p ? p.name : '' }), client: h('input', { value: p ? p.client : '' }), address: h('input', { value: p ? p.address : '', autocomplete: 'off' }),
      status: h('select', { value: p ? p.status : 'active' }, ['active', 'paused', 'done'].map((s) => h('option', { value: s }, t('st_' + s)))),
      starts: h('input', { type: 'date', value: p && p.starts_on ? p.starts_on : '' }),
      ends: h('input', { type: 'date', value: p && p.ends_on ? p.ends_on : '' }),
      contract: h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal', value: p && p.contract != null ? p.contract : '' }),
      notes: h('textarea', { rows: 3 }, p ? p.notes : '') };
    f.status.value = p ? p.status : 'active'; f.notes.value = p ? p.notes : '';
    const rows = approved.map((w) => {
      const cb = h('input', { type: 'checkbox', checked: cur[w.id] != null, 'aria-label': w.full_name });
      const sel = h('select', { 'aria-label': t('role') }, h('option', { value: 'member' }, t('member')), h('option', { value: 'foreman' }, t('foreman')));
      sel.value = cur[w.id] || 'member';
      return { w, cb, sel, el: h('div', { class: 'mrow' }, h('label', null, cb, h('span', { class: 'av sm' }, ini(w.full_name)), h('span', null, w.full_name, ' ', chip(t('grp_short_' + w.grp), 'mut'))), sel) };
    });
    const err = h('p', { class: 'err' });
    const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const body = h('form', { class: 'mb frm', onsubmit: async (e) => {
      e.preventDefault();
      const members = rows.filter((r) => r.cb.checked).map((r) => ({ worker_id: r.w.id, role: r.sel.value }));
      if (members.filter((m) => m.role === 'foreman').length > 1) { err.textContent = t('one_foreman'); return; }
      await run(save, async () => { await API.saveProject({ id: p && p.id, name: f.name.value.trim(), client: f.client.value.trim(), address: f.address.value.trim(), status: f.status.value,
        starts_on: f.starts.value, ends_on: f.ends.value, contract: f.contract.value === '' ? null : Number(f.contract.value), notes: f.notes.value.trim() }, members); m.close(); toast(t('saved')); refresh(); });
    } }, field(t('proj_name'), f.name), h('div', { class: 'two' }, field(t('client'), f.client), field(t('status'), f.status)), field(t('address'), f.address),
    h('div', { class: 'two' }, field(t('start_date'), f.starts), field(t('end_date'), f.ends)),
    field(t('contract_value') + ' ($)', f.contract, 'Referencia inicial. Los cambios aprobados se verifican por separado.'), field(t('notes'), f.notes),
    h('fieldset', { class: 'grp' }, h('legend', null, t('team')), rows.length ? rows.map((r) => r.el) : h('p', { class: 'mut' }, t('no_approved'))), err,
    h('div', { class: 'acts' }, p ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => { if (await askConfirm(t('del_project_q'))) { await API.deleteProject(p.id); m.close(); S.projectId = null; refresh(); } } }, t('delete')) : null, save));
    const m = modal(p ? t('edit_project') : t('new_project'), body, { wide: true });
  }


  /* ---------- DINERO DEL PROYECTO ----------
     Antes esto solo se podía tocar con SQL, y por eso Barena's siguió apareciendo
     con $1,500 por cobrar un mes después de que lo pagaran. Marcar un pago tiene
     que ser un botón, no un favor que alguien te hace. */
  async function moneyPane(body, p) {
    let initial=true;
    fill(body, spin());

    function payModal(row) {
      const f = {
        label: h('input', { required: true, value: row.label || '' }),
        amount: h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal', required: true,
          value: row.amount != null ? row.amount : '' }),
        due_on: h('input', { type: 'date', value: row.due_on || '' }),
        paid_on: h('input', { type: 'date', value: row.paid_on || '' }),
      };
      const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
      const m = modal(row.id ? t('mny_edit_in') : t('mny_add_in'),
        h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
          await API.saveClientPayment({
            id: row.id, project_id: p.id,
            label: f.label.value.trim(),
            amount: Number(f.amount.value),
            due_on: f.due_on.value || null,
            paid_on: f.paid_on.value || null,
            sort: row.sort != null ? row.sort : Date.now() % 100000,
          });
          m.close(); toast(t('saved')); draw();
        }); } },
          field(t('mny_concept'), f.label),
          h('div', { class: 'two' }, field(t('amount') + ' ($)', f.amount), field(t('mny_paid_on'), f.paid_on)),
          field(t('mny_due_on'), f.due_on),
          h('p', { class: 'mut sm' }, t('mny_paid_hint')),
          h('div', { class: 'acts' },
            row.id ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => {
              if (await askConfirm(t('mny_del_q'))) { await API.deleteClientPayment(row.id); m.close(); draw(); }
            } }, t('delete')) : null,
            save)));
    }

    /* El camino corto: ya me pagaron, con qué y cuándo. Dos campos y listo. */
    function markPaid(row) {
      const f = {
        label: h('input', { required: true, value: row.label || '' }),
        paid_on: h('input', { type: 'date', required: true, value: dkey(new Date()) }),
        how: h('input', { placeholder: t('mny_how_ph') }),
      };
      const save = h('button', { class: 'btn', type: 'submit' }, t('mny_mark'));
      const m = modal(t('mny_mark') + ' · ' + money(row.amount),
        h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
          const how = f.how.value.trim();
          await API.saveClientPayment({
            id: row.id, project_id: p.id,
            label: f.label.value.trim() + (how ? ' · ' + how : ''),
            amount: Number(row.amount), due_on: row.due_on || null,
            paid_on: f.paid_on.value, sort: row.sort,
          });
          m.close(); toast(t('saved')); draw();
        }); } },
          field(t('mny_concept'), f.label),
          h('p', { class: 'mut sm' }, t('mny_concept_hint')),
          h('div', { class: 'two' }, field(t('mny_paid_on'), f.paid_on), field(t('mny_how'), f.how)),
          h('div', { class: 'acts' }, save)));
    }

    function owedModal(row) {
      const f = {
        payee: h('input', { required: true, value: row.payee || '' }),
        amount: h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal', required: true,
          value: row.amount != null ? row.amount : '' }),
        paid: h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal',
          value: row.paid != null ? row.paid : 0 }),
        notes: h('input', { value: row.notes || '' }),
      };
      const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
      const m = modal(row.id ? t('mny_edit_out') : t('mny_add_out'),
        h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
          const amt = Number(f.amount.value), pd = Number(f.paid.value || 0);
          if(pd>amt)throw new Error('El abono excede el importe. Verifica el crédito por separado.');
          await API.savePayable({
            id: row.id, project_id: p.id, payee: f.payee.value.trim(),
            amount: amt, paid: pd, notes: f.notes.value.trim(),
            settled_on: pd >= amt ? (row.settled_on || dkey(new Date())) : null,
          });
          m.close(); toast(t('saved')); draw();
        }); } },
          field(t('mny_payee'), f.payee),
          h('div', { class: 'two' }, field(t('mny_total') + ' ($)', f.amount), field(t('mny_already') + ' ($)', f.paid)),
          field(t('notes'), f.notes),
          h('div', { class: 'acts' },
            row.id ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => {
              if (await askConfirm(t('mny_del_q'))) { await API.deletePayable(row.id); m.close(); draw(); }
            } }, t('delete')) : null,
            save)));
    }

    async function draw() {
      let cps, pys, summary;
      try {
        const r = await Promise.all([API.clientPayments(), API.payables(),initial?[p]:isFinance()?API.projects():[]]);
        summary=projectIntegrity(r[2].find(item=>item.id===p.id));initial=false;
        cps = r[0].filter((x) => x.project_id === p.id).sort((a, b) => (a.sort || 0) - (b.sort || 0));
        pys = r[1].filter((x) => x.project_id === p.id);
      } catch (e) { fill(body, empty(t('err_generic'), errText(e))); return; }

      const inRow = (x) => h('div', { class: 'ckrow sel' + (x.paid_on ? ' set' : '') },
        h('div', { class: 'tx' }, h('b', null, L(x, 'label')),
          h('small', null, x.paid_on ? t('mny_on', { d: fDate(x.paid_on + 'T12:00:00', { month: 'short', day: 'numeric' }) })
            : x.due_on ? t('mny_by', { d: fDate(x.due_on + 'T12:00:00', { month: 'short', day: 'numeric' }) })
            : t('mny_nodate'))),
        h('b', { class: 'amt' }, money(x.amount)),
        x.paid_on ? chip(t('mny_in_done'), 'ok')
          : h('button', { class: 'btn sm', type: 'button', onclick: () => markPaid(x) }, t('mny_mark')),
        h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'), onclick: () => payModal(x) }, ico('edit', 15)));

      const outRow = (x) => {
        const left = hasValue(x.amount)&&hasValue(x.paid)?Math.round((Number(x.amount)-Number(x.paid))*100)/100:null;
        return h('div', { class: 'ckrow sel' + (left ? '' : ' set') },
          h('div', { class: 'tx' }, h('b', null, x.payee),
            h('small', null, [x.notes, t('mny_of_total', { a: verifiedMoney(x.paid), b: verifiedMoney(x.amount) })].filter(Boolean).join(' · '))),
          h('b', { class: 'amt' }, verifiedMoney(left)),
          left===null||left<0||(left>0&&x.settled_on)?chip('Revisar','warn'):left ? chip(t('f_out'), 'bad') : chip(t('mny_out_done'), 'ok'),
          h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'), onclick: () => owedModal(x) }, ico('edit', 15)));
      };

      fill(body,integrityMetrics(summary),
        h('p',{class:'mut'},'Detalle operativo de cuotas y proveedores. Una cuota programada no acredita factura ni cobro.'),
        h('h3', { class: 'sub' }, t('mny_in')),
        cps.length ? h('div', { class: 'cklist' }, cps.map(inRow)) : empty(t('mny_no_in')),
        isStaff() ? h('div', { class: 'acts' }, h('button', { class: 'btn ghost sm', type: 'button',
          onclick: () => payModal({}) }, ico('plus', 16), t('mny_add_in'))) : null,

        h('h3', { class: 'sub' }, t('mny_out')),
        pys.length ? h('div', { class: 'cklist' }, pys.map(outRow)) : empty(t('mny_no_out')),
        isStaff() ? h('div', { class: 'acts' }, h('button', { class: 'btn ghost sm', type: 'button',
          onclick: () => owedModal({}) }, ico('plus', 16), t('mny_add_out'))) : null);
    }

    draw();
  }

  async function viewProject(main, pid) {
    const [list, people] = await Promise.all([API.projects(), API.people(pid)]);
    const p = list.find((x) => x.id === pid);
    if (!p) { S.projectId = null; return refresh(); }
    const myRole = (p.members.find((m) => m.worker_id === S.me.id) || {}).role;
    const canTime = isViewer() || myRole === 'foreman';
    const canPost = isStaff() || !!myRole;
    const profiles = isViewer() ? await API.profiles() : [];
    const names = {}; people.forEach((x) => { names[x.id] = x.full_name; }); profiles.forEach((x) => { names[x.id] = x.full_name; });
    /* Scope primero, chat después. Equipo y horas al final: no son del día a día. */
    /* Selecciones solo para la oficina: es plata del cliente, no algo que Miguel chulee. */
    const panes = ['scope'].concat(isViewer() ? ['selections', 'money'] : [])
      .concat(['plans', 'feed', 'materials', 'receipts', 'team']).concat(canTime ? ['time'] : []);
    if (panes.indexOf(S.ptab) < 0) S.ptab = 'scope';
    const body = h('div', { class: 'pbody' });
    const tabs = h('div', { class: 'ptabs', role: 'tablist' }, panes.map((k) => h('button', { type: 'button', role: 'tab', 'aria-selected': S.ptab === k ? 'true' : 'false', class: S.ptab === k ? 'on' : '', onclick: () => { S.ptab = k; viewProject(main, pid); } }, t('pt_' + k))));
    fill(main, 
      h('button', { class: 'lnk back', type: 'button', onclick: () => { S.projectId = null; refresh(); } }, ico('back', 16), t('tab_projects')),
      h('div', { class: 'phead' }, h('div', null, h('div', { class: 'row gap wrap' }, h('h2', null, p.name), projectBadge(p)),
        h('p', { class: 'mut' }, [p.client, p.starts_on ? t('since') + ' ' + fDate(p.starts_on + 'T12:00:00', { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · ')),
        p.address ? h('a', { class: 'addr', href: mapsUrl(p.address), target: '_blank', rel: 'noopener' }, ico('pin', 14), p.address) : null),
        isStaff() ? h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => projectEditor(p, profiles.length ? profiles : await API.profiles()) }, ico('edit', 16), t('edit')) : null),
      scheduleInfo(projectIntegrity(p),true),
      p.notes ? noteBlock(p.notes) : null,
      !isStaff() && S.me.perms.clock ? h('div', { id: 'clockslot' }) : null, tabs, body);
    const slot = document.getElementById('clockslot'); if (slot) clockCard(slot, { projectId: pid, projects: list });
    const go = (tab) => { S.ptab = tab; viewProject(main, pid); };
    if (S.ptab === 'scope') scopePane(body, p, names, myRole, go);
    else if (S.ptab === 'feed') feedPane(body, pid, names, canPost);
    else if (S.ptab === 'plans') plansPane(body, p);
    else if (S.ptab === 'selections') selectionsPane(body, p, names);
    else if (S.ptab === 'money') moneyPane(body, p);
    else if (S.ptab === 'materials') materialsPane(body, p, names, canPost);
    else if (S.ptab === 'receipts') receiptsPane(body, pid, names);
    else if (S.ptab === 'team') teamPane(body, p, people, profiles);
    else timesheet(body, { fixedProject: pid, names, canEdit: isStaff(), projects: { [pid]: p }, csvName: 'horas-' + pid });
  }

  /* Las notas largas se leen solo si alguien las abre; si no, estorban. */
  function noteBlock(txt) {
    const first = String(txt).split('\n')[0];
    const rest = String(txt).slice(first.length).trim();
    if (!rest && first.length < 150) return h('div', { class: 'note' }, first);
    const d = h('details', { class: 'note nd' }, h('summary', null, first.length > 120 ? first.slice(0, 118) + '…' : first), h('p', null, txt));
    return d;
  }

  /* ---------- SCOPE: en qué vamos, qué sigue, y los pendientes del día ---------- */
  async function scopePane(box, p, names, myRole, go) {
    fill(box, spin());
    const pid = p.id;
    let items, checks;
    try {
      items = await API.scope(pid);
      checks = await API.checks(items.filter((s) => s.cadence !== 'once').map((s) => s.id)).catch(() => []);
    } catch (e) { console.warn(e); fill(box, empty(t('err_generic'), errText(e))); return; }
    const recur = items.filter((s) => s.cadence !== 'once');
    const once = onceItems(items).slice().sort((a, b) => a.sort - b.sort);
    const summary=projectIntegrity(p);
    const canMove = isStaff() || myRole === 'foreman';
    const today = new Date(), tkey = dkey(today), wkey = weekKey(today);
    const hasCheck = (id, per) => checks.some((c) => c.item_id === id && c.period === per);

    /* --- lo que sigue, con los días --- */
    const active = once.find((s) => s.status === 'active') || once.find((s) => s.status !== 'done' && s.status !== 'blocked');
    const banners = [];
    if (active) {
      const nm = active.title.toUpperCase();
      if (active.due_on) {
        const d = daysBetween(today, new Date(active.due_on + 'T12:00:00'));
        if (d > 1) banners.push(['go', t('days_left', { n: d, t: nm })]);
        else if (d === 1) banners.push(['go', t('days_left_one', { t: nm })]);
        else if (d === 0) banners.push(['now', t('due_today_t', { t: nm })]);
        else banners.push(['late', Math.abs(d) === 1 ? t('late_one', { t: nm }) : t('late_n', { n: Math.abs(d), t: nm })]);
      } else banners.push(['go', nm]);
    }
    /* --- ¿ganamos días? la última tarea terminada antes de tiempo, de los últimos 7 días --- */
    const recent = once.filter((s) => s.status === 'done' && s.done_on && s.due_on && daysBetween(new Date(s.done_on + 'T12:00:00'), today) <= 7)
      .sort((a, b) => b.done_on.localeCompare(a.done_on))[0];
    if (recent) {
      const won = daysBetween(new Date(recent.done_on + 'T12:00:00'), new Date(recent.due_on + 'T12:00:00'));
      if (won > 0) banners.unshift(['won', won === 1 ? t('won_one') : t('won_days', { n: won })]);
    }

    const checkRow = (s, per) => {
      const on = hasCheck(s.id, per);
      const who = on ? (checks.find((c) => c.item_id === s.id && c.period === per) || {}).done_by : null;
      return h('div', { class: 'ckrow' + (on ? ' done' : '') },
        h('button', { class: 'tick', type: 'button', 'aria-pressed': on ? 'true' : 'false', 'aria-label': s.title, onclick: (e) => run(e.currentTarget, async () => {
          if (on) await API.removeCheck(s.id, per); else await API.addCheck(s.id, per); scopePane(box, p, names, myRole, go);
        }) }, ico('check', 15)),
        h('div', { class: 'tx' }, h('b', null, L(s, 'title')), on && who && names[who] ? h('small', null, t('checked_by', { n: names[who] })) : null));
    };
    const daily = recur.filter((s) => s.cadence === 'daily');
    const weekly = recur.filter((s) => s.cadence === 'weekly');
    const dDone = daily.filter((s) => hasCheck(s.id, tkey)).length;
    const wDone = weekly.filter((s) => hasCheck(s.id, wkey)).length;

    /* Pendientes sueltos: lo que de verdad se chulea hoy. No mueven el porcentaje. */
    const todos = todoItems(items).slice().sort((a, b) => String(a.due_on || '9999').localeCompare(String(b.due_on || '9999')));
    const wEndK = dkey(addDays(weekStart(today), 7));
    const tOpen = todos.filter((s) => s.status !== 'done');
    const tHoy = tOpen.filter((s) => s.due_on && s.due_on <= tkey);
    const tSemana = tOpen.filter((s) => s.due_on && s.due_on > tkey && s.due_on < wEndK);
    const tLuego = tOpen.filter((s) => !s.due_on || s.due_on >= wEndK);
    const tHechos = todos.filter((s) => s.status === 'done');
    const todoRow = (s) => {
      const late = s.due_on && s.due_on < tkey;
      return h('div', { class: 'ckrow' + (s.status === 'done' ? ' done' : '') },
        h('button', { class: 'tick', type: 'button', 'aria-pressed': s.status === 'done' ? 'true' : 'false', 'aria-label': s.title,
          onclick: (e) => run(e.currentTarget, async () => {
            await API.setScopeStatus(s.id, s.status === 'done' ? 'pending' : 'done', s.status === 'done' ? null : tkey);
            scopePane(box, p, names, myRole, go);
          }) }, ico('check', 15)),
        h('div', { class: 'tx' }, h('b', null, L(s, 'title')),
          h('small', null, s.due_on ? h('span', { class: late ? 'pill late' : '' }, fDate(s.due_on + 'T12:00:00', { weekday: 'short', month: 'short', day: 'numeric' })) : null,
            L(s, 'notes') ? h('span', null, L(s, 'notes')) : null)),
        isStaff() ? h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'),
          onclick: () => taskEditor(s, pid, () => scopePane(box, p, names, myRole, go)) }, ico('edit', 15)) : null);
    };

    const taskRow = (s) => {
      const late = s.status !== 'done' && s.due_on && daysBetween(today, new Date(s.due_on + 'T12:00:00')) < 0;
      const acts = [];
      if (canMove && !String(s.notes || '').startsWith('POINTS_V1|')) {
        if (s.status === 'pending' || s.status === 'blocked') acts.push(['active', t('start_task'), '']);
        if (s.status === 'active') acts.push(['done', t('finish_task'), ''], ['blocked', t('mark_blocked'), 'ghost']);
        if (s.status === 'done') acts.push(['active', t('reopen_task'), 'ghost']);
      }
      let tail = null;
      if (s.status === 'done' && s.done_on && s.due_on) {
        const g = daysBetween(new Date(s.done_on + 'T12:00:00'), new Date(s.due_on + 'T12:00:00'));
        tail = g > 0 ? chip(g === 1 ? t('won_one') : t('won_days', { n: g }), 'ok') : g === 0 ? chip(t('on_time'), 'ok')
          : chip(Math.abs(g) === 1 ? t('lost_one') : t('lost_days', { n: Math.abs(g) }), 'bad');
      }
      return h('div', { class: 'srow s-' + s.status + (late ? ' late' : '') },
        h('span', { class: 'sdot' }),
        h('div', { class: 'sx' }, h('b', null, L(s, 'title')),
          h('small', null, [s.trade, s.due_on ? fDate(s.due_on + 'T12:00:00', { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · ')),
          h('div', { class: 'row gap' }, chip(t('si_' + s.status), s.status === 'done' ? 'ok' : s.status === 'active' ? 'gold' : s.status === 'blocked' ? 'bad' : 'mut'), tail)),
        h('div', { class: 'sact' },
          acts.map(([k, lbl, cls]) => h('button', { class: 'btn sm ' + cls, type: 'button', onclick: (e) => run(e.currentTarget, async () => {
            await API.setScopeStatus(s.id, k, k === 'done' ? dkey(new Date()) : null); scopePane(box, p, names, myRole, go);
          }) }, lbl)),
          isStaff() ? h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'), onclick: () => taskEditor(s, pid, () => scopePane(box, p, names, myRole, go)) }, ico('edit', 15)) : null));
    };

    fill(box,
      isViewer()?pointAdminPane(items):null,
      dayAdminPane(items),
      progressLabel(summary,items),
      banners.length ? h('div', { class: 'bans' }, banners.map(([k, txt]) => h('div', { class: 'ban ' + k }, k === 'won' ? ico('check', 20) : ico('clock', 20), h('b', null, txt)))) : null,
      h('div', { class: 'sech', style: 'margin-top:4px' }, h('h3', { class: 'sub', style: 'margin:0' }, t('daily_check'), ' ', chip(String(tHoy.length), tHoy.length ? 'warn' : 'ok')),
        isStaff() ? h('button', { class: 'lnk', type: 'button', onclick: () => taskEditor(null, pid, () => scopePane(box, p, names, myRole, go), 'todo') }, t('add_todo')) : null),
      tHoy.length ? h('div', { class: 'cklist' }, tHoy.map(todoRow)) : h('p', { class: 'mut small' }, t('nothing_today')),
      tSemana.length ? h('h3', { class: 'sub' }, t('weekly_check')) : null,
      tSemana.length ? h('div', { class: 'cklist' }, tSemana.map(todoRow)) : null,
      tLuego.length ? h('h3', { class: 'sub' }, t('later')) : null,
      tLuego.length ? h('div', { class: 'cklist' }, tLuego.map(todoRow)) : null,
      tHechos.length ? h('h3', { class: 'sub' }, t('done_label')) : null,
      tHechos.length ? h('div', { class: 'cklist' }, tHechos.slice(-6).map(todoRow)) : null,
      daily.length ? h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h3', null, t('routine')), chip(t('done_today', { a: dDone, b: daily.length }), dDone === daily.length ? 'ok' : 'warn')),
        h('div', { class: 'cklist', style: 'margin-top:10px' }, daily.map((s) => checkRow(s, tkey)))) : null,
      weekly.length ? h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h3', null, t('weekly_check')), chip(t('done_week', { a: wDone, b: weekly.length }), wDone === weekly.length ? 'ok' : 'warn')),
        h('div', { class: 'cklist', style: 'margin-top:10px' }, weekly.map((s) => checkRow(s, wkey)))) : null,
      h('div', { class: 'sech', style: 'margin-top:18px' }, h('h3', null, t('whats_next')),
        isStaff() ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => taskEditor(null, pid, () => scopePane(box, p, names, myRole, go)) }, ico('plus', 16), t('add_task')) : null),
      once.length ? h('div', { class: 'slist' }, once.map(taskRow)) : empty(t('no_scope'), isStaff() ? t('no_scope_staff') : ''),
      h('button', { class: 'btn big mats', type: 'button', onclick: () => go('materials') }, ico('receipt', 20), t('materials_needed')),
      integrityMetrics(summary));
  }

  function taskEditor(s, pid, done, preKind) {
    const kind = (s && s.kind) || preKind || 'phase';
    const f = { title: h('input', { required: true, value: s ? s.title : '' }), trade: h('input', { value: s ? s.trade : '' }),
      notes: h('textarea', { rows: 2 }),
      cadence: h('select', null, ['once', 'daily', 'weekly'].map((k) => h('option', { value: k }, t('cad_' + k)))),
      due: h('input', { type: 'date', value: s && s.due_on ? s.due_on : '' }),
      weight: h('input', { type: 'number', step: '0.5', min: '0.5', value: s ? s.weight : 1 }),
      sort: h('input', { type: 'number', value: s ? s.sort : 10 }) };
    f.cadence.value = s ? s.cadence : 'once'; f.notes.value = s ? s.notes : '';
    const dueF = field(t('due_date'), f.due); const wF = field(t('weight'), f.weight, t('weight_hint'));
    const upd = () => { const once = f.cadence.value === 'once'; dueF.hidden = !once; wF.hidden = !once || kind === 'todo'; };
    f.cadence.addEventListener('change', upd); upd();
    const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const m = modal(s ? t('edit_task') : (kind === 'todo' ? t('add_todo') : t('add_task')), h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
      await API.saveScopeItem({ id: s && s.id, project_id: pid, title: f.title.value.trim(), trade: f.trade.value.trim(), kind,
        cadence: f.cadence.value, due_on: f.cadence.value === 'once' ? (f.due.value || null) : null,
        weight: kind === 'todo' ? 1 : (f.cadence.value === 'once' ? Number(f.weight.value) || 1 : 1),
        status: s ? s.status : 'pending', done_on: s ? s.done_on : null, notes: f.notes.value.trim(), sort: Number(f.sort.value) || 10 });
      m.close(); toast(t('saved')); done(); }); } },
      field(kind === 'todo' ? t('todo_title') : t('task_title'), f.title),
      kind === 'todo' ? null : h('div', { class: 'two' }, field(t('trade'), f.trade), field(t('cadence'), f.cadence)),
      h('div', { class: 'two' }, dueF, wF), field(t('notes'), f.notes), field(t('order_lbl'), f.sort),
      h('div', { class: 'acts' }, s ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => { if (await askConfirm(t('del_task_q'))) { await API.deleteScopeItem(s.id); m.close(); done(); } } }, t('delete')) : null, save)));
  }

  /* ---------- MATERIALES ---------- */
  async function materialsPane(box, p, names, canAdd) {
    fill(box, spin());
    let list;
    try { list = await API.materials(p.id); }
    catch (e) { console.warn(e); fill(box, empty(t('err_generic'), errText(e))); return; }
    const byNeed = (a, b) => String(a.needed_by || '9999').localeCompare(String(b.needed_by || '9999'));
    const pend = list.filter((m) => !m.bought).sort(byNeed), done = list.filter((m) => m.bought);
    const row = (m) => h('div', { class: 'ckrow' + (m.bought ? ' done' : '') },
      h('button', { class: 'tick', type: 'button', 'aria-pressed': m.bought ? 'true' : 'false', 'aria-label': t('mark_bought'), onclick: (e) => run(e.currentTarget, async () => {
        await API.setBought(m.id, !m.bought); materialsPane(box, p, names, canAdd); }) }, ico('check', 15)),
      h('div', { class: 'tx' }, h('b', null, L(m, 'title')),
        h('small', null, [m.qty, m.vendor, m.est_cost ? money(m.est_cost) : '', m.needed_by ? fDate(m.needed_by + 'T12:00:00', { month: 'short', day: 'numeric' }) : '',
          m.bought && m.bought_by ? t('bought_by_on', { n: names[m.bought_by] || '—', d: fDate(m.bought_on + 'T12:00:00', { month: 'short', day: 'numeric' }) }) : ''].filter(Boolean).join(' · '))),
      isStaff() ? h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'), onclick: () => materialEditor(m, p.id, () => materialsPane(box, p, names, canAdd)) }, ico('edit', 15)) : null);
    const total = knownSum(pend,m=>m.est_cost);
    fill(box, 
      h('div', { class: 'sech' }, h('h3', null, t('materials_h')),
        canAdd ? h('button', { class: 'btn sm', type: 'button', onclick: () => materialEditor(null, p.id, () => materialsPane(box, p, names, canAdd)) }, ico('plus', 16), t('add_material')) : null),
      h('div', { class: 'stats' }, h('div', { class: 'stat ' + (pend.length ? 'warn' : 'ok') }, h('span', null, t('to_buy')), h('b', null, pend.length), pend.length ? h('small',null,'Estimado · '+verifiedMoney(total)) : null),
        h('div', { class: 'stat' }, h('span', null, t('bought_label')), h('b', null, done.length))),
      pend.length ? h('div', { class: 'cklist' }, pend.map(row)) : empty(t('no_materials')),
      done.length ? h('h3', { class: 'sub' }, t('bought_label')) : null,
      done.length ? h('div', { class: 'cklist' }, done.map(row)) : null);
  }
  function materialEditor(m, pid, done) {
    const f = { title: h('input', { required: true, value: m ? m.title : '' }), qty: h('input', { value: m ? m.qty : '', placeholder: t('mat_qty_ph') }),
      vendor: h('input', { value: m ? m.vendor : '', placeholder: t('vendor_ph') }), needed: h('input', { type: 'date', value: m && m.needed_by ? m.needed_by : '' }),
      cost: h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal', value: m && m.est_cost != null ? m.est_cost : '' }) };
    const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const mo = modal(m ? t('edit_material') : t('add_material'), h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
      await API.saveMaterial({ id: m && m.id, project_id: pid, title: f.title.value.trim(), qty: f.qty.value.trim(), vendor: f.vendor.value.trim(),
        needed_by: f.needed.value || null, est_cost: f.cost.value === '' ? null : Number(f.cost.value) });
      mo.close(); toast(t('saved')); done(); }); } },
      field(t('material_title'), f.title), h('div', { class: 'two' }, field(t('qty'), f.qty), field(t('vendor'), f.vendor)),
      h('div', { class: 'two' }, field(t('needed_by'), f.needed), field(t('est_cost') + ' ($)', f.cost)),
      h('div', { class: 'acts' }, m && isStaff() ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => { if (await askConfirm(t('del_material_q'))) { await API.deleteMaterial(m.id); mo.close(); done(); } } }, t('delete')) : null, save)));
  }

  /* ---------- PLANOS Y FOTOS ----------
     Fuera del chat a proposito. Un plano que vive en el chat se hunde
     bajo cien mensajes y a las tres semanas nadie lo encuentra. */
  const PF_KINDS = ['plan', 'before', 'during', 'after', 'doc'];

  async function plansPane(box, p) {
    fill(box, h('div', { class: 'spin' }));
    let files = [];
    try { files = await API.planFiles(p.id); } catch (e) { fill(box, empty(errText(e))); return; }

    const paths = files.map((f) => f.file_path).filter(Boolean);
    let urls = {};
    try { urls = paths.length ? await API.urls(paths) : {}; } catch (e) { urls = {}; }

    /* La fecha de la foto no es la de subida: las fotos de obra se suben en
       la noche, o dos dias despues. Este campo manda sobre created_at y es
       con el que se agrupan las de "Durante". Viene en hoy, que es el caso
       normal, y solo se toca cuando se sube algo atrasado. */
    const hoyISO = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
    const fecha = h('input', { type: 'date', value: hoyISO(), 'aria-label': t('pf_date') });

    const subir = (kind) => {
      const inp = h('input', { type: 'file', accept: 'image/*,video/*,application/pdf', multiple: true, hidden: true });
      inp.onchange = async () => {
        const list = [...(inp.files || [])];
        if (!list.length) return;
        toast(t('pf_sending'));
        try {
          for (const file of list) {
            await API.savePlanFile({ project_id: p.id, kind, file, for_client: kind === 'before',
              taken_on: fecha.value || null });
          }
          toast(t2('saved')); viewProject(document.getElementById('main'), p.id);
        } catch (e) { toast(errText(e), true); }
      };
      box.append(inp); inp.click();
    };

    const cabeza = h('div', { class: 'row gap wrap mb' },
      PF_KINDS.map((k) => h('button', { class: 'btn ghost sm', type: 'button',
        onclick: () => subir(k) }, ico('plus', 15), t('pf_' + k))),
      h('label', { class: 'row gap' }, h('small', { class: 'mut' }, t('pf_date')), fecha));

    function tarjeta(f) {
      const u = urls[f.file_path];
      const esImg = /\.(png|jpe?g|webp|gif|heic)$/i.test(f.file_name || '') || /image/.test(f.file_name || '');
      /* "Abrir" sobraba: la foto misma ya abre en grande. Lo que faltaba
         era el nombre del interruptor, que es el unico que decide algo. */
      const ver = (!esImg && u)
        ? h('a', { class: 'lnk', href: u, target: '_blank', rel: 'noopener noreferrer' }, t('pf_open'))
        : null;
      const sw = h('label', { class: 'row gap' },
        switchEl(f.for_client, async (v) => {
          try { await API.updatePlanFile(f.id, { for_client: v }); f.for_client = v; toast(t('saved')); }
          catch (e) { toast(errText(e), true); }
        }, t('pf_client')),
        h('small', { class: 'mut' }, t('pf_client')));
      const del = h('button', { class: 'ib', type: 'button', 'aria-label': t('delete'),
        onclick: async () => {
          if (!(await askConfirm(t('pf_del_q'), t('delete')))) return;
          try { await API.deletePlanFile(f.id); viewProject(document.getElementById('main'), p.id); }
          catch (e) { toast(errText(e), true); }
        } }, ico('x', 16));
      return h('div', { class: 'pfcard' },
        (esImg && u) ? h('a', { href: u, target: '_blank', rel: 'noopener noreferrer' },
            h('img', { src: u, alt: f.file_name || '', loading: 'lazy' }))
          : h('div', { class: 'pfdoc' }, ico('file', 26)),
        h('div', { class: 'pfb' },
          h('b', null, f.title || f.file_name || t('pf_' + f.kind)),
          h('small', null, t('pf_' + f.kind) + ' · ' + (f.taken_on
            ? fDate(f.taken_on + 'T12:00:00', { month: 'short', day: 'numeric' })
            : fDate(f.created_at, { month: 'short', day: 'numeric' }))),
          h('div', { class: 'row gap' }, ver, sw, del)));
    }

    const dia = (f) => f.taken_on || String(f.created_at || '').slice(0, 10);

    const grupos = PF_KINDS.map((k) => {
      const mios = files.filter((f) => f.kind === k);
      if (!mios.length) return null;
      /* "Durante" se parte por dia: la obra es una secuencia, y verla
         revuelta no dice nada. Las demas son un monton, no una linea
         de tiempo, y no ganan nada con el corte. */
      if (k !== 'during') {
        return h('section', { class: 'mb' },
          h('h3', null, t('pf_' + k)),
          h('div', { class: 'pfgrid' }, mios.map(tarjeta)));
      }
      const dias = {};
      mios.forEach((f) => { const d = dia(f); (dias[d] = dias[d] || []).push(f); });
      const orden = Object.keys(dias).sort().reverse();
      return h('section', { class: 'mb' },
        h('h3', null, t('pf_' + k)),
        orden.map((d) => h('div', { class: 'mb' },
          h('h4', { class: 'sub' }, d
            ? fDate(d + 'T12:00:00', { weekday: 'short', month: 'short', day: 'numeric' })
            : '—'),
          h('div', { class: 'pfgrid' }, dias[d].map(tarjeta)))));
    }).filter(Boolean);

    fill(box, cabeza,
      grupos.length ? grupos : empty(t('pf_none'), t('pf_none_sub')));
  }

  /* ---------- SELECCIONES DEL CLIENTE ----------
     Lo que el cliente tiene que escoger. La fecha manda: lo que no se escoge a tiempo
     no llega, y el cronograma se corre. Por eso el plazo va arriba de todo.
     allowance = lo que se presupuestó. Costo real = lo que costó lo que escogió.
     La resta entre las dos es exactamente por donde se va la ganancia. */
  async function selectionsPane(box, p, names) {
    fill(box, spin());
    let list;
    try { list = await API.selections(p.id); }
    catch (e) { console.warn(e); fill(box, empty(t('err_generic'), errText(e))); return; }
    const rank = { pending: 0, chosen: 1, ordered: 2 };
    const sorted = list.slice().sort((a, b) => (rank[a.status] - rank[b.status])
      || String(a.due_on || '9999').localeCompare(String(b.due_on || '9999')) || (a.sort - b.sort));
    const pend = list.filter((x) => x.status === 'pending');
    const today = new Date();
    const redo = () => selectionsPane(box, p, names);

    /* el plazo que corre es el más cercano de lo que TODAVÍA no se escoge */
    const nextDue = pend.map((x) => x.due_on).filter(Boolean).sort()[0] || null;
    let dueLine = null;
    if (nextDue) {
      const n = daysBetween(today, new Date(nextDue + 'T12:00:00'));
      const txt = n < 0 ? (n === -1 ? t('sel_late_one') : t('sel_late', { n: -n }))
        : n === 0 ? t('sel_today') : n === 1 ? t('sel_days_one') : t('sel_days_left', { n: n });
      dueLine = h('div', { class: 'seldue' + (n <= 7 ? ' hot' : '') },
        h('b', null, txt),
        h('span', null, fDate(nextDue + 'T12:00:00', { month: 'long', day: 'numeric' }) + ' · ' + t('sel_blocks')));
    }

    /* Plata: solo sumo lo que tiene allowance cargado. Sin eso no invento totales. */
    const withAll = list.filter((x) => x.allowance != null);
    const allTotal = withAll.reduce((a, x) => a + Number(x.allowance), 0);
    const actTotal = knownSum(withAll,x=>x.actual_cost);
    const diff = Math.round((actTotal - allTotal) * 100) / 100;
    const diffTxt = actTotal===null?'Faltan precios reales':diff > 0 ? t('sel_over', { m: money(diff) })
      : diff < 0 ? t('sel_under', { m: money(-diff) }) : t('sel_oncost');

    const row = (x) => {
      const cls = x.status === 'pending' ? 'warn' : x.status === 'ordered' ? 'ok' : 'gold';
      const over = x.allowance != null && x.actual_cost != null && Number(x.actual_cost) > Number(x.allowance);
      const bits = [L(x, 'room'),
        x.install_on ? t('sel_installs', { d: fDate(x.install_on + 'T12:00:00', { month: 'short', day: 'numeric' }) }) : '',
        x.allowance != null ? (x.actual_cost != null ? money(x.allowance) + ' → ' + money(x.actual_cost) : money(x.allowance)) : '',
        x.choice].filter(Boolean);
      return h('div', { class: 'ckrow sel' + (x.status === 'pending' ? '' : ' set') },
        chip(t('ss_' + x.status), cls),
        h('div', { class: 'tx' }, h('b', null, L(x, 'title')),
          h('small', null, bits.join(' · '),
            over ? chip(t('sel_over', { m: money(Number(x.actual_cost) - Number(x.allowance)) }), 'bad') : null)),
        isStaff() ? h('button', { class: 'btn ghost sm', type: 'button',
          onclick: () => optionsManager(x, p.id, redo) }, t('opts_btn')) : null,
        isStaff() ? h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'),
          onclick: () => selectionEditor(x, p.id, redo) }, ico('edit', 15)) : null);
    };

    fill(box,
      h('div', { class: 'sech' }, h('h3', null, t('sel_h')),
        isStaff() ? h('button', { class: 'btn sm', type: 'button',
          onclick: () => selectionEditor(null, p.id, redo) }, ico('plus', 16), t('add_selection')) : null),
      dueLine,
      h('div', { class: 'stats' },
        h('div', { class: 'stat ' + (pend.length ? 'warn' : 'ok') }, h('span', null, t('sel_pending')), h('b', null, pend.length)),
        withAll.length ? h('div', { class: 'stat' }, h('span', null, t('sel_budget')), h('b', null, money(allTotal))) : null,
        withAll.length ? h('div', { class: 'stat ' + (diff > 0 ? 'bad' : diff < 0 ? 'ok' : '') },
          h('span', null, t('sel_picked')), h('b', null, verifiedMoney(actTotal)), h('small', null, diffTxt)) : null),
      withAll.length ? null : h('p', { class: 'selnote' }, h('b', null, t('sel_no_allow')), ' ', t('sel_no_allow_sub')),
      sorted.length ? h('div', { class: 'cklist' }, sorted.map(row)) : empty(t('sel_empty'), t('sel_empty_sub')));
  }


  /* ---------- las opciones que el cliente va a ver ----------
     Aquí se le arman: foto, link y precio. Sin esto el cliente escribe a ciegas. */
  async function optionsManager(sel, pid, done) {
    const body = h('div', { class: 'mb' }, spin());
    const mo = modal(t('opts_h') + ' · ' + L(sel, 'title'), body, { wide: true });

    async function draw() {
      let list;
      try { list = await API.options(sel.id); }
      catch (e) { fill(body, empty(t('err_generic'), errText(e))); return; }
      const urls = await resolveUrls(list.map((o) => o.photo_path)).catch(() => ({}));

      const row = (o) => h('div', { class: 'optrow' },
        o.photo_path && urls[o.photo_path]
          ? h('img', { class: 'othumb', src: safeUrl(urls[o.photo_path]), alt: '' })
          : h('div', { class: 'othumb none' }),
        h('div', { class: 'tx' }, h('b', null, L(o, 'title')),
          h('small', null, [o.title_en, o.extra, o.note, o.price != null ? money(o.price) : ''
            ].filter(Boolean).join(' · ')),
          /* El link se abre desde aqui. Antes solo decia "con link", que no
             sirve de nada cuando lo que uno necesita es ver la opcion. */
          o.link ? h('a', { class: 'lnk sm', href: safeUrl(o.link), target: '_blank',
            rel: 'noopener noreferrer' }, t('opts_open')) : null,
          o.from_client ? chip(t('opts_fromclient'), 'gold') : null,
          o.reference ? chip(t('opts_ref'), 'mut') : null,
          sel.chosen_option_id === o.id ? chip(t('opts_chosen'), 'ok') : null),
        h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'),
          onclick: () => form(o) }, ico('edit', 15)));

      /* Comparar lado a lado. Dos renders de la misma cocina solo se
         distinguen poniendolos uno junto al otro: en la lista van uno
         debajo del otro y la diferencia se pierde al hacer scroll. Es la
         misma vista que ve el cliente, para revisarla antes de mandarsela. */
      const conFoto = list.filter((o) => o.photo_path && urls[o.photo_path]);

      function compare() {
        const col = (o) => h('div', { class: 'cmpcol' + (sel.chosen_option_id === o.id ? ' on' : '') },
          h('img', { class: 'cmpimg', src: safeUrl(urls[o.photo_path]), alt: L(o, 'title'),
            loading: 'lazy', title: t('opts_cmp_sub'),
            onclick: () => lightbox(urls[o.photo_path], L(o, 'title')) }),
          h('div', { class: 'cmptx' },
            h('b', null, L(o, 'title')),
            o.extra ? h('div', { class: 'oextra' }, o.extra) : null,
            o.price != null ? h('div', { class: 'oprice' }, h('b', null, money(o.price))) : null,
            o.note ? h('small', null, o.note) : null,
            o.reference ? chip(t('opts_ref'), 'mut') : null,
            sel.chosen_option_id === o.id ? chip(t('opts_chosen'), 'ok') : null));

        const mc = modal(t('opts_cmp') + ' · ' + L(sel, 'title'),
          h('div', { class: 'mb' },
            h('p', { class: 'mut sm' }, t('opts_cmp_sub')),
            h('div', { class: 'cmpcols' }, conFoto.map(col))),
          { wide: true });
        /* Comparar necesita mas ancho que un formulario: si las dos fotos
           salen pequenas, el comparador no compara nada. */
        mc.box.classList.add('cmpm');
      }

      fill(body,
        h('p', { class: 'mut sm' }, t('opts_p')),
        list.length ? h('div', { class: 'optlist' }, list.map(row)) : empty(t('opts_none')),
        h('div', { class: 'acts' },
          h('button', { class: 'btn', type: 'button',
            onclick: () => form(null) }, ico('plus', 16), t('opts_add')),
          conFoto.length > 1 ? h('button', { class: 'btn ghost', type: 'button',
            onclick: compare }, t('opts_cmp')) : null));
    }

    function form(o) {
      const f = {
        title: h('input', { required: true, value: o ? o.title : '' }),
        title_en: h('input', { value: o ? o.title_en : '', placeholder: t('opts_en_ph') }),
        note: h('input', { value: o ? o.note : '', placeholder: t('opts_note_ph') }),
        extra: h('input', { value: o ? o.extra : '', placeholder: t('opts_extra_ph') }),
        /* Una carta de color no cabe aqui como opciones una por una. Si la
           opcion es un cuarto, esto le dice al portal del cliente cual
           carta abrirle encima para que escoja su color adentro. */
        palette: (function () {
          const s = h('select', null,
            h('option', { value: '' }, t('opts_pal_no')),
            h('option', { value: 'behr-light' }, t('opts_pal_behr')),
            h('option', { value: 'app-white' }, t('opts_pal_appw')),
            h('option', { value: 'app-ss' }, t('opts_pal_apps')));
          s.value = (o && o.palette) || '';
          return s;
        }()),
        link: h('input', { type: 'url', value: o ? o.link : '', placeholder: 'https://…' }),
        price: h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal',
          value: o && o.price != null ? o.price : '' }),
        photo: h('input', { type: 'file', accept: 'image/*' }),
        /* Una foto de referencia -el antes, un detalle en primer plano- se
           muestra junto a las opciones pero no se puede escoger: el cliente
           no esta decidiendo entre "como esta hoy" y una opcion real. */
        reference: h('input', { type: 'checkbox', checked: !!(o && o.reference) }),
        /* El orden importa: el antes va de primero y un detalle va despues
           de la opcion que ilustra. Numero mas bajo, mas arriba. */
        sort: h('input', { type: 'number', step: '1', inputmode: 'numeric',
          value: o && o.sort != null ? o.sort : '', placeholder: t('opts_sort_ph') }),
      };
      const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
      const m2 = modal(o ? t('opts_edit') : t('opts_add'),
        h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
          await API.saveOption({
            id: o && o.id, selection_id: sel.id, project_id: pid,
            title: f.title.value.trim(), title_en: f.title_en.value.trim(),
            note: f.note.value.trim(), link: f.link.value.trim(),
            extra: f.extra.value.trim(),
            palette: f.palette.value,
            price: f.price.value === '' ? null : Number(f.price.value),
            reference: !!f.reference.checked,
            sort: f.sort.value === '' ? (o ? o.sort : Date.now() % 100000) : Number(f.sort.value),
          }, f.photo.files && f.photo.files[0]);
          m2.close(); toast(t('saved')); draw(); done();
        }); } },
          field(t('opts_title'), f.title),
          field(t('opts_en'), f.title_en),
          h('div', { class: 'two' }, field(t('opts_note'), f.note), field(t('opts_price') + ' ($)', f.price)),
          field(t('opts_extra'), f.extra),
          field(t('opts_pal'), f.palette),
          h('div', { class: 'two' }, field(t('opts_link'), f.link), field(t('opts_sort'), f.sort)),
          field(t('opts_photo'), f.photo),
          h('label', { class: 'chk' }, f.reference,
            h('span', null, h('b', null, t('opts_ref')), h('small', null, t('opts_ref_sub')))),
          h('div', { class: 'acts' },
            o ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => {
              if (await askConfirm(t('opts_del_q'))) { await API.deleteOption(o.id); m2.close(); draw(); done(); }
            } }, t('delete')) : null,
            save)));
    }

    draw();
  }

  function selectionEditor(x, pid, done) {
    const f = {
      title: h('input', { required: true, value: x ? x.title : '' }),
      room: h('input', { value: x ? x.room : '', placeholder: t('sel_room_ph') }),
      status: h('select', { value: x ? x.status : 'pending' },
        ['pending', 'chosen', 'ordered'].map((k) => h('option', { value: k }, t('ss_' + k)))),
      due: h('input', { type: 'date', value: x && x.due_on ? x.due_on : '' }),
      install: h('input', { type: 'date', value: x && x.install_on ? x.install_on : '' }),
      allow: h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal', value: x && x.allowance != null ? x.allowance : '' }),
      actual: h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal', value: x && x.actual_cost != null ? x.actual_cost : '' }),
      choice: h('input', { value: x ? x.choice : '', placeholder: t('sel_choice_ph') }),
      notes: h('textarea', { rows: 3 }, x ? x.notes : '') };
    const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const mo = modal(x ? t('edit_selection') : t('add_selection'),
      h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
        const body = { title: f.title.value.trim(), room: f.room.value.trim(), status: f.status.value,
          due_on: f.due.value || null, install_on: f.install.value || null,
          allowance: f.allow.value === '' ? null : Number(f.allow.value),
          actual_cost: f.actual.value === '' ? null : Number(f.actual.value),
          choice: f.choice.value.trim(), notes: f.notes.value.trim() };
        if (x) await API.setSelection(x.id, body);
        else await API.saveSelection({ ...body, project_id: pid });
        mo.close(); toast(t('saved')); done(); }); } },
        field(t('sel_title'), f.title),
        h('div', { class: 'two' }, field(t('sel_room'), f.room), field(t('sel_status'), f.status)),
        h('div', { class: 'two' }, field(t('sel_due'), f.due), field(t('sel_install'), f.install)),
        h('div', { class: 'two' }, field(t('sel_allowance') + ' ($)', f.allow), field(t('sel_actual') + ' ($)', f.actual)),
        field(t('sel_choice'), f.choice), field(t('sel_notes'), f.notes),
        h('div', { class: 'acts' },
          x && isStaff() ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => {
            if (await askConfirm(t('del_selection_q'))) { await API.deleteSelection(x.id); mo.close(); done(); } } }, t('delete')) : null,
          save)));
  }

  /* ---------- chat del proyecto ---------- */
  const urlCache = {};
  async function resolveUrls(paths) {
    const need = paths.filter((p) => p && !(urlCache[p] && urlCache[p].exp > Date.now()));
    if (need.length) { const got = await API.urls(need); Object.keys(got).forEach((k) => { urlCache[k] = { url: got[k], exp: Date.now() + 50 * 60000 }; }); }
    const o = {}; paths.forEach((p) => { if (urlCache[p]) o[p] = urlCache[p].url; }); return o;
  }
  function lightbox(url, title) { modal(title || '', h('div', { class: 'mb' }, h('img', { class: 'lbimg', src: safeUrl(url), alt: title || '' })), { wide: true }); }

  function feedPane(box, pid, names, canPost) {
    const list = h('div', { class: 'feed', role: 'log', 'aria-live': 'polite' }, spin());
    let last = '', mode = 'text', file = null;
    const txt = h('textarea', { rows: 1, placeholder: t('msg_ph'), 'aria-label': t('msg_ph') });
    const amount = h('input', { type: 'number', inputmode: 'decimal', step: '0.01', min: '0', placeholder: '0.00', 'aria-label': t('amount') });
    const vendor = h('input', { placeholder: t('vendor_ph'), 'aria-label': t('vendor') });
    const rcFields = h('div', { class: 'rcf', hidden: true }, field(t('amount') + ' ($)', amount), field(t('vendor'), vendor));
    const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-hidden': 'true', onchange: (e) => { file = e.target.files[0] || null; drawChip(); } });
    const chipBox = h('div', { class: 'fchipbox' });
    const sendBtn = h('button', { class: 'btn send', type: 'button', 'aria-label': t('send') }, ico('send', 18));
    const mkMode = (k, icon, label) => h('button', { type: 'button', class: 'mbtn', 'aria-pressed': 'false', onclick: (e) => {
      if (k === 'receipt') { mode = mode === 'receipt' ? 'text' : 'receipt'; rcFields.hidden = mode !== 'receipt'; e.currentTarget.setAttribute('aria-pressed', mode === 'receipt' ? 'true' : 'false'); e.currentTarget.classList.toggle('on', mode === 'receipt'); if (mode === 'receipt' && !file) fileIn.click(); }
      else fileIn.click(); }, title: label }, ico(icon, 20), h('span', null, label));
    function drawChip() { fill(chipBox, file ? h('span', { class: 'fch' }, ico('camera', 14), file.name, h('button', { class: 'ib', type: 'button', 'aria-label': t('remove'), onclick: () => { file = null; fileIn.value = ''; drawChip(); } }, ico('x', 12))) : null); }
    async function load(first) {
      const msgs = await API.messages(pid);
      const sig = msgs.length + ':' + (msgs.length ? msgs[msgs.length - 1].id : '');
      if (!first && sig === last) return; last = sig;
      const urls = await resolveUrls(msgs.map((m) => m.file_path));
      const atBottom = first || list.scrollHeight - list.scrollTop - list.clientHeight < 80;
      fill(list);
      if (!msgs.length) list.append(empty(t('feed_empty'), t('feed_empty_sub')));
      let day = '';
      msgs.forEach((m) => {
        const k = dkey(m.created_at);
        if (k !== day) { day = k; list.append(h('div', { class: 'dsep' }, h('span', null, fDate(m.created_at, { weekday: 'long', month: 'short', day: 'numeric' })))); }
        const mine = m.author_id === S.me.id;
        const who = mine ? t('you') : (names[m.author_id] || 'Proven Solutions');
        const bub = h('div', { class: 'bub' + (mine ? ' mine' : '') + (m.kind === 'receipt' ? ' rc' : '') },
          h('div', { class: 'bh' }, h('b', null, who), h('time', null, fTime(m.created_at))));
        if (m.kind === 'receipt') {
          bub.append(h('div', { class: 'rcard' },
            m.file_path && urls[m.file_path] ? h('button', { class: 'thumb', type: 'button', 'aria-label': t('view_receipt'), onclick: () => lightbox(urls[m.file_path], (m.vendor || t('receipt')) + ' · ' + verifiedMoney(m.amount)) }, h('img', { src: safeUrl(urls[m.file_path]), alt: t('receipt'), loading: 'lazy' })) : h('div', { class: 'thumb ph' }, ico('receipt', 26)),
            h('div', { class: 'rinfo' }, h('span', { class: 'rl' }, t('receipt')), h('b', { class: 'amt' }, verifiedMoney(m.amount)), m.vendor ? h('span', null, m.vendor) : null)));
          if (m.body) bub.append(h('p', null, m.body));
        } else {
          if (m.file_path && urls[m.file_path]) bub.append(h('button', { class: 'thumb big', type: 'button', onclick: () => lightbox(urls[m.file_path], who), 'aria-label': t('view_photo') }, h('img', { src: safeUrl(urls[m.file_path]), alt: t('photo'), loading: 'lazy' })));
          if (m.body) bub.append(h('p', null, m.body));
        }
        if (isAdmin()) bub.append(h('button', { class: 'ib del', type: 'button', 'aria-label': t('delete'), onclick: async () => { if (await askConfirm(t('del_msg_q'))) { await API.deleteMessage(m.id); last = ''; load(true); } } }, ico('x', 12)));
        list.append(bub);
      });
      if (atBottom) list.scrollTop = list.scrollHeight;
    }
    sendBtn.addEventListener('click', () => run(sendBtn, async () => {
      const body = txt.value.trim(); const kind = mode === 'receipt' ? 'receipt' : file ? 'photo' : 'text';
      if (kind === 'text' && !body) return;
      let amt = null;
      if (kind === 'receipt') {
        amt = parseFloat(amount.value);
        if (!(amt >= 0) || isNaN(amt)) { toast(t('need_amount'), true); return; }
        if (!file) { toast(t('need_photo'), true); return; }
      }
      await API.postMessage({ project_id: pid, author_id: S.me.id, kind, body, amount: amt, vendor: vendor.value.trim(), file });
      txt.value = ''; amount.value = ''; vendor.value = ''; file = null; fileIn.value = ''; mode = 'text'; rcFields.hidden = true; drawChip();
      box.querySelectorAll('.mbtn').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
      last = ''; await load(true); txt.style.height = '';
    }));
    txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(min-width:700px)').matches) { e.preventDefault(); sendBtn.click(); } });
    txt.addEventListener('input', () => { txt.style.height = 'auto'; txt.style.height = Math.min(txt.scrollHeight, 120) + 'px'; });
    box.append(h('div', { class: 'chatbox' }, list, canPost === false ? null : h('div', { class: 'comp' }, rcFields, chipBox, h('div', { class: 'crow' }, mkMode('photo', 'camera', t('photo')), mkMode('receipt', 'receipt', t('receipt')), txt, sendBtn), fileIn)));
    load(true).catch((e) => { fill(list, empty(t('err_generic'), errText(e))); });
    S.timers.push(setInterval(() => { load(false).catch(() => {}); }, 8000));
  }

  async function receiptsPane(box, pid, names) {
    box.append(spin());
    let all;
    try { all = API.live ? await API.receipts(pid) : (await API.messages(pid)).filter(m => m.kind === 'receipt').reverse(); }
    catch (e) { console.warn(e); fill(box, empty(t('err_generic'), errText(e))); return; }
    const urls = await resolveUrls(all.map((m) => m.file_path));
    const total=knownSum(all,m=>m.amount);
    fill(box, h('div', { class: 'stat' }, h('span', null, 'Soportes · Total documental'), h('b', null, verifiedMoney(total)), h('small', null, t('n_receipts', { n: all.length }))),
      isStaff() ? h('div', { class: 'row end' }, h('button', { class: 'btn ghost sm', type: 'button', onclick: () => exportReceipts(all, names, { [pid]: { name: pid } }, 'recibos-' + pid) }, ico('down', 16), 'CSV')) : null,
      all.length ? receiptGrid(all, urls, names) : empty(t('no_receipts')));
  }
  function receiptGrid(list, urls, names, projects) {
    return h('div', { class: 'rgrid' }, list.map((m) => h('div', { class: 'card rit' },
      m.file_path && urls[m.file_path] ? h('button', { class: 'thumb', type: 'button', onclick: () => lightbox(urls[m.file_path], (m.vendor || t('receipt')) + ' · ' + verifiedMoney(m.amount)), 'aria-label': t('view_receipt') }, h('img', { src: safeUrl(urls[m.file_path]), alt: t('receipt'), loading: 'lazy' })) : h('div', { class: 'thumb ph' }, ico('receipt', 24)),
      h('div', { class: 'rinfo' }, h('b', { class: 'amt' }, verifiedMoney(m.amount)), h('span', null, m.vendor || '—'), projects && projects[m.project_id] ? h('span', { class: 'mut' }, projects[m.project_id].name) : null,
        h('small', { class: 'mut' }, (names[m.author_id] || 'Proven') + ' · ' + fDT(m.created_at)), m.body ? h('small', null, m.body) : null))));
  }
  function exportReceipts(list, names, projects, file) {
    const rows = [['date', 'project', 'vendor', 'amount', 'note', 'by'].map(csvCell).join(',')];
    list.slice().reverse().forEach((m) => rows.push([dkey(m.created_at), (projects[m.project_id] || {}).name || '', m.vendor, Number(m.amount || 0).toFixed(2), m.body, names[m.author_id] || ''].map(csvCell).join(',')));
    download(file + '.csv', rows.join('\n'));
  }

  function teamPane(box, p, people, profiles) {
    const pm = {}; profiles.forEach((x) => { pm[x.id] = x; });
    box.append(people.length ? h('div', { class: 'grid' }, people.map((x) => h('div', { class: 'card person' }, h('span', { class: 'av' }, ini(x.full_name)),
      h('div', null, h('b', null, x.full_name), h('div', { class: 'row gap' }, chip(t(x.role === 'foreman' ? 'foreman' : 'member'), x.role === 'foreman' ? 'gold' : 'mut'))),
      pm[x.id] && pm[x.id].phone ? h('a', { class: 'lnk', href: 'tel:' + pm[x.id].phone.replace(/[^\d+]/g, '') }, pm[x.id].phone) : null))) : empty(t('no_team')));
  }

  /* ============================ RELOJ ============================ */
  async function clockCard(box, opts) {
    opts = opts || {};
    const card = h('div', { class: 'card clock' }); box.append(card);
    let projects = opts.projects;
    async function draw() {
      const open = await API.myOpen();
      if (!projects) projects = await API.projects();
      const pname = (id) => (projects.find((p) => p.id === id) || {}).name || '—';
      fill(card);
      if (!open) {
        const choices = projects.filter((p) => p.status === 'active');
        const sel = h('select', { 'aria-label': t('project') }, choices.map((p) => h('option', { value: p.id }, p.name)));
        if (opts.projectId) sel.value = opts.projectId;
        const go = h('button', { class: 'btn big', type: 'button' }, ico('clock', 20), t('clock_in'));
        go.addEventListener('click', () => run(go, async () => { await API.clockIn(opts.projectId || sel.value); toast(t('clocked_in_ok')); await draw(); if (opts.onChange) opts.onChange(); }));
        card.append(h('div', { class: 'ck off' }, h('div', null, h('span', { class: 'dot' }), h('b', null, t('not_clocked')), opts.projectId ? h('small', null, pname(opts.projectId)) : null),
          choices.length ? h('div', { class: 'ckact' }, opts.projectId ? null : sel, go) : h('small', null, t('no_active_projects'))));
        return;
      }
      const onBreak = (open.breaks || []).some((b) => !b.end_at);
      const net = h('b', { class: 'big' }); const upd = () => { net.textContent = hm(entryMin(open)); };
      upd(); S.timers.push(setInterval(upd, 20000));
      const brk = h('button', { class: 'btn ghost', type: 'button' }, onBreak ? t('end_break') : t('start_break'));
      brk.addEventListener('click', () => run(brk, async () => { await (onBreak ? API.endBreak() : API.startBreak()); await draw(); }));
      const out = h('button', { class: 'btn danger', type: 'button' }, t('clock_out'));
      out.addEventListener('click', () => run(out, async () => { if (!(await askConfirm(t('clock_out_q'), t('clock_out')))) return; await API.clockOut(); toast(t('clocked_out_ok')); await draw(); if (opts.onChange) opts.onChange(); }));
      card.append(h('div', { class: 'ck on' }, h('div', null, h('span', { class: 'dot live' }), h('b', null, onBreak ? t('on_break') : t('on_site')), h('small', null, pname(open.project_id) + ' · ' + t('since') + ' ' + fTime(open.clock_in))),
        h('div', { class: 'ckt' }, h('small', null, t('worked_today')), net), h('div', { class: 'ckact' }, brk, out)));
      if (opts.projectId && open.project_id !== opts.projectId) card.prepend(h('p', { class: 'warnbar' }, t('other_project', { name: pname(open.project_id) })));
    }
    try { await draw(); } catch (e) { fill(card, h('small', null, errText(e))); }
  }
  async function viewClock(main) {
    const me = S.me; const projects = await API.projects();
    const pm = {}; projects.forEach((p) => { pm[p.id] = p; });
    const slot = h('div'); const tsBox = h('div');
    fill(main, secH(t('tab_clock')), slot, h('h3', { class: 'sub' }, t('my_hours')), tsBox);
    await clockCard(slot, { projects, onChange: () => { fill(tsBox); timesheet(tsBox, { fixedPerson: me.id, names: { [me.id]: me.full_name }, projects: pm, canEdit: false }); } });
    timesheet(tsBox, { fixedPerson: me.id, names: { [me.id]: me.full_name }, projects: pm, canEdit: false });
  }

  /* ---------- hoja de horas (semana / mes) ---------- */
  function timesheet(box, o) {
    const st = S.ts; const bodyBox = h('div'); const ctrl = h('div', { class: 'tsbar' });
    box.append(ctrl, bodyBox);
    const range = () => {
      if (st.mode === 'week') { const a = weekStart(st.anchor); return [a, addDays(a, 7)]; }
      const a = new Date(st.anchor.getFullYear(), st.anchor.getMonth(), 1); return [a, new Date(a.getFullYear(), a.getMonth() + 1, 1)];
    };
    const label = () => { const [a, b] = range(); return st.mode === 'week' ? fDate(a, { month: 'short', day: 'numeric' }) + ' – ' + fDate(addDays(b, -1), { month: 'short', day: 'numeric' }) : fDate(a, { month: 'long', year: 'numeric' }); };
    const shift = (n) => { st.anchor = st.mode === 'week' ? addDays(st.anchor, 7 * n) : new Date(st.anchor.getFullYear(), st.anchor.getMonth() + n, 1); load(); };
    let rowsAll = [];
    async function load() {
      fill(bodyBox, spin()); drawCtrl();
      const [a, b] = range(); let rows = await API.entries(a, b);
      if (o.fixedPerson) rows = rows.filter((e) => e.worker_id === o.fixedPerson);
      if (o.fixedProject) rows = rows.filter((e) => e.project_id === o.fixedProject);
      if (!o.fixedPerson && st.person) rows = rows.filter((e) => e.worker_id === st.person);
      if (!o.fixedProject && st.project) rows = rows.filter((e) => e.project_id === st.project);
      rowsAll = rows; draw(rows, a, b);
    }
    function drawCtrl() {
      const personSel = !o.fixedPerson && o.people ? h('select', { 'aria-label': t('person'), onchange: (e) => { st.person = e.target.value; load(); } }, h('option', { value: '' }, t('everyone')), o.people.map((p) => h('option', { value: p.id }, p.full_name))) : null;
      if (personSel) personSel.value = st.person;
      const projSel = !o.fixedProject && o.projects ? h('select', { 'aria-label': t('project'), onchange: (e) => { st.project = e.target.value; load(); } }, h('option', { value: '' }, t('all_projects')), Object.keys(o.projects).map((k) => h('option', { value: k }, o.projects[k].name))) : null;
      if (projSel) projSel.value = st.project;
      fill(ctrl, h('div', { class: 'seg', role: 'group' }, ['week', 'month'].map((k) => h('button', { type: 'button', class: st.mode === k ? 'on' : '', 'aria-pressed': st.mode === k ? 'true' : 'false', onclick: () => { st.mode = k; load(); } }, t(k)))),
        h('div', { class: 'nav2' }, h('button', { class: 'ib', type: 'button', 'aria-label': t('prev'), onclick: () => shift(-1) }, ico('back', 18)), h('b', null, label()),
          h('button', { class: 'ib flip', type: 'button', 'aria-label': t('next'), onclick: () => shift(1) }, ico('back', 18)),
          h('button', { class: 'lnk', type: 'button', onclick: () => { st.anchor = new Date(); load(); } }, t('today'))),
        personSel, projSel,
        o.canEdit ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => entryEditor(null) }, ico('plus', 16), t('add_entry')) : null,
        o.canEdit || o.csv ? h('button', { class: 'btn ghost sm', type: 'button', onclick: exportCsv }, ico('down', 16), 'CSV') : null);
    }
    function exportCsv() {
      const rows = [['person', 'project', 'date', 'clock_in', 'clock_out', 'break_min', 'net_hours'].map(csvCell).join(',')];
      rowsAll.forEach((e) => rows.push([(o.names[e.worker_id] || ''), (o.projects && o.projects[e.project_id] ? o.projects[e.project_id].name : ''), dkey(e.clock_in), fTime(e.clock_in), e.clock_out ? fTime(e.clock_out) : '', Math.round(breakMin(e)), (entryMin(e) / 60).toFixed(2)].map(csvCell).join(',')));
      download((o.csvName || 'horas') + '-' + dkey(range()[0]) + '.csv', rows.join('\n'));
    }
    function draw(rows, a, b) {
      if (!rows.length) { fill(bodyBox, empty(t('no_hours'))); return; }
      const by = {}; rows.forEach((e) => { (by[e.worker_id] = by[e.worker_id] || []).push(e); });
      const days = []; if (st.mode === 'week') for (let i = 0; i < 7; i++) days.push(addDays(a, i));
      const ids = Object.keys(by).sort((x, y) => (o.names[x] || '').localeCompare(o.names[y] || ''));
      const grand = rows.reduce((s, e) => s + entryMin(e), 0);
      const tbl = h('table', { class: 'tt' });
      tbl.append(h('thead', null, h('tr', null, h('th', { class: 'sticky' }, t('person')),
        st.mode === 'week' ? days.map((d) => h('th', { class: 'num' + (dkey(d) === dkey(new Date()) ? ' today' : '') }, fDate(d, { weekday: 'short' }), h('small', null, d.getDate()))) : [h('th', { class: 'num' }, t('days')), h('th', { class: 'num' }, t('breaks'))],
        h('th', { class: 'num' }, t('total')))));
      const tb = h('tbody');
      ids.forEach((id) => {
        const es = by[id]; const tot = es.reduce((s, e) => s + entryMin(e), 0); let open = false;
        const detail = h('tr', { class: 'det', hidden: true }, h('td', { colspan: st.mode === 'week' ? 9 : 4 }, detailList(es)));
        const row = h('tr', { class: 'prow', tabindex: '0', role: 'button', 'aria-expanded': 'false', onclick: tog, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } } },
          h('td', { class: 'sticky' }, h('span', { class: 'av sm' }, ini(o.names[id])), ' ', o.names[id] || '—', es.some((e) => !e.clock_out) ? h('span', { class: 'dot live sm', title: t('on_site') }) : null),
          st.mode === 'week' ? days.map((d) => { const m = es.filter((e) => dkey(e.clock_in) === dkey(d)).reduce((s, e) => s + entryMin(e), 0); return h('td', { class: 'num' + (m ? '' : ' z') }, m ? hm(m) : '·'); })
            : [h('td', { class: 'num' }, new Set(es.map((e) => dkey(e.clock_in))).size), h('td', { class: 'num' }, hm(es.reduce((s, e) => s + breakMin(e), 0)))],
          h('td', { class: 'num strong' }, hm(tot)));
        function tog() { open = !open; detail.hidden = !open; row.setAttribute('aria-expanded', open ? 'true' : 'false'); row.classList.toggle('open', open); }
        tb.append(row, detail);
      });
      tb.append(h('tr', { class: 'sum' }, h('td', { class: 'sticky' }, t('total')), st.mode === 'week' ? days.map((d) => h('td', { class: 'num' }, hm(rows.filter((e) => dkey(e.clock_in) === dkey(d)).reduce((s, e) => s + entryMin(e), 0)))) : [h('td'), h('td')], h('td', { class: 'num strong' }, hm(grand))));
      tbl.append(tb); fill(bodyBox, h('div', { class: 'tscroll' }, tbl), h('p', { class: 'mut small' }, t('tap_row')));
    }
    function detailList(es) {
      return h('ul', { class: 'dl' }, es.slice().sort((x, y) => x.clock_in.localeCompare(y.clock_in)).map((e) => h('li', null,
        h('span', { class: 'd1' }, fDate(e.clock_in)), h('span', { class: 'd2' }, (o.projects && o.projects[e.project_id] ? o.projects[e.project_id].name : '')),
        h('span', { class: 'd3' }, fTime(e.clock_in) + ' → ' + (e.clock_out ? fTime(e.clock_out) : t('on_site'))),
        h('span', { class: 'd4' }, t('break_short') + ' ' + hm(breakMin(e))), h('b', { class: 'd5' }, hm(entryMin(e))),
        o.canEdit ? h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'), onclick: (ev) => { ev.stopPropagation(); entryEditor(e); } }, ico('edit', 15)) : null)));
    }
    function entryEditor(e) {
      const inn = h('input', { type: 'datetime-local', required: true, value: e ? toLocalInput(e.clock_in) : '' }); const out = h('input', { type: 'datetime-local', value: e ? toLocalInput(e.clock_out) : '' });
      const ws = o.people ? o.people.filter((p) => p.status === 'approved' && !p.is_admin && !p.is_client) : [];
      const wsel = h('select', { required: true }, ws.map((p) => h('option', { value: p.id }, p.full_name))); const psel = h('select', { required: true }, Object.keys(o.projects || {}).map((k) => h('option', { value: k }, o.projects[k].name)));
      if (o.fixedProject) psel.value = o.fixedProject;
      const err = h('p', { class: 'err' }); const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
      const m = modal(e ? t('edit_entry') : t('add_entry'), h('form', { class: 'mb frm', onsubmit: async (ev) => {
        ev.preventDefault(); const ci = fromLocalInput(inn.value), co = fromLocalInput(out.value);
        if (co && co <= ci) { err.textContent = t('out_after_in'); return; }
        await run(save, async () => { await API.saveEntry({ id: e && e.id, clock_in: ci, clock_out: co, worker_id: wsel.value, project_id: psel.value }); m.close(); toast(t('saved')); load(); });
      } }, e ? null : field(t('person'), wsel), e ? null : field(t('project'), psel), field(t('clock_in'), inn), field(t('clock_out'), out, t('leave_open')), err,
      h('div', { class: 'acts' }, e ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => { if (await askConfirm(t('del_entry_q'))) { await API.deleteEntry(e.id); m.close(); load(); } } }, t('delete')) : null, save)));
    }
    load().catch((er) => fill(bodyBox, empty(t('err_generic'), errText(er))));
  }

  /* ============================ ASISTENCIA (staff) ============================ */
  async function viewAttendance(main) {
    const [people, projects, openList] = await Promise.all([API.profiles(), API.projects(), API.openEntries()]);
    const names = {}; people.forEach((p) => { names[p.id] = p.full_name; });
    const pm = {}; projects.forEach((p) => { pm[p.id] = p; });
    const live = h('div', { class: 'card nowbox' });
    const drawNow = (list) => {
      fill(live, h('div', { class: 'row between' }, h('h3', null, h('span', { class: 'dot live' }), t('on_site_now')), chip(String(list.length), list.length ? 'ok' : 'mut')),
        list.length ? h('div', { class: 'nowlist' }, list.map((e) => { const br = (e.breaks || []).some((b) => !b.end_at);
          return h('div', { class: 'nowit' }, h('span', { class: 'av' }, ini(names[e.worker_id])), h('div', null, h('b', null, names[e.worker_id] || '—'), h('small', null, (pm[e.project_id] ? pm[e.project_id].name : '—') + ' · ' + t('since') + ' ' + fTime(e.clock_in))), br ? chip(t('on_break'), 'warn') : chip(hm(entryMin(e)), 'ok')); }))
          : h('p', { class: 'mut' }, t('nobody_now')));
    };
    drawNow(openList);
    S.timers.push(setInterval(async () => { try { drawNow(await API.openEntries()); } catch (e) { /* ok */ } }, 30000));
    const tsBox = h('div');
    fill(main, secH(t('tab_attendance')), live, h('h3', { class: 'sub' }, t('timesheet')), tsBox);
    timesheet(tsBox, { names, projects: pm, people, canEdit: true, csv: true, csvName: 'asistencia' });
  }

  /* ============================ RECIBOS (staff) ============================ */
  async function viewReceipts(main) {
    const [all, projects, people] = await Promise.all([API.receipts(), API.projects(), API.profiles()]);
    const names = {}; people.forEach((p) => { names[p.id] = p.full_name; });
    const pm = {}; projects.forEach((p) => { pm[p.id] = p; });
    const st = S.rc; const a = new Date(st.anchor.getFullYear(), st.anchor.getMonth(), 1), b = new Date(a.getFullYear(), a.getMonth() + 1, 1);
    let list = all.filter((m) => +new Date(m.created_at) >= +a && +new Date(m.created_at) < +b);
    if (st.project) list = list.filter((m) => m.project_id === st.project);
    const urls = await resolveUrls(list.map((m) => m.file_path));
    const total=knownSum(list,m=>m.amount);
    const groups=new Map();
    for(const m of list) {
      if(!groups.has(m.project_id))groups.set(m.project_id,[]);
      groups.get(m.project_id).push(m);
    }
    const byP = Object.fromEntries(Array.from(groups,([id,items])=>[id,knownSum(items,m=>m.amount)]));
    const psel = h('select', { 'aria-label': t('project'), onchange: (e) => { st.project = e.target.value; refresh(); } }, h('option', { value: '' }, t('all_projects')), projects.map((p) => h('option', { value: p.id }, p.name))); psel.value = st.project;
    fill(main, secH(t('tab_receipts')),
      h('div', { class: 'tsbar' }, h('div', { class: 'nav2' }, h('button', { class: 'ib', type: 'button', 'aria-label': t('prev'), onclick: () => { st.anchor = new Date(a.getFullYear(), a.getMonth() - 1, 1); refresh(); } }, ico('back', 18)), h('b', null, fDate(a, { month: 'long', year: 'numeric' })),
        h('button', { class: 'ib flip', type: 'button', 'aria-label': t('next'), onclick: () => { st.anchor = new Date(a.getFullYear(), a.getMonth() + 1, 1); refresh(); } }, ico('back', 18))), psel,
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => exportReceipts(list, names, pm, 'recibos-' + dkey(a).slice(0, 7)) }, ico('down', 16), 'CSV')),
      h('div', { class: 'stats' }, h('div', { class: 'stat' }, h('span', null, 'Soportes · Total documental'), h('b', null, verifiedMoney(total)), h('small', null, t('n_receipts', { n: list.length }))),
        Object.keys(byP).sort((x, y) => byP[y] - byP[x]).map((k) => h('div', { class: 'stat' }, h('span', null, pm[k] ? pm[k].name : '—'), h('b', null, verifiedMoney(byP[k]))))),
      list.length ? receiptGrid(list, urls, names, pm) : empty(t('no_receipts')));
  }

  /* ============================ TURNOS ============================ */
  async function viewShifts(main) {
    const shifts = await API.shifts();
    if (isStaff()) {
      const [claims, people] = await Promise.all([API.claims(), API.profiles()]);
      const nm = {}; people.forEach((p) => { nm[p.id] = p.full_name; });
      fill(main, secH(t('tab_shifts'), h('button', { class: 'btn sm', type: 'button', onclick: () => shiftEditor(null) }, ico('plus', 16), t('post_shift'))),
        shifts.length ? h('div', { class: 'grid' }, shifts.map((s) => h('div', { class: 'card shift' + (s.status === 'closed' ? ' dim' : '') },
          h('div', { class: 'row between' }, h('h3', null, s.title), statusChip(s.status)),
          h('p', { class: 'mut' }, [s.starts_at ? fDT(s.starts_at) : '', s.hours ? s.hours + ' h' : '', s.rate].filter(Boolean).join(' · ')),
          s.address ? h('p', { class: 'addr' }, ico('pin', 14), s.address) : null, h('div', { class: 'bar' }, h('i', { style: 'width:' + Math.min(100, (s.taken / s.spots) * 100) + '%' })),
          h('small', null, t('spots_taken', { a: s.taken, b: s.spots })),
          h('div', { class: 'takers' }, claims.filter((c) => c.shift_id === s.id).map((c) => h('span', { class: 'chip mut' }, nm[c.worker_id] || '—', h('button', { class: 'ib x', type: 'button', 'aria-label': t('remove'), onclick: async () => { await API.removeClaim(s.id, c.worker_id); refresh(); } }, ico('x', 11))))),
          h('div', { class: 'acts' }, h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => { await API.saveShift({ id: s.id, status: s.status === 'open' ? 'closed' : 'open' }); refresh(); } }, s.status === 'open' ? t('close_shift') : t('reopen_shift')),
            h('button', { class: 'btn ghost sm', type: 'button', onclick: () => shiftEditor(s) }, t('edit')),
            h('button', { class: 'btn ghost sm danger-t', type: 'button', onclick: async () => { if (await askConfirm(t('del_shift_q'))) { await API.deleteShift(s.id); refresh(); } } }, t('delete')))))) : empty(t('no_shifts_staff')));
      return;
    }
    fill(main, secH(t('tab_shifts')), h('p', { class: 'mut' }, t('shifts_intro')),
      shifts.length ? h('div', { class: 'grid' }, shifts.map((s) => {
        const left = s.spots - s.taken; const full = left <= 0 && !s.mine; const closed = s.status === 'closed' && !s.mine;
        const btn = h('button', { class: 'btn' + (s.mine ? ' ghost' : ''), type: 'button', disabled: full || closed }, s.mine ? t('release') : full ? t('full') : closed ? t('st_closed') : t('accept_shift'));
        btn.addEventListener('click', () => run(btn, async () => { if (s.mine) { if (!(await askConfirm(t('release_q'), t('release')))) return; await API.releaseShift(s.id); } else { await API.claimShift(s.id); toast(t('shift_taken_ok')); } refresh(); }));
        return h('div', { class: 'card shift' + (full || closed ? ' dim' : '') }, h('div', { class: 'row between' }, h('h3', null, s.title), s.mine ? chip(t('youre_in'), 'ok') : chip(t('spots_left', { n: Math.max(0, left) }), left > 0 ? 'warn' : 'mut')),
          s.starts_at ? h('p', { class: 'when' }, fDT(s.starts_at)) : null, h('p', { class: 'mut' }, [s.hours ? s.hours + ' h' : '', s.rate].filter(Boolean).join(' · ')),
          s.address ? h('a', { class: 'addr', href: mapsUrl(s.address), target: '_blank', rel: 'noopener' }, ico('pin', 14), s.address) : null, s.notes ? h('p', { class: 'note2' }, s.notes) : null, btn);
      })) : empty(t('no_shifts')));
  }
  function shiftEditor(s) {
    const f = { title: h('input', { required: true, value: s ? s.title : '' }), address: h('input', { value: s ? s.address : '' }), starts: h('input', { type: 'datetime-local', value: s ? toLocalInput(s.starts_at) : '' }),
      hours: h('input', { type: 'number', step: '0.5', min: '0', value: s && s.hours != null ? s.hours : 8 }), rate: h('input', { value: s ? s.rate : '', placeholder: t('rate_ph') }), spots: h('input', { type: 'number', min: '1', required: true, value: s ? s.spots : 1 }), notes: h('textarea', { rows: 3 }, s ? s.notes : '') };
    f.notes.value = s ? s.notes : ''; const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const m = modal(s ? t('edit_shift') : t('post_shift'), h('form', { class: 'mb frm', onsubmit: async (e) => {
      e.preventDefault(); await run(save, async () => { await API.saveShift({ id: s && s.id, title: f.title.value.trim(), address: f.address.value.trim(), starts_at: fromLocalInput(f.starts.value), hours: f.hours.value ? Number(f.hours.value) : null, rate: f.rate.value.trim(), spots: Number(f.spots.value) || 1, notes: f.notes.value.trim(), status: s ? s.status : 'open' }); m.close(); toast(t('saved')); refresh(); });
    } }, field(t('shift_title'), f.title), field(t('address'), f.address), field(t('when'), f.starts), h('div', { class: 'two' }, field(t('hours'), f.hours), field(t('rate'), f.rate)), field(t('spots'), f.spots), field(t('notes'), f.notes), h('div', { class: 'acts' }, save)));
  }

  /* ============================ DOCUMENTOS ============================ */
  async function viewDocs(main) {
    const [reqs, docs] = await Promise.all([API.requirements(), API.docs()]);
    if (isStaff()) return docsStaff(main, reqs, docs);
    const mine = reqs.filter((r) => r.for_grp === 'all' || r.for_grp === S.me.grp);
    const byReq = {}; docs.forEach((d) => { byReq[d.requirement_id] = d; });
    fill(main, secH(t('tab_docs')), mine.length ? h('div', { class: 'grid' }, mine.map((r) => docCard(r, byReq[r.id]))) : empty(t('no_docs')));
  }
  function docCard(r, d) {
    const card = h('div', { class: 'card doc' }, h('div', { class: 'row between' }, h('h3', null, r.title), d ? statusChip(d.status) : chip(t('missing'), 'bad')));
    if (d && d.status === 'rejected' && d.note) card.append(h('p', { class: 'warnbar' }, t('rejected_note') + ' ' + d.note));
    if (d && d.status === 'approved') { card.append(h('p', { class: 'mut' }, r.kind === 'sign' ? t('signed_by', { n: d.signed_name }) : d.file_name)); return card; }
    if (r.kind === 'upload') {
      if (d && d.file_name) card.append(h('p', { class: 'mut' }, ico('file', 14), d.file_name));
      const inp = h('input', { type: 'file', accept: 'image/*,application/pdf', hidden: true, onchange: (e) => { const f = e.target.files[0]; if (f) run(btn, async () => { await API.uploadDoc(r.id, f); toast(t('uploaded')); refresh(); }); } });
      const btn = h('button', { class: 'btn' + (d ? ' ghost' : ''), type: 'button', onclick: () => inp.click() }, ico('camera', 16), d ? t('replace_file') : t('upload_file'));
      card.append(btn, inp);
    } else {
      if (d && d.signed_name) card.append(h('p', { class: 'mut' }, t('signed_by', { n: d.signed_name }) + ' · ' + fDate(d.signed_at)));
      const body = h('div', { class: 'agree' }, r.body || '—'); const nm = h('input', { required: true, placeholder: t('type_full_name'), value: S.me.full_name }); const cb = h('input', { type: 'checkbox', required: true });
      const sb = h('button', { class: 'btn', type: 'submit' }, t('sign_now'));
      card.append(h('details', null, h('summary', null, d ? t('sign_again') : t('read_sign')), body, h('form', { class: 'frm', onsubmit: (e) => { e.preventDefault(); run(sb, async () => { await API.signDoc(r.id, nm.value.trim()); toast(t('signed_ok')); refresh(); }); } },
        h('label', { class: 'chk' }, cb, h('span', null, t('agree_text'))), field(t('type_full_name'), nm), sb)));
    }
    return card;
  }
  function docsStaff(main, reqs, docs) {
    return Promise.all([API.profiles()]).then(([people]) => {
      const nm = {}; people.forEach((p) => { nm[p.id] = p; });
      const rq = {}; reqs.forEach((r) => { rq[r.id] = r; });
      const review = docs.filter((d) => d.status === 'submitted');
      const approved = people.filter((p) => p.status === 'approved' && !p.is_admin && !p.is_client && !p.is_office);
      const missing = []; approved.forEach((p) => reqs.filter((r) => r.required && (r.for_grp === 'all' || r.for_grp === p.grp)).forEach((r) => { const d = docs.find((x) => x.worker_id === p.id && x.requirement_id === r.id); if (!d || d.status === 'rejected') missing.push({ p, r, rejected: !!d }); }));
      const openDoc = async (d) => {
        if (d.file_path) { const u = await API.urls([d.file_path], 'worker-docs'); const url = u[d.file_path]; if (!url) { toast(t('err_generic'), true); return; } if (/\.(jpe?g|png|gif|webp)$/i.test(d.file_name || '')) lightbox(url, d.file_name); else window.open(url, '_blank', 'noopener'); }
      };
      fill(main, secH(t('tab_docs')),
        h('h3', { class: 'sub' }, t('to_review'), ' ', chip(String(review.length), review.length ? 'warn' : 'mut')),
        review.length ? h('div', { class: 'list' }, review.map((d) => h('div', { class: 'card lrow' }, h('div', null, h('b', null, (nm[d.worker_id] || {}).full_name || '—'), h('small', null, (rq[d.requirement_id] || {}).title + ' · ' + (d.file_name || t('signed_by', { n: d.signed_name })))),
          h('div', { class: 'acts' }, d.file_path ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => openDoc(d) }, t('view')) : null,
            h('button', { class: 'btn sm', type: 'button', onclick: async () => { await API.setDocStatus(d.id, 'approved'); refresh(); } }, ico('check', 16), t('approve')),
            h('button', { class: 'btn ghost sm danger-t', type: 'button', onclick: () => { const nt = h('input', { placeholder: t('reject_reason') }); const go = h('button', { class: 'btn danger', type: 'submit' }, t('reject')); const m = modal(t('reject'), h('form', { class: 'mb frm', onsubmit: async (e) => { e.preventDefault(); await API.setDocStatus(d.id, 'rejected', nt.value.trim()); m.close(); refresh(); } }, field(t('reject_reason'), nt), go)); } }, t('reject')))))) : empty(t('nothing_review')),
        h('h3', { class: 'sub' }, t('whos_missing'), ' ', chip(String(missing.length), missing.length ? 'bad' : 'ok')),
        missing.length ? h('div', { class: 'list' }, missing.map((x) => h('div', { class: 'card lrow slim' }, h('span', null, h('b', null, x.p.full_name), ' — ', x.r.title), chip(t(x.rejected ? 'st_rejected' : 'missing'), 'bad')))) : empty(t('all_docs_in')),
        secH(t('required_docs'), h('button', { class: 'btn ghost sm', type: 'button', onclick: () => reqEditor(null) }, ico('plus', 16), t('add'))),
        h('div', { class: 'list' }, reqs.map((r) => h('div', { class: 'card lrow slim' }, h('span', null, h('b', null, r.title), ' ', chip(t('kind_' + r.kind), 'mut'), ' ', chip(t('for_' + r.for_grp), 'mut')), h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'), onclick: () => reqEditor(r) }, ico('edit', 16))))));
    });
  }
  function reqEditor(r) {
    const f = { title: h('input', { required: true, value: r ? r.title : '' }), kind: h('select', null, ['upload', 'sign'].map((k) => h('option', { value: k }, t('kind_' + k)))), grp: h('select', null, ['all', 'crew', 'gigs'].map((k) => h('option', { value: k }, t('for_' + k)))), body: h('textarea', { rows: 8 }, r ? r.body : '') };
    f.kind.value = r ? r.kind : 'upload'; f.grp.value = r ? r.for_grp : 'all'; f.body.value = r ? r.body : '';
    const bodyF = field(t('agreement_text'), f.body, t('agreement_hint')); const upd = () => { bodyF.hidden = f.kind.value !== 'sign'; }; f.kind.addEventListener('change', upd); upd();
    const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const m = modal(r ? t('edit') : t('add'), h('form', { class: 'mb frm', onsubmit: async (e) => { e.preventDefault(); await run(save, async () => { await API.saveRequirement({ id: r && r.id, title: f.title.value.trim(), kind: f.kind.value, for_grp: f.grp.value, body: f.kind.value === 'sign' ? f.body.value : '', required: true, sort: r ? r.sort : 99 }); m.close(); refresh(); }); } },
      field(t('doc_title'), f.title), h('div', { class: 'two' }, field(t('type'), f.kind), field(t('applies_to'), f.grp)), bodyF,
      h('div', { class: 'acts' }, r ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => { if (await askConfirm(t('del_req_q'))) { await API.deleteRequirement(r.id); m.close(); refresh(); } } }, t('delete')) : null, save)), { wide: true });
  }

  /* ============================ PAGOS ============================ */
  async function viewPay(main) {
    const records=await API.payments();
    const pays=isAdmin()?records:records.filter(p=>p.worker_id===S.me.id);
    if (!isAdmin()) {
      const y=nyDay().slice(0,4); const ytd=knownSum(pays.filter(p=>p.worker_id===S.me.id&&p.paid_on?.startsWith(y+'-')&&p.paid_on<=nyDay()),p=>p.amount);
      fill(main, secH(t('tab_pay')), h('div', { class: 'stat' }, h('span', null, t('paid_ytd', { y })), h('b', null, verifiedMoney(ytd)),h('small',null,'Solo pagos registrados en payments. No incluye desembolsos por jornada ajenos a este registro.')),
        pays.length ? h('div', { class: 'list' }, pays.map((p) => h('div', { class: 'card lrow' }, h('div', null, h('b', null, money(p.amount)), h('small', null, [fDate(p.paid_on + 'T12:00:00', { month: 'short', day: 'numeric', year: 'numeric' }), p.method, p.memo].filter(Boolean).join(' · ')))))) : empty(t('no_pay')));
      return;
    }
    const people = (await API.profiles()).filter((p) => p.status === 'approved' && !p.is_admin && !p.is_client); const nm = {}; people.forEach((p) => { nm[p.id] = p.full_name; });
    const sel = h('select', { required: true }, people.map((p) => h('option', { value: p.id }, p.full_name))); const amt = h('input', { type: 'number', step: '0.01', min: '0', required: true, inputmode: 'decimal' });
    const date = h('input', { type: 'date', required: true, value: dkey(new Date()) }); const meth = h('select', null, ['Zelle', 'Cash', 'Check', 'ACH', 'Other'].map((x) => h('option', { value: x }, x))); const memo = h('input', { placeholder: t('pay_memo_ph') });
    const go = h('button', { class: 'btn', type: 'submit' }, t('record_payment'));
    fill(main, secH(t('tab_pay')), integrityOverview(await API.projects()), h('p',{class:'mut'},'Historial de pagos heredados sin asignación de obra. Antes de registrar revisa los desembolsos en Nómina.'), h('form', { class: 'card frm payform', onsubmit: (e) => { e.preventDefault(); run(go, async () => { await API.savePayment({ worker_id: sel.value, amount: Number(amt.value), paid_on: date.value, method: meth.value, memo: memo.value.trim() }); toast(t('saved')); refresh(); }); } },
      h('div', { class: 'two' }, field(t('person'), sel), field(t('amount') + ' ($)', amt)), h('div', { class: 'two' }, field(t('date'), date), field(t('method'), meth)), field(t('notes'), memo), go),
      pays.length ? h('div', { class: 'list' }, pays.map((p) => h('div', { class: 'card lrow' }, h('div', null, h('b', null, (nm[p.worker_id] || '—') + ' · ' + money(p.amount)), h('small', null, [fDate(p.paid_on + 'T12:00:00', { month: 'short', day: 'numeric', year: 'numeric' }), p.method, p.memo].filter(Boolean).join(' · '))),
        h('button', { class: 'ib', type: 'button', 'aria-label': t('delete'), onclick: async () => { if (await askConfirm(t('del_pay_q'))) { await API.deletePayment(p.id); refresh(); } } }, ico('x', 16))))) : empty(t('no_pay_admin')));
  }

  /* Las cuentas creadas desde Supabase entran sin nombre: ahí no hay formulario
     que lo pida. Esto deja ponérselo sin tocar la base. */
  function clientNameEditor(c, done) {
    const f = {
      full_name: h('input', { required: true, value: c.full_name || '' }),
      phone: h('input', { type: 'tel', value: c.phone || '' }),
    };
    const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const m = modal(c.email, h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
      await API.updateProfile(c.id, { full_name: f.full_name.value.trim(), phone: f.phone.value.trim() });
      m.close(); toast(t('saved')); done();
    }); } },
      field(t('full_name'), f.full_name),
      field(t('phone'), f.phone),
      h('div', { class: 'acts' }, save)));
  }

  /* Un ayudante por día no tiene correo y no va a registrarse en nada, pero
     sus horas sí hay que apuntarlas. Esto crea la ficha a mano: queda en la
     lista de Horas y en los equipos de obra, sin cuenta ni acceso. */
  function offlinePersonEditor(done) {
    const f = {
      full_name: h('input', { required: true }),
      phone: h('input', { type: 'tel' }),
      grp: h('select', null, ['gigs', 'crew'].map((g) => h('option', { value: g }, t('grp_short_' + g)))),
    };
    const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const m = modal(t('add_offline'), h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
      await API.createOffline({ full_name: f.full_name.value.trim(), phone: f.phone.value.trim(), grp: f.grp.value });
      m.close(); toast(t('saved')); done();
    }); } },
      h('p', { class: 'mut small' }, t('offline_hint')),
      field(t('full_name'), f.full_name),
      field(t('phone'), f.phone),
      field(t('group'), f.grp),
      h('div', { class: 'acts' }, save)));
  }

  /* ============================ CENTRO DE MANDO (admin) ============================ */
  const MODS = ['projects', 'clock', 'shifts', 'docs', 'pay', 'content', 'nelly'];
  async function viewCmd(main) {
    const [people, defaults, docs, reqs, open, pcl, projs] = await Promise.all([API.profiles(), API.groupDefaults(), API.docs(), API.requirements(), API.openEntries(), API.projectClients().catch(() => []), API.projects().catch(() => [])]);
    /* Un cliente entró por la puerta del cliente: no es de la cuadrilla, no se le
       asigna obra y no se le paga. Mezclarlo con el personal es como se termina
       mandando a Michele a una obra. */
    const clients = people.filter((p) => p.is_client);
    const pending = people.filter((p) => p.status === 'pending' && !p.is_client);
    const team = people.filter((p) => (p.status === 'approved' || p.status === 'disabled') && !p.is_admin && !p.is_client);
    const toReview = docs.filter((d) => d.status === 'submitted').length;
    const stats = h('div', { class: 'stats' }, [[t('pending_req'), pending.length, pending.length ? 'warn' : ''], [t('active_people'), team.filter((p) => p.status === 'approved').length, ''], [t('on_site_now'), open.length, open.length ? 'ok' : ''], [t('to_review'), toReview, toReview ? 'warn' : '']].map((x) => h('div', { class: 'stat ' + x[2] }, h('span', null, x[0]), h('b', null, x[1]))));
    /* solicitudes */
    const reqBox = h('div', { class: 'list' }, pending.length ? pending.map((p) => {
      let grp = p.grp; const gsel = h('select', { 'aria-label': t('group'), onchange: (e) => { grp = e.target.value; } }, ['crew', 'gigs'].map((g) => h('option', { value: g }, t('grp_short_' + g)))); gsel.value = grp;
      return h('div', { class: 'card lrow req' }, h('div', null, h('b', null, p.full_name), h('small', null, [p.email, p.phone].filter(Boolean).join(' · ')), h('small', { class: 'mut' }, t('requested') + ' ' + fDT(p.created_at))),
        h('div', { class: 'acts' }, gsel, h('button', { class: 'btn sm', type: 'button', onclick: async (e) => run(e.currentTarget, async () => { await API.updateProfile(p.id, { status: 'approved', grp, perms: defaults[grp] || {} }); toast(t('approved_ok', { n: p.full_name })); refresh(); }) }, ico('check', 16), t('approve')),
          h('button', { class: 'btn ghost sm danger-t', type: 'button', onclick: async () => { if (await askConfirm(t('reject_q', { n: p.full_name }), t('reject'))) { await API.updateProfile(p.id, { status: 'rejected' }); refresh(); } } }, t('reject'))));
    }) : empty(t('no_requests')));
    /* matriz de accesos */
    /* El numero de columnas sale de MODS: si manana se agrega otro modulo,
       la tabla se ajusta sola en vez de romperse. */
    const mxc = { style: '--mxc:' + (MODS.length + 3) };
    const head = h('div', Object.assign({ class: 'mx head' }, mxc), h('span', { class: 'c0' }, t('person')), h('span', null, t('active')), MODS.map((k) => h('span', null, t('mod_' + k))), h('span', null, t('office')), h('span', null, t('finance')));
    const rows = team.map((p) => {
      const setPerm = (k, v) => { const perms = Object.assign({}, p.perms); perms[k] = v; p.perms = perms; return API.updateProfile(p.id, { perms }).catch((e) => { toast(errText(e), true); refresh(); }); };
      return h('div', Object.assign({ class: 'mx row' + (p.status === 'disabled' ? ' off' : '') }, mxc),
        h('span', { class: 'c0' }, h('span', { class: 'av sm' }, ini(p.full_name)), h('span', null, h('b', null, p.full_name, p.no_login ? [' ', chip(t('no_account'), 'mut')] : null), h('small', null, t('grp_short_' + p.grp) + (p.phone ? ' · ' + p.phone : '')))),
        h('span', { 'data-l': t('active') }, switchEl(p.status === 'approved', (v) => API.updateProfile(p.id, { status: v ? 'approved' : 'disabled' }).then(refresh).catch((e) => { toast(errText(e), true); refresh(); }), t('active') + ' ' + p.full_name)),
        MODS.map((k) => h('span', { 'data-l': t('mod_' + k) }, switchEl(p.perms && p.perms[k], (v) => setPerm(k, v), t('mod_' + k) + ' ' + p.full_name))),
        h('span', { 'data-l': t('office') }, switchEl(p.is_office, (v) => API.updateProfile(p.id, { is_office: v }).then(refresh).catch((e) => { toast(errText(e), true); refresh(); }), t('office') + ' ' + p.full_name)),
        h('span', { 'data-l': t('finance') }, switchEl(p.is_finance, (v) => API.updateProfile(p.id, { is_finance: v }).then(refresh).catch((e) => { toast(errText(e), true); refresh(); }), t('finance') + ' ' + p.full_name)));
    });
    /* valores por defecto por grupo */
    const defCards = ['crew', 'gigs'].map((g) => {
      const cur = Object.assign({ projects: false, clock: false, shifts: false, docs: false, pay: false }, defaults[g] || {});
      return h('div', { class: 'card defc' }, h('h3', null, t('grp_short_' + g)), h('p', { class: 'mut small' }, t('defaults_hint')),
        h('div', { class: 'dgrid' }, MODS.map((k) => h('label', { class: 'dg' }, switchEl(cur[k], (v) => { cur[k] = v; API.saveDefaults(g, cur).then(() => toast(t('saved'))).catch((e) => toast(errText(e), true)); }, t('mod_' + k)), h('span', null, t('mod_' + k))))),
        h('button', { class: 'btn ghost sm', type: 'button', onclick: async () => { if (await askConfirm(t('apply_all_q', { g: t('grp_short_' + g) }), t('apply_all'))) { await Promise.all(team.filter((p) => p.grp === g).map((p) => API.updateProfile(p.id, { perms: Object.assign({}, cur) }))); toast(t('saved')); refresh(); } } }, t('apply_all')));
    });
    /* ---- clientes con acceso al portal ---- */
    const pnames = {}; projs.forEach((x) => { pnames[x.id] = x.name; });
    const seen = {}; pcl.forEach((c) => { (seen[c.client_id] = seen[c.client_id] || []).push(pnames[c.project_id] || '—'); });
    const clientRows = clients.map((c) => h('div', { class: 'mx row' + (c.status === 'approved' ? '' : ' off') },
      h('span', { class: 'c0' }, h('span', { class: 'av sm' }, ini(c.full_name || c.email)),
        h('span', null, h('b', null, c.full_name || h('i', { class: 'mut' }, t('cl_noname'))),
          h('small', null, c.email))),
      h('span', { 'data-l': t('cl_sees') }, (seen[c.id] || []).length
        ? (seen[c.id] || []).map((n) => chip(n, 'gold'))
        : chip(t('cl_noproject'), 'bad')),
      h('span', { 'data-l': t('active') }, switchEl(c.status === 'approved',
        (v) => API.updateProfile(c.id, { status: v ? 'approved' : 'disabled' }).then(refresh)
          .catch((e) => { toast(errText(e), true); refresh(); }), t('active') + ' ' + (c.full_name || c.email))),
      h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'), onclick: () => clientNameEditor(c, refresh) }, ico('edit', 15))));

    fill(main, secH(t('tab_cmd')), stats,integrityOverview(projs),
      h('h3', { class: 'sub' }, t('requests'), ' ', chip(String(pending.length), pending.length ? 'warn' : 'mut')), reqBox,
      h('h3', { class: 'sub' }, t('access_matrix'), ' ',
        h('button', { class: 'btn ghost sm', type: 'button', onclick: () => offlinePersonEditor(refresh) }, ico('plus', 16), t('add_offline'))),
      h('p', { class: 'mut small' }, t('matrix_hint')),
      team.length ? h('div', { class: 'card matrix' }, head, rows) : empty(t('no_team_yet')),
      clients.length ? h('h3', { class: 'sub' }, t('cl_h'), ' ', chip(String(clients.length), 'gold')) : null,
      clients.length ? h('p', { class: 'mut small' }, t('cl_hint')) : null,
      clients.length ? h('div', { class: 'card matrix clients' },
        h('div', { class: 'mx head' }, h('span', { class: 'c0' }, t('person')),
          h('span', null, t('cl_sees')), h('span', null, t('active')), h('span', null, '')),
        clientRows) : null,
      h('h3', { class: 'sub' }, t('new_defaults')), h('div', { class: 'grid2' }, defCards));
  }

  /* ============================ FINANZAS ============================ */
  const CATS = ['materials', 'tools', 'labor', 'permits', 'insurance', 'fuel', 'office', 'other'];
  // El calendario de la empresa es Nueva York, incluso para un usuario en otra zona.
  function nyDay(instant = new Date()) {
    nyDay.formatter ||= new Intl.DateTimeFormat('sv-SE', {timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
    return nyDay.formatter.format(new Date(instant));
  }
  const financeToday = () => new Date(nyDay() + 'T12:00:00');
  const FST = { mode:'month', anchor:financeToday(), project:'' };
  function fRange() {
    if (FST.mode === 'week') { const a = weekStart(FST.anchor); return [a, addDays(a, 7)]; }
    return [0,1].map(i=>new Date(FST.anchor.getFullYear(), FST.anchor.getMonth()+i, 1));
  }
  function finCents(value) {
    if (!/^[+-]?\d+(?:\.\d{1,2})?$/.test(String(value))) throw new Error('Importe inválido en el reporte.');
    const cents = Math.round(Number(value)*100);
    if (!Number.isSafeInteger(cents)) throw new Error('Importe fuera del rango permitido.');
    return cents;
  }
  function finMatch(row,pid) {
    return !pid || (pid === 'unassigned' ? !row.project_id : row.project_id === pid);
  }
  async function payrollLinks() {
    if(!API.sb || !isFinance()) return null;
    const access=await API.sb.rpc('ps_fin_allowed');
    if(access.error || access.data!==true) return null;
    return API.financePages(()=>API.sb.from('ps_ops_entries')
      .select('id,payment_id,expense_id,shift_id,project_id,amount,occurred',{count:'exact'})
      .eq('kind','group').order('id'));
  }
  // Only verified overlaps are subtracted. A partially matched legacy payment retains its residual.
  function paymentRemainders(payments,expenses,groups,start,end) {
    const links=new Map(), used=new Map(), byId=new Map(expenses.map(x=>[x.id,x]));
    const byPayment=new Map(payments.map(x=>[x.id,x]));
    for(const g of groups||[]) {
      if(!g.payment_id || g.occurred<start || g.occurred>=end) continue;
      const e=byId.get(g.expense_id), p=byPayment.get(g.payment_id), cents=finCents(g.amount);
      if(!e || !p || e.category!=='labor' || e.project_id!==g.project_id || e.spent_on!==g.occurred ||
        p.paid_on!==g.occurred || cents<=0) throw new Error('Vínculo laboral incompatible. Revisar conciliación.');
      const applied=(used.get(e.id)||0)+cents;
      if(applied>finCents(e.amount)) throw new Error('Desembolso superior al gasto.');
      used.set(e.id,applied);links.set(p.id,(links.get(p.id)||0)+cents);
    }
    return payments.flatMap(p=>{
      if(!links.has(p.id))return [p];
      const remaining=finCents(p.amount)-links.get(p.id);
      if(remaining<0)throw new Error('Desembolso superior al pago.');
      return remaining?[{...p,amount:remaining/100,memo:'Remanente · '+(p.memo||'')}]:[];
    });
  }
  function finRows(expenses,payments,clients,pid) {
    const rows=[];
    for (const [source,list,date,sign] of [['expenses',expenses,'spent_on',-1],['payments',payments,'paid_on',-1],['client_payments',clients,'paid_on',1]]) {
      for (const o of list) {
        if (!finMatch(o,pid) || (source==='client_payments' && !o.paid_on)) continue;
        if (!o.id || !o[date]) throw new Error('Movimiento sin referencia o fecha.');
        rows.push({ref:source+':'+o.id,source,o,day:o[date],cents:sign*finCents(o.amount)});
      }
    }
    return rows.sort((a,b)=>b.day.localeCompare(a.day)||a.ref.localeCompare(b.ref));
  }
  function finPeriod(rows,start,end) {
    return rows.filter(r=>r.day>=start && r.day<end);
  }
  function finSum(rows) { return rows.reduce((sum,r)=>sum+r.cents,0); }
  const finCat = r => r.source==='client_payments'?'Cobro':r.source==='payments'?'labor':r.o.category||'other';
  const finName = r => r.source==='client_payments'?r.o.label||'Cobro':r.source==='payments'?'Nómina · '+(r.o.method||'—'):r.o.vendor||'Sin proveedor';
  const finProject = (o,pm) => o.project_id ? pm[o.project_id]?.name || o.project_id : 'Sin asignar';
  function finBars(title,rows,key) {
    const sums=new Map();
    for(const r of rows) sums.set(key(r),(sums.get(key(r))||0)-r.cents);
    const sorted=Array.from(sums.entries()).sort((a,b)=>b[1]-a[1]);
    const entries=sorted.slice(0,8);
    if(sorted.length>8) entries.push(['Resto · '+(sorted.length-8),sorted.slice(8).reduce((s,e)=>s+e[1],0)]);
    const scale=entries.reduce((n,e)=>n+Math.abs(e[1]),0)||1;
    return entries.length ? h('div',{class:'card'},h('h3',null,title),h('div',{class:'fbars'},entries.map(([k,v])=>
      h('div',{class:'fbar'},h('span',{class:'nm'},k),h('span',{class:'tr'},v?h('i',{style:'width:'+Math.abs(v)/scale*100+'%'}):null),h('b',null,money(v/100)))))) : null;
  }
  function incomeCard(clients,rows,pm) {
    const unpaid = clients.filter(c=>!c.paid_on);
    const today=nyDay();
    const stat=(title,amount)=>h('div',{class:'stat'},h('span',null,title),h('b',null,money(amount/100)));
    const sumDue=match=>unpaid.filter(match).reduce((s,r)=>s+finCents(r.amount),0);
    return h('div',{class:'card'},h('h3',null,'Cobros y cuotas programadas'),
      h('div',{class:'stats'},stat('Cobrado en el período',finSum(rows)),
        stat('Vencido a hoy',sumDue(r=>r.due_on && r.due_on<today)),
        stat('Desde hoy',sumDue(r=>r.due_on>=today)),stat('Sin vencimiento',sumDue(r=>!r.due_on))),
      h('small',{class:'mut'},'Pendientes de todos los períodos para el filtro de obra. Verificar facturas y conciliación antes de comprometer fondos.'),
      rows.map(r=>h('p',null,r.day+' · '+finProject(r.o,pm)+' · '+finName(r)+' · '+money(r.cents/100))));
  }

  /* ---------- DEUDA CON TRABAJADORES ----------
     El punto de partida se guarda aparte: el Excel solo tiene el saldo de hoy,
     y sin saber de dónde se arrancó no hay forma de decir cuánto se ha avanzado. */
  async function debtCard(slot) {
    async function draw() {
      let rows, base;
      try {
        const r = await Promise.all([API.workerDebts(), API.debtBaseline()]);
        rows = r[0]; base = (r[1] || [])[0] || { started: 0, note: '' };
      } catch (e) { return; }

      const nowOwed = rows.reduce((n, x) => n + Number(x.balance || 0), 0);
      const started = Number(base.started || 0);
      const closed = started - nowOwed;
      
      const openRows = rows.filter((x) => Number(x.balance) > 0);
      const doneRows = rows.filter((x) => !(Number(x.balance) > 0));

      function editor(x) {
        const f = {
          payee: h('input', { required: true, value: x.payee || '' }),
          balance: h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal', required: true,
            value: x.balance != null ? x.balance : '' }),
          phone: h('input', { type: 'tel', value: x.phone || '' }),
          notes: h('input', { value: x.notes || '' }),
        };
        const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
        const m = modal(x.id ? t('dbt_edit') : t('dbt_add'),
          h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
            const bal = Number(f.balance.value);
            await API.saveWorkerDebt({ id: x.id, payee: f.payee.value.trim(), balance: bal,
              phone: f.phone.value.trim(), notes: f.notes.value.trim(),
              sort: x.sort != null ? x.sort : 50,
              settled_on: bal === 0 ? (x.settled_on || dkey(new Date())) : null });
            m.close(); toast(t('saved')); draw();
          }); } },
            field(t('dbt_who'), f.payee),
            h('div', { class: 'two' }, field(t('dbt_owed') + ' ($)', f.balance), field(t('phone'), f.phone)),
            field(t('notes'), f.notes),
            h('div', { class: 'acts' },
              save)));
      }

      /* Abonar sin tener que calcular el saldo nuevo a mano. */
      function payDown(x) {
        const amt = h('input', { type: 'number', step: '0.01', min: '0.01', max: String(x.balance),
          inputmode: 'decimal', required: true, value: x.balance });
        const save = h('button', { class: 'btn', type: 'submit' }, 'Ajustar saldo');
        const left = h('p', { class: 'mut sm' }, '');
        const show = () => { const v = Number(amt.value || 0);
          left.textContent = t('dbt_left', { m: money(Math.max(0, Number(x.balance) - v)) }); };
        amt.addEventListener('input', show); show();
        const m = modal('Ajustar saldo' + ' · ' + x.payee,
          h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
            const v = Number(amt.value);
            const bal = Math.max(0, Math.round((Number(x.balance) - v) * 100) / 100);
            await API.saveWorkerDebt({ id: x.id, payee: x.payee, balance: bal,
              phone: x.phone || '', notes: x.notes || '', sort: x.sort,
              settled_on: bal === 0 ? dkey(new Date()) : null });
            m.close(); toast(t('saved')); draw();
          }); } },
            h('p', { class: 'mut sm' }, t('dbt_owes', { m: money(x.balance) })),
            field(t('dbt_amount'), amt), left,
            h('div', { class: 'acts' }, save)));
      }

      function baseEditor() {
        const f = {
          started: h('input', { type: 'number', step: '0.01', min: '0', inputmode: 'decimal', required: true, value: started }),
          note: h('input', { value: base.note || '' }),
        };
        const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
        const m = modal(t('dbt_base'), h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
          await API.saveDebtBaseline(Number(f.started.value), f.note.value.trim());
          m.close(); toast(t('saved')); draw();
        }); } },
          field(t('dbt_base'), f.started),
          h('p', { class: 'mut sm' }, t('dbt_base_hint')),
          field(t('notes'), f.note),
          h('div', { class: 'acts' }, save)));
      }

      const row = (x) => {
        const open = Number(x.balance) > 0;
        return h('div', { class: 'card lrow slim' + (open ? '' : ' done'), key: x.id },
          h('div', null, h('b', null, x.payee + ' · ' + money(x.balance)),
            h('small', null, [x.phone, x.notes,
              x.settled_on ? t('dbt_settled', { d: fDate(x.settled_on + 'T12:00:00', { month: 'short', day: 'numeric' }) }) : '']
              .filter(Boolean).join(' · '))),
          h('div', { class: 'row' },
            open && isFinance() ? h('button', { class: 'btn sm', type: 'button', onclick: () => payDown(x) }, 'Ajustar saldo') : null,
            isFinance() ? h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'), onclick: () => editor(x) }, ico('edit', 16)) : null));
      };

      fill(slot, h('div', { class: 'card' },
        h('div', { class: 'row between' }, h('h3', null, t('dbt_h')),
          isFinance() ? h('button', { class: 'lnk', type: 'button', onclick: baseEditor }, t('dbt_base_edit')) : null),
        h('div', { class: 'stats' },
          h('div', { class: 'stat' }, h('span', null, t('dbt_was')), h('b', null, money(started))),
          h('div', { class: 'stat' + (nowOwed ? ' warn' : ' ok') }, h('span', null, t('dbt_now')), h('b', null, money(nowOwed)),
            h('small', null, t('dbt_people', { n: openRows.length }))),
          h('div', { class: 'stat ok' }, h('span', null, 'Reducción neta'), h('b', null, money(closed)))),
        h('p',{class:'mut small'},'El cambio neto de saldo no acredita pagos. Confirmar contra desembolsos.'),
        openRows.length ? h('div', { class: 'list' }, openRows.map(row)) : h('p', { class: 'mut small' }, t('dbt_none')),
        doneRows.length ? h('details', { class: 'more' }, h('summary', null, t('dbt_done', { n: doneRows.length })),
          h('div', { class: 'list' }, doneRows.map(row))) : null,
        isFinance() ? h('div', { class: 'acts' }, h('button', { class: 'btn ghost sm', type: 'button',
          onclick: () => editor({}) }, ico('plus', 16), t('dbt_add'))) : null,
        base.note ? h('p', { class: 'mut small' }, base.note) : null));
    }
    draw();
  }

  async function familyBalanceCard(slot) {
    if (!isFinance() || !API.sb) return;
    fill(slot, h('div', {class:'card'}, 'Cargando balance familiar…'));
    try {
      const result = await API.sb.rpc('family_balance_summary');
      if (result.error) throw result.error;
      const v = result.data;
      const date = h('input', {type:'date', value:dkey(new Date()), required:true});
      const amount = h('input', {type:'number', min:'0.01', step:'0.01', placeholder:'Importe', required:true});
      const desc = h('input', {type:'text', placeholder:'Cuenta o concepto', required:true});
      const kind = h('select', null, h('option',{value:'family_spending'},'Cuenta familiar pagada por Proven'),h('option',{value:'repayment'},'Reintegro a Proven'));
      const save = h('button',{type:'submit',class:'btn'},'Registrar movimiento');
      const form = h('form',{class:'card',onsubmit:async(e)=>{
        e.preventDefault(); if(save.disabled)return; save.disabled=true;
        try {
          const res=await API.sb.from('family_cash_movements').insert({spent_on:date.value,amount:Number(amount.value),description:desc.value.trim(),kind:kind.value});
          if(res.error)throw res.error;
          toast('Movimiento registrado'); await familyBalanceCard(slot);
        } catch(err){toast(err.message || 'No se pudo guardar',true);save.disabled=false;}
      }},h('label',null,'Fecha',date),h('label',null,'Tipo',kind),h('label',null,'Importe',amount),h('label',null,'Concepto',desc),save);
      fill(slot,h('div',{class:'card'},h('h3',null,'Balance familiar · Miguel, Ana y Juliana'),
        h('div',{class:'stats'},
          h('div',{class:'stat'},h('span',null,'Remuneración registrada'),h('b',null,money(v.earned))),
          h('div',{class:'stat'},h('span',null,'Gastos familiares registrados'),h('b',null,money(v.recorded_spending))),
          h('div',{class:'stat'},h('span',null,'Reintegros registrados'),h('b',null,money(v.recorded_repayments)))),
        h('p',{class:'mut'},'Saldo real y adelantos: pendientes de conciliación histórica. Los importes registrados no representan el saldo disponible. No registrar nuevamente remuneraciones ni gastos ya contabilizados.'),
        form));
    } catch(err){fill(slot,h('div',{class:'card'},'Balance familiar no disponible: '+(err.message || 'error de consulta')));}
  }

  async function payrollMobileCard(slot, projects,scope) {
    if (!isFinance() || !API.sb) return;
    try {
      const pages=API.financePages;
      const [people,rateList,shifts,disbursements,expenses]=await Promise.all([
        pages(()=>API.sb.from('profiles').select('id,full_name,compensation_class',{count:'exact'}).eq('status','approved').eq('is_client',false).order('id')),
        pages(()=>API.sb.from('worker_rates').select('*',{count:'exact'}).order('worker_id'),r=>r.worker_id),
        pages(()=>API.sb.from('labor_shifts').select('*',{count:'exact'}).order('work_date',{ascending:false}).order('id')),
        pages(()=>API.sb.from('labor_disbursements').select('id,labor_shift_id,amount,expense_id,paid_on',{count:'exact'}).order('id')),
        API.laborExpenses()
      ]);
      const names=Object.fromEntries(people.map(p=>[p.id,p]));
      const rates=Object.fromEntries(rateList.map(r=>[r.worker_id,r]));
      for(const g of scope.groups||[]) disbursements.push({labor_shift_id:g.shift_id,expense_id:g.expense_id,amount:g.amount,paid_on:g.occurred});
      const paid={},used=new Set();
      for(const d of disbursements) {
        paid[d.labor_shift_id]=(paid[d.labor_shift_id]||0)+finCents(d.amount);
        used.add(d.expense_id);
      }
      const visible=shifts.filter(s=>scope.project==='all'||finMatch(s,scope.project));
      const period=visible.filter(s=>s.work_date>=scope.start && s.work_date<=scope.through);
      const selected=new Set(visible.map(s=>s.id));
      const accrued=period.reduce((a,s)=>a+finCents(s.amount),0);
      const applied=disbursements.filter(d=>selected.has(d.labor_shift_id)&&d.paid_on>=scope.start&&d.paid_on<=scope.through)
        .reduce((a,d)=>a+finCents(d.amount),0);
      const outstanding=s=>finCents(s.amount)-(paid[s.id]||0);
      const balances=new Map();
      visible.forEach(s=>balances.set(s.worker_id,(balances.get(s.worker_id)||0)+outstanding(s)));
      const unlinked=expenses.filter(e=>!used.has(e.id));
      const worker=h('select',{required:true},h('option',{value:''},'Trabajador'),people.filter(p=>rates[p.id]).map(p=>h('option',{value:p.id},p.full_name)));
      const project=h('select',{required:true},h('option',{value:''},'Proyecto'),projects.map(p=>h('option',{value:p.id},p.name)));
      if(scope.project!=='all'&&scope.project!=='unassigned')project.value=scope.project;
      const date=h('input',{type:'date',value:nyDay(),required:true}); const unit=h('select',null,h('option',{value:'day'},'Día'),h('option',{value:'hour'},'Hora'),h('option',{value:'job'},'Trabajo'));
      const units=h('input',{type:'number',min:'0.01',step:'0.01',value:'1',required:true}); const desc=h('input',{placeholder:'Actividad'}); const rate=h('p',{class:'mut'},'Selecciona trabajador');
      const preview=()=>{const r=rates[worker.value];rate.textContent=r?'Tarifa oficial: '+money(r.rate_amount)+' / '+r.rate_unit:'Selecciona trabajador';}; worker.addEventListener('change',preview);
      const save=h('button',{class:'btn',type:'submit'},'Guardar jornada');
      const form=h('form',{onsubmit:async e=>{e.preventDefault();if(save.disabled)return;save.disabled=true;try{const x=await API.sb.rpc('register_official_labor_shift',{p_project:project.value,p_worker:worker.value,p_date:date.value,p_units:Number(units.value),p_unit:unit.value,p_description:desc.value});if(x.error)throw x.error;toast('Jornada registrada');refresh();}catch(err){toast(err.message,true);save.disabled=false;}}},h('label',null,'Trabajador',worker),rate,h('label',null,'Proyecto',project),h('label',null,'Fecha',date),h('label',null,'Unidad',unit),h('label',null,'Cantidad',units),h('label',null,'Actividad',desc),save);
      function shiftRow(s) {
        const due=outstanding(s)/100,p=names[s.worker_id];
        const card=h('div',{class:'card'},h('b',null,(p?.full_name||'Trabajador')+' · '+money(s.amount)),
          h('p',{class:'mut'},s.work_date+' · '+(projects.find(j=>j.id===s.project_id)?.name||'Sin asignar')+' · Saldo '+money(due)));
        if(scope.groups===null || due<=0 || p?.compensation_class!=='external') return card;
        const method=h('select',null,['cash','zelle','check','transfer'].map(m=>h('option',{value:m},m)));
        const pd=h('input',{type:'date',value:nyDay(),required:true,max:nyDay()});
        const amt=h('input',{type:'number',min:'0.01',max:String(due),step:'0.01',value:String(due),required:true});
        const link=h('select',{required:true});
        function candidates() {
          const options=unlinked.filter(e=>e.project_id===s.project_id && Number(e.amount)===Number(amt.value));
          fill(link,h('option',{value:''},'Selecciona el gasto ya registrado'),
            options.map(e=>h('option',{value:e.id},[e.spent_on,e.vendor,e.memo,money(e.amount),e.id.slice(-8)].join(' · '))),
            options.length?null:h('option',{value:'new'},'Confirmo que no existe gasto previo'));
          link.value='';
        }
        candidates(); amt.addEventListener('input',candidates);
        const btn=h('button',{class:'btn sm',type:'submit'},'Registrar pago realizado');
        card.append(h('form',{onsubmit:async ev=>{
          ev.preventDefault();if(btn.disabled||!link.value)return;
          btn.disabled=true;
          const params={p_shift:s.id,p_amount:Number(amt.value),p_paid_on:pd.value,p_method:method.value,
            p_existing_expense:link.value==='new'?null:link.value};
          try {
            const match=unlinked.find(x=>x.id===params.p_existing_expense);
            if(params.p_existing_expense && !match) throw new Error('Referencia de gasto inválida.');
            const question=match?'Vincular el gasto de '+match.vendor+' del '+match.spent_on:'Crear un gasto nuevo por pago ya realizado';
            if(!await askConfirm(question+' · '+p.full_name+' · '+money(params.p_amount)+' · '+params.p_paid_on+'?')) {btn.disabled=false;return;}
            const fresh=await API.laborExpenses();
            const prior=await pages(()=>API.sb.from('labor_disbursements').select('id,expense_id',{count:'exact'}).order('id'));
            const links=await payrollLinks();
            if(!links)throw new Error('No se pudo verificar la conciliación de pagos.');
            const taken=new Set([...prior,...links].map(r=>r.expense_id));
            const eligible=fresh.filter(e=>!taken.has(e.id)&&e.project_id===s.project_id&&Number(e.amount)===params.p_amount);
            if(match ? !eligible.some(e=>e.id===match.id) : eligible.length>0) throw new Error('Cambió la conciliación. Actualiza antes de registrar.');
            const x=await API.sb.rpc('record_labor_payment',params);
            if(x.error)throw x.error;
            toast('Pago registrado');refresh();
          } catch(err) { toast('Verifica el historial y actualiza antes de reintentar. '+err.message,true); }
        }},field('Fecha de pago',pd),field('Importe',amt),field('Método',method),field('Gasto de la misma obra e importe',link),btn));
        return card;
      }
      const page=h('div');
      function draw(i) {
        fill(page,h('button',{class:'lnk',disabled:!i,onclick:()=>draw(i-1)},t('prev')),
          h('button',{class:'lnk',disabled:(i+1)*20>=visible.length,onclick:()=>draw(i+1)},t('next')),
          visible.slice(i*20,i*20+20).map(shiftRow));
      }
      draw(0);
      fill(slot,h('div',{class:'card'},h('h3',null,'Nómina · Registro móvil'),
        h('p',null,'Período seleccionado · Devengado '+money(accrued/100)+' · Desembolsos vinculados '+money(applied/100)),
        h('small',{class:'mut'},'Los desembolsos ya tienen gasto asociado. El devengado refleja la fecha de trabajo.'),
        h('details',null,h('summary',null,'Saldo por trabajador · Todas las fechas de la obra seleccionada'),
          Array.from(balances,([id,c])=>h('p',null,(names[id]?.full_name||id)+' · '+money(c/100)))),
        form,h('h3',null,'Jornadas de la selección · Todas las fechas'),page));
    }catch(err){fill(slot,h('div',{class:'card'},'Nómina no disponible: '+err.message));}
  }

  async function trackerReconciliationCard(slot, projects) {
    if (!isFinance() || !API.sb) return;
    try {
      const rows=await API.financePages(()=>API.sb.from('tracker_reconciliation').select('*',{count:'exact'}).order('project_id').order('source_row'),r=>r.project_id+':'+r.source_row);
      const pending=rows.filter(x=>x.status!=='resolved');
      const total=pending.reduce((n,x)=>n+Number(x.tracker_paid)-Number(x.supabase_paid),0);
      fill(slot,h('div',{class:'card'},h('h3',null,'Conciliación histórica · Project Tracker'),h('b',null,pending.length+' pendientes · Neto '+money(total)+' · Diferencia absoluta '+money(pending.reduce((n,x)=>n+Math.abs(Number(x.tracker_paid)-Number(x.supabase_paid)),0))),h('p',{class:'mut'},'Comparación histórica; no constituye efectivo disponible ni cobros nuevos. No se incluye en los balances definitivos.'),rows.map(x=>h('div',{class:'lrow slim'},h('div',null,h('b',null,(projects.find(p=>p.id===x.project_id)||{}).name||x.project_id),h('small',null,'Fila '+x.source_row+' · '+x.observed_on+' · '+x.status+' · '+x.notes)),h('div',null,h('b',null,money(x.tracker_paid)),h('small',null,'Supabase: '+money(x.supabase_paid)))))));
    }catch(e){fill(slot,h('div',{class:'card'},'Conciliación no disponible: '+e.message));}
  }

  let financeGeneration=0;
  async function viewFinance(main) {
    const generation=++financeGeneration;
    const [a,b]=fRange(), bEnd=addDays(b,-1), start=dkey(a), end=dkey(b), pid=FST.project;
    const weekly=FST.mode==='week', n=weekly?8:6;
    const anchor=i=>weekly?addDays(a,i*7):new Date(a.getFullYear(),a.getMonth()+i,1);
    const [exp,receipts,legacy,projects,clients,groups]=await Promise.all([
      API.expenses(dkey(anchor(1-n)),dkey(bEnd)),API.receipts(),API.payments(),API.projects(),API.clientPayments(),payrollLinks()
    ]);
    if(generation!==financeGeneration || S.tab!=='finance') return;
    const pm=Object.fromEntries(projects.map(p=>[p.id,p]));
    if(pid && pid!=='unassigned' && !pm[pid]) { FST.project=''; return refresh(); }
    const pays=paymentRemainders(legacy,exp,groups,dkey(anchor(1-n)),end);
    const all=finRows(exp,pays,clients,pid);
    const rows=finPeriod(all,start,end);
    const out=rows.filter(r=>r.source!=='client_payments'), incoming=rows.filter(r=>r.source==='client_payments');
    const unassigned=pid && pid!=='unassigned' ? finPeriod(finRows([],pays,[],'unassigned'),start,end):[];
    const supports=receipts.filter(o=>finMatch(o,pid) && nyDay(o.created_at)>=start && nyDay(o.created_at)<end);
    const today=nyDay();
    const periodStatus=(first,last)=>first>today?'Futuro':last>today?'Parcial':'Período transcurrido';
    const scope={start,through:dkey(bEnd),project:pid||'all',status:periodStatus(start,end)};
    const units=Array.from({length:n},(_,i)=>{
      const left=dkey(anchor(i-n+1)),right=dkey(anchor(i-n+2));
      const cents=-finSum(finPeriod(all,left,right).filter(r=>r.source!=='client_payments'));
      return {left,cents,status:periodStatus(left,right)};
    });
    const peak=Math.max(1,...units.map(u=>Math.abs(u.cents)));
    const psel=h('select',{'aria-label':t('project'),value:pid,onchange:e=>{FST.project=e.target.value;refresh();}},
      h('option',{value:''},t('all_projects')),h('option',{value:'unassigned'},'Sin asignar'),projects.map(p=>h('option',{value:p.id},p.name)));
    const shift=k=>{FST.anchor=anchor(k);refresh();};
    const label=start+' – '+scope.through;
    const stat=(title,cents)=>h('div',{class:'stat'},h('span',null,title),h('b',null,money(cents/100)));
    const list=h('div',{class:'list'});
    function page(i) {
      const offset=i*80,show=rows.slice(offset,offset+80);
      fill(list,rows.length?h('div',{class:'row between'},
        h('button',{class:'lnk',type:'button',disabled:!i,onclick:()=>page(i-1)},t('prev')),
        (offset+1)+'–'+(offset+show.length)+' / '+rows.length,
        h('button',{class:'lnk',type:'button',disabled:offset+80>=rows.length,onclick:()=>page(i+1)},t('next'))):empty(t('no_expenses')),
        show.map(r=>h('div',{class:'card lrow slim'},h('div',null,h('b',null,finName(r)+' · '+money(r.cents/100)),
          h('small',null,[r.day,finCat(r),finProject(r.o,pm),r.o.memo,r.ref].filter(Boolean).join(' · '))),
          isFinance() && r.source==='expenses' && r.o.source==='manual' && !r.o.ext_id && r.o.category!=='labor'?
            h('button',{class:'ib',type:'button','aria-label':t('edit'),onclick:()=>expenseEditor(r.o,projects)},ico('edit',16)):null)));
    }
    page(0);
    fill(main,h('div',{id:'ps-cfo'}),
      secH(t('tab_finance'),h('div',{class:'acts'},
        isFinance()?h('button',{class:'btn ghost sm',type:'button',onclick:importer},ico('down',16),'Vista previa CSV'):null,
        isFinance()?h('button',{class:'btn sm',type:'button',onclick:()=>expenseEditor(null,projects)},ico('plus',16),t('add_expense')):null)),
      h('div', { class: 'tsbar' },
        h('div', { class: 'seg', role: 'group' }, ['week', 'month'].map((k) => h('button', { type: 'button', class: FST.mode === k ? 'on' : '', 'aria-pressed': FST.mode === k ? 'true' : 'false', onclick: () => { FST.mode = k; refresh(); } }, t(k)))),
        h('div', { class: 'nav2' }, h('button', { class: 'ib', type: 'button', 'aria-label': t('prev'), onclick: () => shift(-1) }, ico('back', 18)), h('b', null, label),
          h('button', { class: 'ib flip', type: 'button', 'aria-label': t('next'), onclick: () => shift(1) }, ico('back', 18)),
          h('button', { class: 'lnk', type: 'button', onclick: () => { FST.anchor = financeToday(); refresh(); } }, t('today'))),
        psel,isFinance()?h('button',{class:'btn ghost sm',type:'button',disabled:!rows.length||groups===null,onclick:()=>exportQB(rows,pm,scope)},ico('down',16),t('export_qb')+' · '+rows.length):null),
      groups===null?h('p',{class:'warn'},'Conciliación de pagos agrupados sin verificar. Reporte preliminar.'):null,
      h('p',{class:'mut'},scope.status+' · Nueva York · Registros operativos sin conciliación bancaria. Revisar pagos heredados antes de contabilizar.'),
      incomeCard(clients.filter(o=>finMatch(o,pid)),incoming,pm),
      h('div',{class:'stats'},stat('Gastos registrados',-finSum(out.filter(r=>r.source==='expenses'))),
        stat('Pagos heredados',-finSum(out.filter(r=>r.source==='payments'))),
        stat('Total de salidas',-finSum(out)),stat('Flujo registrado',finSum(rows))),
      h('p',{class:'mut'},supports.length+' recibos por fecha de carga. Se conservan como soporte y se excluyen de costos y exportación.'),
      unassigned.length?h('p',{class:'warn'},'También hay '+unassigned.length+' pagos sin obra por '+money(-finSum(unassigned)/100)+'. Revisar en Sin asignar.'):null,
      h('div',{class:'card'},h('h3',null,'Salidas registradas · '+t(FST.mode)),
        h('div',{class:'trend'},units.map((u,i)=>h('span',{class:'b'+(i===n-1?' hi':''),title:u.left+' · '+u.status+' · '+money(u.cents/100),
          style:'height:'+Math.abs(u.cents)/peak*100+'%;min-height:0;'+(!u.cents?'background:none;border:0;':'')},
          h('small',null,weekly?u.left.slice(5):u.left.slice(0,7))))),
        h('details',null,h('summary',null,'Ver períodos y valores'),units.map(u=>h('p',null,u.left+' · '+u.status+' · '+money(u.cents/100))))),
      h('div',{class:'grid2'},finBars(t('fin_by_cat'),out,finCat),finBars(t('fin_by_vendor'),out,finName),finBars(t('fin_by_project'),out,r=>finProject(r.o,pm))),
      h('h3',{class:'sub'},t('fin_recent')),list,
      isFinance()?h('div',{id:'payrollslot'}):null,
      isFinance()?h('button',{class:'btn ghost sm',type:'button',onclick:()=>{
        if(!window.PSCFO?.open) return toast('Motor de obligaciones no disponible.',true);
        window.PSCFO.open('fixed'); document.getElementById('ps-cfo')?.scrollIntoView();
      }},'Gastos fijos y obligaciones'):null,
      isFinance()?h('h3',null,'Controles generales · Sin filtro de período ni obra'):null,
      isFinance()?['familyslot','reconcileslot','debtslot'].map(id=>h('div',{id})):null);
    if(isFinance()) {
      payrollMobileCard(main.querySelector('#payrollslot'),projects,{...scope,groups});
      debtCard(main.querySelector('#debtslot'));
      familyBalanceCard(main.querySelector('#familyslot'));
      trackerReconciliationCard(main.querySelector('#reconcileslot'),projects);
      try {
        if (!window.PSCFO?.mount) throw new Error();
        await window.PSCFO?.mount(document.getElementById('ps-cfo'));
      } catch {
        if(generation===financeGeneration && S.tab==='finance') fill(main.querySelector('#ps-cfo'),empty('Motor financiero no disponible','Recarga la página antes de usar las obligaciones.'));
      }
    }
  }

  function financeCSV(rows,pm,scope) {
    const safe=v=>/^[\s\u0000-\u001f]*[=+\-@]/.test(String(v))?"'"+v:v;
    const seen=new Set();
    const out=[['Date','Description','Amount','Category','Project','Source','Reference','ProjectID','From','Through','ProjectFilter','PeriodStatus']];
    for(const r of rows) {
      if(!r.ref || seen.has(r.ref) || !Number.isSafeInteger(r.cents) || r.day<scope.start || r.day>scope.through ||
        (scope.project!=='all' && !finMatch(r.o,scope.project))) throw new Error('Referencia, filtros o importe inválidos.');
      seen.add(r.ref);
      out.push([r.day,safe([finName(r),r.o.memo].filter(Boolean).join(' · ')),(r.cents/100).toFixed(2),safe(finCat(r)),safe(finProject(r.o,pm)),r.source,
        safe(r.ref),safe(r.o.project_id||''),scope.start,scope.through,scope.project,scope.status]);
    }
    if(out.length!==rows.length+1 || out.slice(1).reduce((s,r)=>s+finCents(r[2]),0)!==finSum(rows)) throw new Error('El CSV no cuadra.');
    return out.map(line=>line.map(csvCell).join(',')).join('\r\n');
  }
  function exportQB(rows,pm,scope) {
    if(!isFinance()) return;
    try {
      const csv=financeCSV(rows,pm,scope);
      download('quickbooks-'+scope.start+'-'+scope.through+'-'+scope.project+'.csv',csv);
      toast(rows.length+' registros · Neto '+money(finSum(rows)/100));
    } catch(e) { toast(e.message,true); }
  }
  function expenseEditor(e, projects) {
    const f = { date: h('input', { type: 'date', required: true, value: e ? e.spent_on : dkey(new Date()) }),
      amount: h('input', { type: 'number', step: '0.01', min: '0', required: true, inputmode: 'decimal', value: e ? Math.abs(e.amount) : '' }),
      vendor: h('input', { value: e ? e.vendor : '', placeholder: t('vendor_ph') }),
      cat: h('select', null, CATS.map((c) => h('option', { value: c }, t('cat_' + c)))),
      proj: h('select', null, h('option', { value: '' }, '—'), projects.map((p) => h('option', { value: p.id }, p.name))),
      memo: h('input', { value: e ? e.memo : '' }) };
    f.cat.value = e ? e.category : 'materials'; f.proj.value = e && e.project_id ? e.project_id : '';
    const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const m = modal(e ? t('edit_expense') : t('add_expense'), h('form', { class: 'mb frm', onsubmit: (ev) => { ev.preventDefault(); run(save, async () => {
      await API.saveExpense({ id: e && e.id, spent_on: f.date.value, amount: Number(f.amount.value), vendor: f.vendor.value.trim(), memo: f.memo.value.trim(), category: f.cat.value, project_id: f.proj.value || null });
      m.close(); toast(t('saved')); refresh(); }); } },
      h('div', { class: 'two' }, field(t('date'), f.date), field(t('amount') + ' ($)', f.amount)), field(t('vendor'), f.vendor),
      h('div', { class: 'two' }, field(t('category'), f.cat), field(t('project'), f.proj)), field(t('notes'), f.memo),
      h('div', { class: 'acts' }, save)));
  }

  /* ---------- importar CSV del banco ---------- */
  function parseCSV(text) {
    const rows = []; let row = [], cell = '', q = false;
    text = text.replace(/^﻿/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (cell !== '' || row.length) { row.push(cell); rows.push(row); row = []; cell = ''; } if (c === '\r' && text[i + 1] === '\n') i++; }
      else cell += c;
    }
    if (q) throw new Error('CSV con comillas sin cerrar.');
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((x) => String(x).trim() !== ''));
  }
  // Sin escritura ni llamadas de red. El archivo normalizado identifica fuente y signo por fila.
  const bankHeaders=['provider','external_id','transaction_id','version','status','occurred','posted','amount','currency','description'];
  function validBankDate(day) {
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    const d=new Date(day+'T00:00:00Z');
    return Number.isFinite(+d) && d.toISOString().slice(0,10)===day;
  }
  function bankPreview(csv,convention) {
    if(!['credits-positive','debits-positive'].includes(convention)) throw new Error('Confirma el signo de origen.');
    const [header,...rows]=parseCSV(csv);
    const fields=(header||[]).map(x=>x.trim().toLowerCase());
    if(new Set(fields).size!==fields.length || !fields.every(Boolean) || !bankHeaders.every(k=>fields.includes(k)) || !rows.length)
      throw new Error('Comprueba el encabezado, los IDs y las filas del CSV normalizado.');
    const seen=new Map();
    return rows.map((values,i)=>{
      const row=Object.fromEntries(fields.map((k,j)=>[k,String(values[j]||'').trim()]));
      const result={line:i+2,row,error:''};
      try {
        if(values.length!==fields.length) throw new Error('Columnas desplazadas');
        if(!row.provider || row.external_id.length<=4 || !row.transaction_id || !/^[1-9]\d*$/.test(row.version) || Number(row.version)>2147483647)
          throw new Error('Identificación de origen o versión incompleta');
        if(!['pending','posted','removed'].includes(row.status) || !validBankDate(row.occurred) ||
          ((row.posted || row.status==='posted') && !validBankDate(row.posted))) throw new Error('Estado o fechas inválidas');
        if(!/^[A-Z]{3}$/.test(row.currency) || row.prior_id===row.transaction_id) throw new Error('Moneda o referencia inválida');
        result.cents=finCents(row.amount)*(convention==='credits-positive'?1:-1);
        result.ref=JSON.stringify([row.provider,row.external_id,row.transaction_id,row.version]);
        if(seen.has(result.ref)) {
          result.error='ID y versión repetidos en el archivo';
          seen.get(result.ref).error=result.error;
        } else seen.set(result.ref,result);
      } catch(e) { result.error=e.message; }
      return result;
    });
  }
  function importer() {
    if(!isFinance()) return;
    const body=h('div',{class:'mb'}),out=h('div');
    modal('Vista previa local · Sin escritura',body,{wide:true});
    const file=h('input',{type:'file',accept:'.csv,text/csv'});
    const sign=h('select',null,h('option',{value:''},'Convención del archivo'),
      h('option',{value:'credits-positive'},'Abonos positivos'),h('option',{value:'debits-positive'},'Débitos positivos'));
    let revision=0;
    async function read() {
      const current=++revision, f=file.files[0]; fill(out);
      if(!f || !sign.value) return;
      try {
        const csv=await f.text();
        if(revision!==current || !out.isConnected) return;
        const rows=bankPreview(csv,sign.value);
        const pending=rows.filter(r=>!r.error && r.row.status==='pending').length;
        const errors=rows.filter(r=>r.error).length;
        fill(out,h('p',null,rows.length+' filas · '+pending+' pendientes · '+errors+' excepciones · Sin conciliar'),
          h('p',{class:'mut'},'Se muestra cada versión por separado. Las entradas son positivas y las salidas negativas.'),
          h('div',{class:'prev'},h('table',null,h('tbody',null,rows.map(r=>h('tr',null,
            h('td',null,'#'+r.line), h('td',null,r.row.occurred),h('td',null,r.row.description),
            h('td',null,r.error||r.row.status),h('td',null,r.error?'—':(r.cents/100).toFixed(2)+' '+r.row.currency)))))));
      } catch(e) { if(current===revision) fill(out,h('p',{role:'alert'},e.message)); }
    }
    sign.addEventListener('change',read);file.addEventListener('change',read);
    fill(body,h('p',null,'Solo CSV normalizado de prueba. No cargar datos personales. Usar fechas AAAA-MM-DD, importe con signo y punto decimal, estado pending, posted o removed e ID estable de cuenta.'),
      h('code',{style:'overflow-wrap:anywhere'},bankHeaders.join(',')),file,sign,out);
  }
  /* ============================ CRM ============================ */
  const STAGES = ['new', 'contacted', 'visit', 'quoted', 'won', 'lost'];
  const SOURCES = ['instagram', 'tiktok', 'yelp', 'google', 'referral', 'web', 'other'];
  async function viewCrm(main) {
    const leads = await API.leads();
    const open = leads.filter((l) => l.stage !== 'won' && l.stage !== 'lost');
    const pipe = open.reduce((s, l) => s + Number(l.value || 0), 0);
    const mStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const wonM = leads.filter((l) => l.stage === 'won' && +new Date(l.updated_at) >= +mStart);
    const closed = leads.filter((l) => l.stage === 'won' || l.stage === 'lost');
    const rate = closed.length ? Math.round((leads.filter((l) => l.stage === 'won').length / closed.length) * 100) : 0;
    const today = dkey(new Date());
    const due = open.filter((l) => l.next_on && l.next_on <= today);
    fill(main, secH(t('crm_h'), h('button', { class: 'btn sm', type: 'button', onclick: () => leadEditor(null) }, ico('plus', 16), t('new_lead'))),
      h('div', { class: 'stats' },
        h('div', { class: 'stat' }, h('span', null, t('pipeline_value')), h('b', null, money(pipe)), h('small', null, open.length + ' leads')),
        h('div', { class: 'stat ok' }, h('span', null, t('won_month')), h('b', null, money(wonM.reduce((s, l) => s + Number(l.value || 0), 0))), h('small', null, wonM.length + ' ' + t('fs_won').toLowerCase())),
        h('div', { class: 'stat' }, h('span', null, t('conv')), h('b', null, rate + '%')),
        h('div', { class: 'stat ' + (due.length ? 'bad' : '') }, h('span', null, t('overdue')), h('b', null, due.length))),
      leads.length ? h('div', { class: 'kan' }, STAGES.map((st) => {
        const inSt = leads.filter((l) => l.stage === st);
        return h('div', { class: 'kcol' }, h('h3', null, t('fs_' + st), chip(String(inSt.length), inSt.length ? 'mut' : 'mut')),
          inSt.map((l) => {
            const late = l.next_on && l.next_on < today, soon = l.next_on === today;
            return h('button', { class: 'kcard' + (late ? ' late' : soon ? ' soon' : ''), type: 'button', onclick: () => leadEditor(l) },
              h('b', null, l.name), h('div', { class: 'mta' }, l.value ? h('span', { class: 'val' }, money(l.value)) : null, l.borough ? h('span', null, l.borough) : null, h('span', { class: 'pill' }, t('src_' + (SOURCES.indexOf(l.source) >= 0 ? l.source : 'other')))),
              l.next_step ? h('div', { class: 'mta' }, h('span', { class: 'pill' + (late ? ' late' : soon ? ' soon' : '') }, l.next_on ? fDate(l.next_on + 'T12:00:00', { month: 'short', day: 'numeric' }) : t('no_next')), h('span', null, l.next_step)) : null);
          }));
      })) : empty(t('no_leads')));
  }
  function leadEditor(l) {
    const f = { name: h('input', { required: true, value: l ? l.name : '' }), contact: h('input', { value: l ? l.contact : '' }),
      source: h('select', null, SOURCES.map((s) => h('option', { value: s }, t('src_' + s)))),
      borough: h('input', { value: l ? l.borough : '' }), scope: h('textarea', { rows: 2 }),
      value: h('input', { type: 'number', step: '1', min: '0', inputmode: 'decimal', value: l && l.value != null ? l.value : '' }),
      stage: h('select', null, STAGES.map((s) => h('option', { value: s }, t('fs_' + s)))),
      next: h('input', { value: l ? l.next_step : '' }), nexton: h('input', { type: 'date', value: l && l.next_on ? l.next_on : '' }),
      notes: h('textarea', { rows: 3 }) };
    f.source.value = l ? l.source : 'instagram'; f.stage.value = l ? l.stage : 'new'; f.scope.value = l ? l.scope : ''; f.notes.value = l ? l.notes : '';
    const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const m = modal(l ? t('edit_lead') : t('new_lead'), h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
      await API.saveLead({ id: l && l.id, name: f.name.value.trim(), contact: f.contact.value.trim(), source: f.source.value, borough: f.borough.value.trim(),
        scope: f.scope.value.trim(), value: f.value.value ? Number(f.value.value) : null, stage: f.stage.value, next_step: f.next.value.trim(), next_on: f.nexton.value || null, notes: f.notes.value.trim() });
      m.close(); toast(t('saved')); refresh(); }); } },
      field(t('lead_name'), f.name), h('div', { class: 'two' }, field(t('contact'), f.contact), field(t('borough'), f.borough)),
      h('div', { class: 'two' }, field(t('source'), f.source), field(t('stage'), f.stage)),
      field(t('scope'), f.scope), field(t('value') + ' ($)', f.value),
      h('div', { class: 'two' }, field(t('next_step'), f.next), field(t('next_when'), f.nexton)), field(t('notes'), f.notes),
      h('div', { class: 'acts' }, l ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => { if (await askConfirm(t('del_lead_q'))) { await API.deleteLead(l.id); m.close(); refresh(); } } }, t('delete')) : null, save)), { wide: true });
  }

  /* ============================ CONTENIDO ============================ */
  const PSTAT = ['idea', 'filming', 'editing', 'scheduled', 'posted'];
  /* Las redes donde Proven tiene que estar activo */
  const NETS = ['instagram', 'facebook', 'facebook_groups', 'tiktok', 'blog', 'linkedin', 'youtube', 'yelp'];
  const netName = (k) => t('net_' + (NETS.indexOf(k) >= 0 ? k : 'instagram'));
  const FORMATS = ['reel', 'carousel', 'photo', 'story', 'blog', 'email'];

  /* ---------- CRONOPOST ----------
     Un tema por día y los mismos grupos cada semana. El chulo es por
     grupo, por día y por semana: el lunes siguiente la lista aparece
     limpia sola, y lo de la semana pasada queda guardado. */
  let CRW = null;   /* lunes de la semana que se está mirando */
  let CRD = null;   /* día seleccionado, 1 a 5 */
  async function cronopost(slot) {
    if (!CRW) CRW = dkey(weekStart(new Date()));
    if (!CRD) { const n = new Date().getDay(); CRD = (n >= 1 && n <= 5) ? n : 1; }

    async function draw() {
      let themes, groups, posts, copy, angles, plan;
      try {
        const r = await Promise.all([API.postThemes(), API.fbGroups(), API.groupPosts(CRW),
          API.postCopy(CRW), API.postAngles(), API.weekPlan(CRW)]);
        themes = r[0]; groups = r[1].filter((g) => g.active); posts = r[2];
        copy = r[3]; angles = r[4]; plan = (r[5] || [])[0] || null;
      } catch (e) { fill(slot, empty(t('err_generic'), errText(e))); return; }

      const th = themes.find((x) => x.day === CRD) || { title: '', hint: '' };

      /* El ángulo rota solo: semanas transcurridas desde el lunes ancla, módulo
         la cantidad de ángulos. Así nunca se repite seguido sin que nadie lleve
         la cuenta, y si ella quiere otro esa semana lo cambia y queda guardado. */
      const ANCHOR = Date.UTC(2026, 9, 19);   /* lunes 19 de octubre de 2026 */
      function suggestedAngle() {
        if (!angles.length) return null;
        const wks = Math.round((Date.UTC(
          Number(CRW.slice(0, 4)), Number(CRW.slice(5, 7)) - 1, Number(CRW.slice(8, 10))
        ) - ANCHOR) / 604800000);
        const i = ((wks % angles.length) + angles.length) % angles.length;
        return angles[i];
      }
      const ang = (plan && angles.find((a) => a.id === plan.angle_id)) || suggestedAngle();
      const donePairs = {}; posts.forEach((p) => { donePairs[p.group_id + '|' + p.day] = p; });
      const isDone = (g, day) => !!donePairs[g.id + '|' + day];
      const doneToday = groups.filter((g) => isDone(g, CRD)).length;
      const weekDone = posts.length, weekTotal = groups.length * 5;

      /* El texto que le toca a ESE grupo ESE día. Un grupo de contratistas
         no recibe el mismo post que uno de dueños de casa: en varios de esos
         grupos un anuncio para dueños es motivo de expulsión. */
      function audienceOf(g) {
        const a = g.audience || 'both';
        if (a !== 'both') return a;
        return CRD === 5 ? 'contractors' : 'owners';
      }
      function copyFor(g) {
        const aud = audienceOf(g);
        const row = copy.find((c) => c.day === CRD && c.audience === aud);
        /* {hood} se cambia por el barrio del grupo: un solo texto sirve para
           todos los grupos de barrio y cada uno sale hablándole al suyo. */
        let body = row ? row.body : '';
        body = body.replace(/\{hood\}/g, (g.hood || '').trim() || 'New York');
        const pre = (g.prefix || '').trim();
        return { aud: aud, text: (pre ? pre + '\n\n' : '') + body, body: body, hasBody: !!body };
      }

      function postModal(g) {
        const c = copyFor(g);
        const box = h('textarea', { rows: 12, readonly: !isStaff() }, c.text);
        const cp = h('button', { class: 'btn', type: 'button' }, t('cr_copy'));
        cp.onclick = async () => {
          try { await navigator.clipboard.writeText(box.value); toast(t('cr_copied')); }
          catch (e) { box.select(); toast(t('cr_copy_manual'), true); }
        };
        const prev = isStaff() && !c.hasBody
          ? h('button', { class: 'btn ghost', type: 'button' }, t('cr_bring_prev')) : null;
        if (prev) prev.onclick = () => run(prev, async () => {
          const pw = dkey(addDays(new Date(CRW + 'T12:00:00'), -7));
          const old = await API.postCopy(pw);
          const r = old.find((x) => x.day === CRD && x.audience === c.aud);
          if (!r || !r.body) { toast(t('cr_no_prev'), true); return; }
          box.value = ((g.prefix || '').trim() ? (g.prefix || '').trim() + '\n\n' : '') + r.body;
          toast(t('cr_prev_ok'));
        });
        /* La imagen del dia sale del angulo y del dia, asi que el nombre del
           archivo basta: no hay nada que guardar en la base. Si el archivo no
           existe todavia, el bloque se esconde solo. */
        const furl = ang ? 'fondos/a' + ang.id + '-d' + CRD + '.jpg' : '';
        const pic = furl ? h('img', { src: furl, alt: '', loading: 'lazy' }) : null;
        const imgbox = pic ? h('div', { class: 'postimg' }, pic,
          h('a', { class: 'btn ghost sm', href: furl,
            download: 'proven-' + CRW + '-dia' + CRD + '.jpg' }, t('cr_img_dl'))) : null;
        if (pic) pic.onerror = () => { if (imgbox) imgbox.remove(); };
        const save = isStaff() ? h('button', { class: 'btn ghost', type: 'button' }, t('cr_save_copy')) : null;
        if (save) save.onclick = () => run(save, async () => {
          /* El prefijo del grupo no se guarda dentro del texto común: se le
             vuelve a pegar encima cada vez, solo a ese grupo. */
          let v = box.value;
          const pre = (g.prefix || '').trim();
          if (pre && v.indexOf(pre) === 0) v = v.slice(pre.length).replace(/^\s+/, '');
          await API.saveCopy(CRW, CRD, c.aud, v);
          toast(t('saved')); draw();
        });
        modal(g.name, h('div', { class: 'mb' },
          h('p', { class: 'mut sm' }, t('cr_aud_' + c.aud) + ' · ' + L(th, 'title')
            + (ang ? ' · ' + L(ang, 'title') : '')),
          c.hasBody ? null : h('p', { class: 'mut sm' }, t('cr_nocopy')),
          imgbox,
          box,
          g.notes ? h('p', { class: 'mut sm warnline' }, g.notes) : null,
          h('div', { class: 'acts' }, prev, save, cp)), { wide: true });
      }

      function groupEditor(g) {
        const f = {
          name: h('input', { required: true, value: g.name || '' }),
          url: h('input', { type: 'url', required: true, placeholder: 'https://www.facebook.com/groups/…', value: g.url || '' }),
          zone: h('input', { value: g.zone || '', placeholder: t('cr_zone_ph') }),
          notes: h('input', { value: g.notes || '', placeholder: t('cr_rules_ph') }),
          prefix: h('input', { value: g.prefix || '', placeholder: t('cr_prefix_ph') }),
          hood: h('input', { value: g.hood || '', placeholder: t('cr_hood_ph') }),
          audience: h('select', null, ['owners', 'neighborhood', 'contractors', 'both'].map((k) =>
            h('option', { value: k }, t('cr_aud_' + k)))),
        };
        f.audience.value = g.audience || 'both';
        const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
        const m = modal(g.id ? t('cr_edit_g') : t('cr_add_g'),
          h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
            await API.saveFbGroup({ id: g.id, name: f.name.value.trim(), url: f.url.value.trim(),
              zone: f.zone.value.trim(), notes: f.notes.value.trim(), active: true,
              audience: f.audience.value, prefix: f.prefix.value.trim(),
              hood: f.hood.value.trim(),
              sort: g.sort != null ? g.sort : (groups.length + 1) * 10 });
            m.close(); toast(t('saved')); draw();
          }); } },
            field(t('cr_g_name'), f.name),
            field(t('cr_g_url'), f.url),
            h('div', { class: 'two' }, field(t('cr_g_zone'), f.zone), field(t('cr_g_aud'), f.audience)),
            field(t('cr_g_rules'), f.notes),
            h('div', { class: 'two' }, field(t('cr_g_hood'), f.hood), field(t('cr_g_prefix'), f.prefix)),
            h('div', { class: 'acts' },
              g.id ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => {
                if (await askConfirm(t('cr_del_g_q', { n: g.name }))) { await API.deleteFbGroup(g.id); m.close(); draw(); }
              } }, t('delete')) : null,
              save)));
      }

      function themeEditor() {
        const f = {
          title: h('input', { required: true, value: th.title || '' }),
          title_en: h('input', { value: th.title_en || '' }),
          hint: h('textarea', { rows: 3 }, th.hint || ''),
        };
        const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
        const m = modal(t('cr_theme') + ' · ' + t('dow_' + CRD),
          h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
            await API.saveTheme({ day: CRD, title: f.title.value.trim(),
              title_en: f.title_en.value.trim(), hint: f.hint.value.trim() });
            m.close(); toast(t('saved')); draw();
          }); } },
            field(t('cr_theme'), f.title),
            field(t('cr_theme_en'), f.title_en),
            field(t('cr_hint'), f.hint),
            h('div', { class: 'acts' }, save)));
      }

      const chips = [1, 2, 3, 4, 5].map((n) => {
        const tn = themes.find((x) => x.day === n);
        const got = groups.filter((g) => isDone(g, n)).length;
        return h('button', { type: 'button', class: 'fchip' + (CRD === n ? ' on' : '') + (groups.length && got === groups.length ? ' ok' : ''),
          onclick: () => { CRD = n; draw(); } },
          h('b', null, t('dow_' + n)), ' ', (tn ? L(tn, 'title') : ''),
          groups.length ? h('span', { class: 'cnt' }, got + '/' + groups.length) : null);
      });

      const row = (g) => {
        const done = isDone(g, CRD);
        return h('div', { class: 'ckrow' + (done ? ' done' : '') },
          h('button', { class: 'tick', type: 'button', 'aria-label': t('cr_mark', { n: g.name }),
            onclick: async (e) => run(e.currentTarget, async () => {
              await API.markGroupPost(g.id, CRW, CRD, !done); draw();
            }) }, ico('check', 15)),
          h('div', { class: 'tx' },
            h('b', null, g.name),
            h('small', null, [t('cr_aud_' + (g.audience || 'both')), g.zone, g.notes]
              .filter(Boolean).join(' · '))),
          h('button', { class: 'btn sm', type: 'button', onclick: () => postModal(g) }, t('cr_see')),
          g.url ? h('a', { class: 'btn ghost sm', href: g.url, target: '_blank', rel: 'noopener noreferrer' },
            t('cr_open')) : null,
          isStaff() ? h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'),
            onclick: () => groupEditor(g) }, ico('edit', 16)) : null);
      };

      const pct = weekTotal ? Math.round((weekDone / weekTotal) * 100) : 0;

      const card = h('div', { class: 'card' },
        h('div', { class: 'row between wrap' },
          h('h3', null, t('cr_h')),
          h('div', { class: 'nav2' },
            h('button', { class: 'ib', type: 'button', 'aria-label': t('prev'),
              onclick: () => { CRW = dkey(addDays(new Date(CRW + 'T12:00:00'), -7)); draw(); } }, ico('back', 18)),
            h('b', null, fDate(CRW + 'T12:00:00', { month: 'short', day: 'numeric' })),
            h('button', { class: 'ib flip', type: 'button', 'aria-label': t('next'),
              onclick: () => { CRW = dkey(addDays(new Date(CRW + 'T12:00:00'), 7)); draw(); } }, ico('back', 18)),
            h('button', { class: 'lnk', type: 'button',
              onclick: () => { CRW = dkey(weekStart(new Date())); draw(); } }, t('this_week')))),

        ang ? h('div', { class: 'angbox' },
          h('span', { class: 'lbl' }, t('cr_angle')),
          h('b', null, L(ang, 'title')),
          isStaff() ? h('select', { 'aria-label': t('cr_angle'),
            onchange: (e) => run(e.target, async () => {
              await API.setWeekAngle(CRW, Number(e.target.value)); draw();
            }) }, angles.map((a) => h('option', { value: a.id }, L(a, 'title')))) : null,
          ang.hint ? h('p', { class: 'mut sm' }, ang.hint) : null) : null,

        h('div', { class: 'fchips' }, chips),

        h('div', { class: 'thbox' },
          h('b', null, L(th, 'title')),
          isStaff() ? h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'),
            onclick: themeEditor }, ico('edit', 15)) : null,
          th.hint ? h('p', { class: 'mut sm' }, th.hint) : null),

        h('div', { class: 'dbar', role: 'img', 'aria-label': t('cr_week_pct', { n: pct }) },
          h('span', { style: 'width:' + pct + '%' })),
        h('p', { class: 'mut small' }, t('cr_today', { a: doneToday, b: groups.length })
          + ' · ' + t('cr_week', { a: weekDone, b: weekTotal })),

        groups.length ? h('div', { class: 'cklist' }, groups.map(row))
          : empty(t('cr_nogroups'), t('cr_nogroups_sub')),

        isStaff() ? h('div', { class: 'acts' }, h('button', { class: 'btn ghost sm', type: 'button',
          onclick: () => groupEditor({}) }, ico('plus', 16), t('cr_add_g'))) : null);
      const sel = card.querySelector('.angbox select');
      if (sel && ang) sel.value = String(ang.id);
      fill(slot, card);
    }
    draw();
  }

  async function viewContent(main) {
    const [posts, targets] = await Promise.all([API.posts(), API.netTargets().catch(() => ({}))]);
    const today = dkey(new Date()); const wStart = dkey(weekStart(new Date())); const wEnd = dkey(addDays(weekStart(new Date()), 7));
    const mStart = dkey(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const done = posts.filter((p) => p.status === 'posted');
    const pend = posts.filter((p) => p.status !== 'posted');
    const thisWeek = pend.filter((p) => p.due_on && p.due_on < wEnd);
    const later = pend.filter((p) => !p.due_on || p.due_on >= wEnd);
    const postedM = done.filter((p) => p.posted_on && p.posted_on >= mStart);
    const postedW = done.filter((p) => p.posted_on && p.posted_on >= wStart && p.posted_on < wEnd);
    const reach = postedM.reduce((s, p) => s + (Number(p.views) || 0), 0);
    const leadsGot = postedM.reduce((s, p) => s + (Number(p.leads) || 0), 0);
    const row = (p) => {
      const late = p.due_on && p.due_on < today && p.status !== 'posted';
      return h('div', { class: 'ckrow' + (p.status === 'posted' ? ' done' : '') },
        h('button', { class: 'tick', type: 'button', 'aria-label': t('mark_posted'), onclick: async (e) => run(e.currentTarget, async () => {
          await API.savePost({ id: p.id, status: p.status === 'posted' ? 'scheduled' : 'posted', posted_on: p.status === 'posted' ? null : dkey(new Date()) }); refresh(); }) }, ico('check', 15)),
        h('div', { class: 'tx' }, h('b', null, p.title),
          h('small', null, chip(t('ps_' + p.status), p.status === 'posted' ? 'ok' : p.status === 'idea' ? 'mut' : 'warn'),
            h('span', null, t('fmt_' + (FORMATS.indexOf(p.format) >= 0 ? p.format : 'reel'))), h('span', null, netName(p.platform)),
            p.due_on ? h('span', { class: late ? 'pill late' : '' }, fDate(p.due_on + 'T12:00:00', { month: 'short', day: 'numeric' })) : null,
            p.views ? h('span', null, Number(p.views).toLocaleString(loc()) + ' ' + t('views').toLowerCase()) : null,
            p.leads ? h('span', null, p.leads + ' leads') : null)),
        h('button', { class: 'ib', type: 'button', 'aria-label': t('edit'), onclick: () => postEditor(p) }, ico('edit', 16)));
    };
    fill(main, secH(t('content_h'), h('button', { class: 'btn sm', type: 'button', onclick: () => postEditor(null) }, ico('plus', 16), t('new_post'))),
      h('div', { id: 'cronoslot' }),
      h('div', { class: 'stats' },
        h('div', { class: 'stat ' + (pend.length ? 'warn' : '') }, h('span', null, t('pending_posts')), h('b', null, pend.length)),
        h('div', { class: 'stat' }, h('span', null, t('this_week_label')), h('b', null, postedW.length)),
        h('div', { class: 'stat' }, h('span', null, t('posted_this_month')), h('b', null, postedM.length)),
        h('div', { class: 'stat' }, h('span', null, t('views')), h('b', null, reach.toLocaleString(loc()))),
        h('div', { class: 'stat ok' }, h('span', null, t('leads_got')), h('b', null, leadsGot))),
      h('div', { class: 'sech', style: 'margin-top:20px' }, h('h3', { class: 'sub', style: 'margin:0' }, t('coverage')),
        h('button', { class: 'lnk', type: 'button', onclick: () => targetsEditor(targets) }, t('edit_targets'))),
      (function () {
        const byNet = {}; NETS.forEach((k) => { byNet[k] = { done: 0, plan: 0 }; });
        postedW.forEach((x) => { const k = NETS.indexOf(x.platform) >= 0 ? x.platform : 'instagram'; byNet[k].done++; });
        pend.forEach((x) => { const k = NETS.indexOf(x.platform) >= 0 ? x.platform : 'instagram'; byNet[k].plan++; });
        let short = 0;
        const cards = NETS.filter((k) => (targets[k] || 0) > 0).map((k) => {
          const goal = targets[k] || 0, got = byNet[k].done, pcts = Math.min(100, Math.round((got / goal) * 100));
          if (got < goal) short += goal - got;
          const cls = got >= goal ? 'on' : got > 0 ? 'half' : byNet[k].plan ? 'plan' : 'off';
          return h('button', { type: 'button', class: 'net ' + cls, onclick: () => postEditor(null, k) },
            h('div', { class: 'row between' }, h('b', null, netName(k)), h('b', { class: 'score' }, got + '/' + goal)),
            h('span', { class: 'tr' }, h('i', { style: 'width:' + pcts + '%' })),
            h('small', null, byNet[k].plan ? t('pending_posts') + ': ' + byNet[k].plan : got >= goal ? t('done_label') : t('nothing_this_month')));
        });
        return h('div', null, h('div', { class: 'nets' }, cards),
          h('p', { class: 'mut small' }, short ? t('missing_nets', { n: short }) : t('all_nets_covered')),
          h('p', { class: 'mut small' }, t('yt_note') + ' ' + t('yelp_note')));
      })(),
      h('h3', { class: 'sub' }, t('week_plan'), ' ', chip(String(thisWeek.length), thisWeek.length ? 'warn' : 'mut')),
      thisWeek.length ? h('div', { class: 'cklist' }, thisWeek.map(row)) : empty(t('no_posts')),
      later.length ? h('h3', { class: 'sub' }, t('later')) : null, later.length ? h('div', { class: 'cklist' }, later.map(row)) : null,
      done.length ? h('h3', { class: 'sub' }, t('done_label')) : null, done.length ? h('div', { class: 'cklist' }, done.slice(0, 20).map(row)) : null);
    const cs = main.querySelector('#cronoslot'); if (cs) cronopost(cs);
  }
  function targetsEditor(cur) {
    const ins = {};
    const rows = NETS.map((k) => { ins[k] = h('input', { type: 'number', min: '0', max: '21', value: cur[k] == null ? 0 : cur[k] }); return field(netName(k) + ' — ' + t('per_week'), ins[k]); });
    const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const m = modal(t('targets_h'), h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
      for (const k of NETS) { const v = Math.max(0, Number(ins[k].value) || 0); if (v !== cur[k]) await API.saveNetTarget(k, v); }
      m.close(); toast(t('saved')); refresh(); }); } },
      h('p', { class: 'mut small' }, t('targets_hint')), h('div', { class: 'two' }, rows), h('div', { class: 'acts' }, save)), { wide: true });
  }

  function postEditor(p, preNet) {
    const f = { title: h('input', { required: true, value: p ? p.title : '' }),
      platform: h('select', null, NETS.map((x) => h('option', { value: x }, netName(x)))),
      format: h('select', null, FORMATS.map((x) => h('option', { value: x }, t('fmt_' + x)))),
      status: h('select', null, PSTAT.map((x) => h('option', { value: x }, t('ps_' + x)))),
      due: h('input', { type: 'date', value: p && p.due_on ? p.due_on : '' }), link: h('input', { type: 'url', value: p ? p.link : '', placeholder: 'https://' }),
      views: h('input', { type: 'number', min: '0', value: p && p.views != null ? p.views : '' }), saves: h('input', { type: 'number', min: '0', value: p && p.saves != null ? p.saves : '' }),
      leads: h('input', { type: 'number', min: '0', value: p && p.leads != null ? p.leads : '' }), notes: h('textarea', { rows: 2 }) };
    f.platform.value = p ? p.platform : (preNet || 'instagram'); f.format.value = p ? p.format : 'reel'; f.status.value = p ? p.status : 'idea'; f.notes.value = p ? p.notes : '';
    const save = h('button', { class: 'btn', type: 'submit' }, t('save'));
    const m = modal(p ? t('edit_post') : t('new_post'), h('form', { class: 'mb frm', onsubmit: (e) => { e.preventDefault(); run(save, async () => {
      const num = (x) => (x.value === '' ? null : Number(x.value));
      await API.savePost({ id: p && p.id, title: f.title.value.trim(), platform: f.platform.value, format: f.format.value, status: f.status.value,
        due_on: f.due.value || null, posted_on: f.status.value === 'posted' ? ((p && p.posted_on) || dkey(new Date())) : null, link: f.link.value.trim(),
        views: num(f.views), saves: num(f.saves), leads: num(f.leads), notes: f.notes.value.trim(), sort: p ? p.sort : 50 });
      m.close(); toast(t('saved')); refresh(); }); } },
      field(t('content_h'), f.title), h('div', { class: 'two' }, field(t('platform'), f.platform), field(t('format'), f.format)),
      h('div', { class: 'two' }, field(t('status'), f.status), field(t('due'), f.due)), field(t('link'), f.link),
      h('div', { class: 'two' }, field(t('views'), f.views), field(t('saves'), f.saves)), field(t('leads_got'), f.leads), field(t('notes'), f.notes),
      h('div', { class: 'acts' }, p ? h('button', { class: 'btn ghost danger-t', type: 'button', onclick: async () => { if (await askConfirm(t('del_post_q'))) { await API.deletePost(p.id); m.close(); refresh(); } } }, t('delete')) : null, save)), { wide: true });
  }

  /* ---------- arranque ---------- */
  async function boot() {
    fill(root, spin());
    API.onRecovery(() => { S.recovery = true; render(); });
    try { const u = await API.session(); if (u) { S.user = u; S.me = await API.myProfile(); } } catch (e) { console.warn(e); S.me = null; try { await API.signOut(); } catch (x) { /* ok */ } }
    render();
  }
  window.__portal = { S, render };
  boot();

  /* Nelly vive en su propio archivo. Estos son los ayudantes que necesita:
     se exponen a propósito y nada más que esto. */
  window.PS = { h: h, fill: fill, modal: modal, toast: toast, run: run, money: money,
    field: field, chip: chip, ico: ico, empty: empty, t: t, L: L, dkey: dkey, fDate: fDate,
    API: API, S: S, isAdmin: isAdmin, isStaff: isStaff, isFinance: isFinance,
    refresh: refresh, errText: errText, askConfirm: askConfirm };
})();
