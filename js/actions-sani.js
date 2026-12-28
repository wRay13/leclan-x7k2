'use strict';
/* Actions : alertes et rappels, nuisibles, formation à l'hygiène, seuils réglementaires */

const RECALL_SOURCES = ['Site RappelConso', 'Fournisseur', 'DDPP / autorité', 'Constat interne'];
const RECALL_ACTIONS = ['Retiré de la vente et mis de côté', 'Jeté', 'Retourné au fournisseur', 'Aucun produit concerné en stock'];
const PEST_TYPES = ['Passage préventif du prestataire', 'Traitement', 'Constat de nuisible'];

// Seuils de température à réception de l'arrêté du 21 décembre 2009 (indicatifs, à valider avec votre plan de maîtrise sanitaire).
const REG_RULES = [['Viande hachée', 'max', 2], ['Préparation de viande', 'max', 4], ['Abats', 'max', 3], ['Volaille, lapin', 'max', 4], ['Poisson frais (glace fondante)', 'max', 2]];

Object.assign(actions, {
  saniTab(d) { ui.saniTab = d.k; render(); },
  newRecall() {
    if (!needUser()) return;
    openForm({
      title: 'Noter une alerte ou un rappel',
      html: '<p class="small muted flush">Gardez la trace de ce que vous avez fait, même si aucun produit n\'est concerné.</p>',
      fields: [
        { name: 'product', label: 'Produit concerné', required: true, list: [...new Set(S.receptions.map(r => r.product))].slice(-80) },
        { name: 'lot', label: 'N° de lot', half: true },
        { name: 'supplier', label: 'Fournisseur', list: S.suppliers, half: true },
        { name: 'source', label: 'Origine de l\'alerte', type: 'select', options: RECALL_SOURCES, half: true },
        { name: 'action', label: 'Mesure prise', type: 'select', options: RECALL_ACTIONS, half: true },
        { name: 'informed', label: 'Autorités prévenues (DDPP)', type: 'select', options: ['Non', 'Oui', 'Sans objet'], value: 'Sans objet' },
        { name: 'note', label: 'Remarque', hint: 'facultatif', type: 'textarea' }],
      submit(v) {
        S.recalls.push({ id: uid(), at: toInput(new Date()), product: v.product, lot: v.lot, supplier: v.supplier, source: v.source, action: v.action, informed: v.informed, note: v.note, by: S.currentUser });
        commit('Alerte enregistrée ✓');
      } });
  },
  newPest() {
    if (!needUser()) return;
    openForm({
      title: 'Lutte contre les nuisibles',
      fields: [
        { name: 'type', label: 'Type', type: 'select', options: PEST_TYPES, half: true },
        { name: 'provider', label: 'Prestataire', hint: 'société de dératisation', list: [...new Set(S.pests.map(p => p.provider).filter(Boolean))], half: true },
        { name: 'finding', label: 'Constat', hint: 'vide = rien à signaler', type: 'textarea' },
        { name: 'action', label: 'Action menée', hint: 'facultatif' },
        { name: 'photo', label: 'Photo du bon d\'intervention', hint: 'facultatif', type: 'photo' }],
      async submit(v, f) {
        if (v.type === 'Constat de nuisible' && !v.finding) { alert('Décrivez le constat (où, quoi).'); return false; }
        let photoId = '';
        const file = f.photo.files[0];
        if (file) { try { photoId = uid(); await idb.set('photos', photoId, await fileToJpeg(file)); } catch (e) { photoId = ''; alert('La photo n\'a pas pu être enregistrée : ' + e.message); } }
        S.pests.push({ id: uid(), at: toInput(new Date()), type: v.type, provider: v.provider, finding: v.finding, action: v.action, photoId, by: S.currentUser });
        commit('Passage enregistré ✓');
      } });
  },
  editTraining(d) {
    const p = S.profiles.find(x => x.id === d.id); if (!p) return;
    const h = p.hyg || {};
    openForm({
      title: 'Formation hygiène : ' + p.name,
      html: '<p class="small muted flush">Formation à l\'hygiène alimentaire adaptée à la restauration commerciale (14 h). Les titulaires de nombreux diplômes de cuisine en sont dispensés. Videz la date si la personne n\'est pas formée.</p>',
      fields: [
        { name: 'date', label: 'Date de l\'attestation ou du diplôme', type: 'date', value: h.date || '', half: true },
        { name: 'org', label: 'Organisme ou diplôme', value: h.org || '', half: true },
        { name: 'num', label: 'N° d\'attestation', hint: 'facultatif', value: h.num || '' }],
      submit(v) { if (v.date) p.hyg = { date: v.date, org: v.org, num: v.num }; else delete p.hyg; commit('Formation enregistrée ✓'); } });
  },
  addRegRules() {
    const have = new Set(S.tempRules.map(r => r.name.toLowerCase()));
    const add = REG_RULES.filter(([n]) => !have.has(n.toLowerCase()));
    if (!add.length) return toast('Ces seuils sont déjà dans la liste');
    if (!confirm(`Ajouter ${add.length} seuil(s) de l'arrêté du 21 décembre 2009 ?\n\n` + add.map(([n, , l]) => `· ${n} : ≤ ${l} °C`).join('\n') + '\n\nIndicatif : à valider avec votre plan de maîtrise sanitaire.')) return;
    add.forEach(([name, type, limit]) => S.tempRules.push({ id: uid(), name, type, limit }));
    commit('Seuils ajoutés ✓');
  },
});
