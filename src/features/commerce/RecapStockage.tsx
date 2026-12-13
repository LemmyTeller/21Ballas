import { Modal } from '../../components/Modal'
import { Button } from '../../components/ui'
import { formatNombre } from '../../lib/format'
import type { Commande, Lieu } from '../../types'
import { clotureDe, stockageParItem, stockageParLieu, titreCommande } from './api'

// Ce qui entre et sort de chaque lieu, lieu par lieu
export function RecapStockage({
  stockage,
  lieux,
  nomItem,
}: {
  stockage: Map<string, Map<string, number>>
  lieux: Lieu[]
  nomItem: (cle: string) => string
}) {
  const parLieu = [...stockageParLieu(stockage)]
  if (parLieu.length === 0) return <p className="text-sm text-zinc-500">Le stock n’est pas touché.</p>

  return (
    <ul className="space-y-2">
      {parLieu.map(([lieuId, items]) => (
        <li key={lieuId} className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-sm">
          <p className="mb-1 font-semibold text-zinc-100">
            {lieux.find((l) => l.id === lieuId)?.nom ?? 'Lieu supprimé'}
          </p>
          <ul className="space-y-0.5">
            {[...items].map(([reference, delta]) => (
              <li key={reference} className="flex items-baseline justify-between gap-3">
                <span className="text-zinc-300">{nomItem(reference)}</span>
                <span className={`font-semibold tabular-nums ${delta > 0 ? 'text-emerald-400' : 'text-red-300'}`}>
                  {delta > 0 ? '+' : '−'}
                  {formatNombre(Math.abs(delta))}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}

// Récapitulatif d'une commande validée : ce qui a été rangé où, et en quelle quantité
export function StockageModal({
  commande,
  lieux,
  nomItem,
  onClose,
}: {
  commande: Commande
  lieux: Lieu[]
  nomItem: (cle: string) => string
  onClose: () => void
}) {
  return (
    <Modal title={`Stockage — ${titreCommande(commande)}`} onClose={onClose}>
      <RecapStockage stockage={stockageParItem(commande, clotureDe(commande))} lieux={lieux} nomItem={nomItem} />
      <p className="text-xs text-zinc-500">
        Quantités enregistrées à la validation. Un stock qui n’avait pas assez pour une sortie est tombé à 0.
      </p>
      <div className="flex justify-end">
        <Button variant="ghost" onClick={onClose}>
          Fermer
        </Button>
      </div>
    </Modal>
  )
}
