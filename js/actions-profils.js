'use strict';
/* Actions : connexion, mots de passe, profils et droits */

Object.assign(actions, {
  pickUser() {
    if (!S.profiles.some(p => p.role === 'admin')) return actions.setupAdmin();
    const logged = !!S.currentUser;
    openForm({
      title: logged ? 'Changer de profil' : 'Qui êtes-vous ?', cancel: logged,
      html: `<img class="dlg-logo" src="logo.jpg" alt="">
        <div class="pgrid">${S.profiles.map(p => `<button type="button" class="ptile ${p.name === S.currentUser ? 'on' : ''} ${p.role === 'admin' ? 'adm' : ''}" data-act="login" data-id="${p.id}"><span class="av">${esc(p.name.slice(0, 1).toUpperCase())}</span>${esc(p.name)}<small>${p.role === 'admin' ? ic('key') + 'Administrateur' : 'Équipier'}</small></button>`).join('')}</div>
        ${logged ? `<p><button type="button" class="btn block" data-act="logout">${ic('lock')} Verrouiller l'application</button></p>` : '<p class="small muted center">Touchez votre profil puis entrez votre mot de passe.</p>'}`,
    });
  },
  setupAdmin() {
    openForm({
      title: 'Créer le profil administrateur', cancel: false, okLabel: 'Créer',
      html: `<img class="dlg-logo" src="logo.jpg" alt=""><p class="flush">L'administrateur crée les profils de l'équipe et gère les réglages. <b>Retenez bien ce mot de passe</b> : il ne peut pas être récupéré.</p>
        <div class="note mb"><span>Vous avez déjà utilisé l'application sur un autre appareil ? Récupérez vos profils et vos données avec un fichier de sauvegarde.</span>
        <div class="row"><button type="button" class="btn sm" data-act="ghRestore">${ic('save')} Depuis GitHub</button>
        <label class="btn sm">${ic('upload')} Depuis un fichier<input type="file" id="restore" accept=".json,application/json" hidden></label></div></div>
        <div class="note mb"><span>Vous avez un <b>compte cloud</b> (partagé entre vos appareils) ? Connectez-vous ou créez-le ici.</span>
        <div class="row"><button type="button" class="btn sm pri" data-act="cloudLogin">${ic('user')} Compte cloud</button></div></div>`,
      fields: [
        { name: 'name', label: 'Nom de l\'administrateur', required: true },
        { name: 'pw', label: 'Mot de passe', hint: '4 caractères minimum', type: 'password', attrs: PW_ATTRS, required: true, half: true },
        { name: 'pw2', label: 'Confirmer', type: 'password', attrs: PW_ATTRS, required: true, half: true }],
      async submit(v) {
        if (v.pw !== v.pw2) { alert('Les deux mots de passe sont différents.'); return false; }
        const old = S.profiles.find(p => p.name.toLowerCase() === v.name.toLowerCase());
        const p = old || { id: uid(), name: v.name }; if (!old) S.profiles.push(p);
        Object.assign(p, { role: 'admin' }, await makePw(v.pw));
        setSession(p); commit('Bonjour ' + p.name);
      },
    });
  },
  login(d) {
    const p = S.profiles.find(x => x.id === d.id); if (!p) return;
    if (!p.hash) return alert('Ce profil n\'a pas encore de mot de passe. L\'administrateur doit en définir un dans Réglages → Profils.');
    openForm({
      title: 'Bonjour ' + p.name, cancel: false, okLabel: 'Entrer',
      fields: [{ name: 'pw', label: 'Mot de passe', type: 'password', attrs: 'autocomplete="current-password" autofocus', required: true }],
      html: `<div class="center"><span class="ptile ${p.role === 'admin' ? 'adm' : ''} ptile-static"><span class="av">${esc(p.name.slice(0, 1).toUpperCase())}</span>${esc(p.name)}</span></div>
        <p><button type="button" class="btn sm" data-act="pickUser">${ic('arrowLeft')} Autre profil</button></p>`,
      async submit(v, f) {
        if (await hashPw(v.pw, p.salt) !== p.hash) { alert('Mot de passe incorrect.'); f.pw.value = ''; return false; }
        setSession(p); commit('Bonjour ' + p.name);
      },
    });
  },
  logout() { lock(); },
  changePw(d) {
    const p = S.profiles.find(x => x.id === d.id) || S.profiles.find(x => x.name === S.currentUser); if (!p) return;
    const self = p.name === S.currentUser; if (!self && !isAdmin()) return;
    openForm({ title: 'Mot de passe de ' + p.name, fields: [
      ...(self && p.hash ? [{ name: 'cur', label: 'Mot de passe actuel', type: 'password', attrs: 'autocomplete="current-password"', required: true }] : []),
      { name: 'pw', label: 'Nouveau mot de passe', hint: '4 caractères minimum', type: 'password', attrs: PW_ATTRS, required: true, half: true },
      { name: 'pw2', label: 'Confirmer', type: 'password', attrs: PW_ATTRS, required: true, half: true }],
      async submit(v) {
        if (v.cur !== undefined && await hashPw(v.cur, p.salt) !== p.hash) { alert('Mot de passe actuel incorrect.'); return false; }
        if (v.pw !== v.pw2) { alert('Les deux mots de passe sont différents.'); return false; }
        Object.assign(p, await makePw(v.pw)); commit('Mot de passe modifié ✓');
      } });
  },
  delProfile(d) {
    const p = S.profiles.find(x => x.id === d.id); if (!p || !isAdmin()) return;
    if (p.name === S.currentUser) return alert('Vous ne pouvez pas retirer votre propre profil.');
    if (!confirm(`Retirer le profil ${p.name} ? Ses saisies restent au registre.`)) return;
    S.profiles = S.profiles.filter(x => x !== p); commit('Profil retiré');
  },

  newProfile() {
    if (!isAdmin()) return;
    openForm({
      title: 'Nouveau profil',
      html: '<p class="small muted flush">Choisissez ce que ce profil peut faire dans chaque catégorie. Un administrateur a tous les droits.</p>',
      fields: [
        { name: 'name', label: 'Prénom', required: true, half: true },
        { name: 'role', label: 'Rôle', type: 'select', options: [['user', 'Équipier'], ['admin', 'Administrateur']], value: 'user', half: true },
        { name: 'pw', label: 'Mot de passe', hint: '4 caractères minimum', type: 'password', attrs: PW_ATTRS, required: true, half: true },
        { name: 'pw2', label: 'Confirmer', type: 'password', attrs: PW_ATTRS, required: true, half: true },
        { ...presetField(), value: 'cuisine' }, ...permFields(PRESETS.cuisine[1])],
      onInput(f, ev) { presetInput(f, ev); roleInput(f); },
      async submit(v) {
        if (S.profiles.some(p => p.name.toLowerCase() === v.name.toLowerCase())) { alert('Ce profil existe déjà.'); return false; }
        if (v.pw !== v.pw2) { alert('Les deux mots de passe sont différents.'); return false; }
        const p = { id: uid(), name: v.name, role: v.role, ...await makePw(v.pw) };
        if (v.role !== 'admin') p.perms = readPerms(v);
        S.profiles.push(p); commit('Profil créé ✓');
      } });
  },
  editPerms(d) {
    const p = S.profiles.find(x => x.id === d.id); if (!p || !isAdmin()) return;
    const self = p.name === S.currentUser;
    if (self) return openForm({ title: 'Droits de ' + p.name, cancelLabel: 'Fermer', html: '<p class="flush">Vous êtes administrateur : vous avez tous les droits. Pour limiter un profil, ouvrez les droits d\'un autre membre de l\'équipe.</p>' });
    const f = openForm({
      title: 'Droits de ' + p.name,
      html: '<p class="small muted flush">Définissez ce que ce profil peut faire dans chaque catégorie.</p>',
      fields: [{ name: 'role', label: 'Rôle', type: 'select', options: [['user', 'Équipier'], ['admin', 'Administrateur']], value: p.role }, presetField(), ...permFields(permsOf(p))],
      onInput(f, ev) { presetInput(f, ev); roleInput(f); },
      submit(v) {
        if (p.role === 'admin' && v.role !== 'admin' && S.profiles.filter(x => x.role === 'admin').length < 2) { alert('Il doit rester au moins un administrateur.'); return false; }
        p.role = v.role; if (v.role !== 'admin') p.perms = readPerms(v);
        commit('Droits mis à jour ✓');
      } });
    roleInput(f);
  },
});