// Réclamations : signalement, photo, statut, intervention et suivi
(async () => {
  await sessionReady;
  if (!session) return;
  let rec, res, courante;
  try {
    [rec, res] = await Promise.all(['reclamations', 'clients'].map(charger));
  } catch (e) {
    $('#liste').innerHTML = `<tr><td>Chargement impossible. ${esc(e.message)}</td></tr>`;
    return;
  }
  const form = $('#fiche'),
    suivi = $('#traitement');
  const noms = {
    en_attente: 'En attente',
    en_cours: 'En cours',
    resolue: 'Résolue',
    rejetee: 'Rejetée',
  };
  const nom = (id) => {
    const r = res.find((r) => r.id === id);
    return r ? `${r.prenom} ${r.nom}` : 'Inconnu';
  };
  const jour = (d) => new Date(d).toLocaleDateString('fr-FR');
  const auj = () => new Date().toISOString().slice(0, 10);

  // localStorage est limité : on prévient si la photo ne tient pas
  function enregistrer(message) {
    try {
      sauver('reclamations', rec);
    } catch {
      return toast('Stockage plein : réessayez sans photo.'), false;
    }
    afficher();
    notifier();
    toast(message);
    return true;
  }

  function afficher() {
    const q = $('#filtre').value.trim().toLowerCase(),
      s = $('#statut').value;
    const t = rec
      .filter(
        (r) =>
          `${r.id} ${r.titre} ${nom(r.client)}`.toLowerCase().includes(q) && (!s || r.statut === s),
      )
      .sort((a, b) => b.date.localeCompare(a.date));
    $('#liste').innerHTML =
      '<tr><th>Référence</th><th>Problème</th><th>Client</th><th>Date</th><th>Intervenant</th><th>Statut</th><th>Actions</th></tr>' +
      (t
        .map(
          (
            r,
          ) => `<tr data-id="${esc(r.id)}"><td><code>${esc(r.id)}</code></td><td>${esc(r.titre)}</td><td>${esc(nom(r.client))}</td><td>${jour(r.date)}</td><td>${esc(r.intervenant || '—')}</td>
        <td><span class="badge ${esc(r.statut)}">${noms[r.statut]}</span></td><td><button>Traiter</button></td></tr>`,
        )
        .join('') || '<tr><td colspan="7">Aucune réclamation pour ces filtres.</td></tr>');
  }

  $('#ajouter').onclick = () => {
    form.reset();
    form.elements.client.innerHTML =
      '<option value="">Choisir un client</option>' +
      res
        .filter((r) => r.actif)
        .map((r) => `<option value="${esc(r.id)}">${esc(nom(r.id))}</option>`)
        .join('');
    $('#edition').showModal();
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const f = form.elements,
      titre = f.titre.value.trim(),
      description = f.description.value.trim();
    if (!titre || !description) return alert('Le titre et la description sont obligatoires.');
    let photo = '';
    try {
      if (f.photo.files[0]) photo = await reduire(f.photo.files[0]);
    } catch {
      return alert('Image illisible.');
    }
    const numero = Math.max(0, ...rec.map((r) => +r.id.slice(4))) + 1;
    rec.push({
      id: 'REC-' + String(numero).padStart(3, '0'),
      client: f.client.value,
      titre,
      description,
      photo,
      statut: 'en_attente',
      date: auj(),
      suivi: [],
    });
    if (enregistrer('Réclamation enregistrée.')) $('#edition').close();
    else rec.pop();
  };

  $('#liste').onclick = (e) => {
    if (e.target.tagName !== 'BUTTON') return;
    courante = rec.find((r) => r.id === e.target.closest('tr').dataset.id);
    $('#sujet').textContent = courante.titre;
    $('#infos').innerHTML =
      `<p>${esc(courante.description || 'Pas de description.')}</p>` +
      (courante.photo?.startsWith('data:image/')
        ? `<img src="${esc(courante.photo)}" alt="Photo du problème">`
        : '') +
      `<ul>${(courante.suivi || []).map((h) => `<li><span>${noms[h.statut]}${h.note ? ` : ${esc(h.note)}` : ''}</span><small>${jour(h.date)}</small></li>`).join('')}</ul>`;
    suivi.elements.statut.value = courante.statut;
    suivi.elements.intervenant.value = courante.intervenant || '';
    suivi.elements.note.value = '';
    $('#suivi').showModal();
  };

  suivi.onsubmit = (e) => {
    e.preventDefault();
    const f = suivi.elements,
      statut = f.statut.value,
      intervenant = f.intervenant.value.trim();
    if (statut === 'en_cours' && !intervenant) return alert('Indiquez l’intervenant assigné.');
    Object.assign(courante, { statut, intervenant });
    (courante.suivi ||= []).push({ date: auj(), statut, note: f.note.value.trim() });
    if (enregistrer('Réclamation mise à jour.')) $('#suivi').close();
  };

  document
    .querySelectorAll('.annuler')
    .forEach((b) => (b.onclick = () => b.closest('dialog').close()));
  $('#filtre').oninput = $('#statut').onchange = afficher;
  afficher();
})();
