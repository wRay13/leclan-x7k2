'use strict';
/* État de l'application, stockage IndexedDB, enregistrement et suppression */

/* ---------- Stockage (IndexedDB, sur la tablette) ---------- */
const idb = (() => {
  let p;
  const open = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open('haccp-resto', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('photos'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (store, mode, fn) => { const db = await open(); return new Promise((res, rej) => {
    const t = db.transaction(store, mode); const rq = fn(t.objectStore(store));
    t.oncomplete = () => res(rq && rq.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
  return {
    get: (s, k) => tx(s, 'readonly', o => o.get(k)),
    set: (s, k, v) => tx(s, 'readwrite', o => o.put(v, k)),
    del: (s, k) => tx(s, 'readwrite', o => o.delete(k)),
    keys: s => tx(s, 'readonly', o => o.getAllKeys()),
    clear: s => tx(s, 'readwrite', o => o.clear()),
  };
})();

const DEFAULTS = () => ({
  version: 1, name: 'Le Clan', staff: [], currentUser: '', lastBackup: '', labels: [], stock: [], moves: [], profiles: [], born: {}, bornInit: false, audit: [], golive: '',
  products: [
    ['Plat cuisiné maison (refroidi)', 3], ['Sauce / fond maison', 3], ['Crudités préparées', 2], ['Viande cuite', 3],
    ['Viande crue portionnée', 2], ['Poisson cru préparé', 1], ['Produit décongelé', 3], ['Charcuterie entamée', 3],
    ['Fromage entamé', 5], ['Crème / lait ouvert', 3], ['Conserve ouverte (transvasée)', 3], ['Mayonnaise maison', 1],
    ['Pâtisserie maison à la crème', 2], ['Œufs durs écalés', 2],
  ].map(([name, days]) => ({ id: uid(), name, days })),
  suppliers: [],
  tasks: [
    ['Plans de travail', 'Cuisine', 'daily'], ['Planches, couteaux, petit matériel', 'Cuisine', 'daily'], ['Sols', 'Cuisine', 'daily'],
    ['Plonge et lave-vaisselle', 'Plonge', 'daily'], ['Poubelles (vidage + lavage)', 'Cuisine', 'daily'],
    ['Poignées et points de contact', 'Cuisine', 'daily'], ['Sanitaires', 'Sanitaires', 'daily'],
    ['Frigos / chambre froide (intérieur)', 'Froid', 'weekly'], ['Filtres de hotte', 'Cuisine', 'weekly'], ['Fours', 'Cuisine', 'weekly'],
    ['Friteuse : contrôle / changement de l\'huile', 'Cuisine', 'weekly'], ['Étagères réserve sèche', 'Réserve', 'weekly'],
    ['Congélateurs (dégivrage, nettoyage)', 'Froid', 'monthly'], ['Murs et plafonds', 'Cuisine', 'monthly'], ['Siphons et évacuations', 'Cuisine', 'monthly'],
  ].map(([name, zone, freq]) => ({ id: uid(), name, zone, freq })),
  dlc: [], receptions: [], cleanLog: [],
  equip: [['Réfrigérateur 1', 'cold', 4], ['Chambre froide', 'cold', 4], ['Congélateur', 'frozen', -18]].map(([name, kind, limit]) => ({ id: uid(), name, kind, limit })),
  tempRules: [['Produit frais très périssable', 'max', 4], ['Préparation culinaire élaborée à l\'avance', 'max', 3], ['Denrée périssable d\'origine non animale', 'max', 8], ['Surgelé / congelé', 'max', -18], ['Sec / ambiant (pas de contrôle)', 'none', 0]].map(([name, type, limit]) => ({ id: uid(), name, type, limit })),
  temps: [], cooling: [], oil: [], dishes: [], recalls: [], pests: [],
});
let S = DEFAULTS();
const ui = { setOpen: { conf: true, prof: true, cloud: true }, view: 'home', search: '', labSearch: '', labDays: 7, stockSearch: '', stockCat: '', tempTab: 'eq', saniTab: 'recall', allSearch: '', reg: 'dlc', from: ymd(addDays(new Date(), -30)), to: ymd(new Date()) };
let saveErr = false;
// Date réelle de création de chaque enregistrement (indépendante de la date saisie, qui peut être modifiée).
// Sert à la fenêtre de correction : suppression possible dans les CORRECTION_HOURS heures qui suivent.
const REG_KEYS = ['dlc', 'receptions', 'cleanLog', 'labels', 'temps', 'cooling', 'oil', 'recalls', 'pests'];
const CORRECTION_HOURS = 24;
function stampBorn() {
  if (!S.born) S.born = {}; if (!S.audit) S.audit = [];
  const legacy = !S.bornInit;   // enregistrements antérieurs à cette fonction : on retient leur propre date
  for (const k of REG_KEYS) for (const it of S[k] || []) {
    if (S.born[it.id]) continue;
    const own = new Date(it.at || it.madeAt || it.startAt).getTime();
    S.born[it.id] = legacy && !isNaN(own) ? own : Date.now();
  }
  S.bornInit = true;
}
// Suppression d'un enregistrement : libre dans les CORRECTION_HOURS h (motif obligatoire), verrouillée ensuite jusqu'à RETENTION_DAYS jours.
function removeRecord(key, id, regName, desc) {
  const it = (S[key] || []).find(x => x.id === id); if (!it) return;
  const born = new Date((S.born || {})[it.id] || Date.now()), age = Date.now() - born;
  const recent = age <= CORRECTION_HOURS * 36e5, old = age >= RETENTION_DAYS * 864e5;
  if (!recent && !old && !isAdmin()) return alert(`Suppression impossible : une erreur ne peut être corrigée que dans les ${CORRECTION_HOURS} h qui suivent l'enregistrement. Ensuite, les enregistrements de traçabilité sont conservés ${RETENTION_DAYS / 30} mois (suppression possible à partir du ${fmtDay(ymd(addDays(born, RETENTION_DAYS)))}).`);
  let reason = '';
  if (!old) {
    reason = (prompt(`${recent ? 'Correction d\'une erreur de saisie' : 'Suppression par l\'administrateur'}. Motif de la suppression (obligatoire) :\n${desc}`) || '').trim();
    if (!reason) return toast('Suppression annulée : motif obligatoire', true);
  } else if (!confirm('Supprimer définitivement cet enregistrement du registre ?')) return;
  if (it.photoId) { idb.del('photos', it.photoId); idb.del('photos', 't_' + it.photoId); }
  S.audit.push({ id: uid(), at: toInput(new Date()), by: S.currentUser, reg: regName, desc, reason: reason || 'Fin de la durée de conservation' });
  S[key] = S[key].filter(x => x.id !== id); delete S.born[id]; commit('Supprimé');
}
async function save() {
  try { stampBorn(); await idb.set('kv', 'state', S); saveErr = false; if (typeof clKick === 'function') clKick(); }
  catch (e) { saveErr = true; console.error(e); alert('Attention : l\'enregistrement a échoué (' + e + '). Faites une sauvegarde depuis Réglages.'); }
}
async function commit(msg) { await save(); render(); if (msg && !saveErr) toast(msg); }

// Anciennes données : les prénoms de l'équipe deviennent des profils (mot de passe à définir par l'administrateur).
function migrate() {
  if (!S.profiles.length && S.staff.length) S.profiles = S.staff.map(n => ({ id: uid(), name: n, role: 'user', salt: '', hash: '' }));
  S.staff = []; S.currentUser = ''; role = '';
}