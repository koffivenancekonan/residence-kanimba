// Résidence Kanimba : application web connectée à Supabase.
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const EN_APPLI = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let inviteInstall = null;
const fcfa = (n) => Number(n || 0).toLocaleString('fr-FR') + ' FCFA';
// Backend Supabase : authentification, stockage centralisé et synchronisation temps réel.
const SUPABASE_URL = window.KANIMBA_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = window.KANIMBA_SUPABASE_ANON_KEY || '';
if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  document.body.insertAdjacentHTML('afterbegin',
    '<div style="padding:12px;background:#fee2e2;color:#991b1b;text-align:center">Configuration Supabase manquante : renseignez supabase-config.js.</div>');
}
const sb = window.supabase.createClient(SUPABASE_URL || 'https://example.supabase.co',
  SUPABASE_ANON_KEY || 'placeholder', {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
const cache = {};
const instantane = {};
let canalTempsReel = null;
let session = null;

async function api(url, options = {}) {
  throw new Error('Ancienne API désactivée. Utilisez les fonctions Supabase.');
}
const envoyer = (url, corps) => api(url, { method: 'POST', body: JSON.stringify(corps) });
const memoriser = (nom, d) => (instantane[nom] = new Map(d.map((x) => [x.id, JSON.stringify(x)])));

const tablesAutorisees = ['chambres','clients','reservations','paiements','reclamations','historique'];
async function charger(nom) {
  if (!tablesAutorisees.includes(nom)) throw new Error('Table inconnue.');
  if (cache[nom]) return cache[nom];
  const { data, error } = await sb.from('rk_records').select('id,payload').eq('table_name', nom).order('id');
  if (error) throw error;
  const lignes = (data || []).map(x => ({...x.payload, id:x.id}));
  memoriser(nom, lignes);
  cache[nom] = Promise.resolve(lignes);
  return lignes;
}
async function sauver(nom, lignes) {
  if (!tablesAutorisees.includes(nom) || nom === 'historique')
    throw new Error('Écriture non autorisée.');
  const avant = instantane[nom] || new Map();
  const ids = new Set(lignes.map(x => x.id));
  const changes = lignes.filter(x => avant.get(x.id) !== JSON.stringify(x));
  const supprimes = [...avant.keys()].filter(id => !ids.has(id));
  if (changes.length) {
    window.__rkLastWriteAt = Date.now();
    const rows = changes.map(x => ({table_name:nom,id:String(x.id),payload:x}));
    const {error} = await sb.from('rk_records').upsert(rows,{onConflict:'table_name,id'});
    if (error) { toast('Enregistrement impossible : '+error.message); throw error; }
  }
  if (supprimes.length) {
    window.__rkLastWriteAt = Date.now();
    const {error} = await sb.from('rk_records').delete().eq('table_name',nom).in('id',supprimes);
    if (error) { toast('Suppression impossible : '+error.message); throw error; }
  }
  memoriser(nom,lignes);
  cache[nom] = Promise.resolve(lignes);
  return true;
}
async function demarrerTempsReel() {
  if (canalTempsReel) await sb.removeChannel(canalTempsReel);
  canalTempsReel = sb.channel('rk-live-sync')
    .on('postgres_changes',{event:'*',schema:'public',table:'rk_records'},payload => {
      const nom = payload.new?.table_name || payload.old?.table_name;
      if (!nom || !tablesAutorisees.includes(nom)) return;
      delete cache[nom];
      // Les écrans concernés sont actualisés pour refléter les changements des autres appareils.
      window.dispatchEvent(new CustomEvent('kanimba:data-changed',{detail:{table:nom}}));
    }).subscribe();
}
async function chargerProfilCourant() {
  const {data:{user}} = await sb.auth.getUser();
  if (!user) return null;
  const {data:profil,error} = await sb.from('rk_profiles').select('id,nom,email,role,actif').eq('id',user.id).single();
  if (error || !profil || !profil.actif) return null;
  session = {id:profil.id,nom:profil.nom,email:profil.email,role:profil.role};
  sessionStorage.setItem('rm_session',JSON.stringify(session));
  await demarrerTempsReel();
  return session;
}
const sessionReady = (async () => {
  const {data:{session:authSession}} = await sb.auth.getSession();
  if (authSession) {
    const profil = await chargerProfilCourant();
    if (!profil) { await sb.auth.signOut(); sessionStorage.removeItem('rm_session'); }
  }
  const page = location.pathname.split('/').pop() || 'index.html';
  if (page !== 'index.html' && !session) location.replace('index.html');
  else if (page === 'utilisateurs.html' && session?.role !== 'admin') location.replace('dashboard.html');
  return session;
})();

const auj = () => new Date().toISOString().slice(0, 10);
const nuits = (a, d) => Math.round((new Date(d) - new Date(a)) / 864e5);
const dateFr = (d) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');
const bloquante = (r) => ['confirmee', 'en_cours'].includes(r.statut);
const paye = (r, pay) => pay.filter((p) => p.reservation === r.id).reduce((s, p) => s + p.montant, 0);
function statutChambre(c, rsv, jour = auj()) {
  if (c.statut === 'maintenance') return 'maintenance';
  const actives = rsv.filter((r) => r.chambre === c.id && bloquante(r));
  if (actives.some((r) => r.arrivee <= jour && jour < r.depart)) return 'occupee';
  const limite = new Date(Date.parse(jour) + 2 * 864e5).toISOString().slice(0, 10);
  return actives.some((r) => r.arrivee > jour && r.arrivee <= limite) ? 'reservee' : 'disponible';
}
async function reduire(fichier) {
  const image = await createImageBitmap(fichier);
  const k = Math.min(1, 800 / Math.max(image.width, image.height));
  const toile = document.createElement('canvas');
  toile.width = image.width * k; toile.height = image.height * k;
  toile.getContext('2d').drawImage(image, 0, 0, toile.width, toile.height);
  return toile.toDataURL('image/jpeg', 0.7);
}

const page = location.pathname.split('/').pop() || 'index.html';
const login = $('#login');
if (login) {
  login.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const {error} = await sb.auth.signInWithPassword({
        email:login.email.value.trim(),password:login.mdp.value
      });
      if (error) throw error;
      await sessionReady;
      await chargerProfilCourant();
      if (!session) throw new Error('Compte désactivé ou profil absent. Contactez l’administrateur.');
      location.href='dashboard.html';
    } catch(err) { $('#erreur').textContent = err.message || 'Connexion impossible.'; }
  });
} else {
  sessionReady.then(() => { if (session) structure(); });
}

