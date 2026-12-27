// Réservations : création, modification, arrivée, départ et annulation des séjours
(async () => {
  await sessionReady;
  if (!session) return;
  let rsv,
    cli,
    ch,
    pay,
    page = 1,
    courante;
  try {
    [rsv, cli, ch, pay] = await Promise.all(
      ['reservations', 'clients', 'chambres', 'paiements'].map(charger),
    );
  } catch (e) {
    $('#liste').innerHTML = `<tr><td>Chargement impossible. ${esc(e.message)}</td></tr>`;
    return;
  }
  const form = $('#fiche'),
    champ = (n) => form.elements[n];
  const etats = {
    confirmee: ['Confirmée', 'reservee'],
    en_cours: ['En séjour', 'occupee'],
    terminee: ['Terminée', 'disponible'],
    annulee: ['Annulée', 'rejetee'],
  };
  const nom = (id) => {
    const c = cli.find((c) => c.id === id);
    return c ? `${c.prenom} ${c.nom}` : 'Inconnu';
  };
  const enregistrer = async (m) => {
    try {
      await sauver('reservations', rsv);
    } catch {
      setTimeout(() => location.reload(), 3000);
      return false;
    }
    afficher();
    notifier();
    toast(m);
    return true;
  };

  function afficher() {
    const q = $('#filtre').value.trim().toLowerCase(),
      s = $('#statut').value;
    const t = rsv
      .filter(
        (r) =>
          `${r.id} ${r.chambre} ${nom(r.client)}`.toLowerCase().includes(q) &&
          (!s || r.statut === s),
      )
      .sort((a, b) => b.arrivee.localeCompare(a.arrivee));
    const total = Math.max(1, Math.ceil(t.length / 10));
    page = Math.min(page, total);
    $('#liste').innerHTML =
      '<tr><th>Référence</th><th>Client</th><th>Chambre</th><th>Arrivée</th><th>Départ</th><th>Nuits</th><th>Total</th><th>Statut</th><th>Actions</th></tr>' +
      (t
        .slice((page - 1) * 10, page * 10)
        .map((r) => {
          const actions =
            {
              confirmee: ['arrivee:Arrivée', 'modifier:Modifier', 'annuler:Annuler', 'recu:Reçu'],
              en_cours: ['depart:Départ', 'recu:Reçu'],
              terminee: ['recu:Reçu'],
            }[r.statut] || [];
          return `<tr data-id="${esc(r.id)}"><td><code>${esc(r.id)}</code></td><td>${esc(nom(r.client))}</td><td><code>${esc(r.chambre)}</code></td><td>${dateFr(r.arrivee)}</td><td>${dateFr(r.depart)}</td>
          <td>${nuits(r.arrivee, r.depart)}</td><td>${fcfa(r.total)}</td><td><span class="badge ${etats[r.statut][1]}">${etats[r.statut][0]}</span></td>
          <td>${actions.map((a) => `<button data-a="${a.split(':')[0]}">${a.split(':')[1]}</button>`).join(' ') || '—'}</td></tr>`;
        })
        .join('') || '<tr><td colspan="9">Aucune réservation pour ces filtres.</td></tr>');
    $('#page').textContent = `Page ${page} sur ${total}`;
    $('#prec').disabled = page === 1;
    $('#suiv').disabled = page === total;
  }

  function apercu() {
    const c = ch.find((x) => x.id === champ('chambre').value),
      n = nuits(champ('arrivee').value, champ('depart').value);
    $('#apercu').textContent =
      c && n > 0
        ? `${n} nuit(s) × ${fcfa(courante?.chambre === c.id ? courante.prixNuit : c.prix)} = ${fcfa(n * (courante?.chambre === c.id ? courante.prixNuit : c.prix))}`
        : '';
  }

  let nouveau = false;
  function modeClient(n) {
    nouveau = n;
    $('#nouveauClient').hidden = !n;
    $('#basculeClient').textContent = n ? '← Choisir un client existant' : '+ Nouveau client';
    champ('client').required = !n;
    champ('client').disabled = n || !!courante;
    ['nc_prenom', 'nc_nom', 'nc_tel'].forEach((x) => (champ(x).required = n));
  }
  $('#basculeClient').onclick = () => modeClient(!nouveau);

  function editer(r) {
    courante = r;
    form.reset();
    $('#titre').textContent = r ? `Modifier la réservation ${r.id}` : 'Nouvelle réservation';
    champ('client').innerHTML =
      '<option value="">Choisir un client</option>' +
      cli
        .filter((c) => c.actif || c.id === r?.client)
        .map((c) => `<option value="${esc(c.id)}">${esc(nom(c.id))}</option>`)
        .join('');
    champ('chambre').innerHTML =
      '<option value="">Choisir une chambre</option>' +
      ch
        .filter((c) => c.statut !== 'maintenance' || c.id === r?.chambre)
        .map((c) => `<option value="${esc(c.id)}">${esc(c.id)} (${fcfa(c.prix)} / nuit)</option>`)
        .join('');
    modeClient(false);
    $('#basculeClient').hidden = !!r;
    if (r) ['client', 'chambre', 'arrivee', 'depart'].forEach((n) => (champ(n).value = r[n]));
    else champ('arrivee').value = auj();
    apercu();
    $('#edition').showModal();
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    const d = {
      client: champ('client').value,
      chambre: champ('chambre').value,
      arrivee: champ('arrivee').value,
      depart: champ('depart').value,
    };
    if (d.depart <= d.arrivee) return alert('Le départ doit être après l’arrivée.');
    // Deux séjours se chevauchent si chacun commence avant la fin de l'autre (le jour du départ reste libre)
    const prise = rsv.find(
      (x) =>
        x !== courante &&
        bloquante(x) &&
        x.chambre === d.chambre &&
        x.arrivee < d.depart &&
        d.arrivee < x.depart,
    );
    if (prise)
      return alert(
        `Cette chambre est déjà réservée du ${dateFr(prise.arrivee)} au ${dateFr(prise.depart)}.`,
      );
    const c = ch.find((x) => x.id === d.chambre);
    if (c.statut === 'maintenance') return alert('Cette chambre est en maintenance.');
    if (nouveau) {
      // Le nouveau client est enregistré dans la base MySQL avant la réservation (clé étrangère)
      const tel = champ('nc_tel').value.trim(),
        brut = (t) => t.replace(/\s/g, '');
      let c = cli.find((x) => brut(x.tel) === brut(tel));
      if (c && !c.actif) return alert(`${nom(c.id)} est désactivé : réactivez-le dans Clients.`);
      if (!c) {
        c = {
          id: 'CLI-' + String(Math.max(0, ...cli.map((x) => +x.id.slice(4))) + 1).padStart(3, '0'),
          actif: true,
          prenom: champ('nc_prenom').value.trim(),
          nom: champ('nc_nom').value.trim(),
          tel,
          email: '',
          naissance: '',
          piece: '',
        };
        cli.push(c);
        await sauver('clients', cli);
      }
      d.client = c.id;
    }
    const prixNuit = courante?.chambre === d.chambre ? courante.prixNuit : c.prix;
    const donnees = { ...d, prixNuit, total: nuits(d.arrivee, d.depart) * prixNuit };
    if (courante) Object.assign(courante, donnees);
    else
      rsv.push({
        id: 'RSV-' + String(Math.max(0, ...rsv.map((r) => +r.id.slice(4))) + 1).padStart(3, '0'),
        statut: 'confirmee',
        ...donnees,
      });
    $('#edition').close();
    enregistrer(courante ? 'Réservation modifiée.' : 'Réservation créée.');
  };
  ['chambre', 'arrivee', 'depart'].forEach((n) => (champ(n).onchange = apercu));

  // Reçu récapitulatif du séjour : total, paiements reçus et reste à payer
  function recuSejour(r) {
    const mes = pay.filter((p) => p.reservation === r.id);
    montrerRecu({
      titre: 'REÇU DE SÉJOUR',
      numero: r.id,
      infos: [
        ['Client :', nom(r.client)],
        ['Chambre :', r.chambre],
        ['Période :', `${dateFr(r.arrivee)} → ${dateFr(r.depart)}`],
      ],
      lignes: [[`Séjour ${nuits(r.arrivee, r.depart)} nuit(s) × ${fcfa(r.prixNuit)}`, r.total]],
      totaux: [
        ...mes.map((p) => [`Payé le ${dateFr(p.date)} (${p.mode || '—'})`, p.montant]),
        ['Total payé', paye(r, pay)],
        ['Reste à payer', Math.max(0, r.total - paye(r, pay))],
      ],
    });
  }

  $('#liste').onclick = (e) => {
    const a = e.target.dataset.a;
    if (!a) return;
    const r = rsv.find((r) => r.id === e.target.closest('tr').dataset.id);
    if (a === 'modifier') return editer(r);
    if (a === 'recu') return recuSejour(r);
    if (a === 'arrivee') {
      r.statut = 'en_cours';
      enregistrer('Arrivée enregistrée.');
    } else if (a === 'depart') {
      if (
        r.depart > auj() &&
        !confirm('Le départ est prévu plus tard. Enregistrer un départ anticipé ?')
      )
        return;
      r.statut = 'terminee';
      enregistrer('Départ enregistré.');
    } else if (confirm(`Annuler la réservation ${r.id} de ${nom(r.client)} ?`)) {
      r.statut = 'annulee';
      enregistrer('Réservation annulée.');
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
