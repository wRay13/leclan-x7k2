'use strict';
/* Compta : tableau de bord financier, réservé aux personnes qui ont l'accès « Compta ».
   Les chiffres restent sur le serveur : ils ne sont jamais écrits sur l'appareil (ni dans S, ni dans les sauvegardes),
   seulement gardés en mémoire pendant la consultation. Le serveur refuse la lecture à toute personne sans accès. */

let finOk = false, finUid = '';      // accès du compte connecté, vérifié auprès du serveur
let finData = null, finAt = '';      // chiffres en mémoire, effacés au verrouillage
let finAccess = [];                  // comptes qui ont l'accès
let finMonth = null, finTimer = 0;
const FIN_LOCK_MIN = 10;

const eur = (n, dec = 0) => (Math.abs(n) < 0.005 ? 0 : n).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: dec, maximumFractionDigits: dec });
const fsum = (a, f) => Math.round(a.reduce((t, x) => t + (+x[f] || 0), 0) * 100) / 100;
const monthName = m => new Date(m + '-15T12:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
const dayName = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

/* ---------- Accès et verrouillage ---------- */
function finClear() { finData = null; finAccess = []; clearTimeout(finTimer); }
function finReset() { finClear(); finOk = false; finUid = ''; finCash = false; finDraft = null; }
function finTouch() {
  clearTimeout(finTimer); if (!finData) return;
  finTimer = setTimeout(() => { finClear(); if (ui.view === 'fin') { if ($('#dlg').open) $('#dlg').close(); render(); } }, FIN_LOCK_MIN * 60000);
}
async function finCheck() {
  if (!cl || !me) return;
  const uid0 = cl.uid;
  try {
    const r = await clFetch('/rest/v1/finance_access?select=user_id&user_id=eq.' + uid0);
    if (!cl || cl.uid !== uid0) return;
    if (!r.ok && r.status >= 500) return;
    const ok = r.ok && (await r.json()).length > 0, changed = ok !== finOk;
    finOk = ok; finUid = uid0; if (!ok) finClear();
    if (changed && S.currentUser && !$('#dlg').open) { if (!ok && ui.view === 'fin') ui.view = 'home'; render(); }
  } catch (e) { /* hors connexion : on garde l'état connu */ }
}
async function finLoad() {
  const rows = await clJson('/rest/v1/finance?select=data,updated_at');
  finAccess = (await clJson('/rest/v1/finance_access?select=user_id')).map(x => x.user_id);
  finData = rows.length ? rows[0].data : { days: [], buys: [], pay: [], cash: [] };
  finAt = rows.length ? rows[0].updated_at : ''; finTouch();
}

/* ---------- Calculs ---------- */
const finMonths = D => [...new Set([...D.days.map(x => x.d.slice(0, 7)), ...D.buys.map(x => x.d.slice(0, 7)), ...D.pay.map(x => x.m)])].filter(Boolean).sort();
function finCalc(D, m) {
  const inM = d => !m || d.slice(0, 7) === m;
  const days = D.days.filter(x => inM(x.d)).sort((a, b) => a.d.localeCompare(b.d)), buys = D.buys.filter(x => inM(x.d)), pay = D.pay.filter(x => inM(x.m));
  const r = { days, buys, ttc: fsum(days, 'ttc'), tvaC: fsum(days, 'tva'), buyHt: fsum(buys, 'ht'), tvaD: fsum(buys, 'tva'), pay: fsum(pay, 'total'),
    cash: fsum(days, 'cash'), cb: fsum(days, 'cb'), tr: fsum(days, 'tr'), t10: fsum(days, 't10'), t20: fsum(days, 't20') };
  const goods = buys.filter(b => ['Alimentaire', 'Boissons'].includes(b.c));
  r.ht = Math.round((r.ttc - r.tvaC) * 100) / 100; r.goods = fsum(goods, 'ht'); r.other = Math.round((r.buyHt - r.goods) * 100) / 100;
  r.net = Math.round((r.ht - r.buyHt - r.pay) * 100) / 100; r.avg = days.length ? r.ttc / days.length : 0; return r;
}
function finGroup(list, key, val) {
  const o = {}; list.forEach(x => { o[x[key]] = (o[x[key]] || 0) + x[val]; });
  return Object.entries(o).map(([k, v]) => [k, Math.round(v * 100) / 100]).sort((a, b) => b[1] - a[1]);
}
// Espèces qui devraient être en caisse, hors fond de caisse : ventes en espèces, moins dépôts et achats payés en espèces.
const finTill = D => fsum(D.days, 'cash') + fsum(D.cash.filter(c => c.op === 'in'), 'amt') - fsum(D.cash.filter(c => c.op !== 'in'), 'amt') - fsum(D.buys.filter(b => b.p === 'cash'), 'ttc');
function finAlerts(D) {
  const out = [], z = D.days.filter(d => d.z).sort((a, b) => a.z - b.z), miss = [];
  for (let i = 1; i < z.length; i++) for (let n = z[i - 1].z + 1; n < z[i].z; n++) miss.push(n);
  if (miss.length) out.push(['expired', 'Tickets Z manquants', `N° ${miss.join(', ')} : le chiffre d'affaires affiché est incomplet.`]);
  const last = D.days.map(d => d.d).sort().pop();
  if (last && last < ymd(addDays(new Date(), -3))) out.push(['today', 'Ventes pas à jour', `Dernier jour saisi : ${fmtDay(last)}.`]);
  const due = D.buys.filter(b => b.p === 'due');
  if (due.length) out.push(['today', `À payer : ${eur(fsum(due, 'ttc'), 2)}`, finGroup(due, 's', 'ttc').map(([s, v]) => `${s} (${eur(v, 2)})`).join(', ') + '.']);
  const gaps = D.days.filter(d => d.bank != null).map(d => ({ d: d.d, g: Math.round((d.bank - d.cb - d.tr) * 100) / 100 })).filter(x => Math.abs(x.g) >= 5);
  if (gaps.length) out.push(['soon', 'Écarts entre la caisse et la banque (5 € ou plus)', gaps.map(x => `${fmtDay(x.d)} : ${x.g > 0 ? '+' : ''}${eur(x.g, 2)}`).join(' · ')]);
  return out;
}

/* ---------- Graphiques (HTML simple, sans bibliothèque) ---------- */
const tipAttr = (v, l) => `data-tip="${esc(v)}" data-tipl="${esc(l)}" tabindex="0" role="img" aria-label="${esc(l + ' : ' + v)}"`;
function niceMax(v) { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.2, 1.6, 2, 3, 4, 5, 6, 8, 10].map(k => k * p).find(x => x >= v); }
function colChart(items) {   // items : [étiquette courte, valeur, étiquette longue]
  if (!items.length) return '<p class="muted small">Aucune vente sur cette période.</p>';
  const max = niceMax(Math.max(...items.map(i => i[1]))), step = Math.ceil(items.length / 8);
  return `<div class="cols"><div class="yax">${[1, .5, 0].map(k => `<span style="bottom:${k * 100}%">${eur(max * k)}</span>`).join('')}</div>
    <div class="plot">${[1, .5, 0].map(k => `<i style="bottom:${k * 100}%"></i>`).join('')}
    ${items.map(([s, v, l], i) => `<div class="col" ${tipAttr(v ? eur(v, 2) : 'Pas de vente saisie', l)}><b style="height:${Math.max(0, v) / max * 100}%"></b>${i % step ? '' : `<span>${esc(s)}</span>`}</div>`).join('')}</div></div>`;
}
function barList(rows, cls = '', full = 0) {   // rows : [nom, valeur, précision, classe, texte affiché] ; full : valeur d'une barre pleine
  if (!rows.length) return '<p class="muted small">Rien sur cette période.</p>';
  const max = full || Math.max(...rows.map(r => Math.abs(r[1])), 1);
  return `<div class="bars ${cls}">${rows.map(([n, v, sub, c, txt]) => `<div class="bar" ${tipAttr(txt || eur(v, 2), n + (sub ? ', ' + sub : ''))}><span class="n">${esc(n)}${sub ? ` <small>${esc(sub)}</small>` : ''}</span>
    <span class="t"><b class="${c || ''}" style="width:${Math.abs(v) / max * 100}%"></b></span><span class="v">${txt || eur(v)}</span></div>`).join('')}</div>`;
}
function splitBar(parts) {   // une même somme en plusieurs parts : [nom, valeur, n° de couleur]
  const tot = parts.reduce((t, p) => t + p[1], 0), ps = parts.filter(p => p[1] > 0); if (!tot) return '<p class="muted small">Rien sur cette période.</p>';
  const pc = v => Math.round(v / tot * 100);
  return `<div class="split">${ps.map(([n, v, c]) => `<div class="k${c}" style="flex:${v} 1 0" ${tipAttr(eur(v, 2), `${n}, ${pc(v)} %`)}>${pc(v) >= 12 ? pc(v) + ' %' : ''}</div>`).join('')}</div>
    <div class="legend">${ps.map(([n, , c]) => `<span><i class="k${c}"></i>${esc(n)}</span>`).join('')}</div>`;
}
const pct = (v, t) => t ? Math.round(v / t * 100) + ' % des ventes' : '';

