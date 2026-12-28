'use strict';
/* Vues : allergènes */

function allList() {
  const q = ui.allSearch.toLowerCase(), ls = S.dishes.filter(d => !q || d.name.toLowerCase().includes(q)).sort(dishSort);
  if (!ls.length) return `<div class="card empty">${q ? 'Aucun résultat.' : 'Aucun plat déclaré. Ajoutez votre premier plat avec le bouton ci-dessus.'}</div>`;
  return ls.map(d => `<div class="card"><div class="item"><div class="body clickable" data-act="editDish" data-id="${d.id}">
    <div class="title">${esc(d.name)} <span class="muted small">· ${esc(d.cat)}</span></div>
    <div class="row tight my-s">${d.al.length ? d.al.map(a => `<span class="pill al">${esc(ALN[a])}</span>`).join('') : '<span class="pill ok">Aucun allergène déclaré</span>'}</div>
    <div class="small muted">Mis à jour le ${fmtDT(d.updatedAt)} par ${esc(d.updatedBy)}${d.note ? ' · ' + esc(d.note) : ''}</div></div></div></div>`).join('');
}
function allPrint() {
  const ls = S.dishes.slice().sort(dishSort);
  if (!ls.length) return '';
  return `<div class="printonly"><h2>${esc(S.name)} – Allergènes</h2>
    <p>Allergènes à déclaration obligatoire présents dans nos préparations. Édité le ${fmtDay(ymd(new Date()))}. Pour toute question, demandez conseil à notre équipe.</p>
    <table><thead><tr><th>Plat</th>${ALLERGENS.map(([, l]) => `<th style="writing-mode:vertical-rl;transform:rotate(180deg);height:120px">${esc(l)}</th>`).join('')}</tr></thead>
    <tbody>${ls.map(d => `<tr><td>${esc(d.name)}</td>${ALLERGENS.map(([k]) => `<td style="text-align:center">${d.al.includes(k) ? '●' : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
views.all = function () {
  return `<div class="row spread noprint"><h2>Allergènes</h2><div class="row"><button class="btn" data-act="printAll">${ic('print')} Imprimer le tableau</button>
      <button class="btn pri big" data-act="newDish">${ic('plus')} Nouveau plat</button></div></div>
    <p class="muted noprint flush mb">Déclarez, pour chaque plat et boisson, les 14 allergènes à déclaration obligatoire qu'il contient. Mettez à jour dès qu'une recette ou un produit change, puis imprimez le tableau pour l'afficher aux clients.</p>
    <input class="noprint flush mb" type="search" id="allSearch" placeholder="Rechercher un plat…" value="${esc(ui.allSearch)}">
    <div id="allList" class="noprint">${allList()}</div>${allPrint()}`;
};