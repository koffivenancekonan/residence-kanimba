// Tableau de bord : occupation du jour, arrivées et départs, revenus
(async () => {
  await sessionReady;
  if (!session) return;
  try {
    const [ch, cli, rsv, pay, rec] = await Promise.all(
      ['chambres', 'clients', 'reservations', 'paiements', 'reclamations'].map(charger),
    );
    const jour = auj(),
      mois = jour.slice(0, 7),
      bientot = new Date(Date.parse(jour) + 3 * 864e5).toISOString().slice(0, 10);
    const qui = (id) => {
      const c = cli.find((c) => c.id === id);
      return c ? esc(`${c.prenom} ${c.nom}`) : 'Inconnu';
    };
    const libelle = {
      occupee: 'Occupée',
      disponible: 'Disponible',
      maintenance: 'En maintenance',
      reservee: 'Réservée',
      en_attente: 'En attente',
      en_cours: 'En cours',
      resolue: 'Résolue',
      rejetee: 'Rejetée',
    };
    const statut = (c) => statutChambre(c, rsv);
    const nb = (s) => ch.filter((c) => statut(c) === s).length;
    const somme = (l) => l.reduce((n, x) => n + x, 0);
    const du = somme(
      rsv
        .filter((r) => ['en_cours', 'terminee'].includes(r.statut))
        .map((r) => Math.max(0, r.total - paye(r, pay))),
    );
    const taux = Math.round((nb('occupee') / ch.length) * 100) || 0;
    const attente = rec.filter((r) => r.statut === 'en_attente').length;

    $('#stats').innerHTML = [
      ['Chambres', ch.length],
      ['Occupées ce soir', nb('occupee')],
      ['Disponibles', nb('disponible')],
      ['Clients actifs', cli.filter((c) => c.actif).length],
      [
        'Arrivées du jour',
        rsv.filter((r) => r.statut === 'confirmee' && r.arrivee === jour).length,
      ],
      ['Départs du jour', rsv.filter((r) => r.statut === 'en_cours' && r.depart === jour).length],
      [
        'Revenus du mois',
        fcfa(somme(pay.filter((p) => p.date.startsWith(mois)).map((p) => p.montant))),
      ],
      ['Soldes à encaisser', fcfa(du)],
      ['Réclamations en attente', attente],
    ]
      .map(([t, v]) => `<article class="card"><span>${t}</span><strong>${v}</strong></article>`)
      .join('');

    $('#plan').innerHTML =
      [...new Set(ch.map((c) => c.id[0]))]
        .map(
          (b) =>
            `<div class="etage"><span>Bloc ${esc(b)}</span>` +
            ch
              .filter((c) => c.id[0] === b)
              .map(
                (c) =>
                  `<button class="ch ${statut(c)}" data-id="${esc(c.id)}" title="${libelle[statut(c)]}">${esc(c.id)}</button>`,
              )
              .join('') +
            '</div>',
        )
        .join('') +
      '<div class="legende">' +
      ['occupee', 'disponible', 'maintenance', 'reservee']
        .map((s) => `<span class="ch ${s}">${libelle[s]} : ${nb(s)}</span>`)
        .join('') +
      '</div>';
    $('#plan').onclick = (e) => {
      const c = ch.find((c) => c.id === e.target.dataset.id);
      if (!c) return;
      const r = rsv.find((r) => r.chambre === c.id && bloquante(r) && r.depart > jour);
      $('#detail').textContent =
        `Chambre ${c.id} : ${libelle[statut(c)]}, ${fcfa(c.prix)} la nuit${r ? `, ${cli.find((x) => x.id === r.client)?.nom || ''} du ${dateFr(r.arrivee)} au ${dateFr(r.depart)}` : ''}.`;
    };

    const [annee, m] = jour.split('-').map(Number);
    const mois6 = [5, 4, 3, 2, 1, 0].map((i) => new Date(Date.UTC(annee, m - 1 - i, 1)));
    const revenus = mois6.map((d) =>
      somme(
        pay.filter((p) => p.date.startsWith(d.toISOString().slice(0, 7))).map((p) => p.montant),
      ),
    );
    const max = Math.max(...revenus, 1);
    $('#revenus').innerHTML =
      '<div class="barres">' +
      mois6
        .map(
          (d, i) =>
            `<div title="${fcfa(revenus[i])}"><small>${Math.round(revenus[i] / 1000)} k</small><i style="height:${(revenus[i] / max) * 140}px"></i><small>${d.toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' })}</small></div>`,
        )
        .join('') +
      '</div>';
    $('#occupation').innerHTML =
      `<div class="anneau" role="img" aria-label="${taux} % occupé ce soir" style="--t:${taux}%"><strong>${taux} %</strong></div>`;

    const recents = [...pay].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
    $('#paiements').innerHTML =
      '<tr><th>Référence</th><th>Client</th><th>Montant</th><th>Date</th></tr>' +
      recents
        .map(
          (p) =>
            `<tr><td><code>${esc(p.id)}</code></td><td>${qui(rsv.find((r) => r.id === p.reservation)?.client)}</td><td>${fcfa(p.montant)}</td><td>${dateFr(p.date)}</td></tr>`,
        )
        .join('');
    $('#reclamations').innerHTML = [...rec]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(
        (r) =>
          `<li><span>${esc(r.titre)}<small>${qui(r.client)}</small></span><em class="${esc(r.statut)}">${libelle[r.statut]}</em></li>`,
      )
      .join('');
    const evenements = [
      ...rsv
        .filter((r) => r.statut === 'confirmee' && r.arrivee >= jour && r.arrivee <= bientot)
        .map((r) => [r.arrivee, `Arrivée : ${qui(r.client)} (chambre ${esc(r.chambre)})`]),
      ...rsv
        .filter((r) => r.statut === 'en_cours' && r.depart >= jour && r.depart <= bientot)
        .map((r) => [r.depart, `Départ : ${qui(r.client)} (chambre ${esc(r.chambre)})`]),
    ]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(0, 8);
    $('#activites').innerHTML =
      evenements
        .map(([d, t]) => `<li><span>${t}</span><small>${dateFr(d)}</small></li>`)
        .join('') || '<li>Rien de prévu dans les 3 prochains jours.</li>';
    $('#etat').hidden = true;
    $('#contenu').hidden = false;
  } catch (e) {
    $('#etat').textContent = 'Impossible de charger les données. ' + e.message;
  }
})();
