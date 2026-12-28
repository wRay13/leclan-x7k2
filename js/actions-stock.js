'use strict';
/* Actions : stock */

Object.assign(actions, {
  stockCat(d) { ui.stockCat = d.c; render(); },
  newStock() {
    if (!needUser()) return;
    openForm({ title: 'Nouvel article en stock', fields: [
      { name: 'name', label: 'Article', required: true },
      { name: 'cat', label: 'Catégorie', list: [...new Set([...S.stock.map(a => a.cat).filter(Boolean), 'Frais', 'Épicerie', 'Surgelés', 'Boissons', 'Emballages', 'Entretien'])], half: true },
      { name: 'unit', label: 'Unité', value: 'kg', required: true, list: ['kg', 'g', 'L', 'pièce', 'colis', 'bouteille', 'boîte', 'sachet'], half: true },
      { name: 'qty', label: 'Quantité en stock', type: 'number', value: 0, attrs: 'min="0" step="any" inputmode="decimal"', required: true, half: true },
      { name: 'min', label: 'Seuil d\'alerte', hint: '0 = aucun', type: 'number', value: 0, attrs: 'min="0" step="any" inputmode="decimal"', half: true }],
      submit(v) {
        if (S.stock.some(a => a.name.toLowerCase() === v.name.toLowerCase())) { alert('Cet article existe déjà.'); return false; }
        const a = { id: uid(), name: v.name, cat: v.cat, unit: v.unit, qty: 0, min: Number(v.min) || 0, createdAt: toInput(new Date()), createdBy: S.currentUser };
        S.stock.push(a); addMove(a, 'create', Number(v.qty) || 0, Number(v.qty) || 0, 'Création de l\'article');
        commit('Article ajouté ✓');
      } });
  },
  stockMove(d) {
    if (!needUser()) return;
    const a = S.stock.find(x => x.id === d.id), t = d.t; if (!a) return;
    const motifs = { in: ['Livraison', 'Retour en stock', 'Production maison'], out: ['Utilisation cuisine', 'Perte / casse', 'Périmé', 'Repas du personnel'], set: ['Inventaire'] }[t];
    openForm({ title: `${{ in: 'Entrée', out: 'Sortie', set: 'Inventaire' }[t]} : ${a.name}`,
      html: `<p class="flush">Stock actuel : <b>${fmtQ(a.qty)} ${esc(a.unit)}</b></p>`,
      fields: [
        { name: 'qty', label: t === 'set' ? `Quantité comptée (${a.unit})` : `Quantité (${a.unit})`, type: 'number', value: t === 'set' ? a.qty : '', attrs: `min="0" step="any" inputmode="decimal" ${t === 'set' ? '' : 'autofocus'}`, required: true, half: true },
        { name: 'note', label: 'Motif', value: motifs[0], list: motifs, half: true }],
      submit(v) {
        const q = Number(v.qty); if (!(q >= 0) || (t !== 'set' && q === 0)) { alert('Indiquez une quantité.'); return false; }
        if (t === 'out' && q > a.qty && !confirm(`La sortie dépasse le stock (${fmtQ(a.qty)} ${a.unit}). Le stock sera mis à 0. Continuer ?`)) return false;
        const after = Math.round((t === 'in' ? a.qty + q : t === 'out' ? Math.max(0, a.qty - q) : q) * 1000) / 1000;
        addMove(a, t, t === 'set' ? q : q, after, v.note);
        commit('Stock mis à jour ✓');
      } });
  },
  editStock(d) {
    const a = S.stock.find(x => x.id === d.id); if (!a) return;
    const edit = can('stock', 'edit'), hist = S.moves.filter(m => m.itemId === a.id).slice(-8).reverse();
    openForm({ title: a.name, cancelLabel: edit ? 'Annuler' : 'Fermer',
      html: `<p class="small muted flush">Créé le ${fmtFull(a.createdAt)} par ${esc(a.createdBy)}</p>`
        + (edit ? '' : `<p><b>${fmtQ(a.qty)} ${esc(a.unit)}</b> en stock${a.min > 0 ? ' · seuil ' + fmtQ(a.min) : ''}</p>`),
      fields: edit ? [
        { name: 'name', label: 'Article', value: a.name, required: true },
        { name: 'cat', label: 'Catégorie', value: a.cat, list: [...new Set(S.stock.map(x => x.cat).filter(Boolean))], half: true },
        { name: 'unit', label: 'Unité', value: a.unit, required: true, half: true },
        { name: 'min', label: 'Seuil d\'alerte', hint: '0 = aucun', type: 'number', value: a.min, attrs: 'min="0" step="any" inputmode="decimal"' }] : [],
      submit: edit ? (v => { Object.assign(a, { name: v.name, cat: v.cat, unit: v.unit, min: Number(v.min) || 0 }); commit(); }) : undefined });
    $('#dlg .scroll').insertAdjacentHTML('beforeend', `<h3>Derniers mouvements</h3><div class="tablewrap"><table><tbody>${hist.map(m =>
      `<tr><td>${fmtFull(m.at)}</td><td>${MOVE[m.type]}</td><td>${fmtQ(m.before)} → <b>${fmtQ(m.after)}</b></td><td>${esc(m.note)}</td><td>${esc(m.by)}</td></tr>`).join('')}</tbody></table></div>
      ${isAdmin() ? `<p><button type="button" class="btn sm danger" data-act="delStock" data-id="${a.id}">${ic('trash')} Supprimer l'article</button></p>` : ''}`);
  },
  delStock(d) {
    const a = S.stock.find(x => x.id === d.id);
    if (!a || !isAdmin() || !confirm(`Supprimer « ${a.name} » du stock ? Ses mouvements restent au registre.`)) return;
    S.stock = S.stock.filter(x => x !== a); $('#dlg').close(); commit('Article supprimé');
  },
});