import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { useMaintenant } from '../../lib/presence'
import { REFERENCE_GRAINE } from '../../lib/carte'
import { db } from '../../lib/firebase'
import { useCollection } from '../../lib/useCollection'
import type { CaisseTablette, StatutCaisse } from '../../types'

// Activité intégrée : son document a un id fixe, que les règles lisent pour savoir si elle est allumée
export const ID_ACTIVITE_CAISSES = 'caisses'

// Contenu d'une caisse pour le moment : 10 Graines de Weed
export const CONTENU_CAISSE = { reference: REFERENCE_GRAINE, quantite: 10 }

const NOMS: Record<string, string> = { [REFERENCE_GRAINE]: 'Graines de Weed' }
export const contenuCaisse = (c: Pick<CaisseTablette, 'reference' | 'quantite'>) =>
  `${c.quantite} ${NOMS[c.reference] ?? `× item ${c.reference}`}`

export const STATUTS_CAISSE: Record<StatutCaisse, { label: string; couleur: string; texte: string }> = {
  disponible: { label: 'Disponible', couleur: '#a855f7', texte: 'text-purple-300' },
  en_cours: { label: 'En cours', couleur: '#f59e0b', texte: 'text-amber-300' },
  recuperee: { label: 'Récupérée', couleur: '#10b981', texte: 'text-emerald-300' },
}

const caisse = (id: string) => doc(db, 'tabletteCaisses', id)

// ---- Minuteur ----

// Une caisse posée n'est récupérable que pendant 10 minutes. Doit rester aligné sur firestore.rules
export const DUREE_CAISSE_MIN = 10
const DUREE_CAISSE_MS = DUREE_CAISSE_MIN * 60_000

// Millisecondes restantes ; null : caisse sans minuteur (posée avant lui), ou écriture pas encore confirmée
export function restantCaisse(c: Pick<CaisseTablette, 'lanceeAt'>, maintenant: number): number | null {
  if (!c.lanceeAt) return null
  return Math.max(0, c.lanceeAt.toMillis() + DUREE_CAISSE_MS - maintenant)
}

// Disponible mais plus récupérable : elle disparaît des deux tablettes, et les Ballas la suppriment
export const estExpiree = (c: Pick<CaisseTablette, 'statut' | 'lanceeAt'>, maintenant: number) =>
  c.statut === 'disponible' && restantCaisse(c, maintenant) === 0

// 9:05
export function formatMinuteur(ms: number): string {
  const secondes = Math.ceil(ms / 1000)
  return `${Math.floor(secondes / 60)}:${String(secondes % 60).padStart(2, '0')}`
}

// ---- Côté Ballas ----

export async function ajouterActiviteCaisses(): Promise<void> {
  await setDoc(doc(db, 'tabletteActivites', ID_ACTIVITE_CAISSES), {
    nom: 'Caisses',
    // Allumée dès sa création : on l'ajoute pour s'en servir
    active: true,
    createdAt: serverTimestamp(),
  })
}

export async function creerCaisse(
  position: { x: number; y: number },
  saisie: { quantite: number; note: string },
  uid: string,
): Promise<void> {
  await addDoc(collection(db, 'tabletteCaisses'), {
    x: position.x,
    y: position.y,
    reference: CONTENU_CAISSE.reference,
    quantite: Math.max(1, Math.round(saisie.quantite)),
    note: saisie.note.trim().slice(0, 200),
    statut: 'disponible',
    clientUid: null,
    prisAt: null,
    recupereeAt: null,
    creeParUid: uid,
    createdAt: serverTimestamp(),
    lanceeAt: serverTimestamp(),
  })
}

// La caisse repart pour toutes les petites mains, pour 10 nouvelles minutes (temps écoulé, erreur…)
export async function remettreDisponible(id: string): Promise<void> {
  await updateDoc(caisse(id), {
    statut: 'disponible',
    clientUid: null,
    prisAt: null,
    recupereeAt: null,
    lanceeAt: serverTimestamp(),
  })
}

export async function supprimerCaisse(id: string): Promise<void> {
  await deleteDoc(caisse(id))
}

const requeteToutes = () => collection(db, 'tabletteCaisses')
const versCaisse = (id: string, data: DocumentData) => ({ id, ...data }) as CaisseTablette

export function useCaisses() {
  return useCollection(requeteToutes, versCaisse)
}

// ---- Côté petite main ----

// En un geste : la petite main touche la caisse sur la carte, elle est à elle et récupérée
export async function recupererCaisse(id: string, uid: string): Promise<void> {
  await updateDoc(caisse(id), {
    statut: 'recuperee',
    clientUid: uid,
    prisAt: serverTimestamp(),
    recupereeAt: serverTimestamp(),
  })
}

// Caisse prise avec l'ancienne étape « Je suis dessus » (statut en_cours) : on la valide récupérée
export async function caisseRecuperee(id: string): Promise<void> {
  await updateDoc(caisse(id), { statut: 'recuperee', recupereeAt: serverTimestamp() })
}

// Ce qu'une petite main a le droit de lire : les caisses disponibles, et les siennes. Les règles ne filtrent pas,
// d'où deux requêtes, chacune limitée à ce qu'elle peut voir. `actif` : false tant que l'activité est éteinte (les
// règles refuseraient la lecture), et rien n'est écouté.
export function useCaissesPetiteMain(uid: string, actif = true) {
  const [disponibles, setDisponibles] = useState<CaisseTablette[]>([])
  const [miennes, setMiennes] = useState<CaisseTablette[]>([])
  const [chargees, setChargees] = useState({ disponibles: false, miennes: false })
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!actif) return
    const col = collection(db, 'tabletteCaisses')
    const lire = (cle: 'disponibles' | 'miennes', ranger: (c: CaisseTablette[]) => void) => [
      (snap: { docs: { id: string; data: () => DocumentData }[] }) => {
        ranger(snap.docs.map((d) => versCaisse(d.id, d.data())))
        setChargees((c) => ({ ...c, [cle]: true }))
      },
      (e: Error) => setError(e.message),
    ] as const
    const arreter = [
      onSnapshot(query(col, where('statut', '==', 'disponible')), ...lire('disponibles', setDisponibles)),
      onSnapshot(query(col, where('clientUid', '==', uid)), ...lire('miennes', setMiennes)),
    ]
    return () => arreter.forEach((a) => a())
  }, [uid, actif])

  // Chaque seconde : le compte à rebours, et les caisses dont le temps est écoulé quittent la carte
  const maintenant = useMaintenant(1000)

  if (!actif) return { disponibles: [], miennes: [], maintenant, loading: false, error: null }
  return {
    disponibles: disponibles.filter((c) => !estExpiree(c, maintenant)),
    miennes,
    maintenant,
    loading: !chargees.disponibles || !chargees.miennes,
    error,
  }
}
