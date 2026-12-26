# Résidence Kanimba (version Vercel + Supabase)

Application de gestion de résidence : chambres, clients, réservations, paiements, reçus, réclamations et historique.
Site statique hébergé sur **Vercel**, données et comptes dans **Supabase**.

## Déploiement
1. Supabase : exécuter `supabase/schema.sql`, créer le compte administrateur et son profil `rk_profiles`, déployer la fonction `rk-user-admin`.
2. Vérifier `supabase-config.js` (URL du projet + clé publique `anon`/`publishable`, jamais `service_role`).
3. Vercel : importer le dépôt, preset **Other**, aucune commande de build, dossier de sortie à la racine.
4. Supabase → Authentication → URL Configuration : ajouter l'adresse Vercel dans **Site URL** et **Redirect URLs** (`https://votre-projet.vercel.app/**`).
5. Supprimer `test-supabase.html` une fois la connexion validée.
