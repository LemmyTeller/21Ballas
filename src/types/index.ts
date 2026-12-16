import type { Timestamp } from 'firebase/firestore'

export type Role = 'pending' | 'membre' | 'officier' | 'n2' | 'n1' | 'admin' | 'revoque'

// Raisons qui coupent l'accès en gardant la fiche (réintégration possible)
export type RaisonRevocation = 'cavale' | 'absence' | 'refus'
// Raisons qui suppriment définitivement le joueur
export type RaisonSuppression = 'mort' | 'quitte_ile'
export type RaisonSortie = RaisonRevocation | RaisonSuppression

// Fiche publique : uniquement des informations RP. L'email du compte vit dans users/{uid}/prive/compte.
export interface Membre {
  uid: string
  nomRP: string
  // Surnom du personnage ; vide ou absent : c'est son prénom qui sert (voir surnomAffiche)
  surnomRP?: string
  telephoneRP: string
  // Anniversaire du personnage, au format JJ/MM
  anniversaireRP?: string
  compteBancaire?: number
  // Grade RP affiché. L'ancienne valeur 'admin' ne subsiste que sur une fiche pas encore migrée.
  role: Role
  // Droit d'administration, indépendant du grade. Il ne vient pas de la fiche publique mais de la zone privée
  // users/{uid}/prive/droits : il n'est donc renseigné que pour le membre connecté lui-même.
  admin?: boolean
  raisonRevocation?: RaisonRevocation
  createdAt: Timestamp | null
  validatedBy?: string
  validatedAt?: Timestamp | null
  present?: boolean
  presenceAt?: Timestamp | null
}

// Lieu disposant d'un garage : QG, maison…
export interface Lieu {
  id: string
  nom: string
  capacite: number
  createdAt: Timestamp | null
}

// Modèle du catalogue des véhicules de GTA V (src/data/vehicules.json, généré par `npm run vehicules`)
export interface ModeleVehicule {
  // Nom de spawn : c'est lui qui donne l'adresse de la photo
  spawn: string
  nom: string
  marque: string
  classe: string
}

// Voiture à aller voler. Elle avance d'étape en étape, puis finit dans l'historique une fois le rachat renseigné.
export interface Carjacking {
  id: string
  // Nom de spawn du modèle ; null pour un modèle saisi librement, hors catalogue
  spawn: string | null
  modele: string
  note: string
  // Groupe pour lequel la voiture est volée ; null ou absent : pour personne en particulier
  partenaireId?: string | null
  statut: 'a_voler' | 'vole' | 'depose' | 'clos'
  creeParUid: string
  createdAt: Timestamp | null
  voleParUid?: string
  voleAt?: Timestamp | null
  deposeParUid?: string
  deposeAt?: Timestamp | null
  // Renseignés à la clôture : rachetée ou non, montant en sale, lieu où sont entrés les billets de 1$
  rachete?: boolean
  montant?: number | null
  lieuId?: string | null
  closParUid?: string
  closAt?: Timestamp | null
}

// Amende prise par un joueur. Elle ouvre une récidive pour ce joueur et ce délit, dont la durée dépend de la
// gravité du délit (voir src/lib/delits.ts).
export interface Amende {
  id: string
  membreUid: string
  // Nom RP au moment de la saisie : l'historique reste lisible si le joueur quitte le groupe
  membreNom: string
  // Identifiant de la liste fixe des délits
  delit: string
  // Moment où l'amende a été prise : c'est de là que part le délai de récidive
  date: Timestamp
  note: string
  creeParUid: string
  createdAt: Timestamp | null
}

// ---- Bizne$$ : la chaîne caisses → graines → plants → têtes → pochons (règles dans src/lib/biz.ts) ----

// Commande de caisses de graines. Une caisse livrée peut être perdue, en tout ou en partie (elle se vide graine par
// graine) : à la clôture on note combien de graines ont été récupérées.
export interface Caisse {
  id: string
  // Nombre de caisses commandées
  quantite: number
  statut: 'commandee' | 'close'
  creeParUid: string
  createdAt: Timestamp | null
  // Renseignés à la clôture : graines récupérées (les autres sont perdues) et lieu où elles sont entrées.
  // `recuperees` : nombre de caisses vidées en entier ; seul champ des premières clôtures, sans `graines`.
  graines?: number
  recuperees?: number
  lieuId?: string | null
  closParUid?: string
  closAt?: Timestamp | null
}

