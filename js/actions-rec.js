'use strict';
/* Actions : réception de marchandises */

function recIssues(rule, temp, dlcType, dlc) {
  const m = [];
  if (rule && temp !== '' && !ruleOk(rule, Number(temp))) m.push(`température ${fmtQ(temp)} °C hors limite (${ruleTxt(rule)})`);
  if (dlc && dlc < ymd(new Date())) m.push(`${dlcType} dépassée (${fmtDay(dlc)})`);
  return m;
}

Object.assign(actions, {
  newRec() {
    if (!needUser()) return;
    const rules = S.tempRules;
    openForm({
      title: 'Nouvelle réception',
      html: '<div id="rHint" class="note" hidden></div>',
      fields: [
        { name: 'supplier', label: 'Fournisseur', required: true, list: S.suppliers, half: true },
        { name: 'product', label: 'Produit', required: true, list: [...new Set(S.receptions.map(r => r.product))].slice(-80), half: true },
        { name: 'lot', label: 'N° de lot', half: true },
        { name: 'qty', label: 'Quantité', hint: 'ex. 5 kg, 2 colis', half: true },
        { name: 'dlcType', label: 'Type de date', type: 'select', options: ['DLC', 'DDM'], value: 'DLC', half: true },
        { name: 'dlc', label: 'Date limite', type: 'date', half: true },
        ...(rules.length ? [{ name: 'tcat', label: 'Catégorie de température', type: 'select', options: rules.map(r => [r.id, `${r.name} (${ruleTxt(r)})`]), value: rules[0].id }] : []),
        { name: 'temp', label: 'Température à réception (°C)', hint: 'produits frais / surgelés', type: 'number', attrs: 'step="0.1" inputmode="decimal"', half: true },
        { name: 'conform', label: 'Contrôle', type: 'select', options: [['1', 'Conforme'], ['0', 'Non conforme']], value: '1', half: true },
        { name: 'action', label: 'Anomalie et action corrective', hint: 'obligatoire si non conforme (ex. colis refusé)', type: 'textarea' },
        { name: 'photo', label: 'Photo de l\'étiquette', hint: 'facultatif', type: 'photo' },
      ],
      onInput(f) {
        const r = f.tcat && rules.find(x => x.id === f.tcat.value), msgs = recIssues(r, f.temp.value, f.dlcType.value, f.dlc.value);
        const h = $('#rHint'), prev = f.dataset.auto || '';
        if (msgs.length) {
          const auto = 'Non-conformité : ' + msgs.join(' ; ') + '. Action : ';
          h.hidden = false; h.textContent = 'Non-conformité détectée : ' + msgs.join(' ; ') + '. Le produit doit être refusé ou isolé.';
          f.conform.value = '0'; if (!f.action.value || f.action.value === prev) f.action.value = auto; f.dataset.auto = auto;
        } else {
          h.hidden = true;
          if (prev && f.action.value === prev) { f.action.value = ''; f.conform.value = '1'; }
          f.dataset.auto = '';
        }
      },
      async submit(v, f) {
        const r = rules.find(x => x.id === v.tcat), msgs = recIssues(r, v.temp, v.dlcType, v.dlc);
        if (v.conform === '0' && (!v.action || /Action :\s*$/.test(v.action))) { alert('Indiquez l\'anomalie et l\'action corrective.'); return false; }
        if (v.conform === '1' && msgs.length && !confirm('Attention : ' + msgs.join(' ; ') + '.\nEnregistrer quand même comme CONFORME ?')) return false;
        let photoId = '';
        const file = f.photo.files[0];
        if (file) { try { photoId = uid(); await idb.set('photos', photoId, await fileToJpeg(file)); } catch (e) { photoId = ''; alert('La photo n\'a pas pu être enregistrée : ' + e.message); } }
        S.receptions.push({ id: uid(), at: toInput(new Date()), supplier: v.supplier, product: v.product, lot: v.lot, qty: v.qty, dlcType: v.dlcType, dlc: v.dlc, temp: v.temp,
          tcat: r ? r.name : '', tlimit: r ? ruleTxt(r) : '', conform: v.conform === '1', action: v.action, photoId, by: S.currentUser });
        if (!S.suppliers.includes(v.supplier)) S.suppliers.push(v.supplier);
        commit('Réception enregistrée ✓');
      },
    });
  },
});