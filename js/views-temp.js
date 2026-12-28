'use strict';
/* Vues : températures, refroidissements, huiles */

function tempAlerts() {
  const out = [];
  S.equip.forEach(e => {
    const l = lastTemp(e);
    if (l && !l.ok) out.push(`<div class="card expired"><div class="item"><div class="body"><div class="title">${esc(e.name)} : température hors limite</div>
      <div class="small muted">Dernier relevé ${fmtDT(l.at)} par ${esc(l.by)} : <b>${fmtQ(l.value)} °C</b> (limite ${limTxt(e)})${l.action ? ' · ' + esc(l.action) : ''}</div></div>
      <button class="btn sm" data-act="go" data-v="temp">${ic('thermo')} Voir</button></div></div>`);
  });
  S.cooling.filter(c => c.status === 'running' && mins(c.startAt, new Date()) > COOL_MAX_MIN).forEach(c => {
    out.push(`<div class="card expired"><div class="item"><div class="body"><div class="title">Refroidissement en cours depuis plus de 2 h : ${esc(c.product)}</div>
      <div class="small muted">Début ${fmtDT(c.startAt)} à ${fmtQ(c.startTemp)} °C · par ${esc(c.by)}</div></div>
      <button class="btn sm ok" data-act="endCool" data-id="${c.id}">${ic('check')} Terminer</button></div></div>`);
  });
  return out;
}

function tempEq() {
  const today = ymd(new Date());
  if (!S.equip.length) return '<div class="card empty">Aucun équipement. L\'administrateur en ajoute dans Réglages.</div>';
  return '<h3>Relevé des équipements</h3>' + S.equip.map(e => {
    const l = lastTemp(e), td = l && l.at.slice(0, 10) === today, st = !l ? 'soon' : !l.ok ? 'expired' : td ? 'ok' : 'soon';
    return `<div class="card ${st}"><div class="item"><div class="body"><div class="title">${esc(e.name)} <span class="muted small">· ${EQ_KIND[e.kind]} ${limTxt(e)}</span></div>
      ${l ? `<div><b class="big-num">${fmtQ(l.value)} °C</b> <span class="pill ${l.ok ? 'ok' : 'expired'}">${l.ok ? 'Conforme' : 'Hors limite'}</span> ${td ? '' : '<span class="pill soon">Pas de relevé aujourd\'hui</span>'}</div>
      <div class="small muted">Dernier relevé ${fmtDT(l.at)} par ${esc(l.by)}${l.action ? ' · ' + esc(l.action) : ''}</div>` : '<div><span class="pill soon">Aucun relevé</span></div>'}</div>
      <button class="btn pri" data-act="newReading" data-id="${e.id}">${ic('thermo')} Relever</button></div></div>`;
  }).join('');
}
function tempCool() {
  const run = S.cooling.filter(c => c.status === 'running').sort((a, b) => a.startAt.localeCompare(b.startAt));
  const done = S.cooling.filter(c => c.status === 'done').sort((a, b) => b.endAt.localeCompare(a.endAt)).slice(0, 15);
  return `<div class="row spread"><h3>Refroidissements en cours</h3><button class="btn pri" data-act="startCool">${ic('plus')} Démarrer un refroidissement</button></div>
    <div class="note">Repère courant : passer de +63 °C à +10 °C en moins de 2 heures. À valider selon votre plan de maîtrise sanitaire.</div>
    ${run.length ? run.map(c => {
      const m = mins(c.startAt, new Date()), st = m > COOL_MAX_MIN ? 'expired' : m > 90 ? 'today' : 'ok';
      return `<div class="card ${st}"><div class="item"><div class="body"><div class="title">${esc(c.product)}</div>
        <div class="small muted">Début ${fmtDT(c.startAt)} à ${fmtQ(c.startTemp)} °C · par ${esc(c.by)}</div>
        <div><b>${hm(m)}</b> <span class="pill ${st}">${m > COOL_MAX_MIN ? 'Plus de 2 h' : 'En cours'}</span></div></div>
        <button class="btn ok" data-act="endCool" data-id="${c.id}">${ic('check')} Terminer</button></div></div>`;
    }).join('') : '<div class="card empty">Aucun refroidissement en cours.</div>'}
    <h3>Derniers refroidissements terminés</h3>
    ${done.length ? done.map(c => `<div class="card ${c.ok ? 'ok' : 'expired'}"><div class="item"><div class="body"><div class="title">${esc(c.product)}</div>
      <div class="small muted">${fmtDT(c.startAt)} (${fmtQ(c.startTemp)} °C) → ${fmtDT(c.endAt)} (${fmtQ(c.endTemp)} °C) · ${hm(c.minutes)}${c.action ? ' · ' + esc(c.action) : ''}</div></div>
      <span class="pill ${c.ok ? 'ok' : 'expired'}">${c.ok ? 'Conforme' : 'Non conforme'}</span></div></div>`).join('') : '<div class="card empty">Aucun refroidissement terminé.</div>'}`;
}
function tempOil() {
  const ls = S.oil.slice().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20), has = o => o.polar !== '' && o.polar != null;
  return `<div class="row spread"><h3>Contrôle des huiles de friture</h3><button class="btn pri" data-act="newOil">${ic('plus')} Nouveau contrôle</button></div>
    <div class="note">Une huile dont le taux de composés polaires dépasse 25 % doit être changée. Entre 20 et 25 %, elle est dégradée : à surveiller de près.</div>
    ${ls.length ? ls.map(o => `<div class="card ${has(o) ? polarSt(Number(o.polar)) : 'ok'}"><div class="item"><div class="body">
      <div class="title">${esc(o.fryer)} · ${has(o) ? fmtQ(o.polar) + ' % de composés polaires' : 'Changement sans mesure'}</div>
      <div class="small muted">${fmtDT(o.at)} par ${esc(o.by)} · ${esc(o.action)}</div></div>
      ${has(o) ? `<span class="pill ${polarSt(Number(o.polar))}">${Number(o.polar) > 25 ? 'À changer' : Number(o.polar) >= 20 ? 'Dégradée' : 'Correcte'}</span>` : ''}</div></div>`).join('') : '<div class="card empty">Aucun contrôle enregistré.</div>'}`;
}
views.temp = function () {
  const tabs = [['eq', 'Équipements'], ['cool', 'Refroidissement'], ['oil', 'Huile de friture']];
  return `<h2>Températures et contrôles</h2>
    <div class="row mb-s">${tabs.map(([k, l]) => `<button class="chip ${ui.tempTab === k ? 'on' : ''}" data-act="tempTab" data-k="${k}">${l}</button>`).join('')}</div>`
    + ({ eq: tempEq, cool: tempCool, oil: tempOil }[ui.tempTab] || tempEq)();
};