'use strict';
/* Actions : températures, refroidissements, huiles */

Object.assign(actions, {
  tempTab(d) { ui.tempTab = d.k; render(); },
  newReading(d) {
    if (!needUser()) return;
    const e = S.equip.find(x => x.id === d.id); if (!e) return;
    openForm({
      title: 'Relevé : ' + e.name,
      html: `<p class="flush">Limite : <b>${limTxt(e)}</b></p><div id="tHint" class="note" hidden></div>`,
      fields: [
        { name: 'val', label: 'Température relevée (°C)', type: 'number', attrs: 'step="0.1" inputmode="decimal" autofocus', required: true },
        { name: 'action', label: 'Action corrective', hint: 'obligatoire si hors limite', type: 'textarea' }],
      onInput(f) {
        const h = $('#tHint'); if (f.val.value === '') { h.hidden = true; return; }
        const ok = eqOk(e, Number(f.val.value)); h.hidden = ok;
        if (!ok) h.textContent = `Hors limite (${limTxt(e)}) : indiquez l'action corrective (produits déplacés, appel du technicien, produits jetés…).`;
      },
      submit(v) {
        const val = Number(v.val), ok = eqOk(e, val);
        if (!ok && !v.action) { alert('Température hors limite : indiquez l\'action corrective.'); return false; }
        S.temps.push({ id: uid(), equipId: e.id, equipName: e.name, kind: e.kind, limit: e.limit, value: val, at: toInput(new Date()), by: S.currentUser, ok, action: v.action });
        commit(ok ? 'Relevé enregistré ✓' : 'Relevé enregistré : hors limite');
      },
    });
  },
  startCool() {
    if (!needUser()) return;
    openForm({ title: 'Démarrer un refroidissement', fields: [
      { name: 'product', label: 'Préparation', required: true, list: S.products.map(p => p.name) },
      { name: 'startTemp', label: 'Température de départ (°C)', type: 'number', value: 63, attrs: 'step="0.1" inputmode="decimal"', required: true, half: true },
      { name: 'startAt', label: 'Heure de début', type: 'datetime-local', value: toInput(new Date()), required: true, half: true }],
      submit(v) { S.cooling.push({ id: uid(), product: v.product, startTemp: Number(v.startTemp), startAt: v.startAt, by: S.currentUser, status: 'running' }); commit('Refroidissement démarré ✓'); } });
  },
  endCool(d) {
    if (!needUser()) return;
    const c = S.cooling.find(x => x.id === d.id); if (!c) return;
    openForm({
      title: 'Terminer : ' + c.product,
      html: `<p class="flush">Début : <b>${fmtDT(c.startAt)}</b> à ${fmtQ(c.startTemp)} °C. Objectif : ≤ ${COOL_END_MAX} °C en ${COOL_MAX_MIN / 60} h maximum.</p>`,
      fields: [
        { name: 'endTemp', label: 'Température finale (°C)', type: 'number', attrs: 'step="0.1" inputmode="decimal" autofocus', required: true, half: true },
        { name: 'endAt', label: 'Heure de fin', type: 'datetime-local', value: toInput(new Date()), required: true, half: true },
        { name: 'action', label: 'Action corrective', hint: 'obligatoire si l\'objectif n\'est pas atteint', type: 'textarea' }],
      submit(v) {
        if (v.endAt < c.startAt) { alert('L\'heure de fin est avant le début.'); return false; }
        const m = mins(c.startAt, v.endAt), t = Number(v.endTemp), ok = t <= COOL_END_MAX && m <= COOL_MAX_MIN;
        if (!ok && !v.action) { alert('Objectif non atteint : indiquez l\'action corrective (produit jeté, remis à refroidir…).'); return false; }
        Object.assign(c, { status: 'done', endAt: v.endAt, endTemp: t, minutes: m, ok, action: v.action, endBy: S.currentUser });
        commit(ok ? 'Refroidissement conforme ✓' : 'Refroidissement noté non conforme');
      } });
  },
  newOil() {
    if (!needUser()) return;
    const fryers = [...new Set(S.oil.map(o => o.fryer))];
    openForm({
      title: 'Contrôle de l\'huile de friture', html: '<div id="oHint" class="note" hidden></div>',
      fields: [
        { name: 'fryer', label: 'Friteuse', value: fryers[fryers.length - 1] || 'Friteuse 1', required: true, list: fryers, half: true },
        { name: 'polar', label: 'Composés polaires (%)', hint: 'testeur', type: 'number', attrs: 'min="0" max="100" step="0.5" inputmode="decimal"', half: true },
        { name: 'action', label: 'Décision', type: 'select', options: OIL_ACTIONS, value: OIL_ACTIONS[0] }],
      onInput(f, ev) {
        const p = Number(f.polar.value), has = f.polar.value !== '';
        if (ev.target.name === 'polar' && has) f.action.value = p > 25 ? OIL_ACTIONS[2] : p >= 20 ? OIL_ACTIONS[1] : OIL_ACTIONS[0];
        const h = $('#oHint'); h.hidden = !(has && p >= 20);
        if (!h.hidden) h.textContent = p > 25 ? 'Au-delà de 25 % : l\'huile doit être changée.' : 'Entre 20 et 25 % : huile dégradée, à surveiller de près.';
      },
      submit(v) {
        if (v.polar === '' && v.action !== OIL_ACTIONS[2]) { alert('Indiquez le taux de composés polaires (ou choisissez « Huile changée »).'); return false; }
        if (v.polar !== '' && Number(v.polar) > 25 && v.action !== OIL_ACTIONS[2]) { alert('Au-delà de 25 % de composés polaires, l\'huile doit être changée.'); return false; }
        S.oil.push({ id: uid(), fryer: v.fryer, polar: v.polar === '' ? '' : Number(v.polar), action: v.action, at: toInput(new Date()), by: S.currentUser });
        commit('Contrôle enregistré ✓');
      } });
  },
});