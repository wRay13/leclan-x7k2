'use strict';
/* Cloud : comptes et synchronisation entre appareils (Supabase, par l'API REST : aucune bibliothèque externe).
   Principe : les données restent d'abord sur l'appareil (l'appli marche hors connexion), puis sont envoyées au serveur
   et récupérées des autres appareils. Chaque enregistrement est un document ; en cas de modification simultanée, le dernier gagne. */

const CLOUD = { url: 'https://cikoswhqmbtiwhbrhqxq.supabase.co', key: 'sb_publishable_BDoViBBn_HT3bTtGt4_cRA_ymQ8GnIo', site: 'https://wray13.github.io/leclan-x7k2/' };
// Listes de S synchronisées. « suppliers » est une liste de textes, les autres des objets avec un id.
const CL_KINDS = ['dlc', 'receptions', 'cleanLog', 'labels', 'temps', 'cooling', 'oil', 'recalls', 'pests', 'stock', 'moves', 'dishes', 'suppliers', 'products', 'tasks', 'equip', 'tempRules', 'audit'];
const CL_CONFIG = ['products', 'tasks', 'equip', 'tempRules'];   // listes de réglages : celles du cloud remplacent celles par défaut d'un nouvel appareil
const freshMeta = () => ({ lastPull: '', photoPull: '', shadow: {}, photosUp: {}, mem: {} });

let clLinked = false;        // cet appareil fonctionne avec des comptes cloud
let cl = null;               // session : { access, refresh, exp, uid, email }
let me = null;               // membre connecté : { user_id, establishment_id, name, role, perms, hyg, email }
let clMeta = freshMeta();    // shadow = empreinte de ce que le serveur connaît ; photosUp = photos déjà échangées ; mem = empreinte des profils
let clBlock = false;         // vrai si les données locales n'ont pas pu être lues : on n'envoie rien
let clTimer = 0, clSyncing = false, clAgain = false, clRefreshing = null;
const clStatus = { ok: null, err: '', at: 0, rejected: 0 };

/* ---------- Outils ---------- */
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
function chash(v) { const s = canon(v); let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return x + ':' + s.length; }
const clId = (k, it) => String(k === 'suppliers' ? it : it && it.id);
function clPack(k, it) {
  if (k === 'suppliers') return { v: it };
  const o = JSON.parse(JSON.stringify(it)), b = (S.born || {})[it.id]; if (b) o._born = b; return o;
}
function clUnpack(k, d) {
  if (k === 'suppliers') return d.v;
  const o = { ...d }; if (o._born) { if (!S.born) S.born = {}; S.born[o.id] = o._born; } delete o._born; return o;
}
const memHash = p => chash({ role: p.role, perms: p.perms || {}, hyg: p.hyg || null });
const clSaveRec = () => idb.set('kv', 'cloud', { linked: clLinked, session: cl, me, meta: clMeta }).catch(() => {});
const clAgo = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'à l\'instant' : m < 60 ? 'il y a ' + m + ' min' : 'il y a ' + Math.round(m / 60) + ' h'; };

