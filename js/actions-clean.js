'use strict';
/* Actions : plan de nettoyage */

Object.assign(actions, {
  toggleTask(d) {
    if (!needUser()) return;
    const t = S.tasks.find(x => x.id === d.id), l = taskLog(t);
    if (l) {
      if (!isAdmin() && !(l.by === S.currentUser && Date.now() - new Date(l.at) < 15 * 60000)) return toast('Seul l\'auteur peut annuler, dans les 15 minutes', true);
      if (!confirm(`Annuler « ${t.name} » (fait par ${l.by}) ?`)) return;
      S.cleanLog = S.cleanLog.filter(x => x !== l); return commit('Annulé');
    }
    const now = new Date();
    S.cleanLog.push({ id: uid(), taskId: t.id, taskName: t.name, zone: t.zone, freq: t.freq, date: ymd(now), at: toInput(now), by: S.currentUser });
    commit('Fait ✓');
  },
});