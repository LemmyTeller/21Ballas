import { Link } from 'react-router-dom'
import { Card, Chargement, ErrorMessage } from '../../components/ui'
import { useMaintenant } from '../../lib/presence'
import { estConnecte, estEnLigne, nomClient } from '../tablette/api'
import { useClientsTablette, useEtatTablette } from '../tablette/hooks'

// Résumé pour l'accueil : la tablette est-elle en ligne, et combien de petites mains y sont connectées.
// La gérer se fait depuis l'onglet Tablette.
export function TabletteTuile() {
  const etat = useEtatTablette()
  const clients = useClientsTablette()
  // Assez souvent pour voir la tablette passer offline, ou une petite main se déconnecter
  const maintenant = useMaintenant(15_000)
  const enLigne = estEnLigne(etat.data, maintenant)
  // Une petite main dont la tablette est ouverte compte comme connectée même si la tablette est offline :
  // elle est alors devant l'écran « Offline », à attendre qu'un Ballas la mette en ligne
  const connectees = clients.data
    .filter((c) => c.statut === 'accepte' && estConnecte(c, maintenant))
    .sort((a, b) => nomClient(a).localeCompare(nomClient(b), 'fr'))
  const demandes = clients.data.filter((c) => c.statut === 'en_attente').length

  return (
    <Card
      className="p-4!"
      title="Tablette"
      action={
        <Link to="/tablette" className="text-xs text-zinc-500 hover:text-purple-300">
          Ouvrir
        </Link>
      }
    >
      <ErrorMessage>{etat.error ?? clients.error}</ErrorMessage>
      {etat.loading || clients.loading ? (
        <Chargement />
      ) : (
        <div className="space-y-2">
          <p className={`flex items-center gap-2 font-semibold ${enLigne ? 'text-emerald-400' : 'text-zinc-400'}`}>
            <span aria-hidden="true" className={`size-2 rounded-full ${enLigne ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
            {enLigne ? 'En ligne' : 'Offline'}
          </p>
          {(enLigne || connectees.length > 0) && (
            <>
              <p className={`text-sm ${enLigne ? 'text-zinc-400' : 'text-amber-300'}`}>
                <span className="font-semibold tabular-nums">{connectees.length}</span>{' '}
                {enLigne
                  ? connectees.length > 1
                    ? 'petites mains connectées'
                    : 'petite main connectée'
                  : connectees.length > 1
                    ? 'petites mains attendent la tablette'
                    : 'petite main attend la tablette'}
              </p>
              {connectees.length > 0 && (
                <ul className="space-y-0.5 text-sm text-zinc-300">
                  {connectees.map((c) => (
                    <li key={c.id} className="truncate">
                      {nomClient(c)}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {/* Demandes d'accès à valider dans l'application Petite Main */}
          {demandes > 0 && (
            <p className="text-xs text-amber-300">
              {demandes} demande{demandes > 1 ? 's' : ''} d’accès en attente
            </p>
          )}
        </div>
      )}
    </Card>
  )
}
