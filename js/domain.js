'use strict';
/* Règles métier : datation, nettoyage, stock, températures, allergènes */

/* ---------- Logique métier ---------- */
const TYPES = ['Ouverture', 'Préparation maison', 'Décongélation', 'Mise sous vide', 'Autre'];
const FREQ = { daily: 'Chaque jour', weekly: 'Chaque semaine', monthly: 'Chaque mois' };
const ST_LABEL = { expired: 'Périmé', today: 'Expire aujourd\'hui', soon: 'Expire demain', ok: 'OK' };
function computeExp(madeAt, dur, unit) {
  const d = new Date(madeAt); if (isNaN(d) || !(dur >= 0)) return '';
  if (unit === 'h') return toInput(new Date(d.getTime() + dur * 3600e3));
  const x = addDays(d, Number(dur)); x.setHours(23, 59, 0, 0); return toInput(x);
}
function dlcStatus(e) {
  const x = new Date(e.expiresAt), now = new Date();
  if (x < now) return 'expired';
  if (ymd(x) === ymd(now)) return 'today';
  if (ymd(x) === ymd(addDays(now, 1))) return 'soon';
  return 'ok';
}
const activeDlc = () => S.dlc.filter(e => e.status === 'active').sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
function taskLog(t, now = new Date()) {
  const today = ymd(now);
  const from = t.freq === 'daily' ? today : t.freq === 'weekly' ? mondayOf(now) : today.slice(0, 7) + '-01';
  return S.cleanLog.find(l => l.taskId === t.id && l.date >= from && l.date <= today);
}

const fmtQ = n => Number(Number(n).toFixed(3)).toLocaleString('fr-FR');
const stockSt = a => a.qty <= 0 ? 'out' : (a.min > 0 && a.qty <= a.min ? 'low' : 'ok');
const stockCount = st => S.stock.filter(a => stockSt(a) === st).length;
const MOVE = { create: 'Création', in: 'Entrée', out: 'Sortie', set: 'Inventaire' };

function addMove(a, type, qty, after, note) {
  const now = toInput(new Date());
  S.moves.push({ id: uid(), itemId: a.id, itemName: a.name, unit: a.unit, type, qty, before: a.qty, after, note: note || '', at: now, by: S.currentUser });
  a.qty = after; a.updatedAt = now; a.updatedBy = S.currentUser;
}

/* ---------- Registres : catégories ---------- */
const REGS = [['dlc', 'Datation'], ['lab', 'Étiquettes'], ['rec', 'Réceptions'], ['stock', 'Stock'], ['temp', 'Températures'], ['cool', 'Refroidissements'], ['oil', 'Huiles'], ['clean', 'Nettoyage'], ['recall', 'Alertes et rappels'], ['pest', 'Nuisibles']];
const REGCAT = { dlc: 'dlc', lab: 'lab', rec: 'rec', stock: 'stock', temp: 'temp', cool: 'temp', oil: 'temp', clean: 'clean', recall: 'sani', pest: 'sani' };
const trainedCount = () => S.profiles.filter(p => p.hyg && p.hyg.date).length;
const RETENTION_DAYS = 1095;  // 3 ans : avant, la suppression par l'administrateur exige un motif (aucune durée officielle trouvée : à confirmer avec la DDPP)

/* ---------- Températures, refroidissement, huiles ---------- */
const EQ_KIND = { cold: 'Froid positif', frozen: 'Froid négatif', hot: 'Maintien au chaud' };
const eqOk = (e, v) => e.kind === 'hot' ? v >= e.limit : v <= e.limit;
const limTxt = e => `${e.kind === 'hot' ? '≥' : '≤'} ${fmtQ(e.limit)} °C`;
const ruleOk = (r, v) => r.type === 'none' || (r.type === 'min' ? v >= r.limit : v <= r.limit);
const ruleTxt = r => r.type === 'none' ? 'sans contrôle' : `${r.type === 'min' ? '≥' : '≤'} ${fmtQ(r.limit)} °C`;
const lastTemp = e => S.temps.filter(t => t.equipId === e.id).sort((a, b) => b.at.localeCompare(a.at))[0];
const COOL_MAX_MIN = 120, COOL_END_MAX = 10;
const OIL_ACTIONS = ['Huile conservée', 'Dernier usage avant changement', 'Huile changée'];
const polarSt = p => p > 25 ? 'expired' : p >= 20 ? 'today' : 'ok';
const mins = (a, b) => Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000));
const hm = m => `${Math.floor(m / 60)} h ${pad(m % 60)}`;

const ALLERGENS = [['gluten', 'Gluten (céréales)'], ['crustaces', 'Crustacés'], ['oeufs', 'Œufs'], ['poissons', 'Poissons'], ['arachides', 'Arachides'], ['soja', 'Soja'], ['lait', 'Lait'],
  ['coques', 'Fruits à coque'], ['celeri', 'Céleri'], ['moutarde', 'Moutarde'], ['sesame', 'Sésame'], ['sulfites', 'Sulfites (SO₂)'], ['lupin', 'Lupin'], ['mollusques', 'Mollusques']];
const ALN = Object.fromEntries(ALLERGENS);
const ALCATS = ['Entrée', 'Plat', 'Dessert', 'Boisson', 'Autre'];
const dishSort = (a, b) => ALCATS.indexOf(a.cat) - ALCATS.indexOf(b.cat) || a.name.localeCompare(b.name, 'fr');