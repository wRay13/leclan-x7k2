'use strict';
/* Vues : alertes et rappels, nuisibles, contrôle de conformité réglementaire */

/* ---------- Écran « Sanitaire » ---------- */
function saniRecall() {
  const ls = S.recalls.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50);
  return `<div class="row spread"><h3>Alertes, retraits et rappels</h3><button class="btn pri" data-act="newRecall">${ic('plus')} Noter une alerte</button></div>
    <div class="note">${ic('shield')}<span>Un produit est rappelé (site RappelConso, fournisseur, DDPP) ? Retirez-le de la vente et du stock, notez-le ici avec son lot, et prévenez la DDPP s'il peut nuire à la santé du client (règlement (CE) n° 178/2002, art. 19).</span></div>
    ${ls.length ? ls.map(r => `<div class="card ${r.action === 'Aucun produit concerné en stock' ? 'ok' : 'today'}"><div class="item"><div class="body">
      <div class="title">${esc(r.product)}${r.lot ? ` <span class="muted small">· lot ${esc(r.lot)}</span>` : ''}</div>
      <div>${esc(r.action)} <span class="pill soon">${esc(r.source)}</span> <span class="pill ${r.informed === 'Oui' ? 'ok' : 'view'}">Autorités prévenues : ${esc(r.informed)}</span></div>
      <div class="small muted">${fmtDT(r.at)} par ${esc(r.by)}${r.supplier ? ' · ' + esc(r.supplier) : ''}${r.note ? ' · ' + esc(r.note) : ''}</div></div></div></div>`).join('')
      : '<div class="card empty">Aucune alerte enregistrée.</div>'}`;
}
function saniPest() {
  const ls = S.pests.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50);
  return `<div class="row spread"><h3>Lutte contre les nuisibles</h3><button class="btn pri" data-act="newPest">${ic('plus')} Noter un passage ou un constat</button></div>
    <div class="note">${ic('shield')}<span>Notez chaque passage du prestataire (dératisation, désinsectisation) ou chaque constat (traces, insectes) et gardez le bon d'intervention : photographiez-le ici.</span></div>
    ${ls.length ? ls.map(r => `<div class="card ${r.type === 'Constat de nuisible' ? 'expired' : 'ok'}"><div class="item"><div class="body">
      <div class="title">${esc(r.type)}${r.provider ? ` <span class="muted small">· ${esc(r.provider)}</span>` : ''}</div>
      <div>${esc(r.finding || 'Rien à signaler')}${r.action ? ' · ' + esc(r.action) : ''}</div>
      <div class="small muted">${fmtDT(r.at)} par ${esc(r.by)}</div></div>
      ${r.photoId ? `<button class="btn sm" data-act="photo" data-id="${r.photoId}">${ic('image')} Bon</button>` : ''}</div></div>`).join('')
      : '<div class="card empty">Aucun passage enregistré.</div>'}`;
}
views.sani = function () {
  const tabs = [['recall', 'Alertes et rappels'], ['pest', 'Nuisibles']];
  return `<h2>Sanitaire</h2>
    <div class="row mb-s">${tabs.map(([k, l]) => `<button class="chip ${ui.saniTab === k ? 'on' : ''}" data-act="saniTab" data-k="${k}">${l}</button>`).join('')}</div>`
    + (ui.saniTab === 'pest' ? saniPest : saniRecall)();
};

/* ---------- Conformité réglementaire (Réglages, administrateur) ---------- */
// Repères indicatifs : ils ne remplacent ni le plan de maîtrise sanitaire ni l'avis de la DDPP.
function conformite() {
  const now = new Date(), today = ymd(now), day = n => ymd(addDays(now, -n));
  const trained = S.profiles.filter(p => p.hyg && p.hyg.date);
  const eqDone = S.equip.filter(e => S.temps.some(t => t.equipId === e.id && t.at.slice(0, 10) === today)).length;
  const daily = S.tasks.filter(t => t.freq === 'daily'), dailyDone = daily.filter(t => taskLog(t)).length;
  const recent = S.receptions.filter(r => r.at.slice(0, 10) >= day(30)).length;
  const lastPest = S.pests.map(p => p.at).sort().pop();
  const items = [
    { ok: trained.length > 0, label: 'Formation à l\'hygiène alimentaire', ref: 'Code rural L. 233-4, décret n° 2011-731 : au moins une personne formée (14 h) par établissement',
      detail: trained.length ? trained.map(p => p.name).join(', ') : 'Personne n\'est déclaré : renseignez-le dans Profils → Formation.' },
    { ok: S.dishes.length > 0, label: 'Information sur les allergènes', ref: 'Règlement (UE) n° 1169/2011, art. 44 : information écrite et à disposition des clients',
      detail: S.dishes.length ? `${S.dishes.length} plat(s) déclaré(s). Pensez à imprimer le tableau à jour.` : 'Aucun plat déclaré dans Allergènes.' },
    { ok: S.equip.length > 0 && eqDone === S.equip.length, label: 'Températures des frigos et congélateurs', ref: 'Arrêté du 21 décembre 2009 (températures de conservation)',
      detail: `${eqDone} / ${S.equip.length} relevé(s) aujourd'hui.` },
    { ok: daily.length > 0 && dailyDone === daily.length, label: 'Plan de nettoyage du jour', ref: 'Règlement (CE) n° 852/2004 (plan de maîtrise sanitaire)',
      detail: `${dailyDone} / ${daily.length} tâche(s) quotidienne(s) faites.` },
    { ok: recent > 0, label: 'Traçabilité des réceptions', ref: 'Règlement (CE) n° 178/2002, art. 18 : fournisseur, produit, lot, date',
      detail: `${recent} réception(s) enregistrée(s) ces 30 derniers jours.` },
    { ok: !!lastPest && lastPest.slice(0, 10) >= day(365), label: 'Lutte contre les nuisibles', ref: 'Règlement (CE) n° 852/2004 ; conservez les bons d\'intervention du prestataire',
      detail: lastPest ? `Dernier passage noté le ${fmtDay(lastPest)}.` : 'Aucun passage noté dans Sanitaire → Nuisibles.' },
    { ok: !!S.lastBackup && S.lastBackup >= day(clLinked ? 30 : 7), label: 'Sauvegarde des registres', ref: 'Les enregistrements doivent rester disponibles pour un contrôle',
      detail: S.lastBackup ? `Dernière sauvegarde le ${fmtDay(S.lastBackup)}.` : 'Jamais sauvegardé.' },
  ];
  const nOk = items.filter(i => i.ok).length;
  const html = `<div class="note">${ic('shield')}<span>Repères indicatifs tirés de la réglementation française et européenne. Ils ne remplacent ni votre plan de maîtrise sanitaire, ni l'avis de la DDPP.</span></div>`
    + items.map(i => `<div class="card item"><div class="body"><b>${i.label}</b> <span class="pill ${i.ok ? 'ok' : 'today'}">${i.ok ? 'En règle' : 'À faire'}</span>
      <div class="small">${esc(i.detail)}</div><div class="small muted">${i.ref}</div></div></div>`).join('')
    + `<p class="small muted mb0">Autres repères : refroidissement de +63 °C à +10 °C en moins de 2 h (arrêté du 21/12/2009) ; huile de friture changée au-delà de 25 % de composés polaires (décret n° 2008-184).</p>`;
  return { badge: `${nOk}/${items.length}`, html };
}
