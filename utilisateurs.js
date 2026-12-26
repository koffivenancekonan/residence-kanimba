// Gestion des comptes employés via la fonction Edge sécurisée.
(async () => {
  await sessionReady;
  if (!session || session.role !== 'admin') return;
  let usr = [], courant = null;
  const form = $('#fiche'), champ = n => form.elements[n];
  const roles = {admin:'Administrateur',gestionnaire:'Gestionnaire'};
  async function actionAdmin(action, utilisateur = {}) {
    const {data,error} = await sb.functions.invoke('rk-user-admin',{body:{action,utilisateur}});
    if (error) throw error;
    if (data?.error) throw new Error(data.error);
    return data;
  }
  async function chargerUtilisateurs() {
    const r = await actionAdmin('list');
    usr = r.users || [];
    afficher();
  }
  function afficher() {
    $('#liste').innerHTML =
      '<tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th>État</th><th>Actions</th></tr>' +
      usr.map((u,i)=>`<tr data-i="${i}"><td>${esc(u.nom)}</td><td>${esc(u.email)}</td><td>${esc(roles[u.role]||u.role)}</td>
      <td><span class="badge ${u.actif?'disponible':'occupee'}">${u.actif?'Actif':'Désactivé'}</span></td>
      <td><button data-a="modifier">Modifier</button>${u.id===session.id?'':' <button data-a="supprimer">Supprimer</button>'}</td></tr>`).join('');
  }
  function editer(u) {
    courant=u; form.reset();
    $('#titre').textContent=u?'Modifier l’utilisateur':'Nouvel utilisateur';
    $('#aide').textContent=u?'Laisser le mot de passe vide pour le conserver.':'Le mot de passe doit contenir au moins 8 caractères.';
    if(u){champ('nom').value=u.nom;champ('email').value=u.email;champ('role').value=u.role;champ('actif').checked=u.actif;}
    champ('email').disabled=!!u;
    champ('mdp').required=!u;
    champ('actif').disabled=u?.id===session.id;
    $('#edition').showModal();
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    const d={nom:champ('nom').value.trim(),email:champ('email').value.trim(),role:champ('role').value,actif:champ('actif').checked};
    const password=champ('mdp').value;
    if(!courant && password.length<8)return alert('Le mot de passe doit contenir au moins 8 caractères.');
    try{
      await actionAdmin(courant?'update':'create',{...d,id:courant?.id,password});
      $('#edition').close();toast(courant?'Utilisateur modifié.':'Compte employé créé.');
      await chargerUtilisateurs();
    }catch(err){alert('Opération impossible : '+(err.message||err));}
  };
  $('#liste').onclick=async e=>{
    const a=e.target.dataset.a;if(!a)return;
    const u=usr[e.target.closest('tr').dataset.i];
    if(a==='modifier')return editer(u);
    if(u.id===session.id)return alert('Vous ne pouvez pas supprimer votre propre compte.');
    if(confirm(`Désactiver et supprimer le compte de ${u.nom} ?`)){
      try{await actionAdmin('delete',{id:u.id});toast('Compte supprimé.');await chargerUtilisateurs();}
      catch(err){alert('Suppression impossible : '+err.message);}
    }
  };
  $('#ajouter').onclick=()=>editer(null);
  $('.annuler').onclick=()=>$('#edition').close();
  try{await chargerUtilisateurs();}catch(err){$('#liste').innerHTML=`<tr><td>Chargement impossible : ${esc(err.message)}</td></tr>`;}
})();
