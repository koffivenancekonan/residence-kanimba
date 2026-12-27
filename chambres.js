// Chambres : gestion, prix par nuit, statut du jour et historique des séjours
(async () => {
  await sessionReady;
  if (!session) return;
  let ch,
    rsv,
    cli,
    page = 1,
    courante;
  try {
    [ch, rsv, cli] = await Promise.all(['chambres', 'reservations', 'clients'].map(charger));
  } catch (e) {
    $('#liste').innerHTML = `<tr><td>Chargement impossible. ${esc(e.message)}</td></tr>`;
    return;
  }
  const form = $('#fiche'),
    champ = (n) => form.elements[n];
  const noms = {
    occupee: 'Occupée',
    disponible: 'Disponible',
    maintenance: 'En maintenance',
    reservee: 'Réservée',
  };
  const nom = (id) => {
    const c = cli.find((c) => c.id === id);
    return c ? `${c.prenom} ${c.nom}` : 'Inconnu';
  };
  const sejours = (c) => rsv.filter((r) => r.chambre === c.id);
  // Séjour en cours, sinon prochain séjour
  const courant = (c) =>
    sejours(c)
      .filter(bloquante)
      .filter((r) => r.depart > auj())
      .sort((a, b) => a.arrivee.localeCompare(b.arrivee))[0];
  const enregistrer = async (m) => {
    try {
      await sauver('chambres', ch);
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
    const t = ch.filter(
      (c) =>
        `${c.id} ${nom(courant(c)?.client)}`.toLowerCase().includes(q) &&
        (!s || statutChambre(c, rsv) === s),
    );
    const total = Math.max(1, Math.ceil(t.length / 10));
    page = Math.min(page, total);
    $('#liste').innerHTML =
      '<tr><th>Numéro</th><th>Statut</th><th>Prix par nuit</th><th>Séjour en cours ou prochain</th><th>Actions</th></tr>' +
      (t
        .slice((page - 1) * 10, page * 10)
        .map((c) => {
          const r = courant(c),
            st = statutChambre(c, rsv);
          return `<tr data-id="${esc(c.id)}"><td><code>${esc(c.id)}</code></td><td><span class="badge ${st}">${noms[st]}</span></td><td>${fcfa(c.prix)}</td>
          <td>${r ? `${esc(nom(r.client))}, ${dateFr(r.arrivee)} au ${dateFr(r.depart)}` : '—'}</td>
          <td><button data-a="modifier">Modifier</button> <button data-a="historique">Séjours</button>${sejours(c).length ? '' : ' <button data-a="supprimer">Supprimer</button>'}</td></tr>`;
        })
        .join('') ||
        '<tr><td colspan="5">Aucune chambre ne correspond à cette recherche.</td></tr>');
    $('#page').textContent = `Page ${page} sur ${total}`;
    $('#prec').disabled = page === 1;
    $('#suiv').disabled = page === total;
  }

  function editer(c) {
    courante = c;
    form.reset();
    $('#titre').textContent = c ? `Modifier la chambre ${c.id}` : 'Nouvelle chambre';
    champ('numero').readOnly = !!c;
    if (c) {
      champ('numero').value = c.id;
      champ('prix').value = c.prix;
      champ('statut').value = c.statut;
    }
    $('#edition').showModal();
  }

  function historique(c) {
    const h = sejours(c).sort((a, b) => b.arrivee.localeCompare(a.arrivee));
    $('#historique').innerHTML =
      `<h2>Séjours de la chambre ${esc(c.id)}</h2><ul>${h.map((r) => `<li><span>${esc(nom(r.client))}<small>${r.id}</small></span><small>${dateFr(r.arrivee)} au ${dateFr(r.depart)}<br>${esc(r.statut)}</small></li>`).join('') || '<li>Aucun séjour enregistré.</li>'}</ul>
      <form method="dialog" class="actions"><button>Fermer</button></form>`;
    $('#historique').showModal();
  }

  form.onsubmit = (e) => {
    e.preventDefault();
    const id = champ('numero').value,
      prix = Number(champ('prix').value),
      statut = champ('statut').value;
    if (!courante && ch.some((c) => c.id === id)) {
      champ('numero').setCustomValidity('Ce numéro existe déjà.');
      return form.reportValidity();
    }
    if (courante && statut === 'maintenance' && courant(courante))
      return alert(
        'Cette chambre a un séjour en cours ou à venir : annulez-le avant la maintenance.',
      );
    if (courante) Object.assign(courante, { prix, statut });
    else {
      ch.push({ id, prix, statut });
      ch.sort((a, b) => a.id.localeCompare(b.id));
    }
    $('#edition').close();
    enregistrer(courante ? 'Chambre modifiée.' : 'Chambre ajoutée.');
  };
  champ('numero').oninput = (e) => e.target.setCustomValidity('');

  $('#liste').onclick = (e) => {
    const a = e.target.dataset.a;
    if (!a) return;
    const c = ch.find((c) => c.id === e.target.closest('tr').dataset.id);
    if (a === 'modifier') editer(c);
    else if (a === 'historique') historique(c);
    else if (confirm(`Supprimer la chambre ${c.id} ?`)) {
      ch.splice(ch.indexOf(c), 1);
      enregistrer('Chambre supprimée.');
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
})();
