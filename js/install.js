'use strict';
/* Installation de l'application sur l'appareil (bouton, ou marche à suivre sur iPhone) et QR code */

let installEv = null;   // proposé par Chrome / Edge quand l'appli peut être installée
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function installInner() {
  if (isInstalled()) return '';
  if (installEv) return `<div class="note"><span>Installez l'application pour l'ouvrir comme les autres.</span><button type="button" class="btn sm pri" data-act="installApp">${ic('plus')} Installer</button></div>`;
  if (isIos()) return `<div class="note"><span>Pour l'installer : dans <b>Safari</b>, touchez <b>Partager</b>, puis <b>Sur l'écran d'accueil</b>. Activez <b>Ouvrir comme app web</b> si l'option apparaît. Ouvrez ensuite l'application depuis son icône avant de vous connecter.</span></div>`;
  if (/Android/.test(navigator.userAgent)) return `<div class="note"><span>Pour l'installer : menu <b>⋮</b> de Chrome, puis <b>Installer l'application</b> ou <b>Ajouter à l'écran d'accueil</b>.</span></div>`;
  return '';
}
const installBox = () => `<div class="installbox">${installInner()}</div>`;
const refreshInstall = () => document.querySelectorAll('.installbox').forEach(el => { el.innerHTML = installInner(); });

// Bloc « Installer sur un autre appareil » des Réglages
const shareSection = () => `<div class="card share"><img class="qr" src="qr.svg" alt="QR code de l'application">
  <div class="body"><b>Installer sur un autre appareil</b><p class="small muted">Scannez ce code avec l'appareil photo du téléphone ou de la tablette.</p>
  <a class="btn" href="affiche.html">${ic('print')} Affiche à imprimer</a></div></div>`;

window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); installEv = ev; refreshInstall(); });
window.addEventListener('appinstalled', () => { installEv = null; refreshInstall(); toast('Application installée ✓'); });

Object.assign(actions, {
  async installApp() {
    if (!installEv) return;
    const ev = installEv; installEv = null;   // une proposition ne sert qu'une fois
    ev.prompt(); await ev.userChoice; refreshInstall();
  },
});
