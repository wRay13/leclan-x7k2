'use strict';
/* Fenêtres de saisie, navigation, affichage */

/* ---------- Fenêtre de saisie générique ---------- */
function field(f) {
  const a = `name="${f.name}" ${f.required ? 'required' : ''} ${f.attrs || ''}`;
  const lab = `${esc(f.label)}${f.hint ? ` <span class="h">– ${esc(f.hint)}</span>` : ''}`;
  let inp;
  if (f.type === 'select') inp = `<select ${a}>${f.options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(f.value ?? '') ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
  else if (f.type === 'textarea') inp = `<textarea ${a}>${esc(f.value)}</textarea>`;
  else if (f.type === 'photo') inp = `<input type="file" accept="image/*" name="${f.name}">`;
  else inp = `<input type="${f.type || 'text'}" ${a} value="${esc(f.value)}" ${f.list ? `list="dl-${f.name}"` : ''} autocomplete="off">` +
    (f.list ? `<datalist id="dl-${f.name}">${f.list.map(v => `<option value="${esc(v)}">`).join('')}</datalist>` : '');
  return `<label class="f">${lab}${inp}</label>`;
}
function openForm({ title, fields = [], html = '', okLabel = 'Enregistrer', submit, onInput, cancel = true, cancelLabel = 'Annuler' }) {
  const dlg = $('#dlg');
  const rows = []; let i = 0;
  while (i < fields.length) {
    if (fields[i].half && fields[i + 1] && fields[i + 1].half) { rows.push(`<div class="two">${field(fields[i])}${field(fields[i + 1])}</div>`); i += 2; }
    else rows.push(field(fields[i++]));
  }
  dlg.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><div class="scroll">${html}${rows.join('')}</div>
    <div class="foot">${cancel ? `<button type="button" class="btn" data-act="closeDlg">${esc(cancelLabel)}</button>` : ''}
    ${submit ? `<button type="submit" class="btn pri">${esc(okLabel)}</button>` : ''}</div></form>`;
  const form = dlg.querySelector('form');
  if (onInput) form.addEventListener('input', ev => onInput(form, ev));
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    for (const k in data) if (typeof data[k] === 'string') data[k] = data[k].trim();
    const r = submit ? await submit(data, form) : true;
    if (r !== false) dlg.close();
  });
  if (!dlg.open) dlg.showModal();
  return form;
}
function fileToJpeg(file, max = 1200) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Image illisible')); };
    img.src = url;
  });
}

const NAV = [['home', 'home', 'Accueil'], ['dlc', 'tag', 'Datation'], ['lab', 'camera', 'Étiquettes'], ['rec', 'truck', 'Réception'], ['stock', 'box', 'Stock'], ['temp', 'thermo', 'Températures'], ['clean', 'sparkle', 'Nettoyage'], ['all', 'leaf', 'Allergènes'], ['sani', 'shield', 'Sanitaire'], ['reg', 'clipboard', 'Registre'], ['fin', 'table', 'Compta'], ['set', 'sliders', 'Réglages']];

function render() {
  $('#title').textContent = S.name;
  $('#today').textContent = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#userBtn').innerHTML = ic('user') + esc(S.currentUser || 'Qui êtes-vous ?');
  const alerts = activeDlc().filter(e => ['expired', 'today'].includes(dlcStatus(e))).length;
  $('#nav').innerHTML = !S.currentUser ? '' : NAV.filter(([k]) => k !== 'fin' || finOk).map(([k, i, l]) => `<button class="${ui.view === k ? 'on' : ''}" ${ui.view === k ? 'aria-current="page"' : ''} data-act="go" data-v="${k}"><span class="ico">${ic(i)}</span>${l}${k === 'dlc' && alerts ? `<span class="badge">${alerts}</span>` : ''}</button>`).join('');
  // Rien de l'application n'est affiché tant que personne n'est connecté : seulement le logo.
  $('#view').innerHTML = S.currentUser ? views[ui.view]() : '<div class="splash"><img src="logo.jpg" alt="Le Clan"></div>';
  applyPerms($('#nav')); applyPerms($('#view'));
  loadThumbs();
}

const actions = {};