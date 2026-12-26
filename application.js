// Page « Installer l'application » : étapes par appareil, QR code et installation directe si possible
const $ = (s) => document.querySelector(s);

// Page réservée aux utilisateurs connectés : sinon retour à la connexion
if (!sessionStorage.getItem('rm_session')) location.replace('index.html');
$('a[href="index.html"]').href = 'dashboard.html';
$('a[href="dashboard.html"]').textContent = '← Retour à l’application';
const ETAPES = {
  android: [
    'Ouvrez cette page dans <strong>Chrome</strong>.',
    'Touchez le menu <strong>⋮</strong> en haut à droite.',
    'Choisissez <strong>Installer l’application</strong> ou <strong>Ajouter à l’écran d’accueil</strong>, puis confirmez.',
    'L’icône Kanimba apparaît sur l’écran d’accueil.',
  ],
  ios: [
    'Ouvrez cette page dans <strong>Safari</strong> (pas dans Chrome).',
    'Touchez le bouton <strong>Partager</strong> (carré avec une flèche vers le haut).',
    'Faites défiler et choisissez <strong>Sur l’écran d’accueil</strong>, puis <strong>Ajouter</strong>.',
    'L’icône Kanimba apparaît sur l’écran d’accueil.',
  ],
  pc: [
    'Dans <strong>Chrome</strong> : menu <strong>⋮</strong> → <strong>Diffuser, enregistrer et partager</strong> → <strong>Créer un raccourci…</strong>, puis cochez <strong>Ouvrir dans une fenêtre</strong>.',
    'Dans <strong>Edge</strong> : menu <strong>⋯</strong> → <strong>Applications</strong> → <strong>Installer ce site en tant qu’application</strong>.',
    'Ou téléchargez le raccourci Windows ci-dessous et placez-le sur le bureau.',
  ],
};
const ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let invite = null;

// Le bouton APK n'apparaît que si le fichier residence-kanimba.apk a été déposé sur le serveur
let apkPresent = false;
function afficherApk(os) {
  $('#apk').hidden = $('#apk-aide').hidden = !(apkPresent && os === 'android');
}
fetch('residence-kanimba.apk', { method: 'HEAD' })
  .then((r) => {
    apkPresent = r.ok && !/html/.test(r.headers.get('content-type') || '');
    afficherApk(document.querySelector('.onglets [aria-pressed="true"]')?.dataset.os);
  })
  .catch(() => {});

function choisir(os) {
  $('#etapes').innerHTML = ETAPES[os].map((e) => `<li>${e}</li>`).join('');
  document.querySelectorAll('.onglets button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.os === os));
  $('#raccourci').hidden = os !== 'pc';
  afficherApk(os);
}
document.querySelectorAll('.onglets button').forEach((b) => (b.onclick = () => choisir(b.dataset.os)));
choisir(ios ? 'ios' : /Android/.test(ua) ? 'android' : 'pc');

// QR code : adresse de la page de connexion, telle que cet appareil l'atteint
const adresse = new URL('index.html', location.href).href;
try {
  const qr = qrcode(0, 'M');
  qr.addData(adresse);
  qr.make();
  $('#qr').innerHTML = qr.createSvgTag(5, 2);
} catch (e) {
  $('#qr').textContent = '';
}
$('#adresse').textContent = adresse;
$('#avert').hidden = !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

// Installation directe (HTTPS ou localhost seulement)
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  invite = e;
  $('#direct').hidden = false;
});
$('#direct').onclick = async () => {
  invite.prompt();
  await invite.userChoice.catch(() => {});
  invite = null;
  $('#direct').hidden = true;
};
addEventListener('appinstalled', () => ($('#direct').hidden = true));

// Fichier .url (Windows) qui ouvre l'application à son adresse actuelle
$('#raccourci').onclick = () => {
  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(new Blob([`[InternetShortcut]\r\nURL=${adresse}\r\n`], { type: 'text/plain' }));
  lien.download = 'Residence-Kanimba.url';
  document.body.append(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
};
