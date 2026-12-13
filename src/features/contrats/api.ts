import { Timestamp, addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../../lib/firebase'
import type { Contrat } from '../../types'

export type ContratSaisie = Pick<Contrat, 'libelle' | 'montant' | 'echeance' | 'heureFixee' | 'hebdo' | 'note'>

function nettoyer(saisie: ContratSaisie): ContratSaisie {
  return { ...saisie, libelle: saisie.libelle.trim(), note: saisie.note.trim() }
}

export async function creerContrat(saisie: ContratSaisie): Promise<void> {
  await addDoc(collection(db, 'contrats'), { ...nettoyer(saisie), paye: false, createdAt: serverTimestamp() })
}

// Changer l'échéance remet le contrat à payer : l'ancien « payé » portait sur l'ancienne échéance
export async function majContrat(contrat: Contrat, saisie: ContratSaisie): Promise<void> {
  const echeanceChangee = saisie.echeance.toMillis() !== contrat.echeance.toMillis()
  await updateDoc(doc(db, 'contrats', contrat.id), { ...nettoyer(saisie), ...(echeanceChangee ? { paye: false } : {}) })
}

export async function supprimerContrat(id: string): Promise<void> {
  await deleteDoc(doc(db, 'contrats', id))
}

const UNE_SEMAINE = 7 * 24 * 3_600_000
const UN_JOUR = 24 * 3_600_000

// Échéance à regarder en ce moment, et si elle est payée.
// Contrat ponctuel : la sienne. Contrat hebdomadaire : une fois l'échéance payée et passée,
// c'est celle de la semaine suivante qui devient due, non payée.
export function echeanceCourante(contrat: Contrat, maintenant: number): { echeance: number; paye: boolean } {
  const echeance = contrat.echeance.toMillis()
  if (contrat.hebdo && contrat.paye && maintenant > echeance) return { echeance: echeance + UNE_SEMAINE, paye: false }
  return { echeance, paye: contrat.paye }
}

// Marque payée (ou non) l'échéance en cours ; pour un contrat hebdomadaire, c'est elle qu'on enregistre
export async function marquerPaye(contrat: Contrat, maintenant: number, paye: boolean): Promise<void> {
  const { echeance } = echeanceCourante(contrat, maintenant)
  await updateDoc(doc(db, 'contrats', contrat.id), { paye, echeance: Timestamp.fromMillis(echeance) })
}

// Jours du calendrier entre aujourd'hui et le jour d'une échéance : 0 le jour même, 1 la veille, négatif une fois
// le jour passé. Compté en dates et non en tranches de 24 h : une échéance demain à 9 h est « demain », même ce soir.
export function joursRestants(echeance: number, maintenant: number): number {
  const jour = (t: number) => {
    const d = new Date(t)
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  }
  return Math.round((jour(echeance) - jour(maintenant)) / UN_JOUR)
}

export type EtatContrat = 'paye' | 'retard' | 'du' | 'proche' | 'a_venir'

// Payé ; sinon en retard une fois l'échéance passée, dû le jour de l'échéance, proche la veille
export function etatContrat(contrat: Contrat, maintenant: number): EtatContrat {
  const { echeance, paye } = echeanceCourante(contrat, maintenant)
  if (paye) return 'paye'
  if (echeance < maintenant) return 'retard'
  const jours = joursRestants(echeance, maintenant)
  if (jours <= 0) return 'du'
  return jours === 1 ? 'proche' : 'a_venir'
}
