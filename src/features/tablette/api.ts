import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { DUREE_PRESENCE_H, estPresent } from '../../lib/presence'
import type { EtatTablette, Membre, StatutClientTablette } from '../../types'

export const REF_ETAT = doc(db, 'tablette', 'etat')
export const REF_CONFIG = doc(db, 'tablettePrive', 'config')

const DUREE_PRESENCE_MS = DUREE_PRESENCE_H * 3_600_000

// En ligne : activée par un Ballas, et l'heure de fermeture (fin de présence du dernier Ballas présent) pas passée.
// Doit rester aligné sur tabletteEnLigne dans firestore.rules.
export function estEnLigne(etat: EtatTablette | null | undefined, maintenant: number): boolean {
  return !!etat?.activee && !!etat.ouverteJusqua && maintenant < etat.ouverteJusqua.toMillis()
}

// Heure à laquelle le dernier Ballas présent cessera de l'être, sans compter `saufUid` ; null si plus personne
export function finDesPresences(membres: Membre[], maintenant: number, saufUid?: string): number | null {
  let fin: number | null = null
  for (const m of membres) {
    if (m.uid === saufUid || !estPresent(m, maintenant)) continue
    // presenceAt est null le temps que le serveur confirme l'heure du clic : la présence vient de commencer
    const finM = (m.presenceAt?.toMillis() ?? maintenant) + DUREE_PRESENCE_MS
    if (fin === null || finM > fin) fin = finM
  }
  return fin
}

async function ecrireEtat(activee: boolean, ouverteJusqua: number | null, uid: string) {
  await setDoc(REF_ETAT, {
    activee,
    ouverteJusqua: ouverteJusqua === null ? null : Timestamp.fromMillis(ouverteJusqua),
    majParUid: uid,
    majAt: serverTimestamp(),
  })
}

// Un Ballas présent met la tablette en ligne : elle le reste tant qu'au moins un Ballas est présent
export async function mettreEnLigne(moi: Membre, membres: Membre[]): Promise<void> {
  const maintenant = Date.now()
  const autres = finDesPresences(membres, maintenant, moi.uid)
  const miens = maintenant + DUREE_PRESENCE_MS
  await ecrireEtat(true, Math.max(autres ?? 0, miens), moi.uid)
}

export async function mettreHorsLigne(uid: string): Promise<void> {
  await ecrireEtat(false, null, uid)
}

// Présence déclarée ou prolongée : une tablette en ligne reste ouverte au moins jusqu'à la fin de cette présence.
// Une tablette offline ne se rallume pas toute seule : il faut qu'un Ballas la remette en ligne.
export async function prolongerTablette(uid: string): Promise<void> {
  const snap = await getDoc(REF_ETAT)
  const etat = snap.data() as EtatTablette | undefined
  const maintenant = Date.now()
  if (!estEnLigne(etat, maintenant)) return
  const fin = maintenant + DUREE_PRESENCE_MS
  if (etat!.ouverteJusqua!.toMillis() >= fin) return
  await ecrireEtat(true, fin, uid)
}

// Un Ballas n'est plus présent : la tablette ne reste ouverte que jusqu'à la fin de présence des autres ;
// s'il était le dernier, elle passe offline tout de suite
export async function recalculerTablette(uid: string, membres: Membre[]): Promise<void> {
  const snap = await getDoc(REF_ETAT)
  const etat = snap.data() as EtatTablette | undefined
  const maintenant = Date.now()
  if (!estEnLigne(etat, maintenant)) return
  await ecrireEtat(true, finDesPresences(membres, maintenant, uid) ?? maintenant, uid)
}

// ---- Lien d'invitation ----

function nouveauCode(): string {
  const octets = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(octets, (o) => (o % 36).toString(36)).join('')
}

// Nouveau code : l'ancien lien ne permet plus de demander l'accès (les joueurs déjà acceptés gardent le leur)
export async function regenererCode(): Promise<void> {
  await setDoc(REF_CONFIG, { code: nouveauCode(), majAt: serverTimestamp() })
}

export const lienTablette = (code: string) => `${window.location.origin}/tablette?code=${encodeURIComponent(code)}`

// ---- Joueurs extérieurs ----

export async function demanderAcces(
  uid: string,
  saisie: { nomRP: string; prenomRP: string; pseudo: string },
  code: string,
): Promise<void> {
  await setDoc(doc(db, 'tabletteClients', uid), {
    nomRP: saisie.nomRP.trim().slice(0, 30),
    prenomRP: saisie.prenomRP.trim().slice(0, 30),
    pseudo: saisie.pseudo.trim().slice(0, 30),
    statut: 'en_attente',
    code,
    createdAt: serverTimestamp(),
  })
}

// La petite main change son pseudo (vide : on l'appelle par son prénom RP)
export async function changerPseudo(uid: string, pseudo: string): Promise<void> {
  await updateDoc(doc(db, 'tabletteClients', uid), { pseudo: pseudo.trim().slice(0, 30) })
}

// Signe de vie de la tablette d'une petite main : elle compte comme connectée tant qu'il est récent
export const INTERVALLE_SIGNAL_MS = 60_000
export const DELAI_CONNECTE_MS = 3 * 60_000

export async function signalerConnexion(uid: string, connecte: boolean): Promise<void> {
  await updateDoc(doc(db, 'tabletteClients', uid), { vuAt: connecte ? serverTimestamp() : null })
}

export const estConnecte = (client: { vuAt?: Timestamp | null }, maintenant: number) =>
  !!client.vuAt && maintenant - client.vuAt.toMillis() < DELAI_CONNECTE_MS

export async function deciderClient(id: string, statut: StatutClientTablette, acteurUid: string): Promise<void> {
  await updateDoc(doc(db, 'tabletteClients', id), { statut, decideParUid: acteurUid, decideAt: serverTimestamp() })
}

export async function supprimerClient(id: string): Promise<void> {
  await deleteDoc(doc(db, 'tabletteClients', id))
}

// « Prénom Nom (pseudo) »
export const nomClient = (c: { prenomRP: string; nomRP: string; pseudo: string }) =>
  `${c.prenomRP} ${c.nomRP}${c.pseudo ? ` (${c.pseudo})` : ''}`

// ---- Activités ----

export async function creerActivite(nom: string): Promise<void> {
  await addDoc(collection(db, 'tabletteActivites'), {
    nom: nom.trim().slice(0, 60),
    active: false,
    createdAt: serverTimestamp(),
  })
}

export async function basculerActivite(id: string, active: boolean): Promise<void> {
  await updateDoc(doc(db, 'tabletteActivites', id), { active })
}

export async function supprimerActivite(id: string): Promise<void> {
  await deleteDoc(doc(db, 'tabletteActivites', id))
}
