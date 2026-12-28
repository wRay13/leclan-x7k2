'use strict';
/* Actions : allergènes */

Object.assign(actions, {
  printAll() { window.print(); },
  newDish() { actions.editDish({}); },
  editDish(d) {
    const x = S.dishes.find(i => i.id === d.id), edit = can('all', 'edit');
    if (!x && !edit) return;
    const cur = x ? x.al : [];
    openForm({
      title: x ? (edit ? 'Modifier le plat' : x.name) : 'Nouveau plat', cancelLabel: edit ? 'Annuler' : 'Fermer',
      html: edit ? '' : `<p class="flush">${(x.al.length ? x.al.map(a => `<span class="pill al">${esc(ALN[a])}</span>`).join(' ') : '<span class="pill ok">Aucun allergène déclaré</span>')}</p>
        <p class="small muted">${esc(x.cat)}${x.note ? ' · ' + esc(x.note) : ''} · mis à jour le ${fmtDT(x.updatedAt)} par ${esc(x.updatedBy)}</p>`,
      fields: edit ? [
        { name: 'name', label: 'Nom du plat ou de la boisson', value: x ? x.name : '', required: true, half: true },
        { name: 'cat', label: 'Catégorie', type: 'select', options: ALCATS, value: x ? x.cat : 'Plat', half: true }] : [],
      submit: edit ? (v => {
        const al = ALLERGENS.filter(([k]) => v['a_' + k]).map(([k]) => k);
        const o = { name: v.name, cat: v.cat, al, note: v.note || '', updatedAt: toInput(new Date()), updatedBy: S.currentUser };
        if (x) Object.assign(x, o); else S.dishes.push({ id: uid(), ...o });
        commit('Plat enregistré ✓');
      }) : undefined,
    });
    if (edit) $('#dlg .scroll').insertAdjacentHTML('beforeend', `<h3>Allergènes présents</h3><div class="agrid">${ALLERGENS.map(([k, l]) =>
      `<label class="achip"><input type="checkbox" name="a_${k}" ${cur.includes(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div>
      <label class="f">Remarque <span class="h">– facultatif (ex. sans gluten sur demande)</span><input name="note" value="${esc(x ? x.note : '')}"></label>
      ${x ? `<p><button type="button" class="btn sm danger" data-act="delDish" data-id="${x.id}">${ic('trash')} Supprimer ce plat</button></p>` : ''}`);
  },
  delDish(d) {
    const x = S.dishes.find(i => i.id === d.id);
    if (!x || !confirm(`Supprimer « ${x.name} » de la liste des allergènes ?`)) return;
    S.dishes = S.dishes.filter(i => i !== x); $('#dlg').close(); commit('Plat supprimé');
  },
});