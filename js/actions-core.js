'use strict';
/* Actions : navigation */

Object.assign(actions, {
  go(d) { ui.view = d.v; render(); $('main').scrollTop = 0; },
  closeDlg() { $('#dlg').close(); },
});