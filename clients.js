// Clients : liste, recherche, fiche, historique des séjours, désactivation
(async () => {
  await sessionReady;
  if (!session) return;
  let cli,
    rsv,
    pay,
    page = 1,
    courant;
  try {
    [cli, rsv, pay] = await Promise.all(['clients', 'reservations', 'paiements'].map(charger));
  } catch (e) {
    $('#liste').innerHTML = `<tr><td>Chargement impossible. ${esc(e.message)}</td></tr>`;
    return;
  }
  const form = $('#fiche'),
    champ = (n) => form.elements[n];
  const champs = ['prenom', 'nom', 'tel', 'email', 'naissance', 'piece'];
  const par = (id) => cli.find((c) => c.id === id);
  const complet = (c) => `${c.prenom} ${c.nom}`;
  const sejours = (c) => rsv.filter((r) => r.client === c.id);
  const enregistrer = async (m) => {
    try {
      await sauver('clients', cli);
    } catch {
      setTimeout(() => location.reload(), 3000);
      return false;
    }
    afficher();
    toast(m);
    return true;
  };

  function afficher() {
    const q = $('#filtre').value.trim().toLowerCase(),
      s = $('#statut').value;
    const t = cli.filter(
      (c) =>
        `${complet(c)} ${c.id}`.toLowerCase().includes(q) && (!s || c.actif === (s === 'actif')),
    );
    const total = Math.max(1, Math.ceil(t.length / 8));
    page = Math.min(page, total);
    $('#liste').innerHTML =
      '<tr><th>Identifiant</th><th>Client</th><th>Téléphone</th><th>Séjours</th><th>Actions</th></tr>' +
      (t
        .slice((page - 1) * 8, page * 8)
        .map(
          (
            c,
          ) => `<tr data-id="${esc(c.id)}"><td><code>${esc(c.id)}</code></td><td>${esc(complet(c))}</td><td>${esc(c.tel || '—')}</td><td>${sejours(c).length}</td>
        <td><button data-a="voir">Profil</button> <button data-a="modifier">Modifier</button> <button data-a="bascule">${c.actif ? 'Désactiver' : 'Réactiver'}</button>${sejours(c).length ? '' : ' <button data-a="supprimer">Supprimer</button>'}</td></tr>`,
        )
        .join('') || '<tr><td colspan="5">Aucun client ne correspond à cette recherche.</td></tr>');
    $('#page').textContent = `Page ${page} sur ${total}`;
    $('#prec').disabled = page === 1;
    $('#suiv').disabled = page === total;
  }

  function editer(c) {
    courant = c;
    form.reset();
    $('#titre').textContent = c ? 'Modifier le client' : 'Nouveau client';
    if (c) champs.forEach((n) => (champ(n).value = c[n] || ''));
    $('#edition').showModal();
  }

  function voir(c) {
    const infos = [
      ['Identifiant', c.id],
      ['Statut', c.actif ? 'Actif' : 'Désactivé'],
      ['Téléphone', c.tel],
      ['E-mail', c.email],
      ['Naissance', c.naissance && dateFr(c.naissance)],
      ['Pièce d’identité', c.piece],
    ];
    const h = sejours(c).sort((a, b) => b.arrivee.localeCompare(a.arrivee));
    $('#profil').innerHTML =
      `<h2>${esc(complet(c))}</h2><ul>${infos.map(([k, v]) => `<li><small>${k}</small><span>${esc(v || '—')}</span></li>`).join('')}</ul>
      <h2>Historique des séjours</h2><div class="scroll"><table><tr><th>Séjour</th><th>Chambre</th><th>Dates</th><th>Total</th><th>Payé</th></tr>${h.map((r) => `<tr><td><code>${esc(r.id)}</code></td><td>${esc(r.chambre)}</td><td>${dateFr(r.arrivee)} au ${dateFr(r.depart)}</td><td>${fcfa(r.total)}</td><td>${fcfa(paye(r, pay))}</td></tr>`).join('') || '<tr><td colspan="5">Aucun séjour.</td></tr>'}</table></div>
      <form method="dialog" class="actions"><button>Fermer</button></form>`;
    $('#profil').showModal();
  }

  form.onsubmit = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(champs.map((n) => [n, champ(n).value.trim()]));
    if (!d.prenom || !d.nom) return toast('Le prénom et le nom sont obligatoires.');
    if (courant) Object.assign(courant, d);
    else
      cli.push({
        id: 'CLI-' + String(Math.max(0, ...cli.map((c) => +c.id.slice(4))) + 1).padStart(3, '0'),
        actif: true,
        ...d,
      });
    $('#edition').close();
    enregistrer(courant ? 'Client modifié.' : 'Client ajouté.');
  };

  $('#liste').onclick = (e) => {
    const a = e.target.dataset.a;
    if (!a) return;
    const c = par(e.target.closest('tr').dataset.id);
    if (a === 'voir') voir(c);
    else if (a === 'modifier') editer(c);
    else if (a === 'bascule') {
      if (c.actif && sejours(c).some(bloquante))
        return alert('Ce client a un séjour confirmé ou en cours : annulez-le d’abord.');
      c.actif = !c.actif;
      enregistrer(c.actif ? 'Client réactivé.' : 'Client désactivé.');
    } else if (confirm(`Supprimer définitivement ${complet(c)} ?`)) {
      cli.splice(cli.indexOf(c), 1);
      enregistrer('Client supprimé.');
    }
  };
  $('#ajouter').onclick = () => editer(null);
  $('.annuler').onclick = () => $('#edition').close();
  $('#filtre').oninput = $('#statut').onchange = () => {
    page = 1;
    afficher();
  };
  $('#prec').onclick = () => {
    page--;
    afficher();
  };
  $('#suiv').onclick = () => {
    page++;
    afficher();
  };
  afficher();
  const demande = par(new URLSearchParams(location.search).get('id'));
  if (demande) voir(demande);
})();