/* ---------- Marges ----------
   Marge brute = ventes HT − achats de marchandises HT (alimentaire et boissons).
   Alcools : ventes à 20 % de TVA, face aux boissons achetées à 20 %. Une ligne d'achat peut mélanger
   boissons à 5,5 % et à 20 % : la part d'alcool se déduit alors de la TVA de la ligne. */
const alcoholHt = b => b.c === 'Boissons' ? Math.min(b.ht, Math.max(0, Math.round((b.tva - .055 * b.ht) / .145 * 100) / 100)) : 0;
const rate = (part, tot) => tot > 0 ? Math.round(part / tot * 100) : null;
const pctTxt = v => v === null ? '—' : v + ' %';
function finMargin(c) {
  const alB = c.buys.reduce((t, b) => t + alcoholHt(b), 0), alS = c.ht * (c.ttc ? (c.t20 / 1.2) / (c.t10 / 1.1 + c.t20 / 1.2 || 1) : 0);
  const r = { gross: c.ht - c.goods, al: { s: alS, b: alB }, food: { s: c.ht - alS, b: c.goods - alB }, fixed: c.other + c.pay };
  r.rate = rate(r.gross, c.ht); r.prime = rate(c.goods + c.pay, c.ht);
  // Seuil de rentabilité : ventes HT à partir desquelles la marge brute couvre les salaires et les autres dépenses.
  r.even = c.pay > 0 && r.gross > 0 ? r.fixed / (r.gross / c.ht) : null; return r;
}
function finMarginHtml(D, c, sales) {
  const title = '<h3>Marges</h3>'; if (!c.ht) return title + '<div class="card empty">Pas de ventes sur cette période : la marge ne peut pas être calculée.</div>';
  const m = finMargin(c), ttc = c.ttc / c.ht, n = c.days.length, dayEven = m.even === null ? 0 : m.even * ttc / n, gap = dayEven - c.avg;
  const kpi = (l, v, s) => `<div class="card fkpi"><div class="lab">${l}</div><div class="stat">${v}</div><div class="small muted">${s}</div></div>`;
  const pRow = (name, s, b) => [name, Math.max(0, rate(s - b, s) || 0), s > 0 ? `${eur(s)} de ventes, ${eur(b)} d'achats` : 'pas de vente', '', pctTxt(rate(s - b, s))];
  const months = sales.map(x => { const k = finCalc(D, x), g = rate(k.ht - k.goods, k.ht); return [monthName(x), Math.max(0, g || 0), `${eur(k.ht - k.goods)} de marge`, '', pctTxt(g)]; });
  return `${title}<div class="grid">
    ${kpi('Marge brute', eur(m.gross), 'ventes − marchandises, hors taxes')}
    ${kpi('Taux de marge brute', pctTxt(m.rate), 'repère courant en restauration : 65 à 75 %')}
    ${kpi('Pour 1 € de marchandises', c.goods > 0 ? eur(c.ht / c.goods, 2) : '—', 'de ventes, hors taxes')}
    ${c.pay > 0 ? kpi('Marchandises + salaires', pctTxt(m.prime), 'des ventes · repère courant : moins de 65 %') : ''}
  </div>
  <div class="fgrid"><div class="card"><b>Taux de marge par famille</b>${barList([pRow('Cuisine et boissons sans alcool', m.food.s, m.food.b), pRow('Alcools', m.al.s, m.al.b)], 'wide', 100)}</div>
    <div class="card"><b>Taux de marge par mois</b>${barList(months, 'wide', 100)}</div></div>
  <div class="card"><b>Seuil de rentabilité</b>${m.even === null ? `<p class="small muted mb0">${c.pay > 0 ? 'Il faut une marge brute positive pour le calculer.' : 'Il sera calculé quand les salaires de cette période seront saisis.'}</p>` :
    `<p class="flush mt">${gap > 0 ? `Pour couvrir toutes les dépenses, il aurait fallu <b>${eur(dayEven)} TTC par jour ouvert</b>, soit ${eur(gap)} de plus que la moyenne actuelle (${eur(c.avg)}).` : `Seuil atteint : il fallait <b>${eur(dayEven)} TTC par jour ouvert</b>, et la moyenne est de ${eur(c.avg)}.`}</p>
    ${barList([['Ventes réalisées', c.ht, 'hors taxes'], ['Ventes nécessaires', m.even, 'hors taxes', 'neg']], 'wide')}`}</div>
  <p class="small muted">Ces marges comparent les ventes aux achats de la période, sans inventaire : un gros achat de stock fait baisser la marge du mois, et du stock déjà payé avant la fait monter. Elles seront plus fiables sur plusieurs mois.</p>`;
}

