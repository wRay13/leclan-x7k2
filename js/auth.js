'use strict';
/* Profils, droits, mots de passe et session */

function needUser() { if (S.currentUser) return true; actions.pickUser(); return false; }
/* ---------- Profils et mots de passe ---------- */
let role = '';
const isAdmin = () => role === 'admin';

/* ---------- Droits par catégorie ---------- */
let perms = {};
const CATS = [['dlc', 'Datation'], ['lab', 'Étiquettes'], ['rec', 'Réception'], ['stock', 'Stock'], ['temp', 'Températures'], ['clean', 'Nettoyage'], ['all', 'Allergènes'], ['sani', 'Alertes et nuisibles'], ['reg', 'Registre']];
const LEVELS = [['none', 'Aucun accès'], ['view', 'Lecture seule'], ['edit', 'Saisie']];
const RANK = { none: 0, view: 1, edit: 2 };
const ALL_EDIT = () => Object.fromEntries(CATS.map(([k]) => [k, 'edit']));
const LEGACY = { dlc: 'edit', lab: 'edit', rec: 'edit', stock: 'edit', temp: 'edit', clean: 'edit', all: 'view', sani: 'view', reg: 'view' };
const PRESETS = {
  resp: ['Responsable de cuisine', { dlc: 'edit', lab: 'edit', rec: 'edit', stock: 'edit', temp: 'edit', clean: 'edit', all: 'edit', sani: 'edit', reg: 'view' }],
  cuisine: ['Cuisinier', { dlc: 'edit', lab: 'edit', rec: 'edit', stock: 'edit', temp: 'edit', clean: 'edit', all: 'view', sani: 'edit', reg: 'none' }],
  commis: ['Commis / aide de cuisine', { dlc: 'edit', lab: 'edit', rec: 'none', stock: 'view', temp: 'edit', clean: 'edit', all: 'view', sani: 'view', reg: 'none' }],
  plonge: ['Plonge / entretien', { dlc: 'none', lab: 'none', rec: 'none', stock: 'none', temp: 'none', clean: 'edit', all: 'none', sani: 'view', reg: 'none' }],
  salle: ['Salle / service', { dlc: 'view', lab: 'none', rec: 'none', stock: 'view', temp: 'none', clean: 'edit', all: 'view', sani: 'none', reg: 'none' }],
};
const permsOf = p => p.role === 'admin' ? ALL_EDIT() : { ...LEGACY, ...(p.perms || {}) };
const can = (cat, lvl = 'view') => isAdmin() || RANK[perms[cat] || 'none'] >= RANK[lvl];
// Droit requis par action : [catégorie, niveau] ou 'admin'. Ce qui n'est pas listé est libre.
const NEED = {
  newDlc: ['dlc', 'edit'], closeDlc: ['dlc', 'edit'], labShoot: ['lab', 'edit'], labGallery: ['lab', 'edit'], newRec: ['rec', 'edit'],
  newStock: ['stock', 'edit'], stockMove: ['stock', 'edit'], toggleTask: ['clean', 'edit'],
  newReading: ['temp', 'edit'], startCool: ['temp', 'edit'], endCool: ['temp', 'edit'], newOil: ['temp', 'edit'],
  newDish: ['all', 'edit'], newRecall: ['sani', 'edit'], newPest: ['sani', 'edit'], editTraining: 'admin', addRegRules: 'admin', delDish: ['all', 'edit'], csv: ['reg', 'view'], print: ['reg', 'view'], printAll: ['all', 'view'],
  delRow: 'admin', delLabel: 'admin', resetTest: 'admin', ghSetup: 'admin', ghSend: 'admin', ghForget: 'admin', delStock: 'admin', backup: 'admin', rename: 'admin', newProfile: 'admin', delProfile: 'admin', editPerms: 'admin',
  editProduct: 'admin', delProduct: 'admin', editTask: 'admin', delTask: 'admin', delSupplier: 'admin',
  editEquip: 'admin', delEquip: 'admin', editRule: 'admin', delRule: 'admin',
};
function allowed(act, d = {}) {
  if (act === 'go') return !CATS.some(([k]) => k === d.v) || can(d.v);
  const n = NEED[act]; if (!n) return true;
  return n === 'admin' ? isAdmin() : can(n[0], n[1]);
}
// Retire de l'écran les boutons que le profil n'a pas le droit d'utiliser.
function applyPerms(root) {
  root.querySelectorAll('[data-act]').forEach(el => {
    if (allowed(el.dataset.act, el.dataset)) return;
    if (el.classList.contains('task')) { el.removeAttribute('data-act'); el.disabled = true; el.style.cursor = 'default'; } else el.remove();
  });
}
const permPills = p => p.role === 'admin' ? '<span class="pill ok">Tous les droits</span>' :
  (CATS.map(([k, l]) => { const lv = permsOf(p)[k] || 'none'; return lv === 'none' ? '' : `<span class="pill ${lv === 'edit' ? 'ok' : 'view'}">${l}${lv === 'view' ? ' (lecture)' : ''}</span>`; }).join('') || '<span class="pill soon">Aucun accès</span>');
const permFields = cur => CATS.map(([k, l]) => ({ name: 'p_' + k, label: l, type: 'select', options: LEVELS, value: cur[k] || 'none', half: true }));
const readPerms = v => Object.fromEntries(CATS.map(([k]) => [k, v['p_' + k] || 'none']));
const presetField = () => ({ name: 'preset', label: 'Modèle de profil', hint: 'pré-remplit les droits ci-dessous', type: 'select', options: [['', 'Personnalisé'], ...Object.entries(PRESETS).map(([k, v]) => [k, v[0]])], value: '' });
function presetInput(f, ev) { if (ev.target.name === 'preset' && PRESETS[ev.target.value]) Object.entries(PRESETS[ev.target.value][1]).forEach(([k, lv]) => { f['p_' + k].value = lv; }); }
function roleInput(f) { CATS.forEach(([k]) => { f['p_' + k].disabled = f.role.value === 'admin'; }); }
const PW_ATTRS = 'autocomplete="new-password" minlength="4"';
async function hashPw(pw, salt) {
  if (!(window.crypto && crypto.subtle)) { alert('Les mots de passe nécessitent une adresse sécurisée (https).'); throw new Error('crypto indisponible'); }
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pw));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function makePw(pw) { const salt = uid() + uid(); return { salt, hash: await hashPw(pw, salt) }; }
// La session survit à un rechargement de la page (sessionStorage), mais pas à la fermeture de l'application.
function setSession(p) {
  S.currentUser = p.name; role = p.role; perms = permsOf(p);
  try { sessionStorage.setItem('haccp-session', p.id); } catch (e) {}
}
function restoreSession() {
  try {
    const p = S.profiles.find(x => x.id === sessionStorage.getItem('haccp-session'));
    if (p && p.hash) { S.currentUser = p.name; role = p.role; perms = permsOf(p); }
  } catch (e) {}
}
function lock() { if (typeof clLinked !== 'undefined' && clLinked) return cloudLock(); try { sessionStorage.removeItem('haccp-session'); } catch (e) {} S.currentUser = ''; role = ''; perms = {}; ui.view = 'home'; if ($('#dlg').open) $('#dlg').close(); render(); actions.pickUser(); }