// Zone de transformation (document zoneTransformation/courante) : les têtes déposées y deviennent des pochons
// en continu, et elle garde les pochons pour les go-fast. État au dernier enregistrement (voir src/lib/biz.ts).
export interface ZoneTransformation {
  // Têtes encore à transformer et pochons prêts, à `releveAt` (valeurs non arrondies)
  tetes: number
  pochons: number
  releveAt: Timestamp | null
}

// Tour de la roue de la chance : des pochons dus à un groupe, la case tirée, et ce qui est dû au final.
// Le stock n'est pas touché.
export interface TirageRoue {
  id: string
  quantite: number
  // Groupe à qui les pochons sont dus ; null : aucun en particulier
  partenaireId: string | null
  // Nom au moment du tirage : l'historique reste lisible si le groupe est supprimé
  partenaireNom: string
  // Indice de la case dans CASES_ROUE, et son libellé au moment du tirage
  caseIndex: number
  libelle: string
  resultat: number
  parUid: string
  createdAt: Timestamp | null
}

// Entrée (delta positif) ou sortie (négatif) de stock d'une graine, d'une tête ou d'un pochon de weed
export interface MouvementStock {
  id: string
  reference: string
  delta: number
  lieuId: string | null
  // D'où vient le mouvement : « Saisie journalière », « Stock », « Plantation »…
  source: string
  parUid: string
  createdAt: Timestamp | null
}

// Ancien fonctionnement : lot de têtes posé sur l'établi, qui devient des pochons au bout de `dureeSecondes`
export interface Transformation {
  id: string
  tetes: number
  dureeSecondes: number
  debut: Timestamp | null
  statut: 'en_cours' | 'recupere'
  // Lieu d'où sont sorties les têtes ; null si le stock n'a pas été touché
  lieuId: string | null
  lanceParUid: string
  createdAt: Timestamp | null
  // Renseignés à la récupération
  pochons?: number
  lieuPochonsId?: string | null
  recupereParUid?: string
  recupereAt?: Timestamp | null
}

// Récolte d'un plan, notée au moment où il disparaît de la carte : sert au bilan
export interface Recolte {
  id: string
  plants: number
  tetes: number
  parUid: string
  createdAt: Timestamp | null
}

export type TypePoint = 'commerce' | 'plan' | 'interet' | 'danger' | 'adresse'
// Étapes de pousse d'un plan de récolte ; « prêt à récolter » se déduit de la fin de la floraison
export type EtapePlan = 'germination' | 'croissance' | 'floraison'

// Point posé sur la carte du serveur (onglet Map). Les champs propres à un type sont null pour les autres.
export interface PointCarte {
  id: string
  type: TypePoint
  // Position en fraction de la carte : 0 à gauche / en haut, 1 à droite / en bas
  x: number
  y: number
  nom: string
  commentaire: string
  // Commerce : 'ballas', id d'un partenaire, ou null si le propriétaire est inconnu
  proprietaireId: string | null
  // Commerce recensé dans l'onglet Blanchiment auquel ce point correspond ; absent ou null : commerce saisi librement.
  // Quand il est renseigné, le nom, le zip et l'appartenance affichés sont ceux de la fiche du Blanchiment ;
  // `nom` et `proprietaireId` n'en gardent qu'une copie, au cas où cette fiche serait supprimée.
  commerceId?: string | null
  // Plan de récolte : nombre de plants, étape de pousse en cours et moment où elle a commencé
  quantite: number | null
  etape: EtapePlan | null
  etapeDebut: Timestamp | null
  creeParUid: string
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
}

export interface Vehicule {
  id: string
  modele: string
  // Lien au catalogue des véhicules, pour la photo ; absent ou null pour un modèle saisi librement
  spawn?: string | null
  plaque: string
  proprietaireUid: string
  // null : véhicule sans garage
  lieuId: string | null
  note: string
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
}

