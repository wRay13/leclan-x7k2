'use strict';
/* Actions : sauvegardes */

Object.assign(actions, {
  async backup() {
    S.lastBackup = ymd(new Date());
    download(new Blob([await exportPayload()], { type: 'application/json' }), `sauvegarde-tracabilite-${S.lastBackup}.json`);
    commit('Sauvegarde téléchargée');
  },
});