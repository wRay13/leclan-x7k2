'use strict';
/* Données des registres (affichage, export CSV, impression) */

function regData(kind, inR) {
  if (kind === 'temp') {
    const items = S.temps.filter(t => inR(t.at)).sort((a, b) => b.at.localeCompare(a.at));
    return { title: 'Relevés de température', items, head: ['Date', 'Équipement', 'Température (°C)', 'Limite', 'Conformité', 'Action corrective', 'Par'],
      rows: items.map(t => [fmtFull(t.at), t.equipName, fmtQ(t.value), `${t.kind === 'hot' ? '≥' : '≤'} ${fmtQ(t.limit)} °C`, t.ok ? 'Conforme' : 'HORS LIMITE', t.action, t.by]) };
  }
  if (kind === 'cool') {
    const items = S.cooling.filter(c => c.status === 'done' && inR(c.startAt)).sort((a, b) => b.startAt.localeCompare(a.startAt));
    return { title: 'Registre des refroidissements', items, head: ['Préparation', 'Début', 'T° début (°C)', 'Fin', 'T° fin (°C)', 'Durée (min)', 'Conformité', 'Action corrective', 'Par'],
      rows: items.map(c => [c.product, fmtFull(c.startAt), fmtQ(c.startTemp), fmtFull(c.endAt), fmtQ(c.endTemp), c.minutes, c.ok ? 'Conforme' : 'NON CONFORME', c.action, c.endBy || c.by]) };
  }
  if (kind === 'oil') {
    const items = S.oil.filter(o => inR(o.at)).sort((a, b) => b.at.localeCompare(a.at));
    return { title: 'Registre des huiles de friture', items, head: ['Date', 'Friteuse', 'Composés polaires (%)', 'Décision', 'Par'],
      rows: items.map(o => [fmtFull(o.at), o.fryer, o.polar === '' ? '' : fmtQ(o.polar), o.action, o.by]) };
  }
  if (kind === 'stock') {
    const items = S.moves.filter(m => inR(m.at)).sort((a, b) => b.at.localeCompare(a.at));
    return { title: 'Mouvements de stock', items, noDel: true, head: ['Date', 'Article', 'Mouvement', 'Quantité', 'Stock avant', 'Stock après', 'Motif', 'Par'],
      rows: items.map(m => [fmtFull(m.at), m.itemName, MOVE[m.type], (m.type === 'out' ? '-' : m.type === 'in' ? '+' : '') + fmtQ(m.qty) + ' ' + m.unit, fmtQ(m.before), fmtQ(m.after), m.note, m.by]) };
  }
  if (kind === 'lab') {
    const items = S.labels.filter(l => inR(l.at)).sort((a, b) => b.at.localeCompare(a.at));
    return { title: 'Registre des étiquettes', items, head: ['Date', 'Produit', 'Remarque', 'Par'],
      extra: l => `<button class="btn sm" data-act="photo" data-id="${l.photoId}">${ic('image')}</button> `,
      rows: items.map(l => [fmtFull(l.at), l.product, l.note, l.by]) };
  }
  if (kind === 'dlc') {
    const items = S.dlc.filter(e => inR(e.madeAt)).sort((a, b) => b.madeAt.localeCompare(a.madeAt));
    const stat = e => e.status === 'active' ? 'En cours' : (e.status === 'used' ? 'Terminé' : 'Jeté') + ` le ${fmtFull(e.closedAt)} par ${e.closedBy}` + (e.closeNote ? ` (${e.closeNote})` : '');
    return { title: 'Registre de datation', items, head: ['Produit', 'Opération', 'Date', 'À consommer jusqu\'au', 'Lot', 'Remarque', 'Par', 'Statut'],
      rows: items.map(e => [e.product, e.type, fmtFull(e.madeAt), fmtFull(e.expiresAt), e.lot, e.note, e.by, stat(e)]) };
  }
  if (kind === 'rec') {
    const items = S.receptions.filter(r => inR(r.at)).sort((a, b) => b.at.localeCompare(a.at));
    return { title: 'Registre de réception', items, head: ['Date', 'Fournisseur', 'Produit', 'N° lot', 'DLC / DDM', 'Quantité', 'T° (°C)', 'Seuil appliqué', 'Conformité', 'Action corrective', 'Par'],
      extra: r => r.photoId ? `<button class="btn sm" data-act="photo" data-id="${r.photoId}">${ic('image')}</button> ` : '',
      rows: items.map(r => [fmtFull(r.at), r.supplier, r.product, r.lot, r.dlc ? `${r.dlcType} ${fmtDay(r.dlc)}` : '', r.qty, r.temp, r.tcat ? `${r.tcat} (${r.tlimit})` : '', r.conform ? 'Conforme' : 'NON CONFORME', r.action, r.by]) };
  }
  if (kind === 'recall') {
    const items = S.recalls.filter(r => inR(r.at)).sort((a, b) => b.at.localeCompare(a.at));
    return { title: 'Registre des alertes, retraits et rappels', items, head: ['Date', 'Produit', 'N° lot', 'Fournisseur', 'Origine de l\'alerte', 'Mesure prise', 'Autorités prévenues', 'Remarque', 'Par'],
      rows: items.map(r => [fmtFull(r.at), r.product, r.lot, r.supplier, r.source, r.action, r.informed, r.note, r.by]) };
  }
  if (kind === 'pest') {
    const items = S.pests.filter(r => inR(r.at)).sort((a, b) => b.at.localeCompare(a.at));
    return { title: 'Registre de lutte contre les nuisibles', items, head: ['Date', 'Prestataire', 'Type', 'Constat', 'Action', 'Par'],
      extra: r => r.photoId ? `<button class="btn sm" data-act="photo" data-id="${r.photoId}">${ic('image')}</button> ` : '',
      rows: items.map(r => [fmtFull(r.at), r.provider, r.type, r.finding, r.action, r.by]) };
  }
  const items = S.cleanLog.filter(l => inR(l.date)).sort((a, b) => b.at.localeCompare(a.at));
  return { title: 'Registre de nettoyage', items, head: ['Date', 'Tâche', 'Zone', 'Fréquence', 'Fait par'],
    rows: items.map(l => [fmtFull(l.at), l.taskName, l.zone, FREQ[l.freq] || '', l.by]) };
}