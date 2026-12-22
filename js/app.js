/* ============================================================
   Yilgmdé : application web (PWA)
   Aucune dépendance externe. Réglages : js/config.js
   ============================================================ */
(function () {
  'use strict';

  const VERSION = '1.2.0';
  const C = Object.assign({
    scriptUrl: '', whatsapp: '', telephone: '', email: '', ville: 'Ouagadougou',
    quartiers: [], creneaux: [], joursFermes: [], joursAffiches: 10, delaiMinHeures: 2,
    paiement: '', delaiContact: '', comptes: 'auto', compteObligatoire: false
  }, window.YILGMDE_CONFIG || {});
  const FRAME = /[?&]demo=1/.test(location.search);           // démonstration intégrée au site vitrine
  const DEMO = FRAME || !String(C.scriptUrl || '').trim();
  const NS = FRAME ? 'ygdemo_' : 'yg_';
  if (FRAME) document.documentElement.classList.add('frame');
  // Mode capture (visuels et vidéo de la campagne) : ?demo=1&capture=1&now=2027-01-02T07:30
  const QS = new URLSearchParams(location.search);
  const CAPTURE = FRAME && QS.get('capture') === '1';
  const FIXED_NOW = CAPTURE && QS.get('now') ? new Date(QS.get('now')) : null;
  const now = () => FIXED_NOW ? new Date(FIXED_NOW) : new Date();
  if (CAPTURE) document.documentElement.classList.add('capture');

  /* ---------- Utilitaires ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (id, cls) => `<svg${cls ? ` class="${cls}"` : ''} aria-hidden="true"><use href="#${id}"/></svg>`;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const pad = n => String(n).padStart(2, '0');
  const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
  const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const UA = navigator.userAgent || '';
  const isIOS = () => /iphone|ipad|ipod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = () => /android/i.test(UA);
  const isMobile = () => isIOS() || isAndroid() || matchMedia('(pointer: coarse)').matches;
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  const store = {
    get(k, d) { try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) { /* stockage plein ou bloqué */ } },
    del(k) { try { localStorage.removeItem(NS + k); } catch (e) { /* rien */ } }
  };
  const session = {
    get(k, d) { try { const v = sessionStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { sessionStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) { /* rien */ } }
  };

  /* Espaces insécables à la française, appliqués aux seuls nœuds de texte */
  function frenchSpaces(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.parentNode && /^(TEXTAREA|SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
    });
    let n;
    while ((n = w.nextNode())) {
      const t = n.nodeValue;
      if (/[?!:;«»]/.test(t)) n.nodeValue = t.replace(/ ([?!;»])/g, '\u202F$1').replace(/ :/g, '\u00A0:').replace(/« /g, '«\u00A0');
    }
  }

  /* ---------- Données métier ---------- */
  const SERVICES = {
    collecte: {
      id: 'collecte', label: 'Lessive collecte et livraison', tagline: 'On récupère, on lave, on livre.', icon: 'i-collecte',
      detailsTitle: 'Qu’y a-t-il à laver ?', detailsLead: 'Une estimation suffit : l’inventaire se fait avec vous à la collecte.',
      addrTitle: 'Où récupérer votre linge ?', whenTitle: 'Quand passer chez vous ?',
      whenLead: 'Choisissez le moment de la collecte. La livraison se planifie avec vous après l’inventaire.',
      price: 'Le montant définitif vous est communiqué après l’inventaire, selon le nombre et le type de vêtements. Rien n’est lancé sans votre accord.'
    },
    domicile: {
      id: 'domicile', label: 'Lessive à domicile', tagline: 'Un intervenant vient laver chez vous.', icon: 'i-domicile',
      detailsTitle: 'De quoi avez-vous besoin ?', detailsLead: 'Ces informations nous aident à préparer l’intervention.',
      addrTitle: 'Où se passe la lessive ?', whenTitle: 'Quand l’intervenant doit-il venir ?',
      whenLead: 'Choisissez le jour et le moment de l’intervention.',
      price: 'Le tarif est confirmé avec vous avant l’intervention, selon la quantité de linge, le temps nécessaire et les tâches demandées.'
    }
  };
  const ARTICLES = [
    { id: 'courants', label: 'Vêtements du quotidien', hint: 'Chemises, pantalons, robes, tee-shirts…' },
    { id: 'draps', label: 'Draps et serviettes', hint: 'Draps, taies, serviettes de bain…' },
    { id: 'couettes', label: 'Couettes et couvertures', hint: 'Pièces lourdes ou volumineuses' },
    { id: 'delicats', label: 'Tenues délicates', hint: 'Bazin, pagne tissé, costumes…' }
  ];
  const VOLUMES = [
    { id: 'petit', label: 'Petite quantité', hint: '1 à 2 bassines de linge' },
    { id: 'moyen', label: 'Quantité moyenne', hint: '3 à 4 bassines de linge' },
    { id: 'grand', label: 'Grande quantité', hint: '5 bassines ou plus' }
  ];
  const TACHES = ['Lavage', 'Rinçage', 'Essorage', 'Étendage'];
  const MATERIEL = ['Bassines', 'Savon ou lessive', 'Fil à linge', 'Machine à laver'];
  const STEPS = ['details', 'adresse', 'creneau', 'contact', 'recap'];
  const FINAL = ['Livrée', 'Terminée', 'Annulée'];
  const TIMELINE = {
    collecte: [
      { label: 'Commande envoyée', st: ['Nouvelle'] },
      { label: 'Commande confirmée', st: ['Confirmée', 'Agent affecté'] },
      { label: 'Collecte et inventaire', st: ['Collectée'] },
      { label: 'Lavage chez le partenaire', st: ['En lavage'] },
      { label: 'Livraison', st: ['En livraison'] },
      { label: 'Linge livré', st: ['Livrée', 'Terminée'] }
    ],
    domicile: [
      { label: 'Commande envoyée', st: ['Nouvelle'] },
      { label: 'Tarif confirmé', st: ['Confirmée'] },
      { label: 'Intervenant affecté', st: ['Agent affecté'] },
      { label: 'Intervention à domicile', st: ['Intervention en cours', 'Collectée', 'En lavage', 'En livraison'] },
      { label: 'Prestation terminée', st: ['Terminée', 'Livrée'] }
    ]
  };

  /* ---------- État ---------- */
  let profile = store.get('profile', {});
  let orders = store.get('orders', []);
  let outbox = store.get('outbox', []);
  let draft = store.get('draft', null);
  let deferredPrompt = null;
  let current = null;        // { el, r }
  let curDepth = 0;
  let afterPop = null;
  let busy = false;
  let flushing = false;
  let lastStatusFetch = 0;

  /* ---------- Compte client (numéro vérifié par code) ---------- */
  let account = store.get('account', null);          // { token, tel, nom, quartier, repere, email }
  let cfg = store.get('cfg', null);                  // réponse du serveur : comptes ouverts ?
  const newAuth = () => ({ step: 'tel', tel: '', canal: 'sms', resendAt: 0, isNew: false, demoCode: '' });
  let auth = newAuth();
  if (QS.get('comptes') === '1') session.set('forceComptes', true);  // essai avant ouverture : ?comptes=1
  function comptesOn() {
    if (C.comptes === false) return false;
    if (FRAME) return true;                          // démonstration du site vitrine : code simulé
    if (DEMO) return false;
    if (session.get('forceComptes', false)) return true;
    return !!(cfg && cfg.comptes);
  }
  const needAuth = () => comptesOn() && !!C.compteObligatoire && !account && !FRAME && !session.get('authSkip', false);
  const canalTxt = () => auth.canal === 'whatsapp' ? 'WhatsApp' : 'SMS';
  function api(body, timeout) { return FRAME ? demoApi(body) : post(body, timeout); }
  async function demoApi(b) {
    await sleep(700);
    const cl = extra => Object.assign({ tel: b.tel || (account && account.tel) || '', nom: '', quartier: '', repere: '', email: '' }, extra || {});
    if (b.action === 'otp_start') return { ok: true, ttl: 600, resendIn: 30, canal: 'sms', demoCode: '246810' };
    if (b.action === 'otp_verify') return b.code === '246810'
      ? { ok: true, token: 'demo', client: cl({ nom: profile.nom || '' }), isNew: !profile.nom }
      : { ok: false, error: 'Code incorrect. En démonstration, le code est 246810.' };
    if (b.action === 'profile_save') return { ok: true, client: cl({ nom: b.nom || '', quartier: b.quartier || '', repere: b.repere || '', email: b.email || '' }) };
    return { ok: true };
  }
  async function refreshCfg(force) {
    if (FRAME || DEMO || C.comptes === false) return;
    if (!force && cfg && Date.now() - cfg.at < 30 * 60e3) return;
    try {
      const d = await post({ action: 'config' }, 12000);
      if (!d || !d.ok) return;
      const was = comptesOn();
      cfg = { comptes: !!d.comptes, canal: d.canal || 'sms', at: Date.now() };
      store.set('cfg', cfg);
      if (comptesOn() !== was && current) {
        if (needAuth() && current.r.name === 'home') go('compte', { replace: true }); else refreshView();
      }
    } catch (e) { /* hors connexion : on garde l'état connu */ }
  }
  function setAccount(a) { account = a; if (a) store.set('account', a); else store.del('account'); }
  function applyClient(c) {
    if (!c || !account) return;
    account = Object.assign({}, account, { tel: c.tel || account.tel, nom: c.nom || account.nom || '', quartier: c.quartier || '', repere: c.repere || '', email: c.email || '' });
    store.set('account', account);
    profile = Object.assign(profile, { nom: account.nom || profile.nom || '', tel: account.tel });
    if (account.email && !profile.email) profile.email = account.email;
    if (account.quartier && !profile.quartier) {
      if (C.quartiers.includes(account.quartier)) profile.quartier = account.quartier;
      else { profile.quartier = 'Autre'; profile.quartierAutre = account.quartier; }
    }
    if (account.repere && !profile.repere) profile.repere = account.repere;
    store.set('profile', profile);
  }
  async function syncAccount() {
    if (!account || FRAME || DEMO || !navigator.onLine) return;
    try {
      const d = await post({ action: 'me', token: account.token }, 15000);
      if (!d) return;
      if (!d.ok) {
        if (d.code === 'auth') { setAccount(null); toast('Session expirée : reconnectez-vous', 'u-info'); if (needAuth()) go('compte', { replace: true }); else refreshView(); }
        return;
      }
      applyClient(d.client);
      let changed = false;
      (d.orders || []).forEach(s => {
        if (!s.id || !s.date) return;
        let o = orders.find(x => x.id === s.id);
        if (!o) {
          const sl = C.creneaux.find(c => s.creneau && s.creneau.indexOf(c.label) === 0);
          orders.push({ id: s.id, createdAt: s.createdAt || new Date().toISOString(), service: s.service === 'domicile' ? 'domicile' : 'collecte',
            details: s.details, taches: s.taches, materiel: s.materiel, quartier: s.quartier, repere: s.repere, geo: null,
            date: s.date, slot: sl ? sl.id : '', nom: s.nom, tel: s.tel, wa: '', email: '', note: s.note,
            status: s.status || 'Nouvelle', statusAt: s.updatedAt || s.createdAt, montant: s.montant, livraison: s.creneauLivraison || '', sent: true, demo: false });
          changed = true;
        } else {
          if (s.status && s.status !== o.status) { o.status = s.status; changed = true; }
          if (s.updatedAt) o.statusAt = s.updatedAt;
          if (s.montant !== undefined && s.montant !== o.montant) { o.montant = s.montant; changed = true; }
          if (s.creneauLivraison) o.livraison = s.creneauLivraison;
        }
      });
      orders.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      saveOrders();
      if (changed) refreshView();
    } catch (e) { /* réseau : on réessaiera */ }
  }

  const saveOrders = () => store.set('orders', orders);
  const saveDraft = () => { if (draft) store.set('draft', draft); else store.del('draft'); };

  /* ---------- Dates ---------- */
  const fmtDayLong = d => new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  const fmtShort = d => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(d).replace('.', '');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromIso = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const todayIso = () => iso(now());
  const slotById = id => C.creneaux.find(s => s.id === id);

  function slotOpen(dayIso, slot) {
    if (dayIso !== todayIso()) return true;
    const n = now();
    return n.getHours() + n.getMinutes() / 60 + Number(C.delaiMinHeures || 0) <= slot.debut;
  }
  function availableDays() {
    const out = [];
    const d = now(); d.setHours(12, 0, 0, 0);
    for (let i = 0; out.length < C.joursAffiches && i < 60; i++) {
      const day = new Date(d); day.setDate(d.getDate() + i);
      if ((C.joursFermes || []).includes(day.getDay())) continue;
      if (i === 0 && !C.creneaux.some(s => slotOpen(iso(day), s))) continue;
      out.push(day);
    }
    return out;
  }
  function dayLabel(day) {
    const t = now(); t.setHours(12, 0, 0, 0);
    const diff = Math.round((day - t) / 864e5);
    if (diff === 0) return 'Auj.';
    if (diff === 1) return 'Demain';
    return cap(new Intl.DateTimeFormat('fr-FR', { weekday: 'short' }).format(day).replace('.', ''));
  }
  const whenText = o => { const s = slotById(o.slot); return `${cap(fmtDayLong(fromIso(o.date)))}${s ? ` · ${s.label.toLowerCase()} (${s.heures})` : ''}`; };

  /* ---------- Téléphone ---------- */
  function normTel(raw) {
    let s = String(raw || '').trim().replace(/[^\d+]/g, '');
    if (s.startsWith('00')) s = '+' + s.slice(2);
    if (s.startsWith('+')) {
      const d = s.slice(1).replace(/\D/g, '');
      if (d.startsWith('226')) return d.length === 11 ? '+' + d : null;
      return d.length >= 8 && d.length <= 15 ? '+' + d : null;
    }
    const d = s.replace(/\D/g, '');
    if (d.length === 8) return '+226' + d;
    if (d.length === 11 && d.startsWith('226')) return '+' + d;
    return null;
  }
  function fmtTel(e164) {
    if (!e164) return '';
    if (/^\+226\d{8}$/.test(e164)) return '+226 ' + e164.slice(4).replace(/(\d{2})(?=\d)/g, '$1 ');
    return e164;
  }
  function localTel(v) {
    const n = normTel(v);
    if (n && n.startsWith('+226')) return n.slice(4).replace(/(\d{2})(?=\d)/g, '$1 ');
    return v || '';
  }
  function typeTel(v) {
    if (/^\s*(\+|00)/.test(v)) return v.replace(/[^\d+ ]/g, '');
    return v.replace(/\D/g, '').slice(0, 8).replace(/(\d{2})(?=\d)/g, '$1 ');
  }

  /* ---------- Liens ---------- */
  const waNumber = () => String(C.whatsapp || '').replace(/\D/g, '');
  const waLink = text => `https://wa.me/${waNumber()}?text=${encodeURIComponent(text)}`;
  const telLink = () => 'tel:' + String(C.telephone || '').replace(/[^\d+]/g, '');
  const mapsLink = g => `https://www.google.com/maps?q=${g.lat},${g.lng}`;

  /* ---------- Commandes ---------- */
  const ALPH = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  function newId() {
    const a = new Uint32Array(5);
    (window.crypto || window.msCrypto).getRandomValues(a);
    let id;
    do { id = 'YG-' + Array.from(a, n => ALPH[n % ALPH.length]).join(''); a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 1e9); }); }
    while (orders.some(o => o.id === id));
    return id;
  }
  function newDraft(service) {
    return {
      service,
      articles: { courants: 0, draps: 0, couettes: 0, delicats: 0 }, inconnu: false,
      volume: '', taches: ['Lavage', 'Rinçage', 'Essorage'], autreOn: false, autreTache: '', materiel: [],
      quartier: profile.quartier || '', quartierAutre: profile.quartierAutre || '', repere: profile.repere || '', geo: null,
      date: '', slot: '',
      nom: profile.nom || (account && account.nom) || '', tel: account ? localTel(account.tel) : profile.tel ? localTel(profile.tel) : '', waSame: profile.waSame !== false, wa: profile.wa ? localTel(profile.wa) : '',
      email: profile.email || '', memo: true, website: '', note: '',
      startedAt: Date.now()
    };
  }
  const totalArticles = d => ARTICLES.reduce((n, a) => n + (d.articles[a.id] || 0), 0);
  function detailsText(d) {
    if (d.service === 'collecte') {
      if (d.inconnu || !totalArticles(d)) return 'Quantité à déterminer ensemble à l’inventaire';
      return ARTICLES.filter(a => d.articles[a.id]).map(a => `${a.label} × ${d.articles[a.id]}`).join(' · ');
    }
    const v = VOLUMES.find(x => x.id === d.volume);
    return v ? `${v.label} (${v.hint})` : '';
  }
  const tachesText = d => d.taches.concat(d.autreOn && d.autreTache.trim() ? [d.autreTache.trim()] : []).join(', ');
  const quartierText = d => d.quartier === 'Autre' ? (d.quartierAutre || '').trim() : d.quartier;
  const isActive = o => !FINAL.includes(o.status);
  function stepIndex(o) {
    const tl = TIMELINE[o.service] || TIMELINE.collecte;
    const i = tl.findIndex(s => s.st.includes(o.status));
    return i < 0 ? 0 : i;
  }
  function statusInfo(o) {
    if (!o.sent && !o.demo) return { label: 'En attente d’envoi', cls: 'wait' };
    if (o.status === 'Annulée') return { label: 'Annulée', cls: 'off' };
    if (o.status === 'Nouvelle') return { label: 'Envoyée', cls: 'new' };
    if (FINAL.includes(o.status)) return { label: o.status, cls: 'done' };
    return { label: o.status, cls: '' };
  }
  function orderMessage(o) {
    const s = SERVICES[o.service];
    const lines = [
      'Bonjour Yilgmdé,',
      `je viens de passer la commande *${o.id}* sur votre site.`,
      '',
      `• Service : ${s.label}`,
      `• ${o.service === 'collecte' ? 'Collecte' : 'Intervention'} : ${whenText(o)}`,
      `• Quartier : ${o.quartier}`,
      `• Repère : ${o.repere}`
    ];
    if (o.geo) lines.push(`• Position : ${mapsLink(o.geo)}`);
    lines.push(`• Détails : ${o.details}`);
    lines.push(`• Nom : ${o.nom}`, '', 'Merci !');
    return lines.join('\n');
  }

  /* ---------- Envoi vers Google Sheets (Apps Script) ---------- */
  async function post(body, timeout = 20000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(C.scriptUrl, {
        method: 'POST', redirect: 'follow', cache: 'no-store', signal: ctl.signal,
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => null);
      if (!data) throw new Error('Réponse illisible');
      return data;
    } finally { clearTimeout(t); }
  }
  async function sendOrder(payload) {
    if (DEMO) { await sleep(1100); return { ok: true, demo: true }; }
    const data = await post(payload);
    if (!data.ok) { const e = new Error(data.error || 'La commande n’a pas pu être enregistrée.'); e.invalid = true; throw e; }
    return data;
  }
  function payloadOf(o, extra) {
    return Object.assign({
      action: 'order', id: o.id, createdAt: o.createdAt,
      service: o.service, serviceLabel: SERVICES[o.service].label,
      details: o.details, taches: o.taches || '', materiel: o.materiel || '',
      date: o.date, dateLabel: cap(fmtDayLong(fromIso(o.date))), slot: (slotById(o.slot) || {}).label || o.slot, slotHours: (slotById(o.slot) || {}).heures || '',
      quartier: o.quartier, repere: o.repere,
      lat: o.geo ? o.geo.lat : '', lng: o.geo ? o.geo.lng : '', acc: o.geo ? o.geo.acc : '',
      nom: o.nom, tel: o.tel, wa: o.wa, email: o.email, note: o.note,
      source: isStandalone() ? 'Appli (écran d’accueil)' : 'Site web',
      token: account && account.token !== 'demo' ? account.token : ''
    }, extra || {});
  }
  function queue(payload) { outbox = outbox.filter(p => p.id !== payload.id).concat([payload]); store.set('outbox', outbox); }
  async function flushOutbox() {
    if (DEMO || flushing || !outbox.length || !navigator.onLine) return;
    flushing = true;
    let sentSome = false;
    for (const p of outbox.slice()) {
      try {
        const data = await post(p);
        outbox = outbox.filter(x => x.id !== p.id);
        const o = orders.find(x => x.id === p.id);
        if (o && data.ok) { o.sent = true; sentSome = true; }
        if (o && !data.ok) { o.status = 'Annulée'; o.error = data.error || 'Refusée'; }
      } catch (e) { break; }
    }
    store.set('outbox', outbox); saveOrders();
    flushing = false;
    if (sentSome) { toast('Commande envoyée à Yilgmdé'); refreshView(); }
  }
  async function refreshStatuses(force) {
    if (DEMO || !navigator.onLine) return false;
    if (!force && Date.now() - lastStatusFetch < 45000) return false;
    const targets = orders.filter(o => o.sent && isActive(o)).slice(0, 12);
    if (!targets.length) return false;
    lastStatusFetch = Date.now();
    try {
      const data = await post({ action: 'status', items: targets.map(o => ({ id: o.id, tel: o.tel })) }, 15000);
      if (!data.ok || !Array.isArray(data.items)) return false;
      let changed = false;
      data.items.forEach(it => {
        const o = orders.find(x => x.id === it.id);
        if (!o) return;
        if (it.status && it.status !== o.status) { o.status = it.status; changed = true; }
        if (it.updatedAt) o.statusAt = it.updatedAt;
        if (it.montant !== undefined && it.montant !== o.montant) { o.montant = it.montant; changed = true; }
        if (it.creneauLivraison !== undefined) o.livraison = it.creneauLivraison;
      });
      saveOrders();
      if (changed) refreshView();
      return true;
    } catch (e) { return false; }
  }

  /* ---------- Navigation (historique du navigateur = bouton retour du téléphone) ---------- */
  const state = () => history.state || { d: 0 };
  function go(path, opts) {
    opts = opts || {};
    const d = opts.replace ? state().d : state().d + 1;
    const url = '#/' + path;
    if (opts.replace) history.replaceState({ d }, '', url); else history.pushState({ d }, '', url);
    onRoute();
  }
  function back(fallback) {
    if (state().d > 0) history.back(); else go(fallback || '', { replace: true });
  }
  function parseHash() {
    let h = location.hash.replace(/^#\/?/, '');
    let q = {};
    const i = h.indexOf('?');
    if (i >= 0) { q = Object.fromEntries(new URLSearchParams(h.slice(i + 1))); h = h.slice(0, i); }
    return { parts: h.split('/').filter(Boolean).map(decodeURIComponent), q };
  }
  function resolve() {
    const { parts, q } = parseHash();
    const [a, b] = parts;
    if (!a) return { name: 'home', tab: 'accueil', q };
    if (a === 'commandes') return b ? { name: 'order', tab: 'commandes', id: b, q } : { name: 'orders', tab: 'commandes', q };
    if (a === 'aide') return { name: 'help', tab: 'aide', q };
    if (a === 'profil') return { name: 'profile', tab: 'profil', q };
    if (a === 'commander') return { name: 'flow', step: STEPS.includes(b) ? b : 'service', q };
    if (a === 'merci' && b) return { name: 'done', id: b, q };
    if (a === 'compte') return { name: 'auth', q };
    return { name: 'home', tab: 'accueil', q };
  }
  function quitFlow() {
    const base = session.get('flowBase', null);
    const d = state().d;
    if (base !== null && base < d) history.go(base - d); else go('', { replace: true });
  }
  function leaveFlowTo(path) {
    const base = session.get('flowBase', null);
    const d = state().d;
    if (base !== null && base < d) { afterPop = path; history.go(base - d); }
    else go(path, { replace: true });
  }

  /* ---------- Rendu des écrans ---------- */
  const app = document.getElementById('app');
  const tabbar = document.createElement('nav');
  const TABS = [
    { id: 'accueil', path: '', label: 'Accueil', icon: 'u-home' },
    { id: 'commandes', path: 'commandes', label: 'Commandes', icon: 'u-orders' },
    { id: 'aide', path: 'aide', label: 'Aide', icon: 'u-help' },
    { id: 'profil', path: 'profil', label: 'Profil', icon: 'u-user' }
  ];
  tabbar.className = 'tabbar hidden';
  tabbar.setAttribute('aria-label', 'Navigation principale');
  tabbar.innerHTML = TABS.map(t => `<a class="tab" href="#/${t.path}" data-tab="${t.id}"><span class="tp">${icon(t.icon)}</span>${t.label}</a>`).join('');
  app.appendChild(tabbar);

  function updateTabbar(r) {
    tabbar.classList.toggle('hidden', !r.tab);
    $$('.tab', tabbar).forEach(t => {
      const on = t.dataset.tab === r.tab;
      t.classList.toggle('on', on);
      if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
    });
    const n = orders.filter(o => isActive(o)).length;
    const tab = $('[data-tab="commandes"]', tabbar);
    let b = $('.badge', tab);
    if (n && !b) { b = document.createElement('span'); b.className = 'badge'; tab.appendChild(b); }
    if (b) { if (n) b.textContent = n; else b.remove(); }
  }

  function guard(r) {
    if (r.name !== 'flow') return null;
    if (r.q.service && SERVICES[r.q.service]) {
      if (!draft) draft = newDraft(r.q.service);
      else if (draft.service !== r.q.service) switchService(r.q.service);
      saveDraft();
      return 'commander/' + (r.step === 'service' ? 'details' : r.step);
    }
    if (r.step === 'service') return null;
    if (!draft) return 'commander/service';
    const idx = STEPS.indexOf(r.step);
    for (let i = 0; i < idx; i++) {
      if (Object.keys(VALIDATE[STEPS[i]](draft)).length) return 'commander/' + STEPS[i];
    }
    return null;
  }

  function onRoute() {
    if (afterPop) { const p = afterPop; afterPop = null; go(p); return; }
    closeOverlays();
    let r = resolve();
    const redirect = guard(r);
    if (redirect) { history.replaceState({ d: state().d }, '', '#/' + redirect); r = resolve(); }
    // compte obligatoire : tout passe par la création du compte (sauf l'aide)
    if (needAuth() && !['auth', 'help', 'done'].includes(r.name)) { history.replaceState({ d: state().d }, '', '#/compte'); r = resolve(); }
    if (r.name === 'auth' && account && auth.step !== 'nom') { history.replaceState({ d: state().d }, '', '#/'); r = resolve(); }
    if (r.name === 'auth' && !comptesOn()) { history.replaceState({ d: state().d }, '', '#/'); r = resolve(); }

    const d = state().d;
    let dir = d > curDepth ? 'fwd' : d < curDepth ? 'back' : 'fade';
    const prev = current && current.r;
    if (prev && prev.tab && r.tab && prev.name !== 'order' && r.name !== 'order') dir = 'fade';
    if (prev && prev.name === 'done') dir = 'fade';
    curDepth = d;
    if (r.name === 'flow' && (!prev || prev.name !== 'flow')) {
      if (prev) session.set('flowBase', d - 1);
      else if (session.get('flowBase', null) === null || session.get('flowBase', null) >= d) {
        const est = d - (r.step === 'service' ? 1 : STEPS.indexOf(r.step) + 1);   // rechargement en cours de commande
        session.set('flowBase', est >= 0 ? est : null);
      }
    }

    $$('.screen', app).forEach(s => { if (!current || s !== current.el) s.remove(); });
    const view = VIEWS[r.name];
    const el = document.createElement('section');
    el.className = 'screen' + (r.tab ? ' has-tabs' : '') + (['home', 'orders', 'help', 'profile', 'done', 'auth'].includes(r.name) ? ' has-hero' : '');
    el.innerHTML = view.html(r);
    frenchSpaces(el);
    app.insertBefore(el, tabbar);
    wireScreen(el);
    if (view.mount) view.mount(el, r);
    animate(current && current.el, el, dir);
    current = { el, r };
    updateTabbar(r);
    document.title = (view.title ? view.title(r) + ' · ' : '') + 'Yilgmdé';
  }

  function refreshView() {
    if (!current) return;
    const { el: old, r } = current;
    const sc = $('.scroll', old);
    const top = sc ? sc.scrollTop : 0;
    const el = old.cloneNode(false);                 // nouvel élément : les anciens écouteurs ne s'empilent pas
    el.innerHTML = VIEWS[r.name].html(r);
    frenchSpaces(el);
    old.replaceWith(el);
    current.el = el;
    wireScreen(el);
    if (VIEWS[r.name].mount) VIEWS[r.name].mount(el, r);
    const sc2 = $('.scroll', el);
    if (sc2) sc2.scrollTop = top;
    updateTabbar(r);
  }

  function animate(oldEl, newEl, dir) {
    if (!oldEl) { newEl.classList.add('enter-fade'); setTimeout(() => newEl.classList.remove('enter-fade'), 300); return; }
    if (reduceMotion()) { oldEl.remove(); return; }
    if (dir === 'fwd') { newEl.classList.add('on-top', 'enter-fwd'); oldEl.classList.add('leave-fwd'); }
    else if (dir === 'back') { oldEl.classList.add('on-top', 'leave-back'); newEl.classList.add('enter-back'); }
    else { newEl.classList.add('on-top', 'enter-fade'); oldEl.classList.add('leave-fade'); }
    setTimeout(() => {
      oldEl.remove();
      newEl.classList.remove('on-top', 'enter-fwd', 'enter-back', 'enter-fade');
    }, 360);
  }

  function wireScreen(el) {
    const sc = $('.scroll', el);
    const bar = $('.bar', el);
    if (sc) sc.addEventListener('scroll', () => {
      const on = sc.scrollTop > 4;
      if (bar) bar.classList.toggle('scrolled', on);
      el.classList.toggle('scrolled', sc.scrollTop > 40);
    }, { passive: true });
  }

  /* ---------- Morceaux d'interface ---------- */
  const demoRibbon = () => DEMO ? `<div class="demo">${icon('u-info')}<span>${FRAME ? 'Démonstration : aucune commande n’est envoyée.' : 'Mode démo : les commandes restent sur cet appareil.'}</span></div>` : '';
  const initials = () => (profile.nom || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  const firstName = () => (profile.nom || '').trim().split(/\s+/)[0] || '';
  function heroHead(title, sub, right, cls) {
    return `<section class="hero hero-s${cls ? ' ' + cls : ''}"><div class="hero-row"><h1 class="hero-t">${title}</h1>${right || ''}</div>${sub ? `<p class="hero-p">${sub}</p>` : ''}</section>`;
  }
  function timelineHtml(o) {
    const tl = TIMELINE[o.service] || TIMELINE.collecte;
    const cur = stepIndex(o);
    const cancelled = o.status === 'Annulée';
    return tl.map((s, i) => {
      const cls = cancelled ? (i === 0 ? 'done' : 'todo') : i < cur ? 'done' : i === cur ? (FINAL.includes(o.status) ? 'done' : 'cur') : 'todo';
      let sub = '';
      if (i === 0) { const c = new Date(o.createdAt); sub = `${new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(c)} à ${c.getHours()} h ${pad(c.getMinutes())}`; }
      if (i === (o.service === 'collecte' ? 2 : 3)) sub = whenText(o);
      if (i === cur && i > 0 && !FINAL.includes(o.status)) sub = sub || 'En cours';
      return `<div class="tl-item ${cls}"><div class="tl-dot">${cls === 'done' ? icon('u-check') : i + 1}</div><div><b>${s.label}</b>${sub ? `<span>${esc(sub)}</span>` : ''}</div></div>`;
    }).join('') + (cancelled ? `<div class="note amber mt16">${icon('u-info')}<span>Cette commande a été annulée${o.error ? ` : ${esc(o.error)}` : ''}. Écrivez-nous pour en savoir plus.</span></div>` : '');
  }
  function installCardHtml() {
    if (FRAME || isStandalone() || !isMobile()) return '';
    if (!(deferredPrompt || isIOS() || isAndroid())) return '';
    if (Date.now() - store.get('installLater', 0) < 5 * 864e5) return '';
    return `<div class="install"><img src="icons/apple-touch-icon.png" alt=""><div class="tx"><b>Installez l’application</b><span>Yilgmdé sur votre écran d’accueil.</span></div><button class="btn-s" data-act="install">Installer</button><button class="x" data-act="install-later" aria-label="Plus tard">${icon('u-close')}</button></div>`;
  }

  /* ---------- Écran : accueil ---------- */
  const VIEWS = {};
  VIEWS.home = {
    html() {
      const ini = initials();
      const first = firstName();
      const active = orders.find(isActive);
      const hasDraft = draft && (totalArticles(draft) || draft.inconnu || draft.volume || draft.date);
      const tile = (id, img, title) => {
        const s = SERVICES[id];
        return `<button class="tile" data-act="start" data-svc="${id}"><span class="tile-ph" style="background-image:url(assets/${img})"><span class="tile-ic">${icon(s.icon)}</span></span><span class="tile-b"><b>${title}</b><span>${s.tagline}</span><span class="tile-go">Commander${icon('u-arrow')}</span></span></button>`;
      };
      let activeCard = '';
      if (active) {
        const tl = TIMELINE[active.service] || TIMELINE.collecte;
        const st = statusInfo(active);
        activeCard = `<div class="label">Commande en cours</div>
          <a class="card resume" href="#/commandes/${esc(active.id)}"><span class="ico">${icon(SERVICES[active.service].icon)}</span><span class="tx"><b>${esc(st.label)}</b><span>N° ${esc(active.id)} · ${esc(SERVICES[active.service].label)}</span><div class="bar-mini"><i style="width:${Math.round((stepIndex(active) + 1) / tl.length * 100)}%"></i></div></span>${icon('u-next', 'chev')}</a>`;
      }
      return `
        <div class="scroll">
          <section class="hero hero-home">
            <div class="hero-row"><img class="logo" src="assets/logo-h-inverse.png" alt="Yilgmdé" width="126" height="30"><a class="avatar" href="#/profil" aria-label="Mon profil">${ini ? esc(ini) : icon('u-user')}</a></div>
            <p class="hero-hi">${first ? `Bonjour ${esc(first)} !` : 'Bienvenue sur Yilgmdé'}</p>
            <h1 class="hero-title">Votre lessive, collectée ou faite chez vous.</h1>
            <div class="hero-perks"><span>${icon('u-check')}Tarif confirmé avec vous</span><span>${icon('u-check')}Suivi de commande</span></div>
          </section>
          <div class="tiles">${tile('collecte', 'svc-collecte.jpg', 'Collecte et livraison')}${tile('domicile', 'svc-domicile.jpg', 'Lessive à domicile')}</div>
          ${DEMO ? `<div class="mt16">${demoRibbon()}</div>` : ''}
          ${hasDraft ? `<div class="card resume mt16"><span class="ico">${icon(SERVICES[draft.service].icon)}</span><span class="tx"><b>Commande à terminer</b><span>${esc(SERVICES[draft.service].label)}</span></span><button class="btn-s" data-act="resume">Reprendre</button></div>` : ''}
          ${activeCard}
          <div id="install-slot">${installCardHtml()}</div>
          <div class="label">Comment ça marche</div>
          <div class="card steps3">
            <div class="s3"><em>1</em><div><b>Vous commandez</b><span>En quelques gestes, ici ou sur WhatsApp.</span></div></div>
            <div class="s3"><em>2</em><div><b>Nous passons chez vous</b><span>Collecte avec inventaire, ou lavage sur place.</span></div></div>
            <div class="s3"><em>3</em><div><b>C’est propre</b><span>Votre linge est livré, ou lavé chez vous.</span></div></div>
          </div>
          <div class="label">Bientôt chez Yilgmdé</div>
          <div class="soon">
            <div>${icon('i-personnel')}<b>Personnel domestique</b><span class="tag">Bientôt</span></div>
            <div>${icon('i-entretien')}<b>Entretien de la maison</b><span class="tag">Bientôt</span></div>
          </div>
          <a class="wa-card" href="${waLink('Bonjour Yilgmdé, je souhaite passer une commande.')}" target="_blank" rel="noopener"><span class="wi">${icon('u-wa')}</span><span class="tx"><b>Vous préférez WhatsApp ?</b><span>Commandez aussi par message.</span></span>${icon('u-next', 'chev')}</a>
          <div class="foot"><img src="assets/symbole.png" alt="">Lancement pilote à ${esc(C.ville)}<br>Yilgmdé, « propreté » en mooré</div>
        </div>`;
    }
  };

  /* ---------- Écran : choix du service ---------- */
  VIEWS.flow = {
    title(r) { return r.step === 'service' ? 'Nouvelle commande' : SERVICES[draft.service].label; },
    html(r) {
      if (r.step === 'service') {
        return `
          <div class="top"><header class="bar"><button class="icon-btn" data-act="back" aria-label="Retour">${icon('u-back')}</button><div class="ttl">Nouvelle commande</div><span style="width:44px"></span></header></div>
          <div class="scroll">
            <h1 class="h1">Quel service vous faut-il ?</h1>
            <p class="lead">Deux services pour commencer, d’autres arrivent bientôt.</p>
            <div class="opts mt24">
              ${['collecte', 'domicile'].map(id => `<button class="opt-card" data-act="pick-service" data-svc="${id}"><span class="ico">${icon(SERVICES[id].icon)}</span><span class="tx"><b>${SERVICES[id].label}</b><small>${SERVICES[id].tagline}</small></span>${icon('u-next', 'chev')}</button>`).join('')}
            </div>
          </div>`;
      }
      const s = SERVICES[draft.service];
      const i = STEPS.indexOf(r.step);
      const edit = r.q.edit === '1';
      const T = {
        details: [s.detailsTitle, s.detailsLead],
        adresse: [s.addrTitle, 'Indiquez votre quartier et un repère : nos agents connaissent bien la ville.'],
        creneau: [s.whenTitle, s.whenLead],
        contact: ['Vos coordonnées', 'Pour confirmer la commande et vous prévenir de notre arrivée.'],
        recap: ['Vérifiez votre commande', 'Tout est bon ? Confirmez, nous nous occupons du reste.']
      }[r.step];
      const prevPct = session.get('pct', 0);
      const cta = r.step === 'recap'
        ? `<button class="btn" data-act="submit">Confirmer ma commande</button><p class="hint">En confirmant, vous acceptez d’être contacté par Yilgmdé au sujet de cette commande. <button data-act="privacy">Confidentialité</button></p>`
        : `<button class="btn" data-act="next">${edit ? 'Enregistrer' : 'Continuer'}${edit ? '' : icon('u-arrow')}</button>`;
      return `
        <div class="top">
        <header class="bar"><button class="icon-btn" data-act="back" aria-label="Retour">${icon('u-back')}</button>
          <div class="ttl">${s.label}<small>Étape ${i + 1} sur ${STEPS.length}</small></div>
          <button class="icon-btn flat" data-act="quit" aria-label="Fermer">${icon('u-close')}</button></header>
        <div class="progress" role="progressbar" aria-valuemin="1" aria-valuemax="${STEPS.length}" aria-valuenow="${i + 1}"><i style="width:${prevPct}%"></i></div>
        </div>
        <div class="scroll">
          <h1 class="h1">${T[0]}</h1>
          <p class="lead">${T[1]}</p>
          ${STEP_HTML[r.step]()}
        </div>
        <div class="cta">${cta}</div>`;
    },
    mount(el, r) {
      if (r.step === 'service') {
        el.addEventListener('click', e => {
          const b = e.target.closest('[data-act="pick-service"]');
          if (b) { startOrder(b.dataset.svc, true); }
        });
        return;
      }
      const pct = (STEPS.indexOf(r.step) + 1) / STEPS.length * 100;
      requestAnimationFrame(() => requestAnimationFrame(() => { const bar = $('.progress i', el); if (bar) bar.style.width = pct + '%'; }));
      session.set('pct', pct);
      bindFields(el);
      if (STEP_MOUNT[r.step]) STEP_MOUNT[r.step](el, r);
      el.addEventListener('click', e => {
        const a = e.target.closest('[data-act]');
        if (!a) return;
        const act = a.dataset.act;
        if (act === 'next') nextStep(el, r);
        if (act === 'quit') { toast('Commande gardée : reprenez-la depuis l’accueil', 'u-info'); quitFlow(); }
        if (act === 'submit') submit(el, a);
      });
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox])')) {
          e.preventDefault();
          const ins = $$('input.input:not([hidden])', el).filter(x => x.offsetParent);
          const k = ins.indexOf(e.target);
          if (k >= 0 && k < ins.length - 1) ins[k + 1].focus(); else { e.target.blur(); nextStep(el, r); }
        }
      });
    }
  };

  function startOrder(svc, push) {
    if (!draft) draft = newDraft(svc);
    else if (draft.service !== svc) switchService(svc);
    saveDraft();
    go('commander/details', { replace: !push && false });
  }
  function switchService(svc) {
    const keep = draft;
    draft = newDraft(svc);
    ['quartier', 'quartierAutre', 'repere', 'geo', 'date', 'slot', 'nom', 'tel', 'waSame', 'wa', 'email', 'memo'].forEach(k => { draft[k] = keep[k]; });
  }

  function bindFields(el) {
    $$('[data-bind]', el).forEach(inp => {
      const key = inp.dataset.bind;
      const ev = inp.type === 'checkbox' ? 'change' : 'input';
      inp.addEventListener(ev, () => {
        if (inp.type === 'checkbox') draft[key] = inp.checked;
        else if (key === 'tel' || key === 'wa') { const v = typeTel(inp.value); if (v !== inp.value) inp.value = v; draft[key] = v; }
        else draft[key] = inp.value;
        saveDraft();
        const f = inp.closest('.field');
        if (f && f.classList.contains('err')) clearError(f);
        if (inp.dataset.onchange) STEP_EVENTS[inp.dataset.onchange](el, inp);
      });
    });
  }

  function nextStep(el, r) {
    const errs = VALIDATE[r.step](draft);
    if (Object.keys(errs).length) { showErrors(el, errs); return; }
    if (r.q.edit === '1') { back('commander/recap'); return; }
    const i = STEPS.indexOf(r.step);
    go('commander/' + STEPS[i + 1]);
  }

  /* ---------- Étapes : contenu ---------- */
  const STEP_HTML = {
    details() {
      if (draft.service === 'collecte') {
        const n = totalArticles(draft);
        return `
          <div class="label">Articles</div>
          <div class="qty-list">
            ${ARTICLES.map(a => { const q = draft.articles[a.id] || 0; return `<div class="qty${q ? ' on' : ''}${draft.inconnu ? ' off' : ''}" data-art="${a.id}"><div class="tx"><b>${a.label}</b><small>${a.hint}</small></div><div class="ctl"><button type="button" data-q="-1" aria-label="Retirer un article : ${a.label}">${icon('u-minus')}</button><output aria-live="polite">${q}</output><button type="button" class="plus" data-q="1" aria-label="Ajouter un article : ${a.label}">${icon('u-plus')}</button></div></div>`; }).join('')}
          </div>
          <button type="button" class="check-line${draft.inconnu ? ' on' : ''}" data-act="inconnu"><span class="box">${icon('u-check')}</span>Je ne sais pas encore, on comptera ensemble</button>
          <div data-err="articles"></div>
          <p class="help" id="total">${n ? `Estimation : <b>${plural(n, 'pièce', 'pièces')}</b>.` : ''} Le compte exact se fait avec vous à la collecte.</p>`;
      }
      return `
        <div class="label">Quantité de linge</div>
        <div class="opts" data-group="volume">
          ${VOLUMES.map(v => `<button type="button" class="opt-card${draft.volume === v.id ? ' on' : ''}" data-vol="${v.id}" role="radio" aria-checked="${draft.volume === v.id}"><span class="radio"></span><span class="tx"><b>${v.label}</b><small>${v.hint}</small></span></button>`).join('')}
        </div>
        <div data-err="volume"></div>
        <div class="label">Tâches souhaitées</div>
        <div class="chips">
          ${TACHES.map(t => `<button type="button" class="chip${draft.taches.includes(t) ? ' on' : ''}" data-tache="${t}" aria-pressed="${draft.taches.includes(t)}">${icon('u-check')}${t}</button>`).join('')}
          <button type="button" class="chip${draft.autreOn ? ' on' : ''}" data-tache="__autre" aria-pressed="${draft.autreOn}">${icon('u-plus')}Autre</button>
        </div>
        <div class="field" data-f="taches" style="margin-top:12px"><input class="input" data-bind="autreTache" placeholder="Précisez la tâche" value="${esc(draft.autreTache)}"${draft.autreOn ? '' : ' hidden'}></div>
        <div class="label">Déjà chez vous <span style="text-transform:none;letter-spacing:0;font-weight:600">facultatif</span></div>
        <div class="chips">
          ${MATERIEL.map(t => `<button type="button" class="chip${draft.materiel.includes(t) ? ' on' : ''}" data-mat="${t}" aria-pressed="${draft.materiel.includes(t)}">${icon('u-check')}${t}</button>`).join('')}
        </div>`;
    },
    adresse() {
      const q = draft.quartier;
      return `
        <div class="field" data-f="quartier">
          <span class="flabel">Quartier</span>
          <button type="button" class="select" data-act="pick-quartier">${icon('u-pin')}<span class="${q ? 'v' : 'ph'}">${q ? esc(q === 'Autre' ? 'Autre quartier' : q) : 'Choisir mon quartier'}</span>${icon('u-next')}</button>
          <input class="input mt12" data-bind="quartierAutre" placeholder="Nom de votre quartier" autocomplete="address-level3" value="${esc(draft.quartierAutre)}"${q === 'Autre' ? '' : ' hidden'}>
        </div>
        <div class="field" data-f="repere">
          <label class="flabel" for="f-repere">Repère et indications</label>
          <textarea id="f-repere" class="input" data-bind="repere" rows="3" placeholder="Ex. : après l’école primaire, portail vert, deuxième maison à droite">${esc(draft.repere)}</textarea>
        </div>
        ${geoButton()}
        <p class="help">Votre position aide l’agent à venir directement chez vous. Elle ne sert qu’à cette commande.</p>
        <div class="note">${icon('u-info')}<span><b>Lancement pilote.</b> Nous démarrons dans une partie de ${esc(C.ville)}. Si votre quartier n’est pas encore couvert, nous vous prévenons tout de suite.</span></div>`;
    },
    creneau() {
      const days = availableDays();
      if (!draft.date || !days.some(d => iso(d) === draft.date)) { draft.date = iso(days[0]); draft.slot = ''; saveDraft(); }
      return `
        <div class="label">Jour</div>
        <div class="days" role="listbox" aria-label="Jour">
          ${days.map(d => { const v = iso(d); const on = v === draft.date; return `<button type="button" class="day${on ? ' on' : ''}" data-day="${v}" role="option" aria-selected="${on}" aria-label="${cap(fmtDayLong(d))}"><small>${dayLabel(d)}</small><b>${d.getDate()}</b><span>${new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(d).replace('.', '')}</span></button>`; }).join('')}
        </div>
        <div class="label">Créneau</div>
        <div class="slots" id="slots">${slotsHtml()}</div>
        <div data-err="creneau"></div>
        ${draft.service === 'collecte' ? `<div class="note">${icon('i-livraison')}<span>La <b>livraison</b> se planifie avec vous après l’inventaire, selon le temps de lavage.</span></div>` : ''}`;
    },
    contact() {
      if (account) { draft.tel = localTel(account.tel); if (!draft.nom && account.nom) draft.nom = account.nom; saveDraft(); }
      return `
        <div class="field" data-f="nom">
          <label class="flabel" for="f-nom">Nom et prénom</label>
          <input id="f-nom" class="input" data-bind="nom" autocomplete="name" autocapitalize="words" enterkeyhint="next" placeholder="Ex. : Aminata Kaboré" value="${esc(draft.nom)}">
        </div>
        <div class="field" data-f="tel">
          <label class="flabel" for="f-tel">Téléphone</label>
          ${account ? `<div class="tel"><span class="cc"><span class="flag" aria-hidden="true"></span>+226</span>
            <input id="f-tel" class="input" type="tel" value="${esc(localTel(account.tel))}" readonly aria-readonly="true"></div>
          <p class="verif">${icon('u-check')}Numéro vérifié avec votre compte</p>` : `<div class="tel"><span class="cc"><span class="flag" aria-hidden="true"></span>+226</span>
            <input id="f-tel" class="input" data-bind="tel" type="tel" inputmode="tel" autocomplete="tel-national" enterkeyhint="next" placeholder="70 12 34 56" value="${esc(draft.tel)}"></div>`}
        </div>
        <label class="switch"><span class="tx">J’utilise WhatsApp sur ce numéro<small>Pour recevoir la confirmation et le suivi.</small></span><input type="checkbox" data-bind="waSame" data-onchange="wa"${draft.waSame ? ' checked' : ''}></label>
        <div class="field" data-f="wa"${draft.waSame ? ' hidden' : ''}>
          <label class="flabel" for="f-wa">Numéro WhatsApp <span class="opt">facultatif</span></label>
          <input id="f-wa" class="input" data-bind="wa" type="tel" inputmode="tel" enterkeyhint="next" placeholder="70 12 34 56" value="${esc(draft.wa)}">
        </div>
        <div class="field" data-f="email">
          <label class="flabel" for="f-email">E-mail <span class="opt">facultatif</span></label>
          <input id="f-email" class="input" data-bind="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="Pour recevoir la confirmation par e-mail" value="${esc(draft.email)}">
        </div>
        <label class="switch"><span class="tx">Mémoriser sur ce téléphone<small>Vos coordonnées seront déjà remplies la prochaine fois.</small></span><input type="checkbox" data-bind="memo"${draft.memo ? ' checked' : ''}></label>
        <input class="sr" type="text" name="website" data-bind="website" tabindex="-1" autocomplete="off" aria-hidden="true">`;
    },
    recap() {
      const d = draft;
      const s = SERVICES[d.service];
      const row = (ic, k, v, step) => `<div class="sum-row"><span class="si">${icon(ic)}</span><div class="tx"><div class="k">${k}</div><div class="v">${v}</div></div><button type="button" class="edit" data-edit="${step}">Modifier</button></div>`;
      let details = esc(detailsText(d));
      if (d.service === 'domicile') {
        details += `<br>${esc(tachesText(d))}`;
        if (d.materiel.length) details += `<br><span class="small">Déjà sur place : ${esc(d.materiel.join(', '))}</span>`;
      }
      const tel = fmtTel(normTel(d.tel));
      const wa = d.waSame ? 'WhatsApp sur ce numéro' : (normTel(d.wa) ? `WhatsApp : ${fmtTel(normTel(d.wa))}` : '');
      return `
        <div class="svc-head mt24"><span class="ico">${icon(s.icon)}</span><span><b>${s.label}</b><span>${s.tagline}</span></span></div>
        <div class="sum">
          ${row(d.service === 'collecte' ? 'i-collecte' : 'i-lavage', d.service === 'collecte' ? 'Linge' : 'Besoins', details, 'details')}
          ${row('i-suivi', 'Adresse', `${esc(quartierText(d))}<br><span class="small">${esc(d.repere)}</span>${d.geo ? `<br><span class="small">Position partagée ✓</span>` : ''}`, 'adresse')}
          ${row('i-agenda', d.service === 'collecte' ? 'Collecte' : 'Intervention', esc(whenText(d)), 'creneau')}
          ${row('i-assistance', 'Contact', `${esc(d.nom)}<br><span class="small">${esc(tel)}${wa ? ` · ${esc(wa)}` : ''}${d.email ? `<br>${esc(d.email)}` : ''}</span>`, 'contact')}
        </div>
        <div class="field">
          <label class="flabel" for="f-note">Un mot pour l’équipe ? <span class="opt">facultatif</span></label>
          <textarea id="f-note" class="input" data-bind="note" rows="2" placeholder="Ex. : appelez-moi en arrivant, le portail est fermé">${esc(d.note)}</textarea>
        </div>
        <div class="note">${icon('i-paiement')}<span><b>Prix transparent.</b> ${s.price} ${esc(C.paiement)}</span></div>
        ${DEMO ? `<div class="note amber">${icon('u-info')}<span><b>Mode démo.</b> La commande reste sur cet appareil : aucune donnée n’est envoyée.</span></div>` : ''}
        ${!navigator.onLine ? `<div class="note amber">${icon('u-offline')}<span><b>Pas de connexion.</b> Votre commande partira automatiquement dès le retour du réseau.</span></div>` : ''}
        <div data-err="submit"></div>`;
    }
  };

  function geoButton() {
    const g = draft.geo;
    if (g) return `<div class="geo ok" data-geo><span class="gi">${icon('u-check')}</span><span class="tx">Position partagée<small>Précision d’environ ${g.acc} m</small></span><button type="button" class="rm" data-act="geo-rm">Retirer</button></div>`;
    return `<button type="button" class="geo" data-act="geo" data-geo><span class="gi">${icon('u-gps')}</span><span class="tx">Partager ma position<small>Recommandé : l’agent vous trouve plus vite</small></span></button>`;
  }
  function slotsHtml() {
    return C.creneaux.map(s => {
      const open = slotOpen(draft.date, s);
      const on = open && draft.slot === s.id;
      return `<button type="button" class="slot${on ? ' on' : ''}" data-slot="${s.id}"${open ? '' : ' disabled'} aria-pressed="${on}"><b>${s.label}</b><span>${s.heures}</span></button>`;
    }).join('');
  }

  const STEP_EVENTS = {
    wa(el) { const f = $('[data-f="wa"]', el); if (f) f.hidden = draft.waSame; }
  };

  const STEP_MOUNT = {
    details(el) {
      el.addEventListener('click', e => {
        const q = e.target.closest('[data-q]');
        if (q) {
          const row = q.closest('[data-art]');
          const id = row.dataset.art;
          if (draft.inconnu) { draft.inconnu = false; $('[data-act="inconnu"]', el).classList.remove('on'); $$('.qty', el).forEach(x => x.classList.remove('off')); }
          draft.articles[id] = Math.max(0, Math.min(200, (draft.articles[id] || 0) + Number(q.dataset.q)));
          $('output', row).textContent = draft.articles[id];
          row.classList.toggle('on', draft.articles[id] > 0);
          if (navigator.vibrate) navigator.vibrate(8);
          updateTotal(el); saveDraft(); clearSlot(el, 'articles');
          return;
        }
        if (e.target.closest('[data-act="inconnu"]')) {
          draft.inconnu = !draft.inconnu;
          e.target.closest('[data-act="inconnu"]').classList.toggle('on', draft.inconnu);
          $$('.qty', el).forEach(x => x.classList.toggle('off', draft.inconnu));
          updateTotal(el); saveDraft(); clearSlot(el, 'articles');
          return;
        }
        const v = e.target.closest('[data-vol]');
        if (v) {
          draft.volume = v.dataset.vol;
          $$('[data-vol]', el).forEach(x => { const on = x === v; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
          saveDraft(); clearSlot(el, 'volume');
          return;
        }
        const t = e.target.closest('[data-tache]');
        if (t) {
          const name = t.dataset.tache;
          if (name === '__autre') {
            draft.autreOn = !draft.autreOn;
            const inp = $('[data-bind="autreTache"]', el);
            inp.hidden = !draft.autreOn;
            if (draft.autreOn) inp.focus();
            t.classList.toggle('on', draft.autreOn); t.setAttribute('aria-pressed', draft.autreOn);
          } else {
            draft.taches = draft.taches.includes(name) ? draft.taches.filter(x => x !== name) : TACHES.filter(x => x === name || draft.taches.includes(x));
            const on = draft.taches.includes(name);
            t.classList.toggle('on', on); t.setAttribute('aria-pressed', on);
          }
          saveDraft(); clearError($('[data-f="taches"]', el));
          return;
        }
        const m = e.target.closest('[data-mat]');
        if (m) {
          const name = m.dataset.mat;
          draft.materiel = draft.materiel.includes(name) ? draft.materiel.filter(x => x !== name) : MATERIEL.filter(x => x === name || draft.materiel.includes(x));
          const on = draft.materiel.includes(name);
          m.classList.toggle('on', on); m.setAttribute('aria-pressed', on);
          saveDraft();
        }
      });
    },
    adresse(el) {
      el.addEventListener('click', e => {
        if (e.target.closest('[data-act="pick-quartier"]')) openQuartierSheet(el);
        if (e.target.closest('[data-act="geo"]')) locate(el);
        if (e.target.closest('[data-act="geo-rm"]')) { draft.geo = null; saveDraft(); $('[data-geo]', el).outerHTML = geoButton(); }
      });
    },
    creneau(el) {
      el.addEventListener('click', e => {
        const d = e.target.closest('[data-day]');
        if (d) {
          draft.date = d.dataset.day;
          $$('[data-day]', el).forEach(x => { const on = x === d; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
          const s = slotById(draft.slot);
          if (s && !slotOpen(draft.date, s)) draft.slot = '';
          $('#slots', el).innerHTML = slotsHtml();
          saveDraft();
          return;
        }
        const s = e.target.closest('[data-slot]');
        if (s && !s.disabled) {
          draft.slot = s.dataset.slot;
          $$('[data-slot]', el).forEach(x => { const on = x === s; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
          saveDraft(); clearSlot(el, 'creneau');
        }
      });
      const on = $('.day.on', el), days = $('.days', el);
      if (on && days) days.scrollLeft = Math.max(0, on.offsetLeft - days.clientWidth / 2 + on.offsetWidth / 2);
    },
    recap(el) {
      el.addEventListener('click', e => {
        const b = e.target.closest('[data-edit]');
        if (b) go(`commander/${b.dataset.edit}?edit=1`);
        if (e.target.closest('[data-act="privacy"]')) openPrivacy();
      });
    }
  };

  function updateTotal(el) {
    const p = $('#total', el);
    if (!p) return;
    const n = totalArticles(draft);
    p.innerHTML = (n && !draft.inconnu ? `Estimation : <b>${plural(n, 'pièce', 'pièces')}</b>. ` : '') + 'Le compte exact se fait avec vous à la collecte.';
    frenchSpaces(p);
  }

  /* ---------- Validation ---------- */
  const VALIDATE = {
    details(d) {
      const e = {};
      if (d.service === 'collecte') {
        if (!d.inconnu && !totalArticles(d)) e.articles = 'Ajoutez au moins un article, ou choisissez « Je ne sais pas encore ».';
      } else {
        if (!d.volume) e.volume = 'Choisissez une quantité de linge.';
        if (!d.taches.length && !(d.autreOn && d.autreTache.trim())) e.taches = 'Choisissez au moins une tâche.';
        else if (d.autreOn && !d.autreTache.trim()) e.taches = 'Précisez la tâche « Autre », ou désélectionnez-la.';
      }
      return e;
    },
    adresse(d) {
      const e = {};
      if (!d.quartier) e.quartier = 'Choisissez votre quartier.';
      else if (d.quartier === 'Autre' && (d.quartierAutre || '').trim().length < 2) e.quartier = 'Indiquez le nom de votre quartier.';
      if ((d.repere || '').trim().length < 6) e.repere = 'Donnez un repère pour que l’agent vous trouve facilement.';
      return e;
    },
    creneau(d) {
      const e = {};
      const s = slotById(d.slot);
      if (!d.date || !s) e.creneau = 'Choisissez un jour et un créneau.';
      else if (!slotOpen(d.date, s) || d.date < todayIso()) e.creneau = 'Ce créneau est passé : choisissez-en un autre.';
      return e;
    },
    contact(d) {
      const e = {};
      if ((d.nom || '').trim().length < 2) e.nom = 'Indiquez votre nom.';
      if (!normTel(d.tel)) e.tel = 'Numéro incomplet : 8 chiffres, par exemple 70 12 34 56.';
      if (!d.waSame && (d.wa || '').trim() && !normTel(d.wa)) e.wa = 'Numéro WhatsApp incomplet.';
      if ((d.email || '').trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email.trim())) e.email = 'Adresse e-mail invalide.';
      return e;
    },
    recap() { return {}; }
  };

  function showErrors(el, errs) {
    $$('.err-msg', el).forEach(x => x.remove());
    $$('.field.err', el).forEach(x => x.classList.remove('err'));
    let first = null;
    Object.keys(errs).forEach(k => {
      const msg = `<div class="err-msg" role="alert">${icon('u-info')}<span>${esc(errs[k])}</span></div>`;
      const f = $(`[data-f="${k}"]`, el);
      const slot = $(`[data-err="${k}"]`, el);
      const target = f || slot;
      if (!target) return;
      if (f) { f.classList.add('err'); f.insertAdjacentHTML('beforeend', msg); } else slot.innerHTML = msg;
      frenchSpaces(target);
      if (!first) first = target;
    });
    if (first) {
      scrollToEl(first);
      first.classList.remove('shake'); void first.offsetWidth; first.classList.add('shake');
    }
    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
  }
  function scrollToEl(t) {
    const sc = t.closest('.scroll, .sheet-body');
    if (!sc) return;
    const delta = t.getBoundingClientRect().top - sc.getBoundingClientRect().top;
    sc.scrollBy({ top: delta - sc.clientHeight / 3, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }
  function clearError(f) { if (!f) return; f.classList.remove('err'); $$('.err-msg', f).forEach(x => x.remove()); }
  function clearSlot(el, k) { const s = $(`[data-err="${k}"]`, el); if (s) s.innerHTML = ''; }

  /* ---------- Position ---------- */
  function locate(el) {
    const btn = $('[data-geo]', el);
    if (!('geolocation' in navigator)) { toast('Localisation indisponible sur cet appareil', 'u-info'); return; }
    btn.classList.add('busy');
    $('.tx', btn).innerHTML = 'Recherche de votre position…<small>Restez sur cette page</small>';
    navigator.geolocation.getCurrentPosition(pos => {
      draft.geo = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6), acc: Math.max(1, Math.round(pos.coords.accuracy)) };
      saveDraft();
      const b = $('[data-geo]', el); if (b) b.outerHTML = geoButton();
      toast('Position ajoutée');
    }, err => {
      const b = $('[data-geo]', el); if (b) b.outerHTML = geoButton();
      toast(err.code === 1 ? 'Accès refusé : un repère suffit aussi' : 'Position introuvable pour le moment', 'u-info');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
  }

  /* ---------- Envoi de la commande ---------- */
  async function submit(el, btn) {
    if (busy) return;
    const d = draft;
    for (const k of STEPS) { const er = VALIDATE[k](d); if (Object.keys(er).length) { go('commander/' + k, { replace: true }); return; } }
    busy = true;
    btn.classList.add('busy');
    btn.innerHTML = '<span class="spinner"></span>Envoi en cours…';
    const now = new Date();
    const o = {
      id: newId(), createdAt: now.toISOString(), service: d.service,
      details: detailsText(d), taches: d.service === 'domicile' ? tachesText(d) : '', materiel: d.service === 'domicile' ? d.materiel.join(', ') : '',
      quartier: quartierText(d), repere: d.repere.trim(), geo: d.geo,
      date: d.date, slot: d.slot,
      nom: d.nom.trim(), tel: account ? account.tel : normTel(d.tel), wa: d.waSame ? (account ? account.tel : normTel(d.tel)) : (normTel(d.wa) || ''), email: (d.email || '').trim(), note: (d.note || '').trim(),
      status: 'Nouvelle', statusAt: now.toISOString(), sent: false, demo: DEMO,
      raw: { articles: d.articles, inconnu: d.inconnu, volume: d.volume, taches: d.taches, autreOn: d.autreOn, autreTache: d.autreTache, materiel: d.materiel, quartier: d.quartier, quartierAutre: d.quartierAutre, repere: d.repere, geo: d.geo }
    };
    const payload = payloadOf(o, { website: d.website || '', elapsed: Math.round((Date.now() - (d.startedAt || Date.now())) / 1000) });
    let refused = null;
    try { await sendOrder(payload); o.sent = true; }
    catch (e) { if (e.invalid) refused = e.message; }
    if (refused) {
      busy = false;
      btn.classList.remove('busy');
      btn.textContent = 'Confirmer ma commande';
      showErrors(el, { submit: refused });
      return;
    }
    if (!o.sent) { delete payload.elapsed; queue(payload); }
    orders.unshift(o); saveOrders();
    if (d.memo) {
      profile = Object.assign(profile, { nom: o.nom, tel: o.tel, waSame: d.waSame, wa: d.waSame ? '' : o.wa, email: o.email, quartier: d.quartier, quartierAutre: d.quartierAutre, repere: o.repere });
      store.set('profile', profile);
    }
    draft = null; saveDraft();
    session.set('pct', 0);
    busy = false;
    if (navigator.vibrate) navigator.vibrate(20);
    leaveFlowTo('merci/' + o.id);
  }

  /* ---------- Écran : confirmation ---------- */
  VIEWS.done = {
    title() { return 'Commande envoyée'; },
    html(r) {
      const o = orders.find(x => x.id === r.id);
      if (!o) return `<div class="scroll">${heroHead('Commande introuvable')}<div class="card empty pull"><a class="btn" href="#/">Retour à l’accueil</a></div></div>`;
      const pending = !o.sent && !o.demo;
      const first = (o.nom || '').split(/\s+/)[0];
      const next = o.service === 'collecte'
        ? [['Confirmation', C.delaiContact], ['Collecte et inventaire', whenText(o)], ['Lavage chez notre partenaire', 'Votre linge est traité avec soin.'], ['Livraison', 'Au créneau convenu ensemble.']]
        : [['Confirmation du tarif', 'Nous convenons du tarif avec vous avant l’intervention.'], ['Intervention à domicile', whenText(o)], ['Vérification', 'Vous vérifiez le travail avant la clôture.']];
      return `
        <div class="scroll">
          <section class="hero hero-done">
            <div class="ok${pending ? ' wait' : ''}">${pending ? `<svg viewBox="0 0 24 24" style="width:48px;height:48px;color:#7A4E00"><use href="#u-offline"/></svg>` : `<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#0B3D37" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`}</div>
            <h1>${pending ? 'Commande enregistrée' : `Merci${first ? ' ' + esc(first) : ''} !`}</h1>
            <p>${pending ? 'Pas de réseau pour l’instant : elle partira automatiquement dès le retour de la connexion.' : `Votre commande est bien reçue. ${esc(C.delaiContact)}`}</p>
            <button class="ref" data-act="copy" data-ref="${esc(o.id)}" aria-label="Copier le numéro de commande"><small>N°</small><b>${esc(o.id)}</b>${icon('u-copy')}</button>
          </section>
          ${demoRibbon() ? `<div class="mt16">${demoRibbon()}</div>` : ''}
          <div class="label">Et maintenant ?</div>
          <div class="card">
            ${next.map((s, i) => `<div class="tl-item ${i === 0 ? 'cur' : 'todo'}"><div class="tl-dot">${i + 1}</div><div><b>${s[0]}</b><span>${esc(s[1])}</span></div></div>`).join('')}
          </div>
          <div class="mt24">
            ${FRAME ? '' : `<a class="btn${pending ? ' lime' : ''}" href="${waLink(orderMessage(o))}" target="_blank" rel="noopener">${icon('u-wa')}${pending ? 'Envoyer sur WhatsApp maintenant' : 'Écrire à Yilgmdé sur WhatsApp'}</a>`}
            <button class="btn ghost" data-act="see">Suivre ma commande</button>
            <button class="btn link" data-act="home">Retour à l’accueil</button>
          </div>
        </div>`;
    },
    mount(el, r) {
      el.addEventListener('click', e => {
        const a = e.target.closest('[data-act]');
        if (!a) return;
        if (a.dataset.act === 'copy') copy(a.dataset.ref);
        if (a.dataset.act === 'see') go('commandes/' + r.id, { replace: true });
        if (a.dataset.act === 'home') back('');
      });
    }
  };

  /* ---------- Écran : mes commandes ---------- */
  VIEWS.orders = {
    title() { return 'Mes commandes'; },
    html() {
      const right = !DEMO && orders.length ? `<button class="icon-btn" data-act="refresh" aria-label="Actualiser">${icon('u-refresh')}</button>` : '';
      if (!orders.length) {
        return `<div class="scroll">${heroHead('Mes commandes', 'Suivez chaque étape de vos commandes.')}<div class="card empty pull"><div class="art"><img src="assets/symbole.png" alt=""></div><h2>Aucune commande pour l’instant</h2><p>Votre première lessive est à quelques gestes.</p><a class="btn" href="#/commander/service">Passer une commande</a></div></div>`;
      }
      const act = orders.filter(isActive), old = orders.filter(o => !isActive(o));
      const item = o => {
        const st = statusInfo(o);
        return `<a class="order" href="#/commandes/${esc(o.id)}"><span class="ico">${icon(SERVICES[o.service].icon)}</span><span class="tx"><b>${esc(SERVICES[o.service].label)}</b><div class="meta">N° ${esc(o.id)} · ${esc(fmtShort(new Date(o.createdAt)))}</div><span class="pill ${st.cls}">${esc(st.label)}</span></span>${icon('u-next')}</a>`;
      };
      const first = act.length ? act : old, rest = act.length ? old : [];
      return `<div class="scroll">
          ${heroHead('Mes commandes', 'Suivez chaque étape de vos commandes.', right)}
          <div class="pull">${first.map(item).join('')}</div>
          ${rest.length ? `<div class="label">Historique</div>${rest.map(item).join('')}` : ''}
          ${DEMO ? `<div class="mt8">${demoRibbon()}</div>` : ''}
          <p class="small center mt16">${account ? 'Vos commandes sont liées à votre compte : retrouvez-les sur tous vos téléphones.' : 'Vos commandes sont gardées sur ce téléphone.'}</p>
        </div>`;
    },
    mount(el) {
      el.addEventListener('click', async e => {
        const b = e.target.closest('[data-act="refresh"]');
        if (!b) return;
        b.firstElementChild.style.animation = 'spin .9s linear infinite';
        await flushOutbox();
        await syncAccount();
        const ok = await refreshStatuses(true) || !!account;
        b.firstElementChild.style.animation = '';
        toast(ok ? 'Suivi à jour' : 'Impossible d’actualiser pour le moment', ok ? 'u-check' : 'u-info');
      });
      flushOutbox(); refreshStatuses(false); syncAccount();
    }
  };

  /* ---------- Écran : détail d'une commande ---------- */
  VIEWS.order = {
    title(r) { return 'Commande ' + r.id; },
    html(r) {
      const o = orders.find(x => x.id === r.id);
      if (!o) return `<div class="top"><header class="bar"><button class="icon-btn" data-act="back" aria-label="Retour">${icon('u-back')}</button></header></div><div class="scroll"><div class="empty"><h2>Commande introuvable</h2><p>Elle a peut-être été effacée de ce téléphone.</p></div></div>`;
      const s = SERVICES[o.service];
      const st = statusInfo(o);
      const tl = TIMELINE[o.service] || TIMELINE.collecte;
      const pct = Math.round((stepIndex(o) + 1) / tl.length * 100);
      const row = (ic, k, v) => `<div class="sum-row"><span class="si">${icon(ic)}</span><div class="tx"><div class="k">${k}</div><div class="v">${v}</div></div></div>`;
      return `
        <div class="top">
          <header class="bar"><button class="icon-btn" data-act="back" aria-label="Retour">${icon('u-back')}</button><div class="ttl">Commande<small>N° ${esc(o.id)}</small></div>
            ${!DEMO ? `<button class="icon-btn" data-act="refresh" aria-label="Actualiser">${icon('u-refresh')}</button>` : '<span style="width:44px"></span>'}</header>
          <div class="top-status"><small>Statut</small><b>${esc(st.label)}</b><span>${esc(s.label)}</span><div class="bar-mini"><i style="width:${o.status === 'Annulée' ? 0 : pct}%"></i></div></div>
        </div>
        <div class="scroll">
          ${o.montant ? `<div class="note">${icon('i-paiement')}<span><b>Montant : ${esc(o.montant)} FCFA</b><br>${esc(C.paiement)}</span></div>` : ''}
          ${!o.sent && !o.demo ? `<div class="note amber">${icon('u-offline')}<span><b>En attente d’envoi.</b> La commande partira dès le retour du réseau.</span></div><button class="btn white mt12" data-act="retry">${icon('u-refresh')}Réessayer maintenant</button>` : ''}
          <div class="label">Suivi</div>
          <div class="card">${timelineHtml(o)}</div>
          <div class="label">Détails</div>
          <div class="sum">
            ${row(s.icon, o.service === 'collecte' ? 'Linge' : 'Besoins', esc(o.details) + (o.taches ? `<br>${esc(o.taches)}` : '') + (o.materiel ? `<br><span class="small">Déjà sur place : ${esc(o.materiel)}</span>` : ''))}
            ${row('i-suivi', 'Adresse', `${esc(o.quartier)}<br><span class="small">${esc(o.repere)}</span>`)}
            ${row('i-agenda', o.service === 'collecte' ? 'Collecte' : 'Intervention', esc(whenText(o)))}
            ${o.livraison ? row('i-livraison', 'Livraison', esc(o.livraison)) : ''}
            ${row('i-assistance', 'Contact', `${esc(o.nom)}<br><span class="small">${esc(fmtTel(o.tel))}</span>`)}
            ${o.note ? row('u-edit', 'Votre message', esc(o.note)) : ''}
          </div>
          <div class="mt24">
            ${FRAME ? '' : `<a class="btn" href="${waLink(`Bonjour Yilgmdé, je vous écris au sujet de ma commande ${o.id}.`)}" target="_blank" rel="noopener">${icon('u-wa')}Une question sur cette commande</a>`}
            <button class="btn ghost" data-act="again">Commander à nouveau</button>
          </div>
        </div>`;
    },
    mount(el, r) {
      el.addEventListener('click', async e => {
        const a = e.target.closest('[data-act]');
        if (!a) return;
        if (a.dataset.act === 'refresh' || a.dataset.act === 'retry') {
          a.classList.add('busy');
          await flushOutbox();
          const ok = await refreshStatuses(true);
          a.classList.remove('busy');
          if (a.dataset.act === 'refresh') toast(ok ? 'Suivi à jour' : 'Impossible d’actualiser pour le moment', ok ? 'u-check' : 'u-info');
          refreshView();
        }
        if (a.dataset.act === 'again') {
          const o = orders.find(x => x.id === r.id);
          if (!o) return;
          draft = newDraft(o.service);
          if (o.raw) ['articles', 'inconnu', 'volume', 'taches', 'autreOn', 'autreTache', 'materiel', 'quartier', 'quartierAutre', 'repere', 'geo'].forEach(k => { if (o.raw[k] !== undefined) draft[k] = JSON.parse(JSON.stringify(o.raw[k])); });
          saveDraft();
          go('commander/details');
        }
      });
      refreshStatuses(false);
    }
  };

  /* ---------- Écran : aide ---------- */
  VIEWS.help = {
    title() { return 'Aide'; },
    html() {
      const faq = [
        ['Comment se passe la collecte ?', `<p>Vous choisissez un créneau. Un agent Yilgmdé passe chez vous et fait l’inventaire de votre linge avec vous, puis l’apporte chez un partenaire de lavage sélectionné par nos soins. Une fois propre, il vous est livré au créneau convenu.</p>`],
        ['Et la lessive à domicile ?', `<p>Un intervenant vient chez vous au créneau choisi et lave votre linge sur place : lavage, rinçage, essorage et les tâches convenues avec vous.</p>`],
        ['Comment est calculé le prix ?', `<p>Pour la collecte, selon le nombre et le type de vêtements, frais de collecte et de livraison compris. Le montant exact vous est donné après l’inventaire.</p><p>À domicile, selon la quantité de linge, le temps nécessaire et les tâches. Le tarif est toujours confirmé avec vous avant la prestation.</p>`],
        ['Comment payer ?', `<p>${esc(C.paiement)}</p>`],
        ['Quels quartiers sont desservis ?', `<p>Nous démarrons par une zone pilote à ${esc(C.ville)}. Indiquez votre quartier lors de la commande : si nous ne le couvrons pas encore, nous vous prévenons tout de suite.</p>`],
        ['Puis-je modifier ou annuler ma commande ?', `<p>Oui, tant que l’agent n’est pas en route. Écrivez-nous sur WhatsApp en indiquant votre numéro de commande.</p>`],
        ['Et si un vêtement est abîmé ou manquant ?', `<p>L’inventaire fait avec vous à la collecte sert de référence. Contactez-nous : Yilgmdé reste votre interlocuteur et assume la responsabilité de la prestation.</p>`],
        ['Comment installer l’application ?', `<p>Sur iPhone, dans Safari : touchez le bouton Partager, puis « Sur l’écran d’accueil ». Sur Android, dans Chrome : menu ⋮, puis « Installer l’application » ou « Ajouter à l’écran d’accueil ».</p><p><button class="btn-s" data-act="install">Voir comment faire</button></p>`]
      ];
      return `<div class="scroll">
          ${heroHead('Aide', 'Une question, un imprévu ? Notre équipe vous répond.')}
          <div class="contact pull">
            <a class="main" href="${waLink('Bonjour Yilgmdé, j’ai une question.')}" target="_blank" rel="noopener"><span class="ci">${icon('u-wa')}</span>WhatsApp</a>
            <a href="${telLink()}"><span class="ci">${icon('u-phone')}</span>Appeler</a>
            <a href="mailto:${esc(C.email)}"><span class="ci">${icon('u-mail')}</span>E-mail</a>
          </div>
          <div class="label">Questions fréquentes</div>
          <div class="faq">${faq.map(f => `<details><summary>${f[0]}${icon('u-next')}</summary><div class="a">${f[1]}</div></details>`).join('')}</div>
          <div class="foot">${esc(C.telephone)} · ${esc(C.email)}</div>
        </div>`;
    },
    mount(el) {
      el.addEventListener('click', e => { if (e.target.closest('[data-act="install"]')) install(true); });
    }
  };

  /* ---------- Écran : profil ---------- */
  VIEWS.profile = {
    title() { return 'Profil'; },
    html() {
      const ini = initials();
      const q = profile.quartier === 'Autre' ? profile.quartierAutre : profile.quartier;
      const canInstall = !FRAME && !isStandalone() && (deferredPrompt || isMobile());
      const who = account
        ? `<span>${esc(fmtTel(account.tel))} · <em class="ok">${icon('u-check')}vérifié</em></span>`
        : `<span>${profile.tel ? esc(fmtTel(profile.tel)) : 'Vos informations restent sur ce téléphone.'}</span>`;
      const promo = comptesOn() && !account
        ? `<button class="acc-promo pull" data-act="login"><span class="ai">${icon('u-lock')}</span><span class="tx"><b>Créez votre compte</b><span>Un code par SMS, et vos commandes vous suivent sur tous vos téléphones.</span></span>${icon('u-next', 'chev')}</button>`
        : '';
      return `<div class="scroll">
          <section class="hero hero-s"><div class="who"><span class="avatar">${ini ? esc(ini) : icon('u-user')}</span><div><b>${profile.nom ? esc(profile.nom) : 'Bienvenue'}</b>${who}</div></div></section>
          ${promo}
          <div class="list${promo ? ' mt16' : ' pull'}">
            <button class="row" data-act="edit"><span class="ri">${icon('u-user')}</span><span class="tx">Coordonnées<small>${profile.nom ? esc([profile.nom, fmtTel(profile.tel), profile.email].filter(Boolean).join(' · ')) : 'Nom, téléphone, e-mail'}</small></span>${icon('u-next', 'chev')}</button>
            <button class="row" data-act="edit"><span class="ri">${icon('u-pin')}</span><span class="tx">Adresse habituelle<small>${q ? esc(q + (profile.repere ? ' · ' + profile.repere : '')) : 'Quartier et repère'}</small></span>${icon('u-next', 'chev')}</button>
          </div>
          <div class="label">Application</div>
          <div class="list">
            ${canInstall ? `<button class="row" data-act="install"><span class="ri">${icon('u-addhome')}</span><span class="tx">Installer sur l’écran d’accueil<small>Ouvrez Yilgmdé comme une application</small></span>${icon('u-next', 'chev')}</button>` : ''}
            <a class="row" href="#/aide"><span class="ri">${icon('u-help')}</span><span class="tx">Aide et contact</span>${icon('u-next', 'chev')}</a>
            <button class="row" data-act="privacy"><span class="ri">${icon('u-lock')}</span><span class="tx">Confidentialité</span>${icon('u-next', 'chev')}</button>
            ${account ? `<button class="row" data-act="logout"><span class="ri">${icon('u-back')}</span><span class="tx">Se déconnecter<small>Vos commandes restent liées à votre compte</small></span></button>` : ''}
            <button class="row danger" data-act="wipe"><span class="ri">${icon('u-trash')}</span><span class="tx">Effacer mes données de ce téléphone</span></button>
          </div>
          <div class="foot"><img src="assets/symbole.png" alt="">Yilgmdé · version ${VERSION}${DEMO ? ' · mode démo' : ''}<br>Lancement pilote à ${esc(C.ville)}</div>
        </div>`;
    },
    mount(el) {
      el.addEventListener('click', e => {
        const a = e.target.closest('[data-act]');
        if (!a) return;
        if (a.dataset.act === 'edit') openProfileSheet();
        if (a.dataset.act === 'install') install(true);
        if (a.dataset.act === 'privacy') openPrivacy();
        if (a.dataset.act === 'login') { auth = newAuth(); go('compte'); }
        if (a.dataset.act === 'logout') {
          confirmDialog('Se déconnecter ?', 'Vos coordonnées et vos commandes seront retirées de ce téléphone. Vous les retrouverez en vous reconnectant avec votre numéro.', 'Se déconnecter', () => {
            const tk = account && account.token;
            if (tk && tk !== 'demo') api({ action: 'logout', token: tk }).catch(() => {});
            ['profile', 'orders', 'draft', 'account'].forEach(k => store.del(k));
            profile = {}; orders = orders.filter(o => !o.sent); saveOrders(); draft = null; account = null; auth = newAuth();
            toast('Vous êtes déconnecté');
            if (needAuth()) go('compte', { replace: true }); else refreshView();
          });
        }
        if (a.dataset.act === 'wipe') {
          const waiting = outbox.length;
          confirmDialog('Effacer vos données ?', `Vos coordonnées et l’historique de vos commandes seront retirés de ce téléphone.${waiting ? ' Attention : ' + plural(waiting, 'commande n’est', 'commandes ne sont') + ' pas encore envoyée' + (waiting > 1 ? 's' : '') + '.' : ''}`, 'Effacer', () => {
            const tk = account && account.token;
            if (tk && tk !== 'demo') api({ action: 'logout', token: tk }).catch(() => {});
            ['profile', 'orders', 'draft', 'outbox', 'installLater', 'account'].forEach(k => store.del(k));
            profile = {}; orders = []; draft = null; outbox = []; account = null; auth = newAuth();
            toast('Données effacées');
            if (needAuth()) go('compte', { replace: true }); else refreshView();
          });
        }
      });
    }
  };

  /* ---------- Écran : compte (numéro → code → nom) ---------- */
  let resendTimer = null, otpAbort = null;
  VIEWS.auth = {
    title() { return 'Mon compte'; },
    html() {
      const s = auth.step, idx = ['tel', 'code', 'nom'].indexOf(s);
      const canClose = !C.compteObligatoire || FRAME || (account && s !== 'nom');
      const T = {
        tel: ['Bienvenue sur Yilgmdé', 'Créez votre compte en 30 secondes.'],
        code: ['Vérification', 'Entrez le code reçu.'],
        nom: ['Dernière étape', 'Comment vous appelez-vous ?']
      }[s];
      const head = `<section class="hero hero-home hero-auth"><div class="hero-row"><img class="logo" src="assets/logo-h-inverse.png" alt="Yilgmdé" width="126" height="30">${canClose ? `<button class="icon-btn" data-act="auth-close" aria-label="Fermer">${icon('u-close')}</button>` : ''}</div>
        <p class="hero-hi">${T[0]}</p><h1 class="hero-title">${T[1]}</h1>
        <div class="auth-steps">${['Numéro', 'Code', 'Nom'].map((l, i) => `<span class="${i < idx ? 'done' : i === idx ? 'on' : ''}">${i < idx ? icon('u-check') : i + 1} ${l}</span>`).join('')}</div></section>`;
      let body = '';
      if (s === 'tel') {
        body = `<div class="card auth-card pull">
            <div class="field" data-f="tel" style="margin-top:0"><label class="flabel" for="a-tel">Votre numéro de téléphone</label>
              <div class="tel"><span class="cc"><span class="flag" aria-hidden="true"></span>+226</span><input id="a-tel" class="input" type="tel" inputmode="tel" autocomplete="tel-national" enterkeyhint="send" placeholder="70 12 34 56" value="${esc(auth.tel ? localTel(auth.tel) : (profile.tel ? localTel(profile.tel) : ''))}"></div></div>
            <button class="btn mt16" data-act="otp-send">Recevoir mon code${icon('u-arrow')}</button>
            <p class="hint">Vous recevez un code à 6 chiffres par ${cfg && cfg.canal === 'whatsapp' ? 'WhatsApp' : 'SMS'}. Pas de mot de passe à retenir.</p>
            <input class="sr" type="text" id="a-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
          </div>
          <div class="auth-perks">
            <div>${icon('u-orders')}<span><b>Vos commandes partout</b>Retrouvez-les sur tous vos téléphones.</span></div>
            <div>${icon('u-check')}<span><b>Commande plus rapide</b>Vos coordonnées sont déjà remplies.</span></div>
            <div>${icon('u-lock')}<span><b>Numéro protégé</b>Vérifié par code, jamais partagé.</span></div>
          </div>`;
      } else if (s === 'code') {
        body = `<div class="card auth-card pull">
            <p class="small">Code envoyé par ${canalTxt()} au <b>${esc(fmtTel(auth.tel))}</b>. <button class="lnk" data-act="otp-edit">Modifier</button></p>
            <div class="field" data-f="code"><input id="a-code" class="input otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="••••••" aria-label="Code à 6 chiffres"></div>
            ${auth.demoCode && !CAPTURE ? `<div class="note mt12">${icon('u-info')}<span><b>Démonstration :</b> le code est ${auth.demoCode}.</span></div>` : ''}
            <button class="btn mt16" data-act="otp-check">Valider</button>
            <button class="btn link" data-act="otp-resend" data-resend>Renvoyer le code</button>
          </div>
          <p class="small center mt16">Le code expire au bout de 10 minutes. Ne le communiquez à personne : Yilgmdé ne vous le demandera jamais.</p>`;
      } else {
        body = `<div class="card auth-card pull">
            <div class="field" data-f="nom" style="margin-top:0"><label class="flabel" for="a-nom">Nom et prénom</label><input id="a-nom" class="input" autocomplete="name" autocapitalize="words" enterkeyhint="done" placeholder="Ex. : Aminata Kaboré" value="${esc((account && account.nom) || profile.nom || '')}"></div>
            <button class="btn mt16" data-act="auth-name">C’est parti${icon('u-arrow')}</button>
          </div>
          <p class="small center mt16">Votre compte est créé : il ne manque que votre nom pour vos commandes.</p>`;
      }
      return `<div class="scroll">${head}${body}
          <a class="btn link mt8" href="${waLink('Bonjour Yilgmdé, j’ai un souci pour créer mon compte.')}" target="_blank" rel="noopener">${icon('u-wa')}Un souci ? Écrivez-nous sur WhatsApp</a>
          <p class="small center"><button class="lnk" data-act="privacy">Confidentialité</button></p>
        </div>`;
    },
    mount(el) {
      clearInterval(resendTimer);
      if (otpAbort) { try { otpAbort.abort(); } catch (e) { /* rien */ } otpAbort = null; }
      const busyBtn = (b, on, label) => { b.classList.toggle('busy', on); b.disabled = on; if (on) b.innerHTML = '<span class="spinner"></span>' + label; };
      const tel = $('#a-tel', el), code = $('#a-code', el), nom = $('#a-nom', el);
      if (tel) {
        tel.addEventListener('input', () => { tel.value = typeTel(tel.value); clearError($('[data-f="tel"]', el)); });
        tel.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); send($('[data-act="otp-send"]', el)); } });
      }
      async function send(btn) {
        const n = normTel(tel ? tel.value : auth.tel);
        if (!n || !/^\+226\d{8}$/.test(n)) { showErrors(el, { tel: 'Entrez un numéro du Burkina Faso à 8 chiffres.' }); return; }
        const label = btn ? btn.innerHTML : '';
        if (btn) busyBtn(btn, true, 'Envoi du code…');
        try {
          const r = await api({ action: 'otp_start', tel: n, website: ($('#a-hp', el) || {}).value || '' }, 20000);
          if (r && r.ok) {
            Object.assign(auth, { step: 'code', tel: n, canal: r.canal || 'sms', resendAt: Date.now() + (r.resendIn || 60) * 1000, demoCode: r.demoCode || '' });
            if (current && current.r.name === 'auth') refreshView();
            toast('Code envoyé par ' + canalTxt());
            return;
          }
          if (r && r.code === 'not_configured') { session.set('authSkip', true); toast(r.error, 'u-info'); go('', { replace: true }); return; }
          if (btn) { busyBtn(btn, false); btn.innerHTML = label; }
          if (auth.step === 'code') toast((r && r.error) || 'Envoi impossible pour le moment', 'u-info');
          else showErrors(el, { tel: (r && r.error) || 'Envoi impossible pour le moment. Réessayez.' });
        } catch (e) {
          if (btn) { busyBtn(btn, false); btn.innerHTML = label; }
          if (auth.step === 'code') toast('Pas de connexion. Réessayez.', 'u-offline');
          else showErrors(el, { tel: 'Pas de connexion. Vérifiez votre réseau et réessayez.' });
        }
      }
      async function check() {
        const v = (code.value || '').replace(/\D/g, '');
        if (v.length !== 6) { showErrors(el, { code: 'Entrez les 6 chiffres du code.' }); return; }
        const btn = $('[data-act="otp-check"]', el);
        busyBtn(btn, true, 'Vérification…');
        try {
          const r = await api({ action: 'otp_verify', tel: auth.tel, code: v, nom: profile.nom || '', appareil: (isIOS() ? 'iPhone' : isAndroid() ? 'Android' : 'Autre') + (isStandalone() ? ' · appli' : ' · navigateur') }, 20000);
          if (r && r.ok) {
            setAccount({ token: r.token, tel: r.client.tel || auth.tel, nom: r.client.nom || '', quartier: r.client.quartier || '', repere: r.client.repere || '', email: r.client.email || '' });
            applyClient(r.client);
            auth.isNew = !!r.isNew;
            if (navigator.vibrate) navigator.vibrate(20);
            if (!account.nom) { auth.step = 'nom'; refreshView(); return; }
            finish();
            return;
          }
          busyBtn(btn, false); btn.textContent = 'Valider';
          code.value = ''; code.focus();
          showErrors(el, { code: (r && r.error) || 'Code incorrect.' });
        } catch (e) { busyBtn(btn, false); btn.textContent = 'Valider'; showErrors(el, { code: 'Pas de connexion. Réessayez.' }); }
      }
      function finish() {
        const fresh = auth.isNew;
        auth = newAuth();
        session.set('authSkip', false);
        toast(fresh ? 'Compte créé : bienvenue !' : `Bon retour${firstName() ? ' ' + firstName() : ''} !`);
        go('', { replace: true });
        syncAccount();
      }
      if (code) {
        code.addEventListener('input', () => { code.value = code.value.replace(/\D/g, '').slice(0, 6); clearError($('[data-f="code"]', el)); if (code.value.length === 6) check(); });
        setTimeout(() => code.focus(), 350);
        const rb = $('[data-resend]', el);
        const tick = () => {
          if (!rb.isConnected) { clearInterval(resendTimer); return; }
          const left = Math.ceil((auth.resendAt - Date.now()) / 1000);
          rb.disabled = left > 0;
          rb.textContent = left > 0 ? `Renvoyer le code dans ${left} s` : 'Renvoyer le code';
        };
        tick(); resendTimer = setInterval(tick, 1000);
        if ('OTPCredential' in window && !FRAME) {     // Android : remplissage automatique du code reçu par SMS
          otpAbort = new AbortController();
          navigator.credentials.get({ otp: { transport: ['sms'] }, signal: otpAbort.signal })
            .then(o => { if (o && o.code && code.isConnected) { code.value = o.code; check(); } }).catch(() => {});
        }
      }
      if (nom) {
        setTimeout(() => nom.focus(), 350);
        nom.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('[data-act="auth-name"]', el).click(); } });
      }
      el.addEventListener('click', async e => {
        const a = e.target.closest('[data-act]');
        if (!a) return;
        const act = a.dataset.act;
        if (act === 'otp-send') send(a);
        if (act === 'otp-check') check();
        if (act === 'otp-edit') { auth.step = 'tel'; refreshView(); }
        if (act === 'otp-resend' && Date.now() >= auth.resendAt) { auth.resendAt = Date.now() + 60000; send(null); }
        if (act === 'privacy') openPrivacy();
        if (act === 'auth-close') { auth = newAuth(); back(''); }
        if (act === 'auth-name') {
          const v = (nom.value || '').trim();
          if (v.length < 2) { showErrors(el, { nom: 'Indiquez votre nom.' }); return; }
          busyBtn(a, true, 'Enregistrement…');
          try {
            const r = await api({ action: 'profile_save', token: account.token, nom: v, quartier: account.quartier || '', repere: account.repere || '', email: account.email || '' }, 20000);
            if (r && r.ok) applyClient(r.client);
          } catch (err) { /* le nom reste enregistré sur le téléphone */ }
          account.nom = v; store.set('account', account);
          profile.nom = v; store.set('profile', profile);
          finish();
        }
      });
    }
  };

  /* ---------- Feuilles du bas, dialogues, toasts ---------- */
  function openSheet(title, body, onMount, cls) {
    closeOverlays(true);
    const w = document.createElement('div');
    w.className = 'sheet-wrap';
    w.innerHTML = `<div class="sheet-bg" data-close></div><div class="sheet${cls ? ' ' + cls : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab"></div><div class="sheet-head"><h2>${title}</h2><button class="icon-btn flat" data-close aria-label="Fermer">${icon('u-close')}</button></div><div class="sheet-body">${body}</div></div>`;
    frenchSpaces(w);
    app.appendChild(w);
    w.addEventListener('click', e => { if (e.target.closest('[data-close]')) closeOverlays(); });
    // glisser vers le bas pour fermer
    const sheet = $('.sheet', w);
    let y0 = null, dy = 0;
    $('.grab', w).parentNode.addEventListener('touchstart', e => { if (e.target.closest('.sheet-body') && $('.sheet-body', w).scrollTop > 0) return; y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
    sheet.addEventListener('touchmove', e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); if (dy > 0 && !e.target.closest('input')) sheet.style.transform = `translateY(${dy}px)`; }, { passive: true });
    sheet.addEventListener('touchend', () => { if (y0 == null) return; if (dy > 110) closeOverlays(); else sheet.style.transform = ''; y0 = null; });
    if (onMount) onMount(w);
    return w;
  }
  function closeOverlays(instant) {
    $$('.sheet-wrap, .dialog-wrap', app).forEach(w => {
      if (instant || reduceMotion()) { w.remove(); return; }
      w.classList.add('closing');
      setTimeout(() => w.remove(), 240);
    });
  }
  function confirmDialog(title, text, okLabel, onOk) {
    closeOverlays(true);
    const w = document.createElement('div');
    w.className = 'dialog-wrap';
    w.innerHTML = `<div class="sheet-bg" data-close></div><div class="dialog" role="alertdialog" aria-modal="true"><h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn" data-ok style="background:var(--red)">${esc(okLabel)}</button><button class="btn link" data-close>Annuler</button></div>`;
    frenchSpaces(w);
    app.appendChild(w);
    w.addEventListener('click', e => {
      if (e.target.closest('[data-ok]')) { w.remove(); onOk(); }
      else if (e.target.closest('[data-close]')) w.remove();
    });
  }
  let toastTimer = null;
  function toast(msg, ic) {
    let t = $('.toast', app);
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); app.appendChild(t); }
    t.innerHTML = `${icon(ic || 'u-check')}<span>${esc(msg)}</span>`;
    frenchSpaces(t);
    t.classList.toggle('low', !(current && current.r.tab));
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function copy(text) {
    const done = () => toast('Numéro copié');
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, () => toast(text, 'u-info'));
    else toast(text, 'u-info');
  }

  function openQuartierSheet(el) {
    const list = C.quartiers.slice().sort((a, b) => a.localeCompare(b, 'fr'));
    const item = q => `<button class="pick${draft.quartier === q ? ' on' : ''}" data-q="${esc(q)}">${esc(q)}${draft.quartier === q ? icon('u-check') : ''}</button>`;
    openSheet('Votre quartier', `
      <div class="search">${icon('u-search')}<input class="input" type="search" placeholder="Rechercher un quartier" autocomplete="off" enterkeyhint="search" aria-label="Rechercher un quartier"></div>
      <div class="picks">${list.map(item).join('')}</div>
      <button class="pick other" data-q="Autre">Mon quartier n’est pas dans la liste</button>`, w => {
      const inp = $('input', w);
      inp.addEventListener('input', () => {
        const k = norm(inp.value.trim());
        $$('.picks .pick', w).forEach(b => { b.hidden = k && !norm(b.dataset.q).includes(k); });
      });
      w.addEventListener('click', e => {
        const b = e.target.closest('[data-q]');
        if (!b) return;
        draft.quartier = b.dataset.q;
        saveDraft();
        closeOverlays();
        const sel = $('[data-act="pick-quartier"]', el);
        sel.innerHTML = `${icon('u-pin')}<span class="v">${esc(draft.quartier === 'Autre' ? 'Autre quartier' : draft.quartier)}</span>${icon('u-next')}`;
        const other = $('[data-bind="quartierAutre"]', el);
        other.hidden = draft.quartier !== 'Autre';
        clearError($('[data-f="quartier"]', el));
        if (draft.quartier === 'Autre') setTimeout(() => other.focus(), 260);
      });
    }, 'tall');
  }

  function openPrivacy() {
    openSheet('Confidentialité', `<div class="legal">
      <p>Les informations que vous saisissez (nom, téléphone, adresse, repère, position si vous la partagez, détails de la commande) servent <b>uniquement à organiser et suivre votre commande</b>.</p>
      <p>Elles sont transmises à l’équipe Yilgmdé et conservées dans notre outil de gestion des commandes. Elles ne sont ni vendues ni cédées.</p>
      <p>Si vous l’acceptez, vos coordonnées sont mémorisées sur ce téléphone pour préremplir vos prochaines commandes. Vous pouvez les effacer à tout moment depuis Profil.</p>
      <p>Pour toute question, ou pour demander la suppression de vos données : <b>${esc(C.email)}</b>.</p>
    </div>`);
  }

  function openProfileSheet() {
    const opts = C.quartiers.slice().sort((a, b) => a.localeCompare(b, 'fr'));
    const p = profile;
    openSheet('Mes informations', `
      <form class="pf" novalidate>
        <div class="field" data-f="nom" style="margin-top:0"><label class="flabel" for="p-nom">Nom et prénom</label><input id="p-nom" class="input" name="nom" autocomplete="name" value="${esc(p.nom || '')}"></div>
        <div class="field" data-f="tel"><label class="flabel" for="p-tel">Téléphone</label><div class="tel"><span class="cc"><span class="flag"></span>+226</span><input id="p-tel" class="input" name="tel" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="70 12 34 56" value="${esc(account ? localTel(account.tel) : p.tel ? localTel(p.tel) : '')}"${account ? ' readonly' : ''}></div>${account ? `<p class="verif">${icon('u-check')}Numéro vérifié : il identifie votre compte</p>` : ''}</div>
        <div class="field" data-f="email"><label class="flabel" for="p-email">E-mail <span class="opt">facultatif</span></label><input id="p-email" class="input" name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" value="${esc(p.email || '')}"></div>
        <div class="field"><label class="flabel" for="p-q">Quartier</label><select id="p-q" class="input" name="quartier"><option value="">Choisir…</option>${opts.map(q => `<option${p.quartier === q ? ' selected' : ''}>${esc(q)}</option>`).join('')}<option value="Autre"${p.quartier === 'Autre' ? ' selected' : ''}>Autre quartier</option></select></div>
        <div class="field"><label class="flabel" for="p-qa">Nom du quartier <span class="opt">si « Autre »</span></label><input id="p-qa" class="input" name="quartierAutre" value="${esc(p.quartierAutre || '')}"></div>
        <div class="field"><label class="flabel" for="p-r">Repère</label><textarea id="p-r" class="input" name="repere" rows="2">${esc(p.repere || '')}</textarea></div>
        <button class="btn mt24" type="submit">Enregistrer</button>
      </form>`, w => {
      const f = $('form', w);
      $('#p-tel', w).addEventListener('input', e => { e.target.value = typeTel(e.target.value); });
      f.addEventListener('submit', e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f));
        const errs = {};
        if (v.tel.trim() && !normTel(v.tel)) errs.tel = 'Numéro incomplet : 8 chiffres.';
        if (v.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email.trim())) errs.email = 'Adresse e-mail invalide.';
        if (Object.keys(errs).length) { showErrors(w, errs); return; }
        profile = Object.assign(profile, { nom: v.nom.trim(), tel: account ? account.tel : (normTel(v.tel) || ''), email: v.email.trim(), quartier: v.quartier, quartierAutre: v.quartierAutre.trim(), repere: v.repere.trim() });
        store.set('profile', profile);
        if (account) {
          const q = v.quartier === 'Autre' ? v.quartierAutre.trim() : v.quartier;
          Object.assign(account, { nom: profile.nom || account.nom, quartier: q, repere: profile.repere, email: profile.email });
          store.set('account', account);
          if (account.token !== 'demo') api({ action: 'profile_save', token: account.token, nom: account.nom, quartier: q, repere: account.repere, email: account.email }).catch(() => {});
        }
        closeOverlays();
        toast('Informations enregistrées');
        refreshView();
      });
    });
  }

  /* ---------- Installation sur l'écran d'accueil ---------- */
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    const slot = current && $('#install-slot', current.el);
    if (slot) { slot.innerHTML = installCardHtml(); frenchSpaces(slot); }
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    toast('Yilgmdé est installée sur votre téléphone');
    const slot = current && $('#install-slot', current.el);
    if (slot) slot.innerHTML = '';
  });
  async function install(fromMenu) {
    if (isStandalone()) { toast('L’application est déjà installée'); return; }
    if (deferredPrompt) {
      deferredPrompt.prompt();
      try { await deferredPrompt.userChoice; } catch (e) { /* rien */ }
      deferredPrompt = null;
      return;
    }
    if (isIOS()) {
      openSheet('Installer Yilgmdé', `
        <p class="lead" style="margin-bottom:16px">Yilgmdé s’ouvrira comme une application, en plein écran, depuis votre écran d’accueil.</p>
        <ol class="steps-ios">
          <li><span>Dans <b>Safari</b>, touchez le bouton Partager ${icon('u-share')} (sur les iPhone récents, il est dans le menu <b>•••</b>).</span></li>
          <li><span>Choisissez <b>« Sur l’écran d’accueil »</b> ${icon('u-addhome')}.</span></li>
          <li><span>Touchez <b>Ajouter</b> : l’icône Yilgmdé rejoint vos applications.</span></li>
        </ol>`);
      return;
    }
    openSheet('Installer Yilgmdé', `
      <p class="lead" style="margin-bottom:16px">Yilgmdé s’ouvrira comme une application, en plein écran, depuis votre écran d’accueil.</p>
      <ol class="steps-ios">
        <li><span>Ouvrez le menu du navigateur ${icon('u-more')} (en haut à droite dans Chrome).</span></li>
        <li><span>Choisissez <b>« Installer l’application »</b> ou <b>« Ajouter à l’écran d’accueil »</b>.</span></li>
        <li><span>Confirmez : l’icône Yilgmdé rejoint vos applications.</span></li>
      </ol>`);
    if (!fromMenu) store.set('installLater', Date.now());
  }

  /* ---------- Clics globaux ---------- */
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#/"]');
    if (a) {
      e.preventDefault();
      const path = a.getAttribute('href').slice(2);
      const tab = a.dataset.tab;
      if (tab) {
        if (current && current.r.tab === tab && current.r.name !== 'order') { const sc = $('.scroll', current.el); if (sc) sc.scrollTo({ top: 0, behavior: 'smooth' }); return; }
        const fromHome = current && current.r.name === 'home';
        go(path, { replace: !fromHome && path !== '' });
        if (path === '' && state().d > 0) { /* retour à l'accueil depuis un onglet */ }
        return;
      }
      go(path);
      return;
    }
    const b = e.target.closest('[data-act]');
    if (!b || !current) return;
    const act = b.dataset.act;
    if (act === 'back') back('');
    if (act === 'start') startOrder(b.dataset.svc, true);
    if (act === 'resume') go('commander/details');
    if (act === 'install' && current.r.name === 'home') install(false);
    if (act === 'install-later') { store.set('installLater', Date.now()); const s = $('#install-slot', current.el); if (s) s.innerHTML = ''; }
  });

  /* ---------- Démarrage (l'application ne démarre pas sur ordinateur : le site vitrine prend le relais) ---------- */
  let booted = false;
  function boot() {
  if (booted) return;
  booted = true;
  window.addEventListener('popstate', onRoute);
  window.addEventListener('online', () => { flushOutbox(); refreshStatuses(true); });
  window.addEventListener('offline', () => toast('Vous êtes hors connexion', 'u-offline'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { flushOutbox(); refreshStatuses(false); syncAccount(); refreshCfg(false); } });

  if (!history.state) history.replaceState({ d: 0 }, '', location.hash || '#/');
  curDepth = state().d;
  onRoute();

  const splash = document.getElementById('splash');
  if (splash) {
    if (document.documentElement.classList.contains('standalone')) {
      setTimeout(() => { splash.classList.add('hide'); setTimeout(() => splash.remove(), 500); }, 700);
    } else splash.remove();
  }
  setTimeout(() => { flushOutbox(); refreshStatuses(false); refreshCfg(false); syncAccount(); }, 1500);
  }
  const desk = matchMedia('(min-width: 1024px)');
  if (FRAME || !desk.matches) boot();
  else {
    const sp = document.getElementById('splash'); if (sp) sp.remove();
    desk.addEventListener('change', e => { if (!e.matches) boot(); });
  }

  if (!FRAME && 'serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* hors ligne indisponible */ }));
  }
})();