function toast(m) {
  const t = $('#toast');
  t.textContent = m;
  t.hidden = false;
  clearTimeout(t.minuteur);
  t.minuteur = setTimeout(() => (t.hidden = true), 3000);
}

window.addEventListener('kanimba:data-changed', (e) => {
  if (e.detail?.table && Date.now() - window.__rkLastWriteAt > 1200) {
    // Rechargement léger de la page pour mettre à jour tableaux et indicateurs.
    if (!window.__rkReloading) { window.__rkReloading = true; setTimeout(() => location.reload(), 250); }
  }
});

function structure() {
  const modules = [
    ['layout-dashboard', 'Tableau de bord', 'dashboard.html'],
    ['calendar-check', 'Réservations', 'reservations.html'],
    ['users', 'Clients', 'clients.html'],
    ['bed-double', 'Chambres', 'chambres.html'],
    ['wallet', 'Paiements', 'paiements.html'],
    ['history', 'Historique', 'historique.html'],
    ['wrench', 'Réclamations', 'reclamations.html'],
    ['user-cog', 'Utilisateurs', 'utilisateurs.html', 'admin'],
  ];
  $('#sidebar').innerHTML =
    '<a class="logo" href="dashboard.html"><img src="logo.png" alt="Résidence Kanimba" width="190" height="131" /></a><nav>' +
    modules
      .filter((m) => !m[3] || m[3] === session.role)
      .map(
        ([i, t, url]) =>
          `<a href="${url}" ${page === url ? 'class="actif" aria-current="page"' : ''}><i data-lucide="${i}"></i>${t}</a>`,
      )
      .join('') +
    (EN_APPLI
      ? ''
      : '<button type="button" id="installer" class="installer"><i data-lucide="download"></i>Installer l’application</button>') +
    '</nav>';
  $('#topbar').innerHTML =
    `<button id="menu" class="ico" aria-label="Menu"><i data-lucide="menu"></i></button>
    <div class="zone recherche"><input id="q" type="search" placeholder="Nom ou identifiant du client" aria-label="Rechercher"><div id="resultats" class="menu" hidden></div></div>
    <div class="zone"><button id="cloche" class="ico" aria-label="Notifications"><i data-lucide="bell"></i><b id="nb"></b></button><div id="notifs" class="menu" hidden></div></div>
    <div class="profil"><strong>${esc(session.nom)}</strong><small>${esc(session.role)}</small></div>
    <button id="sortir" class="ico" aria-label="Se déconnecter"><i data-lucide="log-out"></i></button>`;
  if ($('#installer')) $('#installer').onclick = installerApp;
  $('#menu').onclick = (e) => {
    e.stopPropagation();
    $('#sidebar').classList.toggle('ouvert');
  };
  // Sur mobile, un clic en dehors du menu le referme
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#sidebar')) $('#sidebar').classList.remove('ouvert');
  });
  $('#cloche').onclick = () => ($('#notifs').hidden = !$('#notifs').hidden);
  $('#sortir').onclick = async () => {
    await sb.auth.signOut();
    sessionStorage.removeItem('rm_session');
    location.href = 'index.html';
  };
  $('#q').oninput = async (e) => {
    const q = e.target.value.trim().toLowerCase();
    const t = (await charger('clients')).filter((r) =>
      `${r.prenom} ${r.nom} ${r.id}`.toLowerCase().includes(q),
    );
    $('#resultats').hidden = !q;
    $('#resultats').innerHTML =
      t
        .map(
          (r) =>
            `<p><a href="clients.html?id=${encodeURIComponent(r.id)}">${esc(r.prenom)} ${esc(r.nom)}</a> <code>${esc(r.id)}</code></p>`,
        )
        .join('') || '<p>Aucun client trouvé.</p>';
  };
  window.lucide?.createIcons();
  notifier().catch(() => {});
}

