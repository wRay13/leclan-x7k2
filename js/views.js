'use strict';
/* Vues : accueil, datation, étiquettes, réception, stock, nettoyage, registre, réglages */

function dlcCard(e) {
  const st = dlcStatus(e);
  return `<div class="card ${st}"><div class="item"><div class="body">
    <div class="title">${esc(e.product)}</div>
    <div class="small muted">${esc(e.type)} le ${fmtDT(e.madeAt)} · par ${esc(e.by)}${e.lot ? ' · lot ' + esc(e.lot) : ''}${e.note ? ' · ' + esc(e.note) : ''}</div>
    <div>À consommer jusqu'au <b>${fmtDT(e.expiresAt)}</b> <span class="pill ${st}">${ST_LABEL[st]}</span></div></div>
    <button class="btn sm ok" data-act="closeDlc" data-id="${e.id}" data-st="used">${ic('check')} Terminé</button>
    <button class="btn sm danger" data-act="closeDlc" data-id="${e.id}" data-st="discarded">${ic('trash')} Jeté</button></div></div>`;
}

const views = {
  home() {
    const act = activeDlc(), c = { expired: 0, today: 0, soon: 0, ok: 0 }; act.forEach(e => c[dlcStatus(e)]++);
    const urgent = act.filter(e => dlcStatus(e) !== 'ok');
    const done = S.tasks.filter(t => taskLog(t)).length, daily = S.tasks.filter(t => t.freq === 'daily');
    const dailyDone = daily.filter(t => taskLog(t)).length;
    const today = ymd(new Date()), recToday = S.receptions.filter(r => r.at.slice(0, 10) === today);
    const nc = S.receptions.filter(r => !r.conform && r.at.slice(0, 10) >= ymd(addDays(new Date(), -7))).length;
    const bk = !S.lastBackup ? (S.dlc.length + S.receptions.length + S.cleanLog.length > 0) : S.lastBackup < ymd(addDays(new Date(), -7));
    const sum = !can('dlc') ? 'Bonne journée en cuisine' : urgent.length ? `${urgent.length} produit${urgent.length > 1 ? 's' : ''} à surveiller` : 'Aucune date à surveiller';
    return `${isAdmin() && !trainedCount() ? `<div class="note">${ic('checklist')}<span>Aucune personne n'est déclarée formée à l'hygiène alimentaire (obligatoire : au moins une par établissement).</span> <button class="btn sm" data-act="go" data-v="set">Renseigner</button></div>` : ''}
    ${bk && isAdmin() ? `<div class="note">${ic('save')}<span>Pensez à faire une sauvegarde des données (dernière : ${S.lastBackup ? fmtDay(S.lastBackup) : 'jamais'}).</span> <button class="btn sm" data-act="go" data-v="set">Sauvegarder</button></div>` : ''}
    <div class="hero"><img src="logo.jpg" alt="Le Clan"><div class="t">
      <div class="hi">Bonjour ${esc(S.currentUser)}</div>
      <div class="sum">${sum} · nettoyage du jour ${dailyDone}/${daily.length}</div>
      <span class="tag">${ic(isAdmin() ? 'key' : 'user')}${isAdmin() ? 'Administrateur' : 'Équipier'}</span></div></div>
    <div class="tiles">
      <button class="tile pri" data-act="newDlc"><span class="bub">${ic('tag')}</span><span><b>Dater un produit</b><span class="s">Ouverture, préparation, décongélation</span></span></button>
      <button class="tile dark" data-act="labShoot"><span class="bub">${ic('camera')}</span><span><b>Photographier une étiquette</b><span class="s">Garder la preuve du lot</span></span></button>
      <button class="tile ok" data-act="newRec"><span class="bub">${ic('truck')}</span><span><b>Nouvelle réception</b><span class="s">Lot, DLC, température</span></span></button>
      <button class="tile blue" data-act="go" data-v="stock"><span class="bub">${ic('box')}</span><span><b>Gérer le stock</b><span class="s">Entrées, sorties, inventaire</span></span></button>
      <button class="tile brick" data-act="go" data-v="temp"><span class="bub">${ic('thermo')}</span><span><b>Températures</b><span class="s">Frigos, refroidissement, huile</span></span></button>
      <button class="tile sand" data-act="go" data-v="all"><span class="bub">${ic('leaf')}</span><span><b>Allergènes</b><span class="s">Plats et tableau à afficher</span></span></button>
    </div>
    <h3>Aujourd'hui</h3>
    <div class="grid">
      <div class="card kpi" data-act="go" data-v="dlc"><div class="lab"><span class="bub">${ic('tag')}</span>Produits datés en cours</div><div class="stat">${act.length}</div>
        <div class="row">${c.expired ? `<span class="pill expired">${c.expired} périmé(s)</span>` : ''}${c.today ? `<span class="pill today">${c.today} aujourd'hui</span>` : ''}${c.soon ? `<span class="pill soon">${c.soon} demain</span>` : ''}${!urgent.length ? '<span class="pill ok">Rien à signaler</span>' : ''}</div></div>
      <div class="card kpi" data-act="go" data-v="clean"><div class="lab"><span class="bub dk">${ic('sparkle')}</span>Nettoyage du jour</div><div class="stat">${dailyDone}<small> / ${daily.length}</small></div>
        <div class="small muted">${done}/${S.tasks.length} tâches faites sur la période (jour, semaine, mois)</div></div>
      <div class="card kpi" data-act="go" data-v="stock"><div class="lab"><span class="bub bl">${ic('box')}</span>Articles en stock</div><div class="stat">${S.stock.length}</div>
        <div class="row">${stockCount('out') ? `<span class="pill expired">${stockCount('out')} en rupture</span>` : ''}${stockCount('low') ? `<span class="pill today">${stockCount('low')} stock bas</span>` : ''}${!stockCount('out') && !stockCount('low') ? '<span class="pill ok">Aucun stock bas</span>' : ''}</div></div>
      ${tempKpi()}
      <div class="card kpi" data-act="go" data-v="rec"><div class="lab"><span class="bub gr">${ic('truck')}</span>Réceptions aujourd'hui</div><div class="stat">${recToday.length}</div>
        <div class="small">${nc ? `<span class="pill expired">${nc} non-conformité(s) sur 7 jours</span>` : '<span class="pill ok">Aucune non-conformité sur 7 jours</span>'}</div></div>
    </div>
    <h3>À traiter en priorité</h3>
    ${priorityHtml(urgent)}`;
  },
  dlc() {
    const act = activeDlc();
    return `<div class="row spread"><h2>Datation / DLC</h2><button class="btn pri big" data-act="newDlc">${ic('plus')} Dater un produit</button></div>
    ${can('dlc', 'edit') ? `<h3>Ajout rapide</h3><div class="row">${S.products.map(p => `<button class="chip" data-act="newDlc" data-p="${p.id}">${esc(p.name)} <span class="muted">J+${p.days}</span></button>`).join('')}</div>` : ''}
    <h3>En cours (${act.length})</h3>
    ${act.length ? act.map(dlcCard).join('') : '<div class="card empty">Aucun produit daté en cours.</div>'}`;
  },
  lab() {
    return `<div class="row spread"><h2>Étiquettes produits</h2><div class="row"><button class="btn big" data-act="labGallery">${ic('image')} Depuis la galerie</button><button class="btn pri big" data-act="labShoot">${ic('camera')} Photographier une étiquette</button></div></div>
    <p class="muted flush mb">Photographiez l'étiquette d'origine de chaque produit entamé : elle est datée, signée et conservée ici.</p>
    <div class="row mb"><input type="search" id="labSearch" placeholder="Rechercher un produit…" value="${esc(ui.labSearch)}" class="grow">
      ${[[1, 'Aujourd\'hui'], [7, '7 jours'], [30, '30 jours'], [0, 'Tout']].map(([n, l]) => `<button class="chip ${ui.labDays === n ? 'on' : ''}" data-act="labDays" data-n="${n}">${l}</button>`).join('')}</div>
    <div id="labList">${labList()}</div>`;
  },
  rec() {
    return `<div class="row spread"><h2>Réception des marchandises</h2><button class="btn pri big" data-act="newRec">${ic('plus')} Nouvelle réception</button></div>
    <input type="search" id="recSearch" placeholder="Rechercher : produit, fournisseur, n° de lot…" value="${esc(ui.search)}" class="mt-s mb">
    <div id="recList">${recList()}</div>`;
  },
  stock() {
    const cats = [...new Set(S.stock.map(a => a.cat).filter(Boolean))].sort();
    return `<div class="row spread"><h2>Stock</h2><button class="btn pri big" data-act="newStock">${ic('plus')} Nouvel article</button></div>
    <div class="row mt-s mb"><input type="search" id="stockSearch" placeholder="Rechercher un article…" value="${esc(ui.stockSearch)}" class="grow">
      ${[['', 'Tout'], ['!', 'À commander'], ...cats.map(c => [c, c])].map(([v, l]) => `<button class="chip ${ui.stockCat === v ? 'on' : ''}" data-act="stockCat" data-c="${esc(v)}">${esc(l)}</button>`).join('')}</div>
    <div id="stockList">${stockList()}</div>`;
  },
  clean() {
    const groups = ['daily', 'weekly', 'monthly'].map(f => {
      const ts = S.tasks.filter(t => t.freq === f); if (!ts.length) return '';
      return `<h3>${FREQ[f]} (${ts.filter(t => taskLog(t)).length}/${ts.length})</h3>` + ts.map(t => {
        const l = taskLog(t);
        return `<button class="card task ${l ? 'done' : ''}" data-act="toggleTask" data-id="${t.id}"><span class="box">${l ? ic('check') : ''}</span>
          <span class="grow"><b>${esc(t.name)}</b><br><span class="small muted">${esc(t.zone)}${l ? ` · fait par ${esc(l.by)} le ${fmtDT(l.at)}` : ''}</span></span></button>`;
      }).join('');
    }).join('');
    return `<div class="row spread"><h2>Plan de nettoyage</h2>${isAdmin() ? `<button class="btn" data-act="go" data-v="set">${ic('edit')} Modifier les tâches</button>` : ''}</div>
    ${groups || '<div class="card empty">Aucune tâche. Ajoutez-en dans Réglages.</div>'}`;
  },
  reg() {
    const inR = d => d.slice(0, 10) >= ui.from && d.slice(0, 10) <= ui.to;
    const okKinds = REGS.filter(([k]) => can(REGCAT[k]));
    if (!okKinds.length) return '<h2>Registre</h2><div class="card empty">Aucun registre accessible avec votre profil.</div>';
    if (!okKinds.some(([k]) => k === ui.reg)) ui.reg = okKinds[0][0];
    const t = regData(ui.reg, inR);
    return `<div class="noprint"><h2>Registre</h2>
      <div class="row mb">${REGS.filter(([k]) => can(REGCAT[k])).map(([k, l]) => `<button class="chip ${ui.reg === k ? 'on' : ''}" data-act="reg" data-k="${k}">${l}</button>`).join('')}</div>
      <div class="row mb">
        <label class="small">Du <input type="date" id="regFrom" value="${ui.from}" class="w-auto"></label>
        <label class="small">au <input type="date" id="regTo" value="${ui.to}" class="w-auto"></label>
        <button class="btn dark" data-act="csv">${ic('table')} Exporter (Excel)</button><button class="btn" data-act="print">${ic('print')} Imprimer</button></div></div>
    <div class="printonly"><h2>${esc(S.name)} – ${t.title}</h2><p>Période du ${fmtDay(ui.from)} au ${fmtDay(ui.to)}</p></div>
    ${t.rows.length ? `<div class="tablewrap"><table><thead><tr>${t.head.map(h => `<th>${h}</th>`).join('')}<th class="noprint"></th></tr></thead><tbody>
      ${t.rows.map((r, i) => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}<td class="noprint">${t.extra ? t.extra(t.items[i]) : ''}${t.noDel || !isAdmin() ? '' : `<button class="btn sm danger" data-act="delRow" data-id="${t.items[i].id}">${ic('trash')} Suppr.</button>`}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="card empty">Aucun enregistrement sur cette période.</div>'}
    ${(S.audit || []).length ? `<h3 class="mt-l">Suppressions enregistrées</h3><p class="small muted flush">Chaque suppression est tracée ici avec son auteur et son motif.</p>
      <div class="tablewrap"><table><thead><tr><th>Quand</th><th>Par</th><th>Registre</th><th>Enregistrement supprimé</th><th>Motif</th></tr></thead><tbody>
      ${S.audit.slice().reverse().slice(0, 100).map(a => `<tr><td>${esc(fmtFull(a.at))}</td><td>${esc(a.by)}</td><td>${esc(a.reg)}</td><td>${esc(a.desc)}</td><td>${esc(a.reason)}</td></tr>`).join('')}
      </tbody></table></div>` : ''}`;
  },
  set() {
    const sec = (k, title, n, body, add) => `<details class="sec" data-k="${k}" ${ui.setOpen[k] ? 'open' : ''}><summary><span>${title}</span>${n === '' ? '' : `<span class="cnt">${n}</span>`}</summary>
      <div class="secbody">${add ? `<div class="secadd">${add}</div>` : ''}${body}</div></details>`;
    const li = (txt, act, id) => `<div class="card item"><div class="body">${txt}</div><button class="btn sm danger" data-act="${act}" data-id="${esc(id)}">${ic('trash')} Retirer</button></div>`;
    if (!isAdmin()) return `<div class="setview"><h2>Réglages</h2><div class="card"><p class="flush">Les réglages (profils, produits, tâches, sauvegarde) sont réservés à l'administrateur.</p>
      <button class="btn" data-act="changePw">${ic('lock')} Changer mon mot de passe</button></div></div>`;
    return `<div class="setview"><h2>Réglages</h2>
    ${sec('conf', 'Conformité réglementaire', conformite().badge, conformite().html)}
    ${sec('cloud', 'Cloud et comptes', clLinked ? (clStatus.ok === false ? '!' : '✓') : 'Non relié', cloudSection())}
    <h3>Sauvegarde</h3>
    <div class="card"><p class="flush">${clLinked ? 'Les données sont <b>synchronisées avec le cloud</b> et gardées sur cet appareil. Une sauvegarde en plus reste conseillée, une fois par semaine.' : 'Les données sont <b>sur cette tablette uniquement</b>. Faites une sauvegarde au moins une fois par semaine.'}</p>
      <div class="row"><button class="btn pri" data-act="backup">${ic('save')} Télécharger une sauvegarde</button>
      <label class="btn">${ic('upload')} Restaurer une sauvegarde<input type="file" id="restore" accept=".json,application/json" hidden></label></div>
      <p class="small muted mb0">Dernière sauvegarde : ${S.lastBackup ? fmtDay(S.lastBackup) : 'jamais'}</p></div>
    <h3>Sauvegarde en ligne (GitHub)</h3>
    ${ghCfg ? `<div class="card"><p class="flush">Dépôt privé : <b>${esc(ghCfg.repo)}</b><br><span class="small muted">Dernier envoi : ${ghCfg.last ? fmtFull(ghCfg.last) : 'jamais'} · chiffrée</span></p>
      <div class="row"><button class="btn pri" data-act="ghSend">${ic('upload')} Envoyer la sauvegarde</button><button class="btn" data-act="ghRestore">${ic('save')} Récupérer la dernière</button>
      <button class="btn sm" data-act="ghSetup">${ic('edit')} Modifier</button><button class="btn sm danger" data-act="ghForget">${ic('trash')} Retirer</button></div></div>`
      : `<div class="card"><p class="flush">Une copie <b>chiffrée</b> de vos données, dans un dépôt GitHub <b>privé</b>, récupérable sur n'importe quel appareil.</p>
      <button class="btn pri" data-act="ghSetup">${ic('plus')} Configurer</button></div>`}
    <h3>Mise en service</h3>
    ${S.golive ? `<div class="card"><b>Mise en service le ${fmtDay(S.golive)}.</b> <span class="muted">L'historique est conservé et protégé.</span></div>`
      : `<div class="card"><p class="flush">Avant de commencer pour de bon, effacez les enregistrements de test. Profils, produits, tâches, équipements et plats sont conservés.</p>
      <p class="small muted">À faire <b>une seule fois</b>, juste avant la mise en service : le bouton disparaît ensuite.</p>
      <button class="btn danger" data-act="resetTest">${ic('trash')} Effacer les données de test</button></div>`}
    <h3>Établissement</h3>
    <div class="card item"><div class="body"><b>${esc(S.name)}</b></div><button class="btn sm" data-act="rename">${ic('edit')} Renommer</button></div>
    <h3>Listes à régler</h3>
    ${sec('prof', 'Profils', S.profiles.length, S.profiles.map(p => `<div class="card item"><div class="body"><b>${esc(p.name)}</b> <span class="muted">· ${p.role === 'admin' ? 'Administrateur' : 'Équipier'}</span>
      ${p.hash ? '' : ' <span class="pill today">Mot de passe à définir</span>'}${p.hyg && p.hyg.date ? ' <span class="pill ok">Formé hygiène ' + fmtDay(p.hyg.date) + '</span>' : ''}<div class="row tight mt-s">${permPills(p)}</div></div>
      <button class="btn sm" data-act="editTraining" data-id="${p.id}">${ic('checklist')} Formation</button>
      <button class="btn sm" data-act="editPerms" data-id="${p.id}">${ic('key')} Droits</button>
      ${clLinked && p.name !== S.currentUser ? '' : `<button class="btn sm" data-act="changePw" data-id="${p.id}">${ic('lock')} Mot de passe</button>`}
      ${p.name === S.currentUser ? '' : `<button class="btn sm danger" data-act="delProfile" data-id="${p.id}">${ic('trash')} Retirer</button>`}</div>`).join(''),
      `<button class="btn sm pri" data-act="newProfile">${ic('plus')} ${clLinked ? 'Inviter un membre' : 'Créer un profil'}</button>`)}
    ${sec('prod', 'Produits et durées de conservation', S.products.length, `<div class="note">Durées indicatives : à régler selon votre plan de maîtrise sanitaire et les indications des fabricants.</div>`
      + S.products.map(p => `<div class="card item"><div class="body"><b>${esc(p.name)}</b> <span class="muted">· J+${p.days}</span></div>
      <button class="btn sm" data-act="editProduct" data-id="${p.id}">${ic('edit')} Modifier</button><button class="btn sm danger" data-act="delProduct" data-id="${p.id}">${ic('trash')} Retirer</button></div>`).join(''),
      `<button class="btn sm" data-act="editProduct">${ic('plus')} Ajouter</button>`)}
    ${sec('task', 'Tâches de nettoyage', S.tasks.length, S.tasks.map(t => `<div class="card item"><div class="body"><b>${esc(t.name)}</b> <span class="muted">· ${esc(t.zone)} · ${FREQ[t.freq]}</span></div>
      <button class="btn sm" data-act="editTask" data-id="${t.id}">${ic('edit')} Modifier</button><button class="btn sm danger" data-act="delTask" data-id="${t.id}">${ic('trash')} Retirer</button></div>`).join(''),
      `<button class="btn sm" data-act="editTask">${ic('plus')} Ajouter</button>`)}
    ${sec('equip', 'Frigos, congélateurs, bain-marie', S.equip.length, `<div class="note">Limites indicatives : à adapter selon votre plan de maîtrise sanitaire.</div>`
      + S.equip.map(e => `<div class="card item"><div class="body"><b>${esc(e.name)}</b> <span class="muted">· ${EQ_KIND[e.kind]} ${limTxt(e)}</span></div>
      <button class="btn sm" data-act="editEquip" data-id="${e.id}">${ic('edit')} Modifier</button><button class="btn sm danger" data-act="delEquip" data-id="${e.id}">${ic('trash')} Retirer</button></div>`).join(''),
      `<button class="btn sm" data-act="editEquip">${ic('plus')} Ajouter</button>`)}
    ${sec('rule', 'Températures à la réception', S.tempRules.length, S.tempRules.map(r => `<div class="card item"><div class="body"><b>${esc(r.name)}</b> <span class="muted">· ${ruleTxt(r)}</span></div>
      <button class="btn sm" data-act="editRule" data-id="${r.id}">${ic('edit')} Modifier</button><button class="btn sm danger" data-act="delRule" data-id="${r.id}">${ic('trash')} Retirer</button></div>`).join(''),
      `<button class="btn sm" data-act="addRegRules">${ic('checklist')} Seuils de l'arrêté</button> <button class="btn sm" data-act="editRule">${ic('plus')} Ajouter</button>`)}
    ${sec('sup', 'Fournisseurs', S.suppliers.length, S.suppliers.map(n => li(esc(n), 'delSupplier', n)).join('') || '<div class="card empty">Ils s\'ajoutent automatiquement à chaque réception.</div>')}
    </div>`;
  },
};

function recList() {
  const q = ui.search.toLowerCase();
  const rs = S.receptions.filter(r => !q || [r.product, r.supplier, r.lot].join(' ').toLowerCase().includes(q)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100);
  if (!rs.length) return `<div class="card empty">${q ? 'Aucun résultat.' : 'Aucune réception enregistrée.'}</div>`;
  return rs.map(r => `<div class="card ${r.conform ? 'ok' : 'expired'}"><div class="item"><div class="body">
    <div class="title">${esc(r.product)} <span class="muted small">· ${esc(r.supplier)}</span></div>
    <div>Lot <b>${esc(r.lot || '—')}</b>${r.dlc ? ` · ${r.dlcType} <b>${fmtDay(r.dlc)}</b>` : ''}${r.qty ? ` · ${esc(r.qty)}` : ''}${r.temp !== '' && r.temp != null ? ` · ${esc(r.temp)} °C` : ''}</div>
    <div class="small muted">Reçu le ${fmtDT(r.at)} par ${esc(r.by)}${r.action ? ' · ' + esc(r.action) : ''}</div></div>
    <span class="pill ${r.conform ? 'ok' : 'expired'}">${r.conform ? 'Conforme' : 'Non conforme'}</span>
    ${r.photoId ? `<button class="btn sm" data-act="photo" data-id="${r.photoId}">${ic('image')} Photo</button>` : ''}</div></div>`).join('');
}
function labList() {
  const q = ui.labSearch.toLowerCase(), from = ui.labDays ? ymd(addDays(new Date(), 1 - ui.labDays)) : '';
  const ls = S.labels.filter(l => l.at.slice(0, 10) >= from && (!q || (l.product + ' ' + l.note).toLowerCase().includes(q))).sort((a, b) => b.at.localeCompare(a.at));
  if (!ls.length) return `<div class="card empty">${q ? 'Aucun résultat.' : 'Aucune étiquette sur cette période.'}</div>`;
  const days = {}; ls.forEach(l => (days[l.at.slice(0, 10)] ||= []).push(l));
  return Object.entries(days).map(([d, items]) => `<h3>${fmtDay(d)} (${items.length})</h3><div class="gal">${items.map(l =>
    `<button class="thumb" data-act="openLabel" data-id="${l.id}"><img data-thumb="${l.photoId}" alt=""><span><b>${esc(l.product || 'Sans nom')}</b><br>
     <span class="small muted">${l.at.slice(11, 16)} · ${esc(l.by)}</span></span></button>`).join('')}</div>`).join('');
}
function loadThumbs() {
  document.querySelectorAll('img[data-thumb]:not([src])').forEach(async img => { const s = await idb.get('photos', 't_' + img.dataset.thumb); if (s) img.src = s; });
}

function stockList() {
  const q = ui.stockSearch.toLowerCase();
  const ls = S.stock.filter(a => (!q || (a.name + ' ' + a.cat).toLowerCase().includes(q)) &&
    (!ui.stockCat || (ui.stockCat === '!' ? stockSt(a) !== 'ok' : a.cat === ui.stockCat))).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  if (!ls.length) return `<div class="card empty">${S.stock.length ? 'Aucun article ne correspond.' : 'Aucun article. Ajoutez votre premier article avec le bouton ci-dessus.'}</div>`;
  return ls.map(a => { const st = stockSt(a); return `<div class="card ${{ out: 'expired', low: 'today', ok: 'ok' }[st]}"><div class="item">
    <div class="body clickable" data-act="editStock" data-id="${a.id}"><div class="title">${esc(a.name)} <span class="muted small">· ${esc(a.cat || 'Sans catégorie')}</span></div>
      <div><b class="big-num">${fmtQ(a.qty)}</b> ${esc(a.unit)} ${st === 'out' ? '<span class="pill expired">Rupture</span>' : st === 'low' ? '<span class="pill today">Stock bas</span>' : ''}
      ${a.min > 0 ? `<span class="small muted">· seuil ${fmtQ(a.min)}</span>` : ''}</div>
      <div class="small muted">Dernier mouvement : ${fmtDT(a.updatedAt)} par ${esc(a.updatedBy)}</div></div>
    <button class="btn ok" data-act="stockMove" data-id="${a.id}" data-t="in">${ic('plus')} Entrée</button>
    <button class="btn dark" data-act="stockMove" data-id="${a.id}" data-t="out">${ic('minus')} Sortie</button>
    <button class="btn blue" data-act="stockMove" data-id="${a.id}" data-t="set">${ic('checklist')} Inventaire</button></div></div>`; }).join('');
}

function priorityHtml(urgent) {
  const parts = [];
  if (can('dlc')) parts.push(...urgent.map(dlcCard));
  if (can('temp')) parts.push(...tempAlerts());
  return parts.length ? parts.join('') : '<div class="card empty">Rien à signaler : aucune date dépassée, aucune température hors limite.</div>';
}
function tempKpi() {
  const today = ymd(new Date()), n = S.equip.length;
  const done = S.equip.filter(e => S.temps.some(t => t.equipId === e.id && t.at.slice(0, 10) === today)).length;
  const bad = S.equip.filter(e => { const l = lastTemp(e); return l && !l.ok; }).length;
  return `<div class="card kpi" data-act="go" data-v="temp"><div class="lab"><span class="bub rd">${ic('thermo')}</span>Relevés de température</div><div class="stat">${done}<small> / ${n}</small></div>
    <div class="row">${bad ? `<span class="pill expired">${bad} hors limite</span>` : ''}${done < n ? `<span class="pill soon">${n - done} à relever aujourd'hui</span>` : '<span class="pill ok">Tous relevés aujourd\'hui</span>'}</div></div>`;
}