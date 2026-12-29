'use strict';
/* Événements et démarrage */

/* ---------- Événements ---------- */
document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]'); if (!el) return;
  const fn = actions[el.dataset.act]; if (!fn) return;
  if (!allowed(el.dataset.act, el.dataset)) return toast('Accès non autorisé pour votre profil', true);
  fn(el.dataset, el);
});
document.addEventListener('input', ev => {
  if (ev.target.id === 'recSearch') { ui.search = ev.target.value; $('#recList').innerHTML = recList(); }
  if (ev.target.id === 'stockSearch') { ui.stockSearch = ev.target.value; $('#stockList').innerHTML = stockList(); }
  if (ev.target.id === 'allSearch') { ui.allSearch = ev.target.value; $('#allList').innerHTML = allList(); }
  if (ev.target.id === 'labSearch') { ui.labSearch = ev.target.value; $('#labList').innerHTML = labList(); loadThumbs(); }
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'regFrom' && t.value) { ui.from = t.value; render(); }
  if (t.id === 'regTo' && t.value) { ui.to = t.value; render(); }
  if (t.id === 'restore' && t.files[0]) { restore(t.files[0]); t.value = ''; }
  if (t.id === 'labCam' && t.files.length) saveLabelPhotos(t.files);
  if (t.id === 'labGal' && t.files.length) saveLabelPhotos(t.files);
});
$('#dlg').addEventListener('cancel', ev => { if (!S.currentUser) ev.preventDefault(); });
// Réglages : on retient les sections ouvertes quand la page se redessine.
document.addEventListener('toggle', ev => { const d = ev.target; if (d.matches && d.matches('details.sec')) ui.setOpen[d.dataset.k] = d.open; }, true);

/* ---------- Démarrage ---------- */
(async () => {
  try { const st = await idb.get('kv', 'state'); if (st) S = Object.assign(DEFAULTS(), st); }
  catch (e) { clBlock = true; alert('Impossible de lire les données enregistrées : ' + e); }
  idb.del('kv', 'ghcfg').catch(() => {});   // ancien acces GitHub (jeton) : retire de l'appareil
  // Nettoyage : d'anciennes versions du service worker pouvaient mettre en cache des réponses d'autres sites.
  if (window.caches) caches.keys().then(ks => ks.forEach(async k => { const c = await caches.open(k); (await c.keys()).forEach(r => { if (!r.url.startsWith(location.origin)) c.delete(r); }); })).catch(() => {});
  migrate(); restoreSession(); await clBoot(); render(); if (!S.currentUser && !$('#dlg').open) actions.pickUser();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  setInterval(() => { if (!$('#dlg').open && !['set', 'reg', 'rec', 'lab', 'stock', 'all', 'fin'].includes(ui.view)) render(); }, 60000);
})();