async function notifier() {
  const [pay, rec, rsv] = await Promise.all(
    ['paiements', 'reclamations', 'reservations'].map(charger),
  );
  const a = rec.filter((r) => r.statut === 'en_attente').length;
  const dus = rsv.filter(
    (r) => ['en_cours', 'terminee'].includes(r.statut) && r.total > paye(r, pay),
  ).length;
  const arrivees = rsv.filter((r) => r.statut === 'confirmee' && r.arrivee === auj()).length;
  $('#nb').textContent = a + dus + arrivees || '';
  $('#notifs').innerHTML =
    `<p>${arrivees} arrivée(s) aujourd’hui</p><p>${dus} séjour(s) avec solde à encaisser</p><p>${a} réclamation(s) en attente</p>`;
}

// Reçu imprimable au format ticket « Cash Receipt » : aperçu avec bouton d'impression ;
// seul le reçu est imprimé (voir style.css).
// r = { titre, numero, infos:[[libellé, valeur]], lignes:[[description, montant]],
//       totaux:[[libellé, montant]] (la dernière ligne est le total en gras), paiement }
function montrerRecu(r) {
  let d = $('#recu');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'recu';
    document.body.append(d);
  }
  const prix = (v) => (typeof v === 'number' ? fcfa(v) : v);
  const ligne = ([k, v]) => `<div class="recu-ligne"><span>${esc(k)}</span><span>${esc(prix(v))}</span></div>`;
  const totaux = r.totaux || [];
  const contenu = `<div class="recu"><img class="recu-logo" src="logo.png" alt="Résidence Kanimba" width="150" height="103" />
    <h2>${esc(r.titre)}</h2>
    <div class="recu-meta"><span>Résidence Kanimba</span><span>N° ${esc(r.numero || '—')}</span></div>
    <div class="recu-meta"><span>Date :</span><span>${dateFr(auj())}</span></div>
    <div class="recu-meta"><span>Gestionnaire :</span><span>${esc(session?.nom || '—')}</span></div>
    <hr />${(r.infos || []).map(ligne).join('')}
    <hr /><div class="recu-ligne recu-entete"><span>Description</span><span>Prix</span></div><hr />
    ${(r.lignes || []).map(ligne).join('')}
    <hr />${totaux.slice(0, -1).map(ligne).join('')}
    ${totaux.length ? `<div class="recu-total">${ligne(totaux[totaux.length - 1])}</div>` : ''}
    ${r.paiement ? `<hr /><p class="recu-paiement">${esc(r.paiement)}</p>` : ''}
    <hr /><p class="recu-merci">Merci de votre confiance !</p>
    <p class="recu-pied">Conservez ce reçu comme justificatif de paiement.</p></div>`;
  d.innerHTML =
    contenu +
    '<div class="actions"><button type="button" data-f="fermer">Fermer</button><button type="button" class="btn court" data-f="imprimer">Imprimer le reçu</button></div>';
  d.onclick = (e) => {
    if (e.target.dataset.f === 'fermer') d.close();
    if (e.target.dataset.f === 'imprimer') imprimer(contenu);
  };
  d.showModal();
}
function imprimer(html) {
  let z = $('#impression');
  if (!z) {
    z = document.createElement('div');
    z.id = 'impression';
    document.body.append(z);
  }
  z.innerHTML = html;
  window.print();
}

// Tableaux adaptatifs : chaque cellule reçoit l'intitulé de sa colonne, affiché en mode « carte » sur mobile
function etiqueter() {
  document.querySelectorAll('table').forEach((t) => {
    const titres = [...t.querySelectorAll('th')].map((th) => th.textContent);
    t.querySelectorAll('td').forEach((td) => {
      if (titres[td.cellIndex]) td.dataset.label = titres[td.cellIndex];
    });
  });
}
new MutationObserver(etiqueter).observe(document.documentElement, {
  childList: true,
  subtree: true,
});

// ---- Installation de l'application (icône sur le bureau ou l'écran d'accueil) ----
// Chrome/Edge proposent l'installation directe sur HTTPS ou localhost
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  inviteInstall = e;
});
addEventListener('appinstalled', () => $('#installer')?.remove());

async function installerApp() {
  // Installation directe si le navigateur la propose (HTTPS ou localhost), sinon page d'aide
  if (!inviteInstall) return void (location.href = 'application.html');
  inviteInstall.prompt();
  await inviteInstall.userChoice.catch(() => {});
  inviteInstall = null;
}
