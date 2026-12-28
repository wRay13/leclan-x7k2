'use strict';
/* Sauvegarde : fichier, restauration, dépôt GitHub privé chiffré (AES-GCM) */

/* ---------- Sauvegarde en ligne : dépôt GitHub PRIVÉ, fichier chiffré (AES-GCM) avec une phrase secrète ---------- */
const GH_API = 'https://api.github.com', GH_FILE = 'sauvegarde-leclan.enc.json';
let ghCfg = null;     // { repo, token, chk, last } : stocké à part de S, donc jamais inclus dans les sauvegardes
let ghBusy = false;
const ghSave = () => ghCfg ? idb.set('kv', 'ghcfg', ghCfg) : idb.del('kv', 'ghcfg');
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveKey(pass, salt) {
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptText(text, pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(pass, salt), new TextEncoder().encode(text)));
  return JSON.stringify({ app: 'haccp-resto-enc', v: 1, salt: b64(salt), iv: b64(iv), data: b64(ct) });
}
async function decryptText(envText, pass) {
  let e; try { e = JSON.parse(envText); } catch (x) { throw new Error('Fichier de sauvegarde illisible.'); }
  if (e.app !== 'haccp-resto-enc') throw new Error('Ce fichier n\'est pas une sauvegarde chiffrée de l\'application.');
  const key = await deriveKey(pass, unb64(e.salt));
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(e.iv) }, key, unb64(e.data))); }
  catch (x) { throw new Error('Phrase secrète incorrecte.'); }
}
async function ghReq(cfg, path, opts = {}) {
  try {
    return await fetch(GH_API + path, { cache: 'no-store', ...opts, headers: { Authorization: 'Bearer ' + cfg.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opts.headers || {}) } });
  } catch (e) { throw new Error('Pas de connexion à GitHub. Vérifiez internet.'); }
}
const ghFail = r => new Error({
  401: 'Jeton refusé ou expiré : créez-en un nouveau sur GitHub.',
  403: 'Accès refusé : le jeton n\'a pas le droit « Contents : lecture et écriture » sur ce dépôt, ou la limite GitHub est atteinte.',
  404: 'Dépôt ou fichier introuvable : vérifiez le nom (proprietaire/depot) et que le jeton a accès à ce dépôt.',
  409: 'Conflit pendant l\'envoi : réessayez.',
  422: 'GitHub a refusé le fichier.' }[r.status] || ('Erreur GitHub ' + r.status));
async function ghCheckRepo(cfg) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) throw new Error('Nom de dépôt invalide : écrivez proprietaire/depot (exemple : wRay13/leclan-sauvegardes).');
  const r = await ghReq(cfg, '/repos/' + cfg.repo); if (!r.ok) throw ghFail(r);
  if ((await r.json()).private !== true) throw new Error('Ce dépôt est PUBLIC : refusé. Les sauvegardes doivent aller dans un dépôt privé.');
}
async function ghPut(cfg, envText) {
  const path = `/repos/${cfg.repo}/contents/${GH_FILE}`;
  let sha; const g = await ghReq(cfg, path);
  if (g.ok) sha = (await g.json()).sha; else if (g.status !== 404) throw ghFail(g);
  const body = { message: 'Sauvegarde du ' + new Date().toLocaleString('fr-FR'), content: btoa(envText) }; if (sha) body.sha = sha;
  const r = await ghReq(cfg, path, { method: 'PUT', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
  if (!r.ok) throw ghFail(r);
}
async function ghGetFile(cfg) {
  const r = await ghReq(cfg, `/repos/${cfg.repo}/contents/${GH_FILE}`, { headers: { Accept: 'application/vnd.github.raw+json' } });
  if (r.status === 404) throw new Error('Aucune sauvegarde trouvée dans ce dépôt : envoyez-en une d\'abord depuis l\'autre appareil.');
  if (!r.ok) throw ghFail(r);
  return r.text();
}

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