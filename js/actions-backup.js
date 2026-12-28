'use strict';
/* Actions : sauvegardes */

Object.assign(actions, {
  ghSetup() {
    openForm({
      title: 'Sauvegarde en ligne (GitHub)', okLabel: 'Enregistrer',
      html: `<ol class="small steps">
        <li>Sur github.com, créez un dépôt <b>privé</b> (par exemple <i>leclan-sauvegardes</i>).</li>
        <li>Créez un <b>jeton d'accès</b> : Settings → Developer settings → Personal access tokens → <i>Fine-grained tokens</i>. Limitez-le à <b>ce seul dépôt</b>, avec le droit <b>Contents : Read and write</b>.</li>
        <li>Collez-le ci-dessous. Il reste sur cet appareil et n'est jamais inclus dans les sauvegardes.</li></ol>`,
      fields: [
        { name: 'repo', label: 'Dépôt', hint: 'proprietaire/depot', value: ghCfg ? ghCfg.repo : '', required: true },
        { name: 'token', label: 'Jeton d\'accès', type: 'password', required: true }],
      async submit(v) {
        try {
          const repo = v.repo.trim(), cfg = { repo, token: v.token.trim(), chk: ghCfg && ghCfg.repo === repo ? ghCfg.chk : '', last: ghCfg ? ghCfg.last : '' };
          await ghCheckRepo(cfg); ghCfg = cfg; await ghSave(); commit('Dépôt GitHub enregistré ✓');
        } catch (e) { alert(e.message); return false; }
      },
    });
  },
  ghForget() {
    if (!confirm('Retirer la configuration GitHub de cet appareil ? Les sauvegardes déjà envoyées restent dans le dépôt.')) return;
    ghCfg = null; ghSave(); commit('Configuration retirée');
  },
  ghSend() {
    if (!ghCfg) return actions.ghSetup();
    const first = !ghCfg.chk;
    openForm({
      title: 'Envoyer la sauvegarde', okLabel: 'Envoyer',
      html: `<p class="small flush">${first ? 'Choisissez une <b>phrase secrète</b> (8 caractères minimum) : elle chiffre la sauvegarde. <b>Si vous l\'oubliez, la sauvegarde est perdue</b> : notez-la en lieu sûr.' : 'Entrez votre phrase secrète.'}</p>`,
      fields: [{ name: 'pw', label: 'Phrase secrète', type: 'password', required: true }, ...(first ? [{ name: 'pw2', label: 'Confirmer la phrase', type: 'password', required: true }] : [])],
      async submit(v) {
        if (ghBusy) return false; ghBusy = true;
        const prev = S.lastBackup;
        try {
          if (first) { if (v.pw.length < 8) throw new Error('La phrase doit faire 8 caractères minimum.'); if (v.pw !== v.pw2) throw new Error('Les deux phrases sont différentes.'); }
          else { try { await decryptText(ghCfg.chk, v.pw); } catch (x) { throw new Error('Cette phrase est différente de celle utilisée jusqu\'ici.'); } }
          toast('Envoi en cours…');
          S.lastBackup = ymd(new Date());
          const env = await encryptText(await exportPayload(), v.pw);
          await ghPut(ghCfg, env);
          if (first) ghCfg.chk = await encryptText('ok', v.pw);
          ghCfg.last = new Date().toISOString(); await ghSave();
          commit('Sauvegarde envoyée sur GitHub ✓');
        } catch (e) { S.lastBackup = prev; alert('Envoi impossible : ' + e.message); return false; }
        finally { ghBusy = false; }
      },
    });
  },
  ghRestore() {
    if (S.currentUser && !isAdmin()) return;
    const known = !!ghCfg;
    openForm({
      title: 'Récupérer la sauvegarde GitHub', okLabel: 'Récupérer',
      html: known ? `<p class="small flush">Dépôt : <b>${esc(ghCfg.repo)}</b>. Entrez la phrase secrète utilisée à l'envoi. <b>Toutes les données de cet appareil seront remplacées.</b></p>`
        : '<p class="small flush">Indiquez le dépôt privé et le jeton d\'accès créés pour les sauvegardes, puis la phrase secrète. <b>Toutes les données de cet appareil seront remplacées.</b></p>',
      fields: [...(known ? [] : [{ name: 'repo', label: 'Dépôt', hint: 'proprietaire/depot', required: true }, { name: 'token', label: 'Jeton d\'accès', type: 'password', required: true }]),
        { name: 'pw', label: 'Phrase secrète', type: 'password', required: true }],
      async submit(v) {
        if (ghBusy) return false; ghBusy = true;
        try {
          const cfg = known ? ghCfg : { repo: v.repo.trim(), token: v.token.trim(), chk: '', last: '' };
          if (!known) await ghCheckRepo(cfg);
          toast('Téléchargement…');
          const plain = await decryptText(await ghGetFile(cfg), v.pw);
          cfg.chk = await encryptText('ok', v.pw); ghCfg = cfg; await ghSave();
          setTimeout(() => restoreText(plain).catch(e => alert('Restauration impossible : ' + e.message)), 60);
        } catch (e) { alert('Récupération impossible : ' + e.message); return false; }
        finally { ghBusy = false; }
      },
    });
  },
  async backup() {
    S.lastBackup = ymd(new Date());
    download(new Blob([await exportPayload()], { type: 'application/json' }), `sauvegarde-tracabilite-${S.lastBackup}.json`);
    commit('Sauvegarde téléchargée');
  },
});