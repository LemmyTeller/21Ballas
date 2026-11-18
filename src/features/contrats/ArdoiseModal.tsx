import { useState, type FormEvent } from 'react'
import { Modal } from '../../components/Modal'
import { Button, ErrorMessage, inputClass } from '../../components/ui'
import { formatPrix } from '../../lib/format'
import { formatDate } from '../../lib/roles'
import type { Ardoise, MouvementArdoise } from '../../types'
import { mouvementArdoise, ouvrirArdoise, supprimerArdoise } from './ardoises'

type Action = 'commande' | 'reglement'

// Sans `ardoise` : ouverture d'une ardoise chez une entreprise. Avec : son historique, et une commande à ajouter
// ou un règlement (tout le solde par défaut).
export function ArdoiseModal({
  ardoise,
  mouvements,
  entreprises,
  nomMembre,
  peutGerer,
  moiUid,
  onClose,
}: {
  ardoise?: Ardoise
  // Historique de cette ardoise
  mouvements: MouvementArdoise[]
  // Noms proposés à l'ouverture (organisations de l'Annuaire)
  entreprises: string[]
  nomMembre: (uid: string) => string
  peutGerer: boolean
  moiUid: string
  onClose: () => void
}) {
  const [action, setAction] = useState<Action>('commande')
  const [nom, setNom] = useState('')
  const [montant, setMontant] = useState('')
  const [note, setNote] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const valeur = Number(montant)
  const valide = ardoise
    ? montant !== '' && valeur > 0 && (action === 'commande' || valeur <= ardoise.solde)
    : nom.trim() !== '' && (montant === '' || valeur >= 0)

  async function executer(faire: () => Promise<void>) {
    setEnvoi(true)
    setErreur(null)
    try {
      await faire()
      onClose()
    } catch (e) {
      setErreur((e as Error).message)
      setEnvoi(false)
    }
  }

  function enregistrer(e: FormEvent) {
    e.preventDefault()
    if (!valide) return
    executer(() =>
      ardoise
        ? mouvementArdoise(ardoise, action, valeur, note, moiUid)
        : ouvrirArdoise(nom, montant === '' ? 0 : valeur, note, moiUid),
    )
  }

  function choisir(nouvelle: Action) {
    setAction(nouvelle)
    // Un règlement propose de tout solder
    setMontant(nouvelle === 'reglement' && ardoise ? String(ardoise.solde) : '')
  }

  const historique = [...mouvements].sort(
    (a, b) => (b.createdAt?.toMillis() ?? Infinity) - (a.createdAt?.toMillis() ?? Infinity),
  )

  return (
    <Modal title={ardoise ? `Ardoise — ${ardoise.nom}` : 'Ouvrir une ardoise'} onClose={onClose}>
      {ardoise && (
        <p className="text-sm text-zinc-400">
          Dû :{' '}
          <span className={`text-xl font-semibold tabular-nums ${ardoise.solde > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
            {formatPrix(ardoise.solde)}
          </span>
          {ardoise.solde <= 0 && <span className="ml-2 text-emerald-400">soldée</span>}
        </p>
      )}

      {peutGerer && (
        <form onSubmit={enregistrer} className="space-y-3">
          {ardoise ? (
            <div className="grid grid-cols-2 gap-2">
              {(['commande', 'reglement'] as const).map((a) => (
                <button
                  key={a}
                  type="button"
                  disabled={a === 'reglement' && ardoise.solde <= 0}
                  className={`rounded-lg border p-2 text-sm font-medium disabled:opacity-40 ${
                    action === a ? 'border-purple-500 bg-purple-950/40 text-zinc-100' : 'border-zinc-800 text-zinc-300 hover:bg-zinc-800/50'
                  }`}
                  onClick={() => choisir(a)}
                >
                  {a === 'commande' ? 'Ajouter une commande' : 'Régler'}
                </button>
              ))}
            </div>
          ) : (
            <label className="block space-y-1 text-sm">
              <span className="text-zinc-400">Entreprise</span>
              <input
                className={inputClass}
                value={nom}
                maxLength={60}
                list="ardoise-entreprises"
                placeholder="Black Cat…"
                required
                autoFocus
                onChange={(e) => setNom(e.target.value)}
              />
              <datalist id="ardoise-entreprises">
                {entreprises.map((e) => (
                  <option key={e} value={e} />
                ))}
              </datalist>
            </label>
          )}
          <label className="block space-y-1 text-sm">
            <span className="text-zinc-400">
              {!ardoise
                ? 'Première commande ($, facultatif)'
                : action === 'commande'
                  ? 'Montant de la commande ($)'
                  : 'Montant réglé ($)'}
            </span>
            <input
              type="number"
              className={inputClass}
              value={montant}
              min={0}
              max={ardoise && action === 'reglement' ? ardoise.solde : undefined}
              step="any"
              required={Boolean(ardoise)}
              autoFocus={Boolean(ardoise)}
              onChange={(e) => setMontant(e.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-zinc-400">Note (facultatif)</span>
            <input className={inputClass} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </label>
          <p className="text-xs text-zinc-500">L’ardoise ne touche pas au stock.</p>
          <ErrorMessage>{erreur}</ErrorMessage>
          <div className="flex gap-2">
            {ardoise && ardoise.solde <= 0 && (
              <Button
                variant="danger"
                disabled={envoi}
                onClick={() =>
                  window.confirm(`Supprimer l’ardoise de ${ardoise.nom} ? Son historique est conservé.`) &&
                  executer(() => supprimerArdoise(ardoise.id))
                }
              >
                Supprimer
              </Button>
            )}
            <Button variant="ghost" className="ml-auto" onClick={onClose}>
              Fermer
            </Button>
            <Button type="submit" disabled={envoi || !valide}>
              {!ardoise ? 'Ouvrir' : action === 'commande' ? 'Ajouter' : 'Régler'}
            </Button>
          </div>
        </form>
      )}

      {ardoise && (
        <div className="border-t border-zinc-800 pt-3">
          <p className="mb-1 text-xs tracking-wide text-zinc-500 uppercase">Historique</p>
          {historique.length === 0 ? (
            <p className="text-sm text-zinc-500">Aucun mouvement.</p>
          ) : (
            <ul className="max-h-60 divide-y divide-zinc-800 overflow-y-auto text-sm">
              {historique.map((m) => (
                <li key={m.id} className="flex items-baseline gap-3 py-1.5">
                  <span className="w-24 shrink-0 text-xs text-zinc-500 tabular-nums">{formatDate(m.createdAt, true)}</span>
                  <span className="min-w-0 flex-1 truncate text-zinc-300" title={m.note}>
                    {m.type === 'commande' ? 'Commande' : 'Règlement'}
                    {m.note && <span className="text-zinc-500"> · {m.note}</span>}
                    <span className="text-zinc-600"> · {nomMembre(m.parUid)}</span>
                  </span>
                  <span
                    className={`font-semibold whitespace-nowrap tabular-nums ${
                      m.type === 'commande' ? 'text-red-400' : 'text-emerald-400'
                    }`}
                  >
                    {m.type === 'commande' ? '+' : '−'}
                    {formatPrix(m.montant)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  )
}