/* ---------- Appels au serveur ---------- */
async function clFresh(force) {
  if (!cl || (!force && cl.exp - Date.now() > 60000)) return;
  if (!clRefreshing) clRefreshing = (async () => {
    let r; try { r = await fetch(CLOUD.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: CLOUD.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: cl.refresh }) }); } catch (e) { return; }
    if (r.ok) { const j = await r.json(); cl = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + ((j.expires_in || 3600) - 30) * 1000, uid: cl.uid, email: (j.user && j.user.email) || cl.email }; await clSaveRec(); }
    else if (r.status >= 400 && r.status < 500) await clSignOutLocal('Session expirée : reconnectez-vous.');
  })().finally(() => { clRefreshing = null; });
  await clRefreshing;
}
async function clFetch(path, o = {}) {
  await clFresh();
  const send = () => {
    const h = { apikey: CLOUD.key, ...(o.body ? { 'Content-Type': 'application/json' } : {}), ...(o.headers || {}) };
    if (cl) h.Authorization = 'Bearer ' + cl.access;
    return fetch(CLOUD.url + path, { method: o.method || 'GET', headers: h, body: o.body, cache: 'no-store' });
  };
  let r;
  try { r = await send(); } catch (e) { throw Object.assign(new Error('Pas de connexion internet.'), { offline: true }); }
  if (r.status === 401 && cl && !o.retried) { await clFresh(true); if (cl) { o.retried = true; try { r = await send(); } catch (e) { throw Object.assign(new Error('Pas de connexion internet.'), { offline: true }); } } }
  return r;
}
const CL_MSG = {
  invalid_credentials: 'E-mail ou mot de passe incorrect.', user_already_exists: 'Un compte existe déjà avec cette adresse : utilisez « Connexion ».', email_exists: 'Un compte existe déjà avec cette adresse : utilisez « Connexion ».',
  weak_password: 'Mot de passe trop faible : 8 caractères minimum, évitez les mots de passe courants.', over_request_rate_limit: 'Trop de tentatives : patientez quelques minutes.',
  over_email_send_rate_limit: 'Trop d\'e-mails envoyés : patientez quelques minutes.', email_address_invalid: 'Adresse e-mail invalide.', same_password: 'Le nouveau mot de passe doit être différent de l\'ancien.',
  signup_disabled: 'Les inscriptions sont fermées.', email_not_confirmed: 'Adresse e-mail non confirmée.',
};
async function clErr(r) {
  let j = {}; try { j = await r.json(); } catch (e) {}
  return new Error(CL_MSG[j.error_code] || CL_MSG[j.code] || j.msg || j.message || j.error_description || ('Erreur ' + r.status));
}
async function clJson(path, o) { const r = await clFetch(path, o); if (!r.ok) throw await clErr(r); const t = await r.text(); return t ? JSON.parse(t) : null; }
const clRpc = (fn, args) => clJson('/rest/v1/rpc/' + fn, { method: 'POST', body: JSON.stringify(args) });

