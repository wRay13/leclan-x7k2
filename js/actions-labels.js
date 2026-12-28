'use strict';
/* Actions : étiquettes et photos */

// Enregistre une photo (grande + miniature) et crée l'étiquette correspondante.
async function addLabelFromFile(file) {
  const photoId = uid();
  await idb.set('photos', photoId, await fileToJpeg(file, 1600));
  await idb.set('photos', 't_' + photoId, await fileToJpeg(file, 360));
  const l = { id: uid(), at: toInput(new Date()), product: '', note: '', by: S.currentUser, photoId };
  S.labels.push(l);
  return l;
}
// Une photo : on ouvre la fiche pour nommer le produit. Plusieurs photos (galerie) : import en lot.
async function saveLabelPhotos(files) {
  files = [...files]; let n = 0, last = null;
  for (const file of files) {
    try { last = await addLabelFromFile(file); n++; }
    catch (e) { console.error(e); if (files.length === 1) alert('La photo n\'a pas pu être enregistrée : ' + e.message); }
  }
  if (!n) return;
  ui.view = 'lab';
  await commit(n === 1 ? 'Étiquette enregistrée ✓' : `${n} étiquettes importées ✓`);
  if (n < files.length) alert(`${files.length - n} photo(s) n'ont pas pu être importées.`);
  if (n === 1) actions.openLabel({ id: last.id });
}

Object.assign(actions, {
  labShoot() { if (!needUser()) return; const i = $('#labCam'); i.value = ''; i.click(); },
  labGallery() { if (!needUser()) return; const i = $('#labGal'); i.value = ''; i.click(); },
  labDays(d) { ui.labDays = Number(d.n); render(); },
  async openLabel(d) {
    const l = S.labels.find(x => x.id === d.id); if (!l) return;
    const src = await idb.get('photos', l.photoId), edit = can('lab', 'edit');
    openForm({
      title: 'Étiquette du ' + fmtFull(l.at), cancelLabel: edit ? 'Annuler' : 'Fermer',
      html: (src ? `<img class="photo mb" src="${src}" alt="Étiquette">` : '<p>Photo introuvable.</p>') + `<p class="small muted flush">Prise par ${esc(l.by)}</p>`
        + (edit ? '' : `<p><b>${esc(l.product || 'Produit non renseigné')}</b>${l.note ? ' · ' + esc(l.note) : ''}</p>`)
        + (isAdmin() ? `<p class="flush mb-s"><button type="button" class="btn sm danger" data-act="delLabel" data-id="${l.id}">${ic('trash')} Supprimer cette étiquette</button></p>` : ''),
      fields: edit ? [
        { name: 'product', label: 'Produit', hint: 'facultatif', value: l.product, list: [...new Set([...S.labels.map(x => x.product).filter(Boolean).slice(-80), ...S.products.map(x => x.name)])], half: true },
        { name: 'note', label: 'Remarque', hint: 'facultatif', value: l.note, half: true },
      ] : [],
      submit: edit ? (v => { l.product = v.product; l.note = v.note; commit(); }) : undefined,
    });
  },
  async photo(d) {
    const src = await idb.get('photos', d.id);
    openForm({ title: 'Photo de l\'étiquette', html: src ? `<img class="photo" src="${src}" alt="Étiquette">` : '<p>Photo introuvable.</p>' });
  },
  delLabel(d) {
    if (!isAdmin()) return;
    const l = S.labels.find(x => x.id === d.id); if (!l) return;
    $('#dlg').close();
    removeRecord('labels', l.id, 'Étiquettes', `${l.product || 'Sans nom'} · ${fmtFull(l.at)}`);
  },
});