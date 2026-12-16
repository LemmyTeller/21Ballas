export interface VersionEntry {
  version: string
  date: string
  changements: string[]
}

// Journal des versions, de la plus récente à la plus ancienne.
// À chaque montée de version : ajouter une entrée en tête et reporter le numéro dans package.json.
export const CHANGELOG: VersionEntry[] = [
  {
    version: '2.5.0',
    date: '2026-12-16',
    changements: [
      'Thème d’hiver : de petites feuilles vertes aux reflets mauves, un peu givrées, tombent avec quelques flocons.',
    ],
  },
  {
    version: '2.4.0',
    date: '2026-12-16',
    changements: [
      'Thème d’hiver : de petits flocons de neige tombent sur l’intranet et les tablettes. Se coupe dans Paramètres › Affichage.',
      'Tablette des petites mains : une roue dentée dans la barre du haut pour changer son pseudo.',
      'Caisses : une caisse posée reste 10 minutes sur la tablette des petites mains, avec un compte à rebours sous le point. Passé ce délai, elle disparaît des deux tablettes. Un Ballas peut la relancer pour 10 minutes tant qu’elle est en jeu.',
    ],
  },
  {
    version: '2.3.0',
    date: '2026-12-16',
    changements: [
      'Tablette des petites mains : plus d’étape « Je suis dessus ». On touche une caisse sur la carte une fois récupérée, et elle disparaît.',
      'Tablette : tous les membres (Masques compris) se servent de toutes ses fonctions, y compris valider les petites mains et changer le lien d’invitation, quel que soit leur grade.',
    ],
  },
  {
    version: '2.2.0',
    date: '2026-12-13',
    changements: [
      'Accueil : nouvelle tuile Tablette, avec son état (en ligne ou offline) et, en ligne, le nombre et le nom des petites mains connectées.',
      'Tablette offline : la tuile indique les petites mains qui attendent devant leur tablette, et les demandes d’accès à valider.',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-12-13',
    changements: [
      'Tablette : l’application Joueurs devient « Petite Main ».',
      'Sous l’état de la tablette, la liste des petites mains connectées en ce moment.',
      'Tablette des petites mains : l’icône Caisses n’apparaît que s’il y a une caisse à prendre (ou une qu’on suit déjà), avec le nombre de caisses disponibles. Sans activité en cours, l’écran affiche « Pas d’activité en cours ».',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-13',
    changements: [
      'Tablette : première activité, Caisses. Dans l’onglet Tablette, on pose sur une carte les caisses à récupérer (10 Graines de Weed par défaut).',
      'Sur la tablette, l’application Caisses affiche la carte : la petite main touche une caisse pour dire qu’elle est dessus, puis valide qu’elle l’a récupérée. Elle peut en suivre plusieurs à la fois.',
      'Côté Ballas, on voit qui s’occupe de chaque caisse ; une caisse récupérée se clôture, une caisse abandonnée se remet disponible.',
      'L’onglet Tablette prend lui aussi l’allure d’une tablette : l’état sur l’écran d’accueil, puis une application par sujet (Joueurs, Activités, Caisses, Invitation), avec un badge pour les demandes en attente et les caisses récupérées.',
    ],
  },
  {
    version: '1.24.0',
    date: '2026-12-13',
    changements: [
      'Nouvel onglet Tablette : une interface partagée avec des joueurs extérieurs, qui y accèdent par un lien d’invitation et leur compte Google.',
      'À la première connexion, le joueur donne son prénom RP, son nom RP et un pseudo facultatif ; sa demande doit être acceptée. Il ne voit que la tablette, jamais l’intranet.',
      'L’écran des joueurs a l’allure d’une tablette : écran verrouillé (Offline, demande en attente) et écran d’accueil où chaque activité est une application.',
      'Un Ballas présent met la tablette en ligne. Elle passe offline toute seule quand plus aucun Ballas n’est présent.',
      'Activités : la liste de ce que la tablette propose, allumée ou éteinte par les Ballas (contenu à venir).',
    ],
  },
  {
    version: '1.23.0',
    date: '2026-12-13',
    changements: [
      'Accueil : les encarts sont rangés en quatre colonnes remplies depuis le haut, sans trou au milieu de la page, et restent groupés au centre sur un grand écran.',
      'Tâches et Annonces ne dépassent plus la hauteur de l’écran : au-delà, leur liste défile dans l’encart.',
      'Contrats : chaque contrat affiche le nombre de jours avant le paiement. Il passe à l’orange la veille et au rouge le jour où il faut payer, puis indique le retard en jours.',
      'Contrats hebdomadaires : la ligne payée dit quelle échéance est réglée (« vendredi 18 payé »), et marquer payée une échéance encore à plusieurs jours demande confirmation.',
      'Transactions : à la validation, le bouton « Stockage multiple » répartit les items reçus entre plusieurs lieux (une maison et une quantité par stockage) ; le reste va dans le lieu principal.',
      'Transactions : dans l’historique, « Voir le stockage » récapitule ce qui a été rangé dans chaque lieu, et en quelle quantité.',
    ],
  },
  {
    version: '1.22.0',
    date: '2026-11-28',
    changements: [
      'Accueil : on peut mettre un « j’aime » 💜 sur une annonce. Au survol du cœur, on voit qui a aimé.',
    ],
  },
  {
    version: '1.21.0',
    date: '2026-11-18',
    changements: [
      'Contrats : les ardoises. On ouvre une ardoise chez une entreprise, on y ajoute des commandes et on la règle, en tout ou en partie.',
      'Chaque ardoise garde son historique ; le stock n’est pas touché.',
    ],
  },
  {
    version: '1.20.0',
    date: '2026-11-13',
    changements: [
      'Transactions : une transaction qui mêle ventes et achats affiche son solde, en propre et en sale, avec ce qui reste à recevoir ou à payer.',
      'Elle détaille aussi le poids de ce qu’on vend et de ce qu’on achète, en plus du poids total.',
    ],
  },
  {
    version: '1.19.0',
    date: '2026-11-10',
    changements: [
      'Map : nouveau type de point « Adresse », marqué d’une maison noire, avec un commentaire facultatif, et son filtre.',
    ],
  },
  {
    version: '1.18.0',
    date: '2026-11-10',
    changements: ['Tarifs : en créant une vente ou un achat, le montant pour la quantité saisie s’affiche, en propre et en sale.'],
  },
  {
    version: '1.17.0',
    date: '2026-11-10',
    changements: [
      'Nouvel onglet Lucky Wheel : un groupe à qui l’on doit des pochons tente sa chance sur une roue de 16 cases (X2, /2, X1.5, X1.25, /1.5, +10, +5, +20, +25, +1, -5, -10).',
      'Chaque tour est enregistré et visible dans l’historique. Le stock n’est pas touché.',
    ],
  },
  {
    version: '1.16.0',
    date: '2026-11-08',
    changements: [
      'Amendes : deux nouveaux délits moyens, « Flag livraison » et « Flag réception » (récidive 24 h).',
      'Blanchiment : le plafond d’un commerce ne compte plus que le sale en attente. On peut recharger du sale même si du propre attend d’être retiré.',
      'Bizne$$ simplifié : la culture, la zone de transformation et un graphique des entrées et sorties de stock par jour.',
      'Zone de transformation : on y dépose des têtes de weed (500 au plus), elles deviennent des pochons toutes seules (un pochon de 2 têtes toutes les 9 secondes) et restent là pour les go-fast.',
      'La zone sert aussi de stockage : on peut y déposer et y prendre des pochons.',
      'Accueil : la tuile Biz affiche les pochons disponibles et les têtes en cours dans la zone de transformation.',
      'Graphique : graines, têtes et pochons, entrées et sorties sur 14 jours. Les mouvements sont notés à partir de cette version.',
      'Retirés : commandes de caisses, potentiel, bilan et vue Graph.',
    ],
  },
  {
    version: '1.15.0',
    date: '2026-10-21',
    changements: [
      'Pour le moment, les Masques noirs et violets peuvent faire tout ce que font les N1 et N2 sur les données du groupe : stock, tarifs, transactions, blanchiment, carjacking, annuaire, tâches, contrats, annonces, amendes, carte et Bizne$$.',
      'La gestion des membres (validation, grades, retraits, journal) reste réservée aux N1 et N2.',
    ],
  },
  {
    version: '1.14.0',
    date: '2026-10-16',
    changements: [
      'Profil : nouveau champ « Surnom », dès le formulaire d’inscription. Sans surnom, c’est le prénom RP qui sert.',
      'Membres : colonne « Surnom », corrigeable par l’administration.',
      'La copie de la liste des membres utilise le surnom au lieu du nom complet.',
    ],
  },
  {
    version: '1.13.0',
    date: '2026-10-16',
    changements: [
      'Membres : le bouton « Copier la liste » met l’effectif dans le presse-papiers, une ligne par membre (nom, grade pour N1 et N2, numéro sans 555-).',
      'Le même bouton, en icône, se trouve dans la liste de présence de l’accueil.',
    ],
  },
  {
    version: '1.12.0',
    date: '2026-10-16',
    changements: ['Accueil : la liste de présence affiche le numéro de téléphone de chaque membre.'],
  },
  {
    version: '1.11.0',
    date: '2026-10-10',
    changements: [
      'Bizne$$ : une commande de caisses se clôt en nombre de graines récupérées, pour le cas où une caisse n’a pu être vidée qu’en partie.',
      'Le bilan compte les graines récupérées et perdues, et le taux de réussite se calcule sur les graines.',
    ],
  },
  {
    version: '1.10.0',
    date: '2026-10-10',
    changements: [
      'Blanchiment : nos commerces blanchissent en continu, comme en jeu. On y ajoute du sale et on en retire le propre à tout moment.',
      'Chaque commerce affiche son sale, son propre, la place libre sous le plafond et le temps avant d’être vide.',
      '« Relevé » recale l’estimation sur les chiffres lus en jeu.',
      'Accueil : la tuile Blanchiment montre le propre qui attend et les commerces à recharger.',
    ],
  },
  {
    version: '1.9.0',
    date: '2026-10-10',
    changements: ['Bizne$$ : suivi chiffré de l’activité, jour par jour, pour le pilotage du groupe.'],
  },
  {
    version: '1.8.0',
    date: '2026-10-10',
    changements: [
      'Nouvel onglet Bizne$$ : toute la chaîne du business, des caisses de graines aux pochons.',
      'Caisses : on commande, puis on note combien ont été récupérées ou perdues ; 10 graines par caisse entrent au stock.',
      'Établi : un lot de têtes (500 au plus) devient des pochons après son décompte, 2 têtes pour 1 pochon.',
      'Potentiel : ce que tout le stock engagé peut encore donner en pochons, et sa valeur au meilleur tarif.',
      'Bilan sur 7 jours et depuis le début : caisses perdues, taux de réussite, têtes récoltées, pochons produits.',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-10-10',
    changements: [
      'Map : un commerce se pose en choisissant une fiche de l’onglet Blanchiment ; il affiche son zip et suit son nom et son propriétaire.',
      'Nos commerces sont en mauve, ceux des autres groupes à leur couleur, les propriétaires inconnus en gris.',
      'La fiche d’un commerce sur la carte rappelle son type, son taux, sa durée et son plafond de blanchiment.',
      'Accueil : la page occupe presque toute la largeur de l’écran, avec les encarts de saisie à gauche, les encarts de suivi à droite et un espace libre entre les deux.',
    ],
  },
  {
    version: '1.6.0',
    date: '2026-10-10',
    changements: [
      'Nouvel onglet Map : la carte du serveur avec ses zips, à déplacer et zoomer.',
      'Chacun y pose des points : commerce (avec son appartenance), plan de récolte, point d’intérêt, danger.',
      'Plans de récolte : germination, croissance, floraison, 30 minutes chacune ; la carte indique quand arroser et quand récolter.',
      'Un plan prend ses graines dans le stock à la plantation (une par plant) et y rend ses têtes à la récolte (dix par plant), inscrites aussi dans la saisie journalière.',
      'À droite de la carte, la liste des plans avec leur statut, le temps restant et la quantité.',
      'Filtres par type de point, et rappel des plans à arroser ou prêts.',
      'Accueil : nouvelle tuile « Jardinage » avec les plans en cours, leur statut et le temps restant.',
      'L’onglet Event est retiré, l’event étant terminé. L’onglet Inventaire quitte le menu.',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-10-10',
    changements: [
      'Accueil : nouvelle tuile « Biz » avec l’argent sale des coffres et le stock de graines, têtes et pochons de weed.',
      'Accueil : une annonce se corrige (titre et message) ; « Modifier » et « Supprimer » sont rangés sous le bouton « ⋯ ».',
      'Transactions : le numéro de téléphone de la petite main s’affiche sous son nom.',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-10-09',
    changements: [
      'Blanchiment : le tableau « Autres commerces » se trie par zip, croissant ou décroissant, d’un clic sur l’en-tête.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-10-07',
    changements: [
      'Amendes : la récidive dépend de la gravité — aucune pour un délit mineur, 24 h pour un délit moyen, 7 jours pour un délit majeur.',
      'Les récidives de délits majeurs s’affichent en rouge, sur l’accueil comme dans la grille.',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-10-06',
    changements: [
      'Nouvel onglet Event, pour la course au produit : chaque item de l’event rapporte des points par unité en stock.',
      'Le score total se calcule tout seul à partir du Stock et suit chaque entrée en temps réel.',
      'Les gradés choisissent les items et leurs points ; tout le monde voit le score.',
      'Transactions : chaque ligne affiche son poids, et la transaction son poids total.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-10-05',
    changements: ['Menu : un clic sur le logo le rétracte pour gagner de la place, un autre le rouvre.'],
  },
  {
    version: '1.0.0',
    date: '2026-10-05',
    changements: [
      'Version prod : l’intranet sort de sa phase de construction.',
      'Affichage plus compact : l’intranet passe à 90 %. Chacun règle sa taille (100, 90 ou 80 %) dans les Paramètres.',
      'Accueil : le bouton « Disposition » permet à chacun de ranger les encarts à sa façon, en les glissant l’un sur l’autre, et de régler la largeur de chacun.',
      'Ces deux réglages sont gardés dans le navigateur : ils sont à refaire sur un autre appareil.',
    ],
  },
  {
    version: '0.19.2',
    date: '2026-10-05',
    changements: ['Accueil : la tâche « Vol de véhicule demandé » liste les voitures à voler.'],
  },
  {
    version: '0.19.1',
    date: '2026-10-05',
    changements: ['Carjacking : le sale d’une voiture rachetée s’inscrit tout seul dans la saisie journalière.'],
  },
  {
    version: '0.19.0',
    date: '2026-10-05',
    changements: [
      'L’onglet Commerce s’appelle maintenant Transactions.',
      'Une transaction validée inscrit toute seule ses entrées (argent sale reçu, items achetés ou repris) dans la saisie journalière.',
      'Présence : elle se prolonge tant que tu te sers de l’appli, et ne retombe qu’après 4 h sans activité.',
    ],
  },
  {
    version: '0.18.1',
    date: '2026-10-04',
    changements: [
      'Amendes : plus de montant à saisir. L’onglet ne suit que les récidives ; les totaux comptent les amendes.',
    ],
  },
  {
    version: '0.18.0',
    date: '2026-10-04',
    changements: [
      'Nouvel onglet Amendes : la grille joueurs × délits, où chaque amende ouvre 24 h de récidive pour ce joueur et ce délit.',
      'La case affiche le temps de récidive restant et se vide toute seule au bout de 24 h.',
      'Chaque amende peut porter son montant : total par joueur, sur 7 jours et depuis le début.',
      'Historique des amendes, avec la mention « Récidive » quand le joueur s’est fait reprendre dans le délai.',
      'Accueil : l’encart « Récidives en cours » liste qui est en récidive, sur quel délit et pour combien de temps.',
    ],
  },
  {
    version: '0.17.0',
    date: '2026-10-03',
    changements: [
      'Grades : « Admin » n’est plus un grade. Chaque membre apparaît désormais avec son grade RP.',
      'L’administration de l’intranet devient un droit à part, indépendant du grade.',
    ],
  },
  {
    version: '0.16.0',
    date: '2026-10-03',
    changements: [
      'Photos des véhicules : le modèle se choisit dans un catalogue avec recherche, et sa photo s’affiche dans Gestion et dans les Paramètres.',
      'Les véhicules déjà saisis retrouvent leur photo tout seuls quand leur nom correspond à un modèle du catalogue.',
      'Nouvel onglet Carjacking : les voitures à aller voler, avec leur photo. Tout membre clique « Voler » puis « Déposer ».',
      'Une fois la voiture déposée, un gradé indique si elle est rachetée et pour quel montant en sale, ajouté au stock.',
      'Une voiture à voler peut être demandée par un groupe, affiché sur sa fiche.',
      'Accueil : la tâche « Vol de véhicule demandé » apparaît toute seule tant qu’une voiture est à voler.',
    ],
  },
  {
    version: '0.15.0',
    date: '2026-10-03',
    changements: [
      'Nouvel onglet Blanchiment : les commerces recensés en ville, par zip, avec le groupe qui les tient.',
      'Nos commerces en premier, avec l’état du blanchiment : libre, en cours (temps restant) ou prêt à récupérer.',
      'Lancer un blanchiment : montant, taux et durée ; l’appli calcule le propre attendu et l’heure de fin, et sort les billets de 1$ du stock.',
      'Un commerce est standard, sécurisé ou express.',
      'Chaque commerce peut avoir un montant maximal blanchissable : un dépôt ne peut pas le dépasser.',
      'Historique des blanchiments récupérés.',
      'Accueil : petit encart des blanchiments en cours (zip, type, en cours ou terminé).',
    ],
  },
  {
    version: '0.14.0',
    date: '2026-10-03',
    changements: [
      'Accueil : Saisie journalière. Chacun ajoute le butin du jour, item par item ; le stock du lieu choisi monte aussitôt.',
      'La saisie repart de zéro chaque jour à 3 h du matin ; les journées passées restent consultables dans l’historique.',
      'Accueil : Contrats en cours. Sommes à payer avec leur échéance : vert une fois payé, orange la veille de l’échéance, rouge quand le délai est dépassé.',
      'Un contrat peut être hebdomadaire (par exemple tous les vendredis à 21 h) : une fois payé, il redevient à payer pour la semaine suivante.',
      'Tarifs : la section Petites mains liste chaque personne de l’Annuaire rattachée à l’organisation des PM, pour passer directement une vente ou un achat avec elle au tarif commun.',
    ],
  },
  {
    version: '0.13.0',
    date: '2026-10-03',
    changements: [
      'Nouveau type d’organisation : Cartel (les boss), toujours en tête de liste.',
      'Chaque organisation a une couleur, affichée en tuile dans l’Annuaire et dans Tarifs.',
      'Annuaire : la colonne Organisation passe en premier et le tableau est trié par organisation ; un clic sur l’organisation permet de la modifier.',
      'Annuaire : une organisation peut être créée directement depuis la fenêtre d’ajout d’un contact.',
      'Tarifs : les contacts et téléphones d’un partenaire s’ouvrent par un bouton téléphone, au lieu d’être listés sur la page.',
      'Tarifs : une seule grille commune à toutes les petites mains ; on choisit la PM au moment de créer la vente ou l’achat.',
      'Tarifs : les entreprises n’y apparaissent plus pour le moment (elles restent dans l’Annuaire).',
    ],
  },
  {
    version: '0.12.0',
    date: '2026-10-03',
    changements: [
      'Nouvel onglet Annuaire : nom, téléphone, rôle et informations des contacts, rattachés à un groupe, une petite main ou une entreprise.',
      'Recherche par nom, téléphone, rôle ou organisation, et filtres par type.',
      'Nouveau type de partenaire : Entreprise, disponible aussi dans Tarifs.',
      'Tarifs : les contacts d’un partenaire s’affichent sous son nom.',
    ],
  },
  {
    version: '0.11.0',
    date: '2026-10-03',
    changements: [
      'Commerce : une même commande peut mêler des ventes et des achats avec un groupe ou une petite main.',
      'Quand une commande est déjà en cours avec le partenaire, la fenêtre le signale et propose d’y ajouter la vente ou l’achat.',
      'Validation : ce qu’on reçoit et ce qu’on donne se saisissent séparément (propre, sale, items).',
    ],
  },
  {
    version: '0.10.0',
    date: '2026-10-03',
    changements: [
      'Tarifs : le bouton « ⋯ » d’une ligne crée une vente ou un achat avec une quantité, ou complète la commande déjà en cours avec le partenaire.',
      'Nouvel onglet Commerce : ventes et achats en attente, puis historique des commandes validées ou annulées.',
      'Validation par un gradé : montant final en propre et en sale, items repris ou donnés en échange, et mise à jour automatique du stock du lieu choisi.',
      'Tarifs : « On lui vend » affiche la quantité en stock et la valeur totale vendable ; les lignes suivent l’ordre d’ajout.',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-10-03',
    changements: [
      'Nouvel onglet Tarifs : pour chaque groupe et petite main, ce qu’on lui achète et ce qu’on lui vend.',
      'Deux prix par ligne, en propre et en sale (billets de 1$), chacun facultatif.',
      'Les gradés gèrent les partenaires et les prix ; tout le monde peut les consulter.',
      'Stock : les prix d’achat et de vente sont retirés, ils se gèrent désormais dans Tarifs.',
    ],
  },
  {
    version: '0.8.0',
    date: '2026-10-03',
    changements: [
      'Accueil : nouveau module Tâches. Les gradés ajoutent des tâches et règlent leur priorité avec les flèches ; tout le monde peut les cocher une fois réalisées.',
      'Accueil : le titre de bienvenue disparaît et l’encart des présents est plus compact, à droite.',
      'Nouveau style : titres de page au marqueur et bande mauve à gauche des encarts.',
    ],
  },
  {
    version: '0.7.0',
    date: '2026-10-03',
    changements: [
      'Nouvel onglet Stock : les items stockés, rangés par catégorie, avec un onglet par lieu.',
      'Onglet Global : la somme de tous les lieux, avec la répartition sous chaque item.',
      'Les gradés créent les catégories, ajoutent des items ou des armes du catalogue et ajustent les quantités.',
      'Poids de chaque item et arme en stock, et jauge du poids total sur 4 200 kg dans Global.',
      'Prix d’achat et de vente par item, visibles des gradés uniquement.',
      'Inventaire : nouvel onglet Armes (image, nom, catégorie, poids) à côté des items.',
    ],
  },
  {
    version: '0.6.0',
    date: '2026-10-03',
    changements: [
      'Nouvel onglet Gestion : comptes bancaires, anniversaires et véhicules de chaque membre, avec le total du groupe.',
      'Vue Garages : véhicules rangés par lieu (QG, maisons) avec plaque, propriétaire et places occupées.',
      'La roue dentée ouvre désormais les Paramètres : profil RP, anniversaire, solde et tes véhicules.',
      'Un grade supérieur peut corriger le solde d’un membre ; l’admin peut ajouter un véhicule à n’importe qui.',
    ],
  },
  {
    version: '0.5.0',
    date: '2026-10-03',
    changements: [
      'Nouvel onglet Inventaire (Admin, N1, N2) : catalogue des items avec image, nom et poids, et recherche par nom.',
      'Le profil s’ouvre depuis la roue dentée à côté de ton nom ; l’onglet « Mon profil » disparaît du menu.',
    ],
  },
  {
    version: '0.4.0',
    date: '2026-10-02',
    changements: [
      'Retrait d’un joueur avec une raison : Cavale, Absence longue, Mort ou A quitté l’île.',
      'Cavale et Absence longue coupent l’accès ; le joueur peut être réintégré ou supprimé ensuite.',
      'Mort et A quitté l’île suppriment définitivement le joueur.',
      'Le journal indique la raison de chaque révocation et suppression.',
    ],
  },
  {
    version: '0.3.1',
    date: '2026-10-02',
    changements: [
      'Numéro de version affiché sous le bouton de déconnexion, avec ce journal des versions.',
      'Nouvel indicateur de chargement avec le logo Ballas.',
    ],
  },
  {
    version: '0.3.0',
    date: '2026-10-02',
    changements: [
      'Seules les informations RP sont affichées : plus de nom ni de photo de compte.',
      'Nouveaux grades : N1, N2, Masque violet et Masque noir.',
      'Accueil : liste des joueurs avec leur présence et bouton « Je suis présent » (expire après 4 h).',
      'Annonces : bouton « + » pour publier, le formulaire n’est plus affiché en permanence.',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-10-02',
    changements: ['Ajout du rôle Admin.', 'Logo Ballas sur l’écran de connexion, dans le menu et dans l’onglet.'],
  },
  {
    version: '0.1.0',
    date: '2026-10-02',
    changements: [
      'Connexion avec Google et validation des comptes par un gradé.',
      'Accueil avec les annonces du groupe.',
      'Page Membres : demandes d’accès, grades, révocation.',
      'Journal des validations et changements de grade.',
    ],
  },
]

export const VERSION = CHANGELOG[0].version