export interface CategorieStock {
  id: string
  nom: string
  createdAt: Timestamp | null
}

// Item suivi en stock. `id` = id de l'item du catalogue ; catégorie commune à tous les lieux, quantité par lieu.
export interface Article {
  id: string
  categorieId: string
  quantites: Record<string, number>
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
}

// Organisation avec laquelle le groupe traite : le Cartel (les boss, joués par les MJ), un autre groupe,
// une petite main (PM) ou une entreprise
export type TypePartenaire = 'cartel' | 'groupe' | 'pm' | 'entreprise'

// Fiche de l'Annuaire : un personnage, comment le joindre, et sa place dans son organisation
export interface Contact {
  id: string
  nom: string
  telephone: string
  // Texte libre : Chef, Bras droit, Vendeur, Patron…
  role: string
  // null : contact sans rattachement
  partenaireId: string | null
  informations: string
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
}

export interface Partenaire {
  id: string
  nom: string
  type: TypePartenaire
  telephone: string
  note: string
  // Couleur de la tuile de l'organisation, au format #rrggbb ; absente sur les fiches anciennes
  couleur?: string
  createdAt: Timestamp | null
}

// `achat` : on lui achète ; `vente` : on lui vend
export type SensTarif = 'achat' | 'vente'

// Ligne de la grille d'un partenaire. `reference` = clé du catalogue (voir Reference).
// Prix en argent propre et en argent sale (billets de 1$), chacun facultatif.
export interface Tarif {
  id: string
  partenaireId: string
  reference: string
  sens: SensTarif
  prixPropre: number | null
  prixSale: number | null
  note: string
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
}

// Butin entré dans une journée de jeu. `id` = jour au format AAAA-MM-JJ ; la journée commence à 3 h du matin.
export interface Saisie {
  id: string
  // Quantité totale saisie dans la journée, par item (clé du catalogue)
  quantites: Record<string, number>
  updatedAt: Timestamp | null
}

// Ardoise ouverte chez une entreprise : ce que le groupe lui doit, au fil des commandes et des règlements.
// Le stock n'est pas touché.
export interface Ardoise {
  id: string
  // Nom de l'entreprise, saisi librement (proposé depuis l'Annuaire)
  nom: string
  // Montant dû à l'instant
  solde: number
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
}

// Ligne de l'historique d'une ardoise : une commande l'augmente, un règlement la diminue
export interface MouvementArdoise {
  id: string
  ardoiseId: string
  // Nom de l'entreprise au moment du mouvement : l'historique reste lisible si l'ardoise est supprimée
  ardoiseNom: string
  type: 'commande' | 'reglement'
  montant: number
  note: string
  parUid: string
  createdAt: Timestamp | null
}

// Somme que le groupe doit payer avant une échéance
export interface Contrat {
  id: string
  // Quoi, ou à qui : « Philippe », « Benny's »…
  libelle: string
  montant: number
  echeance: Timestamp
  // false : seule la date compte, l'échéance tombe en fin de journée
  heureFixee: boolean
  // true : à payer chaque semaine, le même jour à la même heure. `echeance` et `paye` portent alors sur
  // l'échéance en cours ; une fois celle-ci payée et passée, la suivante devient due (voir echeanceCourante).
  hebdo?: boolean
  paye: boolean
  note: string
  createdAt: Timestamp | null
}

export type GenreCommerce = 'standard' | 'securise' | 'express'

// Commerce de la ville capable de blanchir de l'argent sale, repéré par son code postal (zip)
export interface CommerceVille {
  id: string
  zip: string
  nom: string
  description: string
  // 'ballas' : à nous ; id d'un partenaire : à ce groupe ; null : propriétaire inconnu
  proprietaireId: string | null
  // Standard, sécurisé ou express. Absent sur les premières fiches, qui n'avaient que `securise`.
  genre?: GenreCommerce
  // Conservé pour les premières fiches ; vaut toujours `genre === 'securise'` sur les nouvelles
  securise: boolean
  // Part récupérée en propre, en % : 80 → 10 000 $ de sale rendent 8 000 $ de propre. null : inconnu
  taux: number | null
  // Temps de blanchiment ; null : inconnu
  dureeMinutes: number | null
  // Montant maximal d'argent sale que le commerce peut blanchir en une fois ; null ou absent : inconnu
  montantMax?: number | null
  note: string
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
}

