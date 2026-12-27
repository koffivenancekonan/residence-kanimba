// Paiements : encaissement par séjour (acompte et solde), reçus, filtres
(async () => {
  await sessionReady;
  if (!session) return;
  let rsv,
    cli,
    pay,
    page = 1;
  try {
    [rsv, cli, pay] = await Promise.all(['reservations', 'clients', 'paiements'].map(charger));
  } catch (e) {
    $('#liste').innerHTML = `<tr><td>Chargement impossible. ${esc(e.message)}</td></tr>`;
    return;
  }
  const form = $('#fiche'),
    champ = (n) => form.elements[n];
  const nom = (id) => {
    const c = cli.find((c) => c.id === id);
    return c ? `${c.prenom} ${c.nom}` : 'Inconnu';
  };
  const reste = (r) => r.total - paye(r, pay);
  const etat = (r) => (reste(r) <= 0 ? 'paye' : paye(r, pay) > 0 ? 'acompte' : 'impaye');
  const etats = {
    paye: ['Soldé', 'disponible'],
    acompte: ['Acompte', 'maintenance'],
    impaye: ['Impayé', 'occupee'],
  };
  const enregistrer = async (m) => {
    try {
      await sauver('paiements', pay);
    } catch {
      setTimeout(() => location.reload(), 3000);
      return false;
    }
    afficher();
    notifier();
    toast(m);
    return true;
  };
  $('#resident').innerHTML =
    '<option value="">Tous les clients</option>' +
    cli.map((c) => `<option value="${esc(c.id)}">${esc(nom(c.id))}</option>`).join('');

  function afficher() {
    const c = $('#resident').value,
      de = $('#de').value,
      a = $('#a').value,
      s = $('#statut').value;
    const t = rsv
      .filter(
        (r) =>
          r.statut !== 'annulee' &&
          (!c || r.client === c) &&
          (!de || r.arrivee >= de) &&
          (!a || r.arrivee <= a),
      )
      .filter((r) => !s || etat(r) === s)
      .sort((x, y) => y.arrivee.localeCompare(x.arrivee));
    const somme = (f) => fcfa(t.reduce((n, r) => n + f(r), 0));
    $('#totaux').innerHTML = [
      ['Encaissé', somme((r) => paye(r, pay))],
      ['Reste à encaisser', somme((r) => Math.max(0, reste(r)))],
    ]
      .map(([k, v]) => `<article class="card"><span>${k}</span><strong>${v}</strong></article>`)
      .join('');
    const total = Math.max(1, Math.ceil(t.length / 10));
    page = Math.min(page, total);
    $('#liste').innerHTML =
      '<tr><th>Séjour</th><th>Client</th><th>Chambre</th><th>Arrivée</th><th>Total</th><th>Payé</th><th>Reste</th><th>État</th><th>Action</th></tr>' +
      (t
        .slice((page - 1) * 10, page * 10)
        .map(
          (
            r,
          ) => `<tr data-id="${esc(r.id)}"><td><code>${esc(r.id)}</code></td><td>${esc(nom(r.client))}</td><td><code>${esc(r.chambre)}</code></td><td>${dateFr(r.arrivee)}</td>
        <td>${fcfa(r.total)}</td><td>${fcfa(paye(r, pay))}</td><td>${fcfa(Math.max(0, reste(r)))}</td><td><span class="badge ${etats[etat(r)][1]}">${etats[etat(r)][0]}</span></td>
        <td>${reste(r) > 0 ? '<button data-a="payer">Encaisser</button>' : '—'}</td></tr>`,
        )
        .join('') || '<tr><td colspan="9">Aucun séjour pour ces filtres.</td></tr>');
    $('#page').textContent = `Page ${page} sur ${total}`;
    $('#prec').disabled = page === 1;
    $('#suiv').disabled = page === total;
    const ids = new Set(t.map((r) => r.id));
    $('#transactions').innerHTML =
      '<tr><th>Référence</th><th>Client</th><th>Séjour</th><th>Montant</th><th>Date</th><th>Mode</th><th>Reçu</th></tr>' +
      (pay
        .filter((p) => ids.has(p.reservation))
        .sort((x, y) => y.date.localeCompare(x.date))
        .slice(0, 10)
        .map(
          (
            p,
          ) => `<tr data-id="${esc(p.id)}"><td><code>${esc(p.id)}</code></td><td>${esc(nom(rsv.find((r) => r.id === p.reservation)?.client))}</td>
        <td><code>${esc(p.reservation)}</code></td><td>${fcfa(p.montant)}</td><td>${dateFr(p.date)}</td><td>${esc(p.mode || '—')}</td><td><button data-a="recu">Reçu</button></td></tr>`,
        )
        .join('') || '<tr><td colspan="7">Aucune transaction.</td></tr>');
  }

  function saisir(r) {
    form.reset();
    champ('reservation').innerHTML =
      '<option value="">Choisir un séjour</option>' +
      rsv
        .filter((x) => x.statut !== 'annulee' && reste(x) > 0)
        .map(
          (x) =>
            `<option value="${esc(x.id)}">${esc(x.id)} · ${esc(nom(x.client))} · reste ${fcfa(reste(x))}</option>`,
        )
        .join('');
    champ('date').value = champ('date').max = auj();
    if (r) {
      champ('reservation').value = r.id;
      champ('montant').value = reste(r);
    }
    $('#edition').showModal();
  }

  function recu(p) {
    const r = rsv.find((x) => x.id === p.reservation);
    montrerRecu({
      titre: 'REÇU DE PAIEMENT',
      numero: p.id,
      infos: [
        ['Client :', nom(r.client)],
        ['Séjour :', r.id],
        ['Chambre :', r.chambre],
        ['Période :', `${dateFr(r.arrivee)} → ${dateFr(r.depart)}`],
      ],
      lignes: [[`Séjour ${nuits(r.arrivee, r.depart)} nuit(s) × ${fcfa(r.prixNuit)}`, r.total]],
      totaux: [
        ['Reste à payer', Math.max(0, reste(r))],
        ['Montant reçu', p.montant],
      ],
      paiement: `${p.mode || '—'} · payé le ${dateFr(p.date)}`,
    });
  }

  champ('reservation').onchange = () => {
    const r = rsv.find((x) => x.id === champ('reservation').value);
    champ('montant').value = r ? reste(r) : '';
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const r = rsv.find((x) => x.id === champ('reservation').value),
      montant = Number(champ('montant').value);
    if (montant > reste(r))
      return alert(`Le montant dépasse le solde restant (${fcfa(reste(r))}).`);
    const p = {
      id: 'TX-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 100),
      reservation: r.id,
      montant,
      date: champ('date').value,
      mode: champ('mode').value,
    };
    pay.push(p);
    $('#edition').close();
    if (await enregistrer('Paiement enregistré.')) recu(p);
  };
  $('#liste').onclick = (e) => {
    if (e.target.dataset.a) saisir(rsv.find((r) => r.id === e.target.closest('tr').dataset.id));
  };
  $('#transactions').onclick = (e) => {
    if (e.target.dataset.a) recu(pay.find((p) => p.id === e.target.closest('tr').dataset.id));
  };
  $('#ajouter').onclick = () => saisir();
  $('.annuler').onclick = () => $('#edition').close();
  ['resident', 'de', 'a', 'statut'].forEach(
    (i) =>
      ($('#' + i).onchange = () => {
        page = 1;
        afficher();
      }),
  );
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
