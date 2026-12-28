'use strict';
/* Actions : réglages (établissement, listes, mise en service) */

Object.assign(actions, {
  rename() { openForm({ title: 'Nom de l\'établissement', fields: [{ name: 'name', label: 'Nom', value: S.name, required: true }], submit(v) { S.name = v.name; commit(); } }); },

  delSupplier(d) { S.suppliers = S.suppliers.filter(n => n !== d.id); commit(); },
  editProduct(d) {
    const p = S.products.find(x => x.id === d.id);
    openForm({ title: p ? 'Modifier le produit' : 'Nouveau produit', fields: [
      { name: 'name', label: 'Nom', value: p ? p.name : '', required: true },
      { name: 'days', label: 'Durée de conservation (jours)', type: 'number', value: p ? p.days : 3, attrs: 'min="0" step="1" inputmode="numeric"', required: true }],
      submit(v) { if (p) Object.assign(p, { name: v.name, days: Number(v.days) }); else S.products.push({ id: uid(), name: v.name, days: Number(v.days) }); commit(); } });
  },
  delProduct(d) { if (!confirm('Retirer ce produit de la liste ?')) return; S.products = S.products.filter(x => x.id !== d.id); commit(); },
  editTask(d) {
    const t = S.tasks.find(x => x.id === d.id);
    openForm({ title: t ? 'Modifier la tâche' : 'Nouvelle tâche de nettoyage', fields: [
      { name: 'name', label: 'Tâche', value: t ? t.name : '', required: true },
      { name: 'zone', label: 'Zone', value: t ? t.zone : 'Cuisine', required: true, list: [...new Set(S.tasks.map(x => x.zone))], half: true },
      { name: 'freq', label: 'Fréquence', type: 'select', options: Object.entries(FREQ), value: t ? t.freq : 'daily', half: true }],
      submit(v) { if (t) Object.assign(t, v); else S.tasks.push({ id: uid(), ...v }); commit(); } });
  },
  delTask(d) { if (!confirm('Retirer cette tâche ? L\'historique reste au registre.')) return; S.tasks = S.tasks.filter(x => x.id !== d.id); commit(); },

  async resetTest() {
    if (!isAdmin() || S.golive) return;
    if (!confirm('Effacer TOUS les enregistrements de test (étiquettes et photos, datations, réceptions, températures, refroidissements, huiles, nettoyages) ?\n\nLes profils, produits, tâches, équipements et plats sont conservés.\nCette action est définitive et ce bouton disparaîtra ensuite.')) return;
    const withStock = confirm('Effacer aussi les articles de stock et leurs mouvements ?\n\nOK = oui, les effacer\nAnnuler = non, les garder');
    if ((prompt('Pour confirmer, tapez EFFACER') || '').trim().toUpperCase() !== 'EFFACER') return toast('Effacement annulé', true);
    for (const k of REG_KEYS) S[k] = [];
    if (withStock) { S.stock = []; S.moves = []; }
    S.born = {}; S.audit = []; S.golive = ymd(new Date());
    await idb.clear('photos');
    commit('Données de test effacées');
  },

  editEquip(d) {
    const e = S.equip.find(x => x.id === d.id);
    openForm({ title: e ? 'Modifier l\'équipement' : 'Nouvel équipement', fields: [
      { name: 'name', label: 'Nom', value: e ? e.name : '', required: true },
      { name: 'kind', label: 'Type', type: 'select', options: Object.entries(EQ_KIND), value: e ? e.kind : 'cold', half: true },
      { name: 'limit', label: 'Limite (°C)', hint: 'maximum pour le froid, minimum pour le chaud', type: 'number', value: e ? e.limit : 4, attrs: 'step="0.5" inputmode="decimal"', required: true, half: true }],
      submit(v) { const o = { name: v.name, kind: v.kind, limit: Number(v.limit) }; if (e) Object.assign(e, o); else S.equip.push({ id: uid(), ...o }); commit(); } });
  },
  delEquip(d) { if (!confirm('Retirer cet équipement ? Les relevés restent au registre.')) return; S.equip = S.equip.filter(x => x.id !== d.id); commit(); },
  editRule(d) {
    const r = S.tempRules.find(x => x.id === d.id);
    openForm({ title: r ? 'Modifier le seuil' : 'Nouveau seuil de température', fields: [
      { name: 'name', label: 'Catégorie de produit', value: r ? r.name : '', required: true },
      { name: 'type', label: 'Type de limite', type: 'select', options: [['max', 'Maximum'], ['min', 'Minimum'], ['none', 'Pas de contrôle']], value: r ? r.type : 'max', half: true },
      { name: 'limit', label: 'Limite (°C)', type: 'number', value: r ? r.limit : 4, attrs: 'step="0.5" inputmode="decimal"', half: true }],
      submit(v) { const o = { name: v.name, type: v.type, limit: Number(v.limit) || 0 }; if (r) Object.assign(r, o); else S.tempRules.push({ id: uid(), ...o }); commit(); } });
  },
  delRule(d) { if (!confirm('Retirer ce seuil ?')) return; S.tempRules = S.tempRules.filter(x => x.id !== d.id); commit(); },
});