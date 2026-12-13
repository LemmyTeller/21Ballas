import { collection, doc, onSnapshot, type DocumentData, type DocumentReference } from 'firebase/firestore'
import { useEffect, useState } from 'react'
import { db } from '../../lib/firebase'
import { useCollection } from '../../lib/useCollection'
import type { ActiviteTablette, ClientTablette, EtatTablette } from '../../types'
import { REF_CONFIG, REF_ETAT } from './api'

export interface DocumentState<T> {
  // null : le document n'existe pas
  data: T | null
  loading: boolean
  error: string | null
}

// Écoute temps réel d'un document. `ref` doit être stable (défini hors composant, ou mémorisé)
function useDocument<T>(ref: DocumentReference<DocumentData> | null): DocumentState<T> {
  const [state, setState] = useState<DocumentState<T>>({ data: null, loading: ref !== null, error: null })

  useEffect(() => {
    if (!ref) return
    return onSnapshot(
      ref,
      (snap) => setState({ data: snap.exists() ? ({ id: snap.id, ...snap.data() } as T) : null, loading: false, error: null }),
      (e) => setState({ data: null, loading: false, error: e.message }),
    )
  }, [ref])

  return state
}

export const useEtatTablette = () => useDocument<EtatTablette>(REF_ETAT)

// Code du lien d'invitation, lisible par les membres seulement
export const useConfigTablette = () => useDocument<{ code: string }>(REF_CONFIG)

// Sa propre demande d'accès, pour un joueur extérieur
export function useMaDemande(uid: string) {
  const [ref] = useState(() => doc(db, 'tabletteClients', uid))
  return useDocument<ClientTablette>(ref)
}

const requeteClients = () => collection(db, 'tabletteClients')
const versClient = (id: string, data: DocumentData) => ({ id, ...data }) as ClientTablette

export function useClientsTablette() {
  return useCollection(requeteClients, versClient)
}

const requeteActivites = () => collection(db, 'tabletteActivites')
const versActivite = (id: string, data: DocumentData) => ({ id, ...data }) as ActiviteTablette

export function useActivitesTablette() {
  return useCollection(requeteActivites, versActivite)
}