// État d'un de nos commerces au dernier relevé (document comptesBlanchiment/{id du commerce}). Le commerce
// blanchit en continu : où il en est maintenant se calcule à partir d'ici (voir src/lib/blanchiment.ts).
export interface CompteBlanchiment {
  id: string
  // Sale en attente et propre disponible, à `releveAt`
  sale: number
  propre: number
  releveAt: Timestamp | null
}

// Ligne du journal d'un commerce : sale ajouté, propre retiré, ou relevé des chiffres lus en jeu
export interface OperationBlanchiment {
  id: string
  type: 'depot' | 'retrait' | 'releve'
  commerceId: string
  // Nom au moment de l'opération : le journal reste lisible si le commerce est supprimé
  commerceNom: string
  // Somme ajoutée ou retirée ; null pour un relevé
  montant: number | null
  // État du commerce juste après l'opération
  sale: number
  propre: number
  // Lieu d'où sont sortis les billets de 1$ d'un ajout ; null sinon
  lieuId: string | null
  parUid: string
  createdAt: Timestamp | null
}

// Ancien fonctionnement, par dépôt unique : conservé pour l'historique, plus aucun n'est créé.
// Dépôt d'argent sale dans un de nos commerces. Taux et durée sont ceux retenus au lancement.
export interface Blanchiment {
  id: string
  commerceId: string
  // Nom au moment du lancement : l'historique reste lisible si le commerce est supprimé
  commerceNom: string
  montant: number
  taux: number
  dureeMinutes: number
  debut: Timestamp
  fin: Timestamp
  // Lieu d'où sont sortis les billets de 1$ ; null si le stock n'a pas été touché
  lieuId: string | null
  statut: 'en_cours' | 'recupere'
  lanceParUid: string
  createdAt: Timestamp | null
  // Renseignés à la récupération
  montantRecupere?: number
  recupereParUid?: string
  recupereAt?: Timestamp | null
}

export type StatutCommande = 'en_attente' | 'validee' | 'annulee'

// Item commandé : vendu (`sens: 'vente'`) ou acheté (`sens: 'achat'`) au partenaire.
// Les prix unitaires sont ceux du tarif au moment de l'ajout.
export interface LigneCommande {
  reference: string
  sens: SensTarif
  quantite: number
  prixPropre: number | null
  prixSale: number | null
}

// Item qui change de main en plus de l'argent, lors du règlement
export interface Echange {
  reference: string
  quantite: number
}

// Part d'un item entrant rangée dans un lieu donné, lors d'un stockage multiple
export interface Repartition {
  reference: string
  lieuId: string
  quantite: number
}

// Commande en cours ou close avec un partenaire. Elle peut mêler des ventes et des achats.
// Les champs de clôture ne sont renseignés qu'à la validation ou à l'annulation, par un gradé.
export interface Commande {
  id: string
  partenaireId: string
  // Nom au moment de la création : la commande reste lisible si le partenaire est supprimé
  partenaireNom: string
  // Sens de la première ligne ; le sens réel est porté par chaque ligne
  sens: SensTarif
  statut: StatutCommande
  lignes: LigneCommande[]
  creeParUid: string
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
  // Règlement réel, après négociation : ce que le groupe a reçu du partenaire, et ce qu'il lui a donné
  recuPropre?: number | null
  recuSale?: number | null
  recuItems?: Echange[]
  payePropre?: number | null
  payeSale?: number | null
  payeItems?: Echange[]
  // Lieu dont le stock a été mis à jour ; null si aucun. Avec un stockage multiple, il reçoit ce qui n'a pas été
  // réparti, et c'est de lui que sortent les items qui partent.
  lieuId?: string | null
  // Stockage multiple : parts des items entrants rangées ailleurs que dans `lieuId`
  repartition?: Repartition[]
  note?: string
  clotureParUid?: string
  clotureAt?: Timestamp | null
}

