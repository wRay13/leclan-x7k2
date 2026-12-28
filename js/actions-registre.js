'use strict';
/* Actions : registres, export et impression */

Object.assign(actions, {
  reg(d) { ui.reg = d.k; render(); },
  print() { window.print(); },
  csv() {
    const t = regData(ui.reg, d => d.slice(0, 10) >= ui.from && d.slice(0, 10) <= ui.to);
    const q = c => `"${String(c ?? '').replace(/"/g, '""')}"`;
    const txt = '﻿' + [t.head, ...t.rows].map(r => r.map(q).join(';')).join('\r\n');
    download(new Blob([txt], { type: 'text/csv;charset=utf-8' }), `${ui.reg}_${ui.from}_${ui.to}.csv`);
  },
  delRow(d) {
    if (!isAdmin()) return;
    const key = { dlc: 'dlc', rec: 'receptions', clean: 'cleanLog', lab: 'labels', temp: 'temps', cool: 'cooling', oil: 'oil', recall: 'recalls', pest: 'pests' }[ui.reg];
    const t = regData(ui.reg, () => true), i = t.items.findIndex(x => x.id === d.id);
    removeRecord(key, d.id, (REGS.find(r => r[0] === ui.reg) || [])[1] || ui.reg, i >= 0 ? t.rows[i].slice(0, 3).join(' · ') : '');
  },
});