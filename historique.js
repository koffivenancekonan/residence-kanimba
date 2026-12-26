// Historique : journal des réservations et des paiements (qui, quoi, quand), lu dans MySQL
(async () => {
  await sessionReady;
  if (!session) return;
  let hist,
    cli,
    page = 1;
  try {
    [hist, cli] = await Promise.all(['historique', 'clients'].map(charger));
  } catch (e) {
    $('#liste').innerHTML = `<tr><td>Chargement impossible. ${esc(e.message)}</td></tr>`;
    return;
  }
  const nom = (id) => {
    const c = cli.find((c) => c.id === id);
    return c ? `${c.prenom} ${c.nom}` : '—';
  };
  const quand = (t) => {
    const d = new Date(t.replace(' ', 'T'));
    return isNaN(d)
      ? t
      : d.toLocaleDateString('fr-FR') +
          ' ' +
          d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  };
  const actions = [...new Set(hist.map((h) => h.action))].sort();
  $('#action').innerHTML =
    '<option value="">Toutes les actions</option>' +
    actions.map((a) => `<option>${esc(a)}</option>`).join('');

  function afficher() {
    const q = $('#filtre').value.trim().toLowerCase(),
      ac = $('#action').value,
      de = $('#de').value,
      a = $('#a').value;
    const t = hist
      .filter(
        (h) =>
          `${nom(h.client)} ${h.reservation} ${h.detail}`.toLowerCase().includes(q) &&
          (!ac || h.action === ac) &&
          (!de || h.date_heure.slice(0, 10) >= de) &&
          (!a || h.date_heure.slice(0, 10) <= a),
      )
      .sort((x, y) => y.date_heure.localeCompare(x.date_heure) || y.id - x.id);
    const total = Math.max(1, Math.ceil(t.length / 15));
    page = Math.min(page, total);
    $('#liste').innerHTML =
      '<tr><th>Date</th><th>Action</th><th>Client</th><th>Réservation</th><th>Détail</th><th>Par</th></tr>' +
      (t
        .slice((page - 1) * 15, page * 15)
        .map(
          (h) =>
            `<tr><td>${esc(quand(h.date_heure))}</td><td>${esc(h.action)}</td><td>${esc(nom(h.client))}</td><td><code>${esc(h.reservation)}</code></td><td>${esc(h.detail)}</td><td>${esc(h.utilisateur || '—')}</td></tr>`,
        )
        .join('') ||
        '<tr><td colspan="6">Aucun événement. Les réservations créées à partir de maintenant apparaissent ici.</td></tr>');
    $('#page').textContent = `Page ${page} sur ${total}`;
    $('#prec').disabled = page === 1;
    $('#suiv').disabled = page === total;
  }
  ['filtre', 'action', 'de', 'a'].forEach((i) => {
    $('#' + i).oninput = $('#' + i).onchange = () => {
      page = 1;
      afficher();
    };
  });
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
