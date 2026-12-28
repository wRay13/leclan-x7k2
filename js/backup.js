'use strict';
/* Sauvegarde dans un fichier et restauration */

// Contenu d'une sauvegarde : l'état complet et toutes les photos (même format qu'avant, donc les anciennes sauvegardes se restaurent toujours).
async function exportPayload() {
  const photos = {};
  for (const k of await idb.keys('photos')) photos[k] = await idb.get('photos', k);
  return JSON.stringify({ app: 'haccp-resto', exportedAt: new Date().toISOString(), state: S, photos });
}
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
async function restore(file) {
  try { await restoreText(await file.text()); }
  catch (e) { alert('Restauration impossible : ' + e.message); }
}
async function restoreText(txt) {
  const j = JSON.parse(txt);
  if (j.app !== 'haccp-resto' || !j.state || !Array.isArray(j.state.dlc)) throw new Error('Ce fichier n\'est pas une sauvegarde de l\'application.');
  if (clLinked) throw new Error('Avec un compte cloud, la restauration depuis un fichier est désactivée : elle effacerait les données des autres appareils.');
  if (!confirm(`Remplacer toutes les données de cet appareil par la sauvegarde du ${fmtDay(j.exportedAt)} ?`)) return;
  S = Object.assign(DEFAULTS(), j.state);
  await idb.clear('photos'); for (const k in (j.photos || {})) await idb.set('photos', k, j.photos[k]);
  migrate(); await save(); toast('Sauvegarde restaurée'); lock();
}