/* ---------- Comptage de la caisse ----------
   Les comptages sont rangés avec les chiffres de la compta (data.counts), sur le serveur. Montants en centimes. */
const BILLS = [50000, 20000, 10000, 5000, 2000, 1000, 500], COINS = [200, 100, 50, 20, 10, 5, 2, 1];
let finCash = false, finDraft = null;   // écran ouvert ; saisie en cours, gardée en mémoire même si l'écran se verrouille
const cents = s => { const n = parseFloat(String(s).replace(/\s/g, '').replace(',', '.')); return n > 0 ? Math.round(n * 100) : 0; };
const denom = c => c >= 100 ? c / 100 + ' €' : c + ' ct';
const lastCount = () => ((finData && finData.counts) || [])[0];
function finDraftGet() {
  if (!finDraft) { const l = lastCount(); finDraft = { q: {}, fund: l ? (l.fund / 100).toFixed(2).replace('.', ',') : '' }; }
  return finDraft;
}
const countSum = (q, list) => list.reduce((t, c) => t + c * (q[c] || 0), 0);
function finCountSummary() {
  const d = finDraftGet(), bills = countSum(d.q, BILLS), coins = countSum(d.q, COINS), total = bills + coins, fund = cents(d.fund), net = total - fund;
  const D = finData, last = D.days.map(x => x.d).sort().pop(), exp = Math.round(finTill(D) * 100), gap = net - exp;
  const line = (l, v, c = '') => `<div class="row spread cline ${c}"><span>${l}</span><b>${eur(v / 100, 2)}</b></div>`;
  return `<div class="lab">Total compté</div><div class="stat ctotal">${eur(total / 100, 2)}</div>
    ${line('Billets', bills)}${line('Pièces', coins)}${line('Fond de caisse à laisser', -fund)}${line('À déposer', Math.max(0, net), 'strong')}
    ${last ? `<div class="cgap">${line('Attendu d\'après le tableau', exp)}
      ${total ? `<p class="pill ${Math.abs(gap) < 1 ? 'ok' : 'today'}">${Math.abs(gap) < 1 ? 'Le compte est juste' : gap < 0 ? `Il manque ${eur(-gap / 100, 2)}` : `${eur(gap / 100, 2)} en trop`}</p>` : ''}
      <p class="small muted mb0">Le tableau s'arrête au ${fmtDay(last)} : les espèces encaissées, déposées ou dépensées depuis créent un écart normal.</p></div>` : ''}`;
}
function finCashHtml() {
  const d = finDraftGet(), counts = finData.counts || [];
  const col = (title, list) => `<div class="card"><b>${title}</b><div class="count">${list.map(c => `<label class="crow"><span>${denom(c)}</span><i>×</i>
    <input type="text" inputmode="numeric" autocomplete="off" maxlength="5" data-count="${c}" value="${d.q[c] || ''}" placeholder="0" aria-label="${title} de ${denom(c)}, quantité"><output id="cs${c}">${eur(c * (d.q[c] || 0) / 100, 2)}</output></label>`).join('')}</div></div>`;
  return `<div class="row spread mb"><h2>Comptage de la caisse</h2><button class="btn sm" data-act="finCash" data-on="">Retour à la compta</button></div>
  <p class="muted small">Tapez le nombre de billets et de pièces, pas le montant. La touche Entrée passe à la ligne suivante.</p>
  <div class="cgrid">${col('Billets', BILLS)}${col('Pièces', COINS)}
    <div class="card"><label class="f">Fond de caisse à laisser (€)<input type="text" inputmode="decimal" autocomplete="off" id="countFund" value="${esc(d.fund)}" placeholder="0,00"></label>
      <div id="countSum" aria-live="polite">${finCountSummary()}</div>
      <div class="row mt-l"><button class="btn pri" id="countSave" data-act="finCountSave">${ic('save')} Enregistrer</button><button class="btn" data-act="finCountClear">Effacer</button></div></div></div>
  <h3>Comptages enregistrés</h3>
  ${counts.length ? `<div class="tablewrap"><table class="ftab"><thead><tr><th>Date</th><th>Compté par</th><th>Total</th><th>Fond de caisse</th><th>À déposer</th><th>Écart au tableau</th><th></th></tr></thead><tbody>
    ${counts.map(x => `<tr><td>${fmtFull(x.at)}</td><td>${esc(x.by)}</td><td>${eur(x.total / 100, 2)}</td><td>${eur(x.fund / 100, 2)}</td><td>${eur((x.total - x.fund) / 100, 2)}</td><td>${x.exp == null ? '—' : (x.total - x.fund - x.exp > 0 ? '+' : '') + eur((x.total - x.fund - x.exp) / 100, 2)}</td>
      <td><button class="btn sm danger" data-act="finCountDel" data-id="${esc(x.id)}" aria-label="Supprimer le comptage du ${fmtFull(x.at)}">${ic('trash')}</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty">Aucun comptage enregistré.</div>'}`;
}
// Vrai pendant une saisie dans la compta : la synchronisation ne doit pas redessiner l'écran sous les doigts.
const finTyping = () => ui.view === 'fin' && !!document.activeElement && document.activeElement.matches('#view input');
// Relit la version du serveur juste avant d'écrire, pour ne pas écraser ce qu'un autre appareil vient d'enregistrer.
async function finWrite(change) {
  const rows = await clJson('/rest/v1/finance?select=data'), data = change(rows.length ? rows[0].data : { days: [], buys: [], pay: [], cash: [] });
  await clJson('/rest/v1/finance?on_conflict=establishment_id', { method: 'POST', body: JSON.stringify({ establishment_id: me.establishment_id, data }), headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } });
  await finLoad();
}

/* ---------- Écran ---------- */
views.fin = function () {
  if (!finOk) return '<h2>Compta</h2><div class="card empty">Accès non autorisé.</div>';
  if (!finData) return `<h2>Compta</h2><div class="card center finlock"><p><b>Section protégée</b></p><p class="muted small">Votre mot de passe est demandé à chaque ouverture. L'écran se verrouille seul après ${FIN_LOCK_MIN} minutes sans action.</p>
    <button class="btn pri big" data-act="finOpen">${ic('lock')} Ouvrir la compta</button></div>`;
  if (finCash) return finCashHtml();
  const D = finData, head = `<div class="row spread mb"><h2>Compta</h2><div class="row"><button class="btn sm" data-act="finCash" data-on="1">${ic('table')} Compter la caisse</button><label class="btn sm">${ic('upload')} Importer les chiffres<input type="file" id="finFile" accept=".json,application/json" hidden></label>
    <button class="btn sm dark" data-act="finLock">${ic('lock')} Verrouiller</button></div></div>`;
  if (!D.days.length && !D.buys.length) return head + `<div class="card empty">Aucun chiffre pour l'instant. Importez le fichier préparé à partir du tableau de suivi.</div>` + finAccessHtml();
  const months = finMonths(D), sales = finMonths({ days: D.days, buys: [], pay: [] });
  if (finMonth === null || (finMonth && !months.includes(finMonth))) finMonth = sales[sales.length - 1] || '';
  const c = finCalc(D, finMonth), prevM = months[months.indexOf(finMonth) - 1], p = finMonth && prevM ? finCalc(D, prevM) : null;
  const evo = p && p.days.length >= 5 ? Math.round((c.avg / p.avg - 1) * 100) : null;
  const kpi = (l, v, s) => `<div class="card fkpi"><div class="lab">${l}</div><div class="stat">${v}</div><div class="small muted">${s}</div></div>`;
  // Ventes : par jour sur un mois (jours sans saisie compris), par mois sur l'ensemble
  let cols;
  if (finMonth) {
    const by = Object.fromEntries(c.days.map(d => [d.d, d.ttc])); cols = [];
    if (c.days.length) for (let d = new Date(c.days[0].d + 'T12:00'); ymd(d) <= c.days[c.days.length - 1].d; d = addDays(d, 1)) { const k = ymd(d); cols.push([String(d.getDate()), by[k] || 0, dayName(k)]); }
  } else cols = sales.map(m => [new Date(m + '-15').toLocaleDateString('fr-FR', { month: 'short' }), finCalc(D, m).ttc, monthName(m)]);
  const wd = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'].map((n, i) => { const l = c.days.filter(d => (new Date(d.d + 'T12:00').getDay() + 6) % 7 === i); return [n, l.length ? fsum(l, 'ttc') / l.length : 0, l.length ? `${l.length} jour${l.length > 1 ? 's' : ''}` : 'fermé ou non saisi']; });
  const cats = finGroup(c.buys, 'c', 'ht'), sup = finGroup(c.buys, 's', 'ht').slice(0, 8), al = finAlerts(D);
  return `${head}
  <div class="row mb">${months.map(m => `<button class="chip ${finMonth === m ? 'on' : ''}" data-act="finMonth" data-m="${m}">${monthName(m)}</button>`).join('')}<button class="chip ${finMonth === '' ? 'on' : ''}" data-act="finMonth" data-m="">Depuis le début</button></div>
  <div class="grid">
    ${kpi('Chiffre d\'affaires TTC', eur(c.ttc), `${eur(c.ht)} hors taxes · ${c.days.length} jour${c.days.length > 1 ? 's' : ''} de vente`)}
    ${kpi('Moyenne par jour ouvert', eur(c.avg), evo === null ? 'ventes TTC' : `${evo > 0 ? '+' : ''}${evo} % par rapport à ${monthName(prevM)}`)}
    ${kpi('Résultat estimé', eur(c.net), 'ventes − achats − salaires, hors taxes')}
    ${kpi(c.tvaC >= c.tvaD ? 'TVA à prévoir' : 'Crédit de TVA', eur(Math.abs(c.tvaC - c.tvaD)), `${eur(c.tvaC)} collectée · ${eur(c.tvaD)} sur achats`)}
    ${kpi('Espèces à déposer', eur(finTill(D)), 'à ce jour, hors fond de caisse')}
  </div>
  ${al.length ? `<h3>À vérifier</h3>${al.map(([k, t, x]) => `<div class="card ${k}"><b>${esc(t)}</b><div class="small muted">${esc(x)}</div></div>`).join('')}` : ''}
  <h3>Ventes</h3>
  <div class="card"><b>Ventes TTC ${finMonth ? 'par jour' : 'par mois'}</b>${colChart(cols)}</div>
  <div class="fgrid">
    <div class="card"><b>Moyenne par jour de la semaine</b>${barList(wd)}</div>
    <div class="card"><b>Moyens de paiement</b>${splitBar([['Espèces', c.cash, 1], ['Carte', c.cb, 2], ['Titres-restaurant', c.tr, 3]])}
      <b class="fsub">Répartition par taux de TVA</b>${splitBar([['10 % (repas, boissons sans alcool)', c.t10, 1], ['20 % (alcool)', c.t20, 2]])}</div>
  </div>
  <h3>Rentabilité</h3>
  <div class="card"><b>Où va l'argent des ventes, hors taxes</b>
    ${barList([['Ventes', c.ht, ''], ['Marchandises', c.goods, pct(c.goods, c.ht), 'neg'], ['Autres dépenses', c.other, pct(c.other, c.ht), 'neg'], ['Salaires et charges', c.pay, pct(c.pay, c.ht), 'neg'], ['Résultat estimé', c.net, c.ht ? Math.round(c.net / c.ht * 100) + ' % des ventes' : '', c.net < 0 ? 'loss' : 'gain']], 'wide')}
    <p class="small muted mb0">Estimation à partir des factures et salaires saisis : elle ne remplace pas la comptabilité. Les frais de lancement pèsent sur les premiers mois, et l'achat du fonds n'est pas compté.</p></div>
  ${finMarginHtml(D, c, sales)}
  <h3>Dépenses</h3>
  <div class="fgrid"><div class="card"><b>Par catégorie, hors taxes</b>${barList(cats)}</div>
    <div class="card"><b>Principaux fournisseurs, hors taxes</b>${barList(sup)}</div></div>
  <details class="sec"><summary><span>Tableau par mois</span></summary><div class="secbody"><div class="tablewrap"><table class="ftab"><thead><tr><th>Mois</th><th>Jours</th><th>Ventes TTC</th><th>Ventes HT</th><th>Achats HT</th><th>Marge brute</th><th>Salaires</th><th>Résultat estimé</th><th>TVA nette</th></tr></thead><tbody>
    ${months.map(m => { const x = finCalc(D, m); return `<tr><td>${monthName(m)}</td><td>${x.days.length}</td>${[x.ttc, x.ht, x.buyHt, x.ht - x.goods, x.pay, x.net, x.tvaC - x.tvaD].map(v => `<td>${eur(v, 2)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div></div></details>
  <details class="sec"><summary><span>Ventes jour par jour</span></summary><div class="secbody"><div class="tablewrap"><table class="ftab"><thead><tr><th>Jour</th><th>Z</th><th>TTC</th><th>Espèces</th><th>Carte</th><th>Titres-resto</th><th>TVA</th></tr></thead><tbody>
    ${c.days.map(d => `<tr><td>${fmtDay(d.d)}</td><td>${d.z || ''}</td>${[d.ttc, d.cash, d.cb, d.tr, d.tva].map(v => `<td>${eur(v, 2)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div></details>
  <p class="small muted">Chiffres préparés le ${D.madeAt ? fmtDT(D.madeAt) : '—'}${D.importedAt || (finAt && !D.counts) ? `, importés le ${fmtDT(toInput(new Date(D.importedAt || finAt)))}` : ''}.</p>
  ${finAccessHtml()}`;
};
function finAccessHtml() {
  return `<h3>Qui a accès à la compta</h3><div class="note"><span>Seules les personnes qui ont déjà l'accès peuvent le donner. Un administrateur sans accès ne voit pas cet onglet.</span></div>
  ${S.profiles.map(p => { const on = finAccess.includes(p.id), self = me && p.id === me.user_id; return `<div class="card item"><div class="body"><b>${esc(p.name)}</b> <span class="muted">· ${p.role === 'admin' ? 'Administrateur' : 'Équipier'}</span></div>
    ${on ? '<span class="pill ok">Accès compta</span>' : ''}${self ? '' : `<button class="btn sm ${on ? 'danger' : ''}" data-act="finGrant" data-id="${esc(p.id)}" data-on="${on ? 1 : ''}">${on ? 'Retirer' : 'Donner l\'accès'}</button>`}</div>`; }).join('')}`;
}

/* ---------- Actions ---------- */
function finValid(j) {
  const day = d => /^\d{4}-\d\d-\d\d$/.test(d), num = n => typeof n === 'number' && isFinite(n);
  return j && j.format === 'leclan-compta' && j.v === 1 && ['days', 'buys', 'pay', 'cash'].every(k => Array.isArray(j[k])) &&
    j.days.every(x => day(x.d) && ['ttc', 'cash', 'cb', 'tr', 'tva', 't10', 't20'].every(k => num(x[k]))) && j.buys.every(x => day(x.d) && ['ttc', 'ht', 'tva'].every(k => num(x[k]))) &&
    j.pay.every(x => /^\d{4}-\d\d$/.test(x.m) && num(x.total)) && j.cash.every(x => num(x.amt));
}
async function finImport(file) {
  let j; try { j = JSON.parse(await file.text()); } catch (e) {}
  if (!finValid(j)) return alert('Ce fichier n\'est pas un fichier de chiffres valide pour la compta.');
  const last = j.days.map(d => d.d).sort().pop();
  if (!confirm(`Remplacer les chiffres affichés par ceux de ce fichier ?\n\n${j.days.length} jours de vente${last ? `, jusqu'au ${fmtDay(last)}` : ''}\nVentes : ${eur(fsum(j.days, 'ttc'), 2)} TTC\nAchats : ${eur(fsum(j.buys, 'ht'), 2)} HT`)) return;
  try {
    await finWrite(old => ({ ...j, counts: old.counts || [], importedAt: new Date().toISOString() }));   // les comptages de caisse sont conservés
    finMonth = null; render(); toast('Chiffres mis à jour ✓');
  } catch (e) { alert('Import impossible : ' + e.message); }
}
Object.assign(actions, {
  finOpen() {
    if (!cl || !finOk) return;
    openForm({
      title: 'Ouvrir la compta', okLabel: 'Ouvrir',
      html: `<p class="flush">Compte : <b>${esc(cl.email)}</b></p>`,
      fields: [{ name: 'pw', label: 'Votre mot de passe', type: 'password', attrs: 'autocomplete="current-password" autofocus', required: true }],
      async submit(v, f) {
        try {
          const h = { apikey: CLOUD.key, 'Content-Type': 'application/json' };
          let r; try { r = await fetch(CLOUD.url + '/auth/v1/token?grant_type=password', { method: 'POST', headers: h, body: JSON.stringify({ email: cl.email, password: v.pw }) }); } catch (e) { throw new Error('Pas de connexion internet : la compta s\'ouvre uniquement en ligne.'); }
          if (!r.ok) throw await clErr(r);
          // Session ouverte juste pour vérifier le mot de passe : on la referme aussitôt.
          const t = (await r.json()).access_token; fetch(CLOUD.url + '/auth/v1/logout?scope=local', { method: 'POST', headers: { ...h, Authorization: 'Bearer ' + t } }).catch(() => {});
          await finLoad();
        } catch (e) { alert(e.message); f.pw.value = ''; return false; }
        setTimeout(render, 0);
      },
    });
  },
  finLock() { finClear(); render(); },
  finMonth(d) { finMonth = d.m; render(); },
  finCash(d) { finCash = !!d.on; render(); $('main').scrollTop = 0; if (finCash && matchMedia('(pointer:fine)').matches) $('#view [data-count]').focus(); },
  finCountClear() { if (!Object.values(finDraftGet().q).some(Boolean) || confirm('Effacer la saisie en cours ?')) { finDraft = null; render(); } },
  async finCountSave() {
    const d = finDraftGet(), q = Object.fromEntries(Object.entries(d.q).filter(([, n]) => n)), total = countSum(q, [...BILLS, ...COINS]);
    if (!total) return alert('Tapez d\'abord le nombre de billets et de pièces.');
    const btn = $('#countSave'); btn.disabled = true;
    const rec = { id: uid(), at: toInput(new Date()), by: me.name, q, total, fund: cents(d.fund), exp: finData.days.length ? Math.round(finTill(finData) * 100) : null };
    try { await finWrite(x => ({ ...x, importedAt: x.importedAt || (x.counts ? undefined : finAt || undefined), counts: [rec, ...(x.counts || [])].slice(0, 400) })); finDraft = null; render(); toast('Comptage enregistré ✓'); }
    catch (e) { btn.disabled = false; alert('Comptage non enregistré : ' + e.message); }
  },
  async finCountDel(d) {
    const x = (finData.counts || []).find(c => c.id === d.id); if (!x || !confirm(`Supprimer le comptage du ${fmtFull(x.at)} (${eur(x.total / 100, 2)}) ? Cette action est définitive.`)) return;
    try { await finWrite(y => ({ ...y, counts: (y.counts || []).filter(c => c.id !== d.id) })); render(); toast('Comptage supprimé'); } catch (e) { alert(e.message); }
  },
  async finGrant(d) {
    const p = S.profiles.find(x => x.id === d.id); if (!p || !finData) return;
    if (!confirm(d.on ? `Retirer l'accès à la compta à ${p.name} ?` : `Donner l'accès à la compta à ${p.name} ? Cette personne verra tous les chiffres et pourra donner l'accès à d'autres.`)) return;
    try {
      if (d.on) await clJson('/rest/v1/finance_access?user_id=eq.' + p.id, { method: 'DELETE' });
      else await clJson('/rest/v1/finance_access', { method: 'POST', body: JSON.stringify({ user_id: p.id, establishment_id: me.establishment_id, granted_by: me.user_id }), headers: { Prefer: 'return=minimal' } });
      finAccess = (await clJson('/rest/v1/finance_access?select=user_id')).map(x => x.user_id); render(); toast('Accès mis à jour ✓');
    } catch (e) { alert(e.message); }
  },
});

/* ---------- Événements ---------- */
document.addEventListener('change', ev => { if (ev.target.id === 'finFile' && ev.target.files[0]) { finImport(ev.target.files[0]); ev.target.value = ''; } });
document.addEventListener('input', ev => {
  const t = ev.target, c = t.dataset && t.dataset.count; if (!finData || !(c || t.id === 'countFund')) return;
  if (c) { t.value = t.value.replace(/\D/g, ''); finDraftGet().q[c] = Number(t.value); $('#cs' + c).textContent = eur(c * t.value / 100, 2); } else finDraftGet().fund = t.value;
  $('#countSum').innerHTML = finCountSummary();
});
document.addEventListener('focusin', ev => { if (ev.target.dataset && ev.target.dataset.count) ev.target.select(); });
document.addEventListener('keydown', ev => {   // Entrée et flèches : d'une ligne à l'autre
  const t = ev.target, step = { Enter: 1, ArrowDown: 1, ArrowUp: -1 }[ev.key]; if (!step || !(t.dataset && t.dataset.count || t.id === 'countFund')) return;
  const all = [...document.querySelectorAll('#view [data-count], #countFund, #countSave')], n = all[all.indexOf(t) + step]; ev.preventDefault(); if (n) n.focus();
});
['pointerdown', 'keydown'].forEach(t => document.addEventListener(t, finTouch));
(() => {   // bulle d'information des graphiques (souris, doigt ou clavier)
  const tip = document.createElement('div'); tip.id = 'tip'; tip.append(document.createElement('b'), document.createElement('span')); document.body.append(tip);
  const show = ev => {
    const el = ev.target.closest && ev.target.closest('[data-tip]'); tip.classList.toggle('show', !!el); if (!el) return;
    tip.children[0].textContent = el.dataset.tip; tip.children[1].textContent = el.dataset.tipl;
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, x = ev.clientX || r.left + r.width / 2;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px'; tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + 'px';
  };
  ['pointermove', 'pointerdown', 'focusin'].forEach(t => document.addEventListener(t, show));
  document.addEventListener('scroll', () => tip.classList.remove('show'), true);
})();
