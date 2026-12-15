# Administration privée — à valider dans Apps Script

Ce module n'est pas activé et ne doit pas être publié dans GitHub Pages. Il complète le script de tickets existant, sans remplacer Code.gs. Aucune donnée client n'est incluse.

1. Dans le projet Apps Script existant, sous le compte propriétaire ÉcoGestion, ajouter Administration.gs. Conserver les fonctions de tickets et leurs propriétés.
2. Pour rendre l'interface accessible, dans le doGet existant, après les contrôles d'identité, accepter le paramètre admin=1 : `if(e && e.parameter && e.parameter.admin==='1') return ecoAdminPage();` (ajouter e comme paramètre de doGet). Déployer l'application web avec accès limité au propriétaire uniquement. Ne jamais modifier les droits d'accès pour la rendre publique.
3. Dans le contrôle d’arrivée privé, appeler ecoRequireCurrentTicket_(id,ref) sous le verrou avant toute écriture. Refuser l’arrivée si le contrôle échoue. Vérifier que fingerprint couvre les horaires et le destinataire. Le bouton d’annulation définitive cible uniquement le rendez-vous individuel confirmé avec ticket envoyé et demande les notifications Google. Vérifier la libération du créneau. Pour les autres cas, utiliser Agenda. Ne jamais supprimer le planning.
4. Reporter via l'interface privée après accord du client et contrôle des disponibilités dans l'agenda. Le module vérifie les conflits du calendrier principal, pas toutes les règles de réservation ni les autres calendriers. Il conserve l'événement et demande les notifications Google. Le script de tickets existant détecte la modification et peut émettre une nouvelle référence si le rendez-vous reste éligible.
5. Tests avant activation : accès refusé hors compte propriétaire, conflit refusé, annulation et libération du créneau, report sur réservation de test, notification, nouveau PDF, ancien QR refusé, absence d'envois dupliqués. Si Google refuse de modifier un événement issu de sa page de réservation, utiliser l'interface native et vérifier le renouvellement des tickets. Ne pas tester sur un vrai client.
6. La transmission automatique des données du formulaire public à Google Agenda reste non implémentée. Aucune API de préremplissage documentée n'a été identifiée. Le formulaire public contrôle l'adresse saisie, mais la page Google demeure responsable de l'adresse finale. Activer la vérification d'adresse native si l'abonnement le permet, sans modifier l'abonnement.

Le code est préparé pour revue : aucune exécution réelle, aucun changement de réservation, aucun déploiement Apps Script.

Tests locaux avec Node depuis la racine du dépôt

    cat admin/Administration.gs tests/admin.cjs | node

Les simulations remplacent Agenda et les propriétés. Elles simulent le renouvellement sans générer ni envoyer le PDF.