/* ---------- Comptes ---------- */
function clSetSession(j) {
  cl = { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + ((j.expires_in || 3600) - 30) * 1000, uid: j.user.id, email: j.user.email };
}
async function clSignIn(email, pw) { cl = null; clSetSession(await clJson('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password: pw }) })); }
async function clSignUp(email, pw) {
  cl = null; const j = await clJson('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email, password: pw }) });
  if (!j || !j.access_token) throw new Error('Compte créé, mais la confirmation par e-mail est encore exigée côté serveur : désactivez « Confirm email » dans Supabase.');
  clSetSession(j);
}
async function clLoadMe() {
  const [m] = await clJson('/rest/v1/members?select=user_id,establishment_id,name,role,perms,hyg,active&user_id=eq.' + cl.uid);
  if (!m) return null;
  if (!m.active) throw new Error('Ce compte a été désactivé par l\'administrateur.');
  return { ...m, perms: m.perms || {}, email: cl.email };
}
function clEnter() { S.currentUser = me.name; role = me.role; perms = permsOf(me); }
async function clSignOutLocal(msg) {
  finReset();   cl = null; me = null; S.currentUser = ''; role = ''; perms = {}; ui.view = 'home';
  try { sessionStorage.removeItem('haccp-session'); } catch (e) {}
  await clSaveRec(); try { await idb.set('kv', 'state', S); } catch (e) {}
  if ($('#dlg').open) $('#dlg').close();
  render(); if (msg) toast(msg, true); actions.cloudLogin();
}
async function cloudLock(scope) {
  try { await Promise.race([clSync(), new Promise(r => setTimeout(r, 6000))]); } catch (e) {}   // envoyer le travail en cours avec le bon compte
  try { if (cl) await Promise.race([clFetch('/auth/v1/logout' + (scope ? '?scope=' + scope : ''), { method: 'POST' }), new Promise(r => setTimeout(r, 3000))]); } catch (e) {}
  await clSignOutLocal();
}
// Après une connexion réussie : charge le profil, relie l'appareil la première fois, démarre la synchronisation.
async function clAfterAuth() {
  try { me = await clLoadMe(); } catch (e) { alert(e.message); return false; }
  if (!me) { setTimeout(() => actions.cloudOnboard(), 60); return; }
  const first = !clLinked; clStatus.rejected = 0; clMeta.lastPull = '';   // autre compte, autres droits : on relit tout
  try {
    if (first) {
      if (!S.localProfiles) S.localProfiles = (S.profiles || []).filter(p => p.hash !== 'cloud');   // copie de sécurité des anciens profils de l'appareil
      clMeta = freshMeta(); clLinked = true; clEnter();
      toast('Reprise des données du cloud…');
      await clPull(true); await clPullPhotos(); await clMembers(true);
    }
  } catch (e) { clLinked = false; cl = null; me = null; alert('La connexion au cloud a échoué : ' + e.message); return false; }
  clEnter(); await clSaveRec(); await idb.set('kv', 'state', S);
  render(); toast('Bonjour ' + me.name); clSync();
}
async function clJoinOrCreate(name, code) {
  if (code) await clRpc('join_with_invite', { inv_code: code, member_name: name });
  else await clRpc('create_establishment', { est_name: S.name, member_name: name });
}
async function clExpire(msg) { await clSignOutLocal(msg); }

/* ---------- Synchronisation ---------- */
const clRows = () => {
  const rows = {};
  for (const k of CL_KINDS) for (const it of S[k] || []) { const id = clId(k, it); if (!id || id === 'undefined') continue; rows[k + '/' + id] = { kind: k, id, data: clPack(k, it) }; }
  rows['settings/main'] = { kind: 'settings', id: 'main', data: { name: S.name, golive: S.golive || '' } };
  return rows;
};
function clKick() { if (!clLinked || !cl) return; clearTimeout(clTimer); clTimer = setTimeout(clSync, 1500); }
async function clSync() {
  if (!clLinked || !cl || !me || clBlock) return;
  if (clSyncing) { clAgain = true; return; }
  clSyncing = true; let changed = false;
  try {
    if (!clMeta.lastPull) changed = await clPull();
    await clPush();
    if (await clPull()) changed = true;
    if (await clPullPhotos()) changed = true;
    if (await clMembers()) changed = true;
    Object.assign(clStatus, { ok: true, err: '', at: Date.now() });
    finCheck();
  } catch (e) { Object.assign(clStatus, { ok: false, err: e.offline ? 'Hors connexion : les modifications seront envoyées au retour du réseau.' : e.message }); }
  finally {
    clSyncing = false; await clSaveRec();
    if (changed) { try { await idb.set('kv', 'state', S); } catch (e) {} if (!$('#dlg').open && S.currentUser && !finTyping()) render(); }
  }
  if (clAgain) { clAgain = false; clKick(); }
}
function clApply(row) {
  const key = row.kind + '/' + row.id;
  if (row.kind === 'settings') {
    const d = row.data || {}, cur = chash({ name: S.name, golive: S.golive || '' });
    if (clMeta.shadow[key] && clMeta.shadow[key] !== cur) return false;           // renommage local pas encore envoyé : il gagne
    const ch = (d.name && d.name !== S.name) || (d.golive || '') !== (S.golive || '');
    if (d.name) S.name = d.name; S.golive = d.golive || '';
    clMeta.shadow[key] = chash({ name: S.name, golive: S.golive || '' }); return ch;
  }
  if (!CL_KINDS.includes(row.kind)) return false;
  const arr = S[row.kind] || (S[row.kind] = []);
  const idx = arr.findIndex(it => clId(row.kind, it) === row.id);
  if (idx >= 0 && clMeta.shadow[key] && clMeta.shadow[key] !== chash(clPack(row.kind, arr[idx]))) return false;   // modification locale en attente : elle gagnera à l'envoi
  if (row.deleted) {
    delete clMeta.shadow[key]; if (idx < 0) return false;
    arr.splice(idx, 1); if (S.born) delete S.born[row.id]; return true;
  }
  if (idx < 0 && clMeta.shadow[key]) return false;   // suppression locale en attente d'envoi
  const item = clUnpack(row.kind, row.data);
  if (idx >= 0) { if (chash(clPack(row.kind, arr[idx])) === chash(row.data)) { clMeta.shadow[key] = chash(row.data); return false; } arr[idx] = item; } else arr.push(item);
  clMeta.shadow[key] = chash(clPack(row.kind, item)); return true;
}
async function clPull(first) {
  let changed = false; const seen = {};
  for (let g = 0; g < 400; g++) {
    const rows = await clJson('/rest/v1/docs?select=kind,id,data,deleted,updated_at&order=updated_at.asc&limit=500' + (clMeta.lastPull ? '&updated_at=gte.' + encodeURIComponent(clMeta.lastPull) : ''));
    for (const row of rows) { seen[row.kind] = 1; if (clApply(row)) changed = true; }
    if (rows.length) clMeta.lastPull = rows[rows.length - 1].updated_at;
    if (rows.length < 500 || rows[0].updated_at === rows[rows.length - 1].updated_at) break;
  }
  // Premier raccordement : les réglages du cloud remplacent ceux par défaut (un non-administrateur ne peut de toute façon pas en envoyer).
  if (first) for (const k of CL_CONFIG) if (seen[k] || me.role !== 'admin') S[k] = (S[k] || []).filter(it => clMeta.shadow[k + '/' + clId(k, it)]);
  return changed;
}
async function clPullPhotos() {
  let got = 0;
  for (let g = 0; g < 1000; g++) {
    const rows = await clJson('/rest/v1/photos?select=id,data,updated_at&order=updated_at.asc&limit=8' + (clMeta.photoPull ? '&updated_at=gt.' + encodeURIComponent(clMeta.photoPull) : ''));
    for (const p of rows) { if (!(await idb.get('photos', p.id))) { await idb.set('photos', p.id, p.data); got++; } clMeta.photosUp[p.id] = 1; clMeta.photoPull = p.updated_at; }
    if (rows.length < 8) break;
  }
  return got;
}
async function clUpsert(batch) {     // renvoie les lignes refusées par le serveur
  const r = await clFetch('/rest/v1/docs?on_conflict=establishment_id,kind,id', { method: 'POST', body: JSON.stringify(batch), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
  if (r.ok) return [];
  if (r.status === 401 || r.status >= 500) throw await clErr(r);
  if (batch.length > 1) { const bad = []; for (const row of batch) bad.push(...await clUpsert([row])); return bad; }
  console.warn('Refusé par le serveur', batch[0].kind, (await clErr(r)).message); return batch;
}
async function clPush() {
  if (clBlock) throw new Error('Données locales illisibles : envoi suspendu.');
  const eid = me.establishment_id, rows = clRows(), up = [], del = {};
  for (const [key, r] of Object.entries(rows)) { const h = chash(r.data); if (clMeta.shadow[key] !== h) up.push({ key, h, row: { establishment_id: eid, kind: r.kind, id: r.id, data: r.data, deleted: false } }); }
  for (const key of Object.keys(clMeta.shadow)) { if (rows[key] || key.startsWith('settings/')) continue; const i = key.indexOf('/'); (del[key.slice(0, i)] = del[key.slice(0, i)] || []).push(key.slice(i + 1)); }
  for (let i = 0; i < up.length; i += 100) {
    const part = up.slice(i, i + 100), bad = new Set((await clUpsert(part.map(u => u.row))).map(r => r.kind + '/' + r.id));
    for (const u of part) { clMeta.shadow[u.key] = u.h; if (bad.has(u.key)) clStatus.rejected++; }
  }
  for (const [kind, ids] of Object.entries(del)) for (let i = 0; i < ids.length; i += 40) {
    const part = ids.slice(i, i + 40);
    const r = await clFetch(`/rest/v1/docs?establishment_id=eq.${eid}&kind=eq.${encodeURIComponent(kind)}&id=in.(${part.map(x => '"' + encodeURIComponent(String(x).replace(/\\/g, '\\\\').replace(/"/g, '\\"')) + '"').join(',')})`, { method: 'PATCH', body: JSON.stringify({ deleted: true }), headers: { Prefer: 'return=minimal' } });
    if (r.status === 401 || r.status >= 500) throw await clErr(r);
    for (const id of part) delete clMeta.shadow[kind + '/' + id];
    if (!r.ok) clStatus.rejected += part.length;
  }
  // Profils : l'administrateur peut modifier les droits et la formation, et retirer un membre.
  if (me.role === 'admin') {
    for (const p of S.profiles) {
      if (clMeta.mem[p.id] === undefined || memHash(p) === clMeta.mem[p.id]) continue;
      const r = await clFetch('/rest/v1/members?user_id=eq.' + p.id, { method: 'PATCH', body: JSON.stringify({ role: p.role, perms: p.perms || {}, hyg: p.hyg || null }), headers: { Prefer: 'return=minimal' } });
      if (r.status === 401 || r.status >= 500) throw await clErr(r);
      clMeta.mem[p.id] = memHash(p); if (!r.ok) clStatus.rejected++;
    }
    for (const id of Object.keys(clMeta.mem)) if (id !== me.user_id && !S.profiles.some(p => p.id === id)) {
      const r = await clFetch('/rest/v1/members?user_id=eq.' + id, { method: 'DELETE' });
      if (r.status === 401 || r.status >= 500) throw await clErr(r);
      delete clMeta.mem[id];
    }
  }
  // Photos (enregistrement + miniature)
  const ids = new Set(); for (const k of CL_KINDS) for (const it of S[k] || []) if (it && it.photoId) { ids.add(it.photoId); ids.add('t_' + it.photoId); }
  for (const id of ids) {
    if (clMeta.photosUp[id]) continue;
    const data = await idb.get('photos', id); if (!data) continue;
    const r = await clFetch('/rest/v1/photos?on_conflict=establishment_id,id', { method: 'POST', body: JSON.stringify({ establishment_id: eid, id, data }), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
    if (r.status === 401 || r.status >= 500) throw await clErr(r);
    clMeta.photosUp[id] = 1;
  }
  if (clStatus.rejected) { toast('Certaines modifications ont été refusées (droits insuffisants)', true); }
}
const clProfilesDirty = () => S.profiles.some(p => clMeta.mem[p.id] !== undefined && memHash(p) !== clMeta.mem[p.id]) || Object.keys(clMeta.mem).some(id => !S.profiles.some(p => p.id === id));
async function clMembers(first) {
  if (!first && clProfilesDirty()) return false;
  const list = (await clJson('/rest/v1/members?select=user_id,name,role,perms,hyg,active&order=created_at.asc')).filter(m => m.active);
  const mine = list.find(m => m.user_id === cl.uid);
  if (!mine) { await clExpire('Votre accès a été retiré par l\'administrateur.'); return false; }
  const before = chash(S.profiles);
  S.profiles = list.map(m => ({ id: m.user_id, name: m.name, role: m.role, perms: m.perms || {}, hyg: m.hyg || undefined, hash: 'cloud' }));
  clMeta.mem = Object.fromEntries(S.profiles.map(p => [p.id, memHash(p)]));
  const rb = me.role + canon(me.perms);
  me = { ...me, name: mine.name, role: mine.role, perms: mine.perms || {}, hyg: mine.hyg }; clEnter();
  const rights = rb !== me.role + canon(me.perms);
  if (rights) { clMeta.lastPull = ''; clAgain = true; }   // droits modifies : relire ce qui devient visible
  return before !== chash(S.profiles) || rights;
}

/* ---------- Écrans ---------- */
const PW_NEW = 'autocomplete="new-password" minlength="8"';
Object.assign(actions, {
  cloudLogin() {
    const back = !clLinked && !S.currentUser;
    openForm({
      title: 'Connexion', cancel: !!S.currentUser, okLabel: 'Se connecter',
      html: `<img class="dlg-logo" src="logo.jpg" alt="">${installBox()}<p class="flush">${clLinked ? 'Connectez-vous avec votre compte.' : 'Connectez cet appareil à votre compte cloud : vos données seront partagées entre tous vos appareils.'}</p>
        <div class="row mb"><button type="button" class="btn sm" data-act="cloudSignup">${ic('plus')} Créer un compte</button><button type="button" class="btn sm" data-act="cloudForgot">${ic('key')} Mot de passe oublié</button>
        ${back ? `<button type="button" class="btn sm" data-act="${S.profiles.some(p => p.role === 'admin') ? 'pickUser">' + ic('arrowLeft') + ' Retour' : 'setupAdmin">Sans compte cloud'}</button>` : ''}</div>`,
      fields: [{ name: 'email', label: 'Adresse e-mail', type: 'email', attrs: 'autocomplete="username" inputmode="email"', required: true },
        { name: 'pw', label: 'Mot de passe', type: 'password', attrs: 'autocomplete="current-password"', required: true }],
      async submit(v) { try { await clSignIn(v.email, v.pw); } catch (e) { alert(e.message); return false; } return clAfterAuth(); },
    });
  },
  cloudSignup() {
    openForm({
      title: 'Créer un compte', cancel: !!S.currentUser, okLabel: 'Créer le compte',
      html: `<p class="flush">Gérant : laissez le code vide, le compte devient <b>administrateur</b> et crée l'établissement. Équipier : saisissez le code d'invitation donné par l'administrateur.</p>
        <p><button type="button" class="btn sm" data-act="cloudLogin">${ic('arrowLeft')} J'ai déjà un compte</button></p>`,
      fields: [{ name: 'name', label: 'Votre prénom', required: true },
        { name: 'email', label: 'Adresse e-mail', type: 'email', attrs: 'autocomplete="username" inputmode="email"', required: true },
        { name: 'pw', label: 'Mot de passe', hint: '8 caractères minimum', type: 'password', attrs: PW_NEW, required: true, half: true },
        { name: 'pw2', label: 'Confirmer', type: 'password', attrs: PW_NEW, required: true, half: true },
        { name: 'code', label: 'Code d\'invitation', hint: 'équipiers seulement', attrs: 'autocapitalize="characters" autocomplete="off"' }],
      async submit(v) {
        if (v.pw !== v.pw2) { alert('Les deux mots de passe sont différents.'); return false; }
        try { await clSignUp(v.email, v.pw); } catch (e) { alert(e.message); return false; }
        try { await clJoinOrCreate(v.name, v.code); } catch (e) { alert(e.message); setTimeout(() => actions.cloudOnboard(), 60); return; }
        return clAfterAuth();
      },
    });
  },
  cloudOnboard() {
    openForm({
      title: 'Rejoindre l\'établissement', cancel: false, okLabel: 'Valider',
      html: `<p class="flush">Votre compte <b>${esc(cl ? cl.email : '')}</b> existe mais n'est rattaché à aucun établissement. Saisissez le code d'invitation de l'administrateur, ou laissez-le vide si vous êtes le gérant et que l'établissement n'est pas encore créé.</p>
        <p><button type="button" class="btn sm" data-act="logout">${ic('lock')} Se déconnecter</button></p>`,
      fields: [{ name: 'name', label: 'Votre prénom', required: true }, { name: 'code', label: 'Code d\'invitation', hint: 'vide = créer l\'établissement', attrs: 'autocapitalize="characters" autocomplete="off"' }],
      async submit(v) {
        try { await clJoinOrCreate(v.name, v.code); } catch (e) { alert(e.message); return false; }
        return clAfterAuth();
      },
    });
  },
  cloudForgot() {
    openForm({
      title: 'Mot de passe oublié', okLabel: 'Envoyer le lien', cancelLabel: 'Retour',
      html: '<p class="flush">Entrez l\'adresse de votre compte : vous recevrez un e-mail avec un lien pour choisir un nouveau mot de passe.</p>',
      fields: [{ name: 'email', label: 'Adresse e-mail', type: 'email', attrs: 'autocomplete="username" inputmode="email"', required: true }],
      async submit(v) {
        try { const r = await clFetch('/auth/v1/recover?redirect_to=' + encodeURIComponent(CLOUD.site), { method: 'POST', body: JSON.stringify({ email: v.email }) }); if (!r.ok) throw await clErr(r); }
        catch (e) { alert(e.message); return false; }
        toast('Si un compte existe, un e-mail vient d\'être envoyé'); if (!S.currentUser) setTimeout(() => actions.cloudLogin(), 60);
      },
    });
  },
  cloudNewPw() {
    openForm({
      title: 'Choisir un nouveau mot de passe', cancel: false, okLabel: 'Enregistrer',
      fields: [{ name: 'pw', label: 'Nouveau mot de passe', hint: '8 caractères minimum', type: 'password', attrs: PW_NEW, required: true, half: true }, { name: 'pw2', label: 'Confirmer', type: 'password', attrs: PW_NEW, required: true, half: true }],
      async submit(v) {
        if (v.pw !== v.pw2) { alert('Les deux mots de passe sont différents.'); return false; }
        try { await clJson('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password: v.pw }) }); } catch (e) { alert(e.message); return false; }
        toast('Mot de passe modifié ✓'); return clAfterAuth();
      },
    });
  },
  cloudChangePw() {
    openForm({
      title: 'Changer mon mot de passe', okLabel: 'Enregistrer',
      fields: [{ name: 'pw', label: 'Nouveau mot de passe', hint: '8 caractères minimum', type: 'password', attrs: PW_NEW, required: true, half: true }, { name: 'pw2', label: 'Confirmer', type: 'password', attrs: PW_NEW, required: true, half: true }],
      async submit(v) {
        if (v.pw !== v.pw2) { alert('Les deux mots de passe sont différents.'); return false; }
        try { await clJson('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password: v.pw }) }); } catch (e) { alert(e.message); return false; }
        toast('Mot de passe modifié ✓');
      },
    });
  },
  cloudChangeEmail() {
    openForm({
      title: 'Changer mon adresse e-mail', okLabel: 'Enregistrer',
      fields: [{ name: 'email', label: 'Nouvelle adresse e-mail', type: 'email', value: cl ? cl.email : '', attrs: 'autocomplete="username"', required: true }],
      async submit(v) {
        let j; try { j = await clJson('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ email: v.email }) }); } catch (e) { alert(e.message); return false; }
        if (j && j.new_email) alert('Un e-mail de confirmation a été envoyé à ' + j.new_email + '. Ouvrez le lien qu\'il contient pour valider le changement.');
        else { cl.email = (j && j.email) || v.email; me.email = cl.email; await clSaveRec(); toast('Adresse modifiée ✓'); }
      },
    });
  },
  cloudMenu() {
    if (!me) return actions.cloudLogin();
    openForm({
      title: 'Mon compte', cancelLabel: 'Fermer',
      html: `<div class="card"><b>${esc(me.name)}</b> <span class="muted">· ${me.role === 'admin' ? 'Administrateur' : 'Équipier'}</span><br><span class="small muted">${esc(me.email)} · ${esc(S.name)}</span></div>
        <p class="small muted">${clStatusTxt()}</p>
        <div class="row"><button type="button" class="btn" data-act="cloudSyncNow">${ic('upload')} Synchroniser</button>
        <button type="button" class="btn" data-act="cloudChangePw">${ic('lock')} Mot de passe</button>
        <button type="button" class="btn" data-act="cloudChangeEmail">${ic('edit')} Adresse e-mail</button></div>
        <div class="row mt-s"><button type="button" class="btn dark" data-act="logout">${ic('lock')} Se déconnecter</button>
        <button type="button" class="btn danger" data-act="cloudLogoutAll">Déconnecter tous mes appareils</button></div>`,
    });
  },
  cloudLogoutAll() { if (confirm('Déconnecter ce compte de tous ses appareils ? Il faudra se reconnecter partout.')) cloudLock('global'); },
  async cloudSyncNow() {
    toast('Synchronisation…'); clAgain = false; await clSync();
    toast(clStatus.ok ? 'Tout est à jour ✓' : clStatus.err, !clStatus.ok); if ($('#dlg').open && me) actions.cloudMenu(); else render();
  },
  cloudInvite() {
    if (!isAdmin()) return;
    openForm({
      title: 'Inviter un membre', okLabel: 'Créer le code',
      html: '<p class="small muted flush">La personne installera l\'application sur son appareil, touchera « Compte cloud », puis « Créer un compte » et saisira le code. Choisissez ce qu\'elle pourra faire.</p>',
      fields: [{ name: 'role', label: 'Rôle', type: 'select', options: [['user', 'Équipier'], ['admin', 'Administrateur']], value: 'user' }, { ...presetField(), value: 'cuisine' }, ...permFields(PRESETS.cuisine[1])],
      onInput(f, ev) { presetInput(f, ev); roleInput(f); },
      async submit(v) {
        let code; try { code = await clRpc('create_invite', { inv_role: v.role, inv_perms: v.role === 'admin' ? {} : readPerms(v) }); } catch (e) { alert(e.message); return false; }
        setTimeout(() => openForm({
          title: 'Code d\'invitation', cancelLabel: 'Fermer',
          html: `<p class="center big-num">${esc(code)}</p><img class="qr" src="qr.svg" alt="QR code de l'application"><p class="flush">Elle scanne ce QR code pour installer l'application. Code valable <b>7 jours</b>, utilisable <b>une seule fois</b>. Donnez-le à la personne : elle crée son compte et rejoint l'établissement avec ce code.</p>`,
        }), 60);
      },
    });
  },
});
function clStatusTxt() {
  if (!clLinked) return '';
  if (clStatus.ok === false) return esc(clStatus.err);
  return clStatus.at ? 'Synchronisé ' + clAgo(clStatus.at) + '.' : 'Synchronisation en attente…';
}
// Section « Cloud et comptes » des Réglages
function cloudSection() {
  if (!clLinked) return `<div class="card"><p class="flush">Pour l'instant, les données sont <b>sur cet appareil uniquement</b>. Avec un compte cloud, tous vos appareils (tablette, téléphone, ordinateur) partagent les mêmes registres, avec un compte par personne.</p>
    <p class="small muted">Les données déjà saisies ici sont reprises. Hors connexion, l'application continue de fonctionner.</p>
    <button class="btn pri" data-act="cloudLogin">${ic('upload')} Relier cet appareil au cloud</button></div>${shareSection()}`;
  return `<div class="card"><p class="flush">Connecté : <b>${esc(me ? me.name : '')}</b> <span class="muted">· ${esc(me ? me.email : '')}</span></p>
    <p class="small ${clStatus.ok === false ? 'danger-txt' : 'muted'}">${clStatusTxt()}${clStatus.rejected ? ` · ${clStatus.rejected} modification(s) refusée(s)` : ''}</p>
    <div class="row"><button class="btn pri" data-act="cloudSyncNow">${ic('upload')} Synchroniser</button><button class="btn" data-act="cloudMenu">${ic('user')} Mon compte</button></div></div>
    <div class="note"><span>Pour ajouter quelqu'un : « Profils », puis « Inviter un membre ». Pour supprimer un accès : « Retirer ».</span></div>${shareSection()}`;
}

/* ---------- Branchement sur l'existant ---------- */
(() => {
  const pick = actions.pickUser, newProfile = actions.newProfile, changePw = actions.changePw;
  actions.pickUser = function (d, el) { return clLinked ? (cl && me ? actions.cloudMenu() : actions.cloudLogin())
    : S.profiles.some(p => p.role === 'admin') ? pick.call(this, d, el) : actions.cloudLogin(); };   // appareil neuf : la connexion d'abord
  actions.newProfile = function (d, el) { return clLinked ? actions.cloudInvite() : newProfile.call(this, d, el); };
  actions.changePw = function (d, el) {
    if (!clLinked) return changePw.call(this, d, el);
    if (d && d.id && me && d.id !== me.user_id) return alert('Chaque personne change son propre mot de passe depuis « Mon compte ». En cas d\'oubli, elle utilise « Mot de passe oublié » sur l\'écran de connexion.');
    return actions.cloudChangePw();
  };
})();

/* ---------- Démarrage ---------- */
// Lien de réinitialisation du mot de passe reçu par e-mail : l'adresse contient #access_token=…&type=recovery
async function clRecovery() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (!h.get('type') && !h.get('error')) return false;
  history.replaceState(null, '', location.pathname + location.search);
  if (h.get('error') || h.get('type') !== 'recovery' || !h.get('access_token')) { if (h.get('error')) setTimeout(() => alert('Lien invalide ou expiré : refaites « Mot de passe oublié ».'), 400); return false; }
  const r = await fetch(CLOUD.url + '/auth/v1/user', { headers: { apikey: CLOUD.key, Authorization: 'Bearer ' + h.get('access_token') } }).catch(() => null);
  if (!r || !r.ok) { setTimeout(() => alert('Lien invalide ou expiré : refaites « Mot de passe oublié ».'), 400); return false; }
  const u = await r.json();
  cl = { access: h.get('access_token'), refresh: h.get('refresh_token'), exp: Date.now() + ((+h.get('expires_in') || 3600) - 30) * 1000, uid: u.id, email: u.email };
  return true;
}
async function clBoot() {
  let rec; try { rec = await idb.get('kv', 'cloud'); } catch (e) {}
  if (rec) { clLinked = !!rec.linked; cl = rec.session || null; me = rec.me || null; clMeta = Object.assign(freshMeta(), rec.meta || {}); }
  if (await clRecovery()) { me = null; setTimeout(() => actions.cloudNewPw(), 300); return; }
  if (clLinked && cl && me) { clEnter(); clSync(); }
  const wake = () => { if (document.visibilityState === 'visible') clSync(); };
  window.addEventListener('online', wake); document.addEventListener('visibilitychange', wake);
  setInterval(wake, 20000);
}
