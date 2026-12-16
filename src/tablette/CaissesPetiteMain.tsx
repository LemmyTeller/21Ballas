import { useEffect, useState } from 'react'
import { ErrorMessage } from '../components/ui'
import { Carte, type Marqueur } from '../features/carte/Carte'
import {
  STATUTS_CAISSE,
  caisseRecuperee,
  contenuCaisse,
  formatMinuteur,
  restantCaisse,
  recupererCaisse,
  useCaissesPetiteMain,
} from '../features/tablette/caisses'
import type { ClientTablette } from '../types'
import { EnteteApp } from './Appareil'

// Application Caisses de la tablette : la carte des caisses à récupérer. On touche une caisse une fois récupérée :
// elle disparaît de la carte et les Ballas la voient récupérée.
export function CaissesPetiteMain({ client, onRetour }: { client: ClientTablette; onRetour: () => void }) {
  const { disponibles, miennes, maintenant, loading, error } = useCaissesPetiteMain(client.id)
  const [erreur, setErreur] = useState<string | null>(null)
  // Caisses touchées dont l'écriture n'est pas encore confirmée : retirées de la carte tout de suite
  const [enEnvoi, setEnEnvoi] = useState<string[]>([])
  const [confirmation, setConfirmation] = useState<string | null>(null)

  useEffect(() => {
    if (!confirmation) return
    const minuteur = setTimeout(() => setConfirmation(null), 2500)
    return () => clearTimeout(minuteur)
  }, [confirmation])

  // Les caisses prises avec l'ancienne étape « Je suis dessus » restent affichées jusqu'à ce qu'on les touche
  const visibles = [...disponibles, ...miennes.filter((c) => c.statut === 'en_cours')].filter(
    (c) => !enEnvoi.includes(c.id),
  )
  const recuperees = miennes.filter((c) => c.statut === 'recuperee').length

  const marqueurs: Marqueur[] = visibles.map((c) => {
    // Temps restant pour la récupérer, sous le point ; dernière minute mise en avant
    const restant = c.statut === 'disponible' ? restantCaisse(c, maintenant) : null
    return {
      id: c.id,
      x: c.x,
      y: c.y,
      couleur: STATUTS_CAISSE.disponible.couleur,
      titre: c.note ? `${contenuCaisse(c)} · ${c.note}` : contenuCaisse(c),
      etiquette: restant === null ? '' : formatMinuteur(restant),
      accent: restant !== null && restant < 60_000,
    }
  })

  function recuperer(id: string) {
    const caisse = visibles.find((c) => c.id === id)
    if (!caisse) return
    setErreur(null)
    setEnEnvoi((ids) => [...ids, id])
    const ecriture = caisse.statut === 'en_cours' ? caisseRecuperee(id) : recupererCaisse(id, client.id)
    ecriture
      .then(() => setConfirmation(`${contenuCaisse(caisse)} récupérée`))
      .catch(() => setErreur('Caisse déjà prise ou tablette hors ligne. Réessaie.'))
      .finally(() => setEnEnvoi((ids) => ids.filter((i) => i !== id)))
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <EnteteApp
        titre="Caisses"
        onRetour={onRetour}
        droite={
          <p className="text-xs text-zinc-400">
            {visibles.length} à récupérer
            {recuperees > 0 && ` · ${recuperees} récupérée${recuperees > 1 ? 's' : ''}`}
          </p>
        }
      />
      <ErrorMessage>{error ?? erreur}</ErrorMessage>

      {/* La carte remplit l'écran de la tablette */}
      <div className="relative min-h-72 flex-1">
        <Carte
          marqueurs={marqueurs}
          pose={false}
          taille="absolute inset-0"
          onClicCarte={() => {}}
          onClicMarqueur={recuperer}
        />
        <p className="pointer-events-none absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-xs whitespace-nowrap text-zinc-300">
          {loading
            ? 'Chargement…'
            : visibles.length === 0
              ? 'Aucune caisse à récupérer'
              : 'Touche une caisse quand tu l’as récupérée'}
        </p>
        {confirmation && (
          <p className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 rounded-full bg-emerald-600/90 px-4 py-2 text-sm font-medium whitespace-nowrap text-white">
            ✓ {confirmation}
          </p>
        )}
      </div>
    </div>
  )
}