// Item du catalogue du serveur (src/data/items.json, généré par `npm run items`)
export interface Item {
  id: number
  name: string
  image: string | null
  weight: number
}

// Arme du catalogue du serveur (src/data/armes.json, généré par `npm run items`)
export interface Arme extends Item {
  category: string
}

// Item ou arme du catalogue, tel que le Stock le référence. `cle` = identifiant de l'article :
// l'id pour un item, `arme-<id>` pour une arme (les deux catalogues ont des ids qui se chevauchent).
export interface Reference {
  cle: string
  name: string
  image: string | null
  // Poids unitaire, en kg
  weight: number
  dossier: 'items' | 'weapons'
}

// Tâche à réaliser par le groupe. `ordre` croissant = priorité décroissante.
export interface Tache {
  id: string
  titre: string
  ordre: number
  fait: boolean
  auteurUid: string
  createdAt: Timestamp | null
}

export interface Annonce {
  id: string
  titre: string
  contenu: string
  auteurUid: string
  auteurNom: string
  createdAt: Timestamp | null
  // Membres qui ont mis un « j'aime » ; absent tant que personne n'a aimé
  likes?: string[]
}

export type LogAction = 'validation' | 'refus' | 'changement_role' | 'revocation' | 'reintegration' | 'suppression'

export interface LogEntry {
  id: string
  action: LogAction
  acteurUid: string
  acteurNom: string
  cibleUid: string
  cibleNom: string
  ancienRole: Role
  nouveauRole: Role
  raison?: RaisonSortie
  createdAt: Timestamp | null
}

// ---- Tablette : interface partagée avec des joueurs extérieurs au groupe ----

// Joueur extérieur qui a demandé l'accès à la tablette. Il n'a jamais de fiche dans `users` : les règles
// lui ferment donc tout le reste de l'intranet.
export type StatutClientTablette = 'en_attente' | 'accepte' | 'refuse'

export interface ClientTablette {
  // uid du compte Google
  id: string
  nomRP: string
  prenomRP: string
  // Facultatif
  pseudo: string
  statut: StatutClientTablette
  createdAt: Timestamp | null
  decideParUid?: string
  decideAt?: Timestamp | null
  // Dernier signe de vie de sa tablette (renouvelé tant qu'elle est ouverte) ; null : déconnecté
  vuAt?: Timestamp | null
}

// État public de la tablette (`tablette/etat`). En ligne tant qu'elle est activée et que `ouverteJusqua`
// n'est pas passée : cette heure suit la fin de présence du dernier Ballas présent.
export interface EtatTablette {
  activee: boolean
  ouverteJusqua: Timestamp | null
  majParUid: string
  majAt: Timestamp | null
}

// Activité proposée sur la tablette, allumée ou éteinte par les Ballas
export interface ActiviteTablette {
  id: string
  nom: string
  active: boolean
  createdAt: Timestamp | null
}

// Caisse à récupérer, posée par les Ballas sur la carte de l'activité Caisses de la tablette.
// Une petite main la prend en charge (`en_cours`, elle peut en avoir plusieurs), puis déclare l'avoir récupérée.
export type StatutCaisse = 'disponible' | 'en_cours' | 'recuperee'

export interface CaisseTablette {
  id: string
  // Position en fraction de la carte, comme les points de l'onglet Map
  x: number
  y: number
  // Contenu : un item du catalogue et sa quantité (10 Graines de Weed pour le moment)
  reference: string
  quantite: number
  note: string
  statut: StatutCaisse
  // Petite main qui s'en occupe (uid de son compte de tablette) ; null tant que la caisse est disponible
  clientUid: string | null
  prisAt: Timestamp | null
  recupereeAt: Timestamp | null
  creeParUid: string
  createdAt: Timestamp | null
  // Départ des 10 minutes pendant lesquelles une petite main peut la récupérer (pose, ou relance par un Ballas).
  // Absent sur les caisses posées avant le minuteur : pas de limite
  lanceeAt?: Timestamp | null
}
