'use strict';
/* Actions : datation */

Object.assign(actions, {
  newDlc(d) {
    if (!needUser()) return;
    const p = S.products.find(x => x.id === d.p), now = toInput(new Date()), days = p ? p.days : 3;
    const lots = [...new Set(S.receptions.slice(-60).reverse().filter(r => r.lot).map(r => r.lot))];
    openForm({
      title: 'Dater un produit',
      fields: [
        { name: 'product', label: 'Produit', value: p ? p.name : '', required: true, list: S.products.map(x => x.name) },
        { name: 'type', label: 'Opération', type: 'select', options: TYPES, value: p && /décongel/i.test(p.name) ? 'Décongélation' : 'Ouverture', half: true },
        { name: 'madeAt', label: 'Date et heure', type: 'datetime-local', value: now, required: true, half: true },
        { name: 'dur', label: 'Durée de conservation', type: 'number', value: days, attrs: 'min="0" step="1" inputmode="numeric"', required: true, half: true },
        { name: 'unit', label: 'Unité', type: 'select', options: [['j', 'jours'], ['h', 'heures']], value: 'j', half: true },
        { name: 'expiresAt', label: 'À consommer jusqu\'au', type: 'datetime-local', value: computeExp(now, days, 'j'), required: true },
        { name: 'lot', label: 'N° de lot d\'origine', hint: 'facultatif', list: lots, half: true },
        { name: 'note', label: 'Remarque', hint: 'facultatif', half: true },
      ],
      onInput(f, ev) {
        const n = ev.target.name;
        if (n === 'product') { const m = S.products.find(x => x.name === f.product.value); if (m) { f.dur.value = m.days; f.unit.value = 'j'; } }
        if (['product', 'madeAt', 'dur', 'unit'].includes(n)) f.expiresAt.value = computeExp(f.madeAt.value, Number(f.dur.value), f.unit.value);
      },
      submit(v) {
        if (v.expiresAt < v.madeAt) { alert('La date limite est avant la date de l\'opération.'); return false; }
        S.dlc.push({ id: uid(), product: v.product, type: v.type, madeAt: v.madeAt, expiresAt: v.expiresAt, lot: v.lot, note: v.note, by: S.currentUser, status: 'active' });
        commit('Produit daté ✓');
      },
    });
  },
  closeDlc(d) {
    if (!needUser()) return;
    const e = S.dlc.find(x => x.id === d.id); if (!e) return;
    const fin = note => { Object.assign(e, { status: d.st, closedAt: toInput(new Date()), closedBy: S.currentUser, closeNote: note || '' }); commit(d.st === 'used' ? 'Produit terminé' : 'Produit jeté, noté au registre'); };
    if (d.st === 'used') return fin();
    openForm({ title: `Jeter : ${e.product}`, fields: [{ name: 'note', label: 'Motif', value: dlcStatus(e) === 'expired' ? 'Date dépassée' : '', list: ['Date dépassée', 'Aspect / odeur', 'Rupture de la chaîne du froid', 'Erreur de préparation'] }], okLabel: 'Confirmer', submit(v) { fin(v.note); } });
  },
});