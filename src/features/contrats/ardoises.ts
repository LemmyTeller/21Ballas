import {
  collection,
  deleteDoc,
  doc,
  increment,
  serverTimestamp,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '../../lib/firebase'
import { useCollection } from '../../lib/useCollection'
import type { Ardoise, MouvementArdoise } from '../../types'

// Ouvre une ardoise chez une entreprise, avec une première commande éventuelle
export async function ouvrirArdoise(nom: string, montant: number, note: string, parUid: string): Promise<void> {
  const batch = writeBatch(db)
  const ref = doc(collection(db, 'ardoises'))
  batch.set(ref, { nom: nom.trim(), solde: montant, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  if (montant > 0) noter(batch, { id: ref.id, nom: nom.trim() }, 'commande', montant, note, parUid)
  await batch.commit()
}

// Commande (le montant dû augmente) ou règlement (il diminue), noté dans l'historique de l'ardoise.
// L'incrément est atomique : deux saisies en même temps ne s'écrasent pas.
export async function mouvementArdoise(
  ardoise: Pick<Ardoise, 'id' | 'nom'>,
  type: MouvementArdoise['type'],
  montant: number,
  note: string,
  parUid: string,
): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(db, 'ardoises', ardoise.id), {
    solde: increment(type === 'commande' ? montant : -montant),
    updatedAt: serverTimestamp(),
  })
  noter(batch, ardoise, type, montant, note, parUid)
  await batch.commit()
}

function noter(
  batch: ReturnType<typeof writeBatch>,
  ardoise: Pick<Ardoise, 'id' | 'nom'>,
  type: MouvementArdoise['type'],
  montant: number,
  note: string,
  parUid: string,
) {
  batch.set(doc(collection(db, 'mouvementsArdoise')), {
    ardoiseId: ardoise.id,
    ardoiseNom: ardoise.nom,
    type,
    montant,
    note: note.trim(),
    parUid,
    createdAt: serverTimestamp(),
  })
}

// Une ardoise soldée qui ne sert plus ; son historique reste
export async function supprimerArdoise(id: string): Promise<void> {
  await deleteDoc(doc(db, 'ardoises', id))
}

const requeteArdoises = () => collection(db, 'ardoises')
const versArdoise = (id: string, data: DocumentData) => ({ id, ...data }) as Ardoise

export function useArdoises() {
  return useCollection(requeteArdoises, versArdoise)
}

const requeteMouvements = () => collection(db, 'mouvementsArdoise')
const versMouvement = (id: string, data: DocumentData) => ({ id, ...data }) as MouvementArdoise

export function useMouvementsArdoise() {
  return useCollection(requeteMouvements, versMouvement)
}
