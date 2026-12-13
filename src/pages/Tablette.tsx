import { useState, type FormEvent } from 'react'
import { useMembre } from '../auth/AuthContext'
import { Button, Chargement, ErrorMessage, inputClass } from '../components/ui'
import { useMembres } from '../features/members/useMembres'
import {
  basculerActivite,
  creerActivite,
  deciderClient,
  estConnecte,
  estEnLigne,
  finDesPresences,
  lienTablette,
  mettreEnLigne,
  mettreHorsLigne,
  nomClient,
  regenererCode,
  supprimerActivite,
  supprimerClient,
} from '../features/tablette/api'
import { ID_ACTIVITE_CAISSES, ajouterActiviteCaisses, useCaisses } from '../features/tablette/caisses'
import { CaissesBallas } from '../features/tablette/CaissesBallas'
import { useActivitesTablette, useClientsTablette, useConfigTablette, useEtatTablette } from '../features/tablette/hooks'
import { estPresent, useMaintenant } from '../lib/presence'
import { estValide, formatDate, peutGererLeGroupe } from '../lib/roles'
import { Appareil, Batterie, EnteteApp, IconeApp, Panneau, Reseau } from '../tablette/Appareil'
import type { ClientTablette, Membre } from '../types'

const heure = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

// Applications de la tablette des Ballas
type AppBallas = 'joueurs' | 'activites' | 'caisses' | 'invitation'

const TITRES: Record<AppBallas, string> = {
  joueurs: 'Petite Main',
  activites: 'Activités',
  caisses: 'Caisses',
  invitation: 'Invitation',
}

// Onglet Tablette, côté Ballas, habillé comme la tablette des joueurs : un écran d'accueil avec l'état de la
// tablette, et une application par sujet (joueurs extérieurs, activités, caisses, lien d'invitation)
export function Tablette() {
  const membre = useMembre()
  const membres = useMembres()
  const clients = useClientsTablette()
  const caisses = useCaisses()
  const etat = useEtatTablette()
  const maintenant = useMaintenant(15_000)
  const [ouverte, setOuverte] = useState<AppBallas | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const action = (promesse: Promise<void>) => {
    setErreur(null)
    promesse.catch((e: Error) => setErreur(e.message))
  }
  const valides = membres.data.filter((m) => estValide(m.role))
  const activites = useActivitesTablette()
  const enLigne = estEnLigne(etat.data, maintenant)

  // Les petites mains ne voient les caisses que si l'activité est allumée et la tablette en ligne
  const activiteCaisses = activites.data.find((a) => a.id === ID_ACTIVITE_CAISSES)
  const bloquageCaisses = activites.loading
    ? null
    : !activiteCaisses
      ? {
          message: 'Les petites mains ne voient pas les caisses : l’activité Caisses n’existe pas encore sur la tablette.',
          bouton: { label: 'Ajouter l’activité', onClick: () => action(ajouterActiviteCaisses()) },
        }
      : !activiteCaisses.active
        ? {
            message: 'Les petites mains ne voient pas les caisses : l’activité Caisses est éteinte.',
            bouton: { label: 'Allumer', onClick: () => action(basculerActivite(ID_ACTIVITE_CAISSES, true)) },
          }
        : !enLigne
          ? {
              message:
                'Les petites mains ne voient pas les caisses : la tablette est offline. Mets-la en ligne depuis l’écran d’accueil (il faut être présent).',
            }
          : null

  const barre = (
    <>
      <span className="tabular-nums">{heure(maintenant)}</span>
      <span className="flex-1 text-center tracking-widest text-zinc-500 uppercase">Ballas</span>
      <Reseau enLigne={enLigne} />
      <Batterie />
    </>
  )

  return (
    // Toujours entière dans la page : sa largeur suit aussi la hauteur de la fenêtre (marges de la page comprises)
    <Appareil barre={barre} taille="mx-auto sm:w-[min(100%,calc((100svh-4rem-40px)*4/3))]">
      <div className="pt-2">
        <ErrorMessage>{erreur ?? membres.error}</ErrorMessage>
      </div>
      {ouverte === null ? (
        <div className="grid items-start gap-6 pt-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className="space-y-4">
            <div>
              <p className="text-2xl font-semibold text-zinc-50">Tablette</p>
              <p className="text-sm text-zinc-400">Ce que voient les joueurs extérieurs, et ce qu’on leur ouvre.</p>
            </div>
            <Etat moi={membre} membres={valides} action={action} />
            <Connectees clients={clients.data} maintenant={maintenant} />
          </div>
          <ul className="grid grid-cols-3 gap-x-4 gap-y-6 pt-2 sm:grid-cols-4">
            <IconeApp
              nom="Petite Main"
              badge={clients.data.filter((c) => c.statut === 'en_attente').length}
              onOuvrir={() => setOuverte('joueurs')}
            />
            <IconeApp nom="Activités" onOuvrir={() => setOuverte('activites')} />
            <IconeApp
              nom="Caisses"
              badge={caisses.data.filter((c) => c.statut === 'recuperee').length}
              onOuvrir={() => setOuverte('caisses')}
            />
            <IconeApp nom="Invitation" onOuvrir={() => setOuverte('invitation')} />
          </ul>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3">
          <EnteteApp titre={TITRES[ouverte]} onRetour={() => setOuverte(null)} />
          {ouverte === 'joueurs' && <Joueurs moi={membre} clients={clients} action={action} />}
          {ouverte === 'activites' && <Activites action={action} />}
          {ouverte === 'invitation' && <Lien peutGerer={peutGererLeGroupe(membre)} action={action} />}
          {ouverte === 'caisses' && (
            <CaissesBallas moiUid={membre.uid} clients={clients.data} action={action} bloquage={bloquageCaisses} />
          )}
        </div>
      )}
    </Appareil>
  )
}

type Action = (promesse: Promise<void>) => void

// Petites mains dont la tablette est ouverte en ce moment (signe de vie récent)
function Connectees({ clients, maintenant }: { clients: ClientTablette[]; maintenant: number }) {
  const connectees = clients
    .filter((c) => c.statut === 'accepte' && estConnecte(c, maintenant))
    .sort((a, b) => nomClient(a).localeCompare(nomClient(b), 'fr'))

  return (
    <Panneau title={`Petites mains connectées (${connectees.length})`}>
      {connectees.length === 0 ? (
        <p className="text-sm text-zinc-500">Aucune petite main sur la tablette en ce moment.</p>
      ) : (
        <ul className="space-y-1.5">
          {connectees.map((c) => (
            <li key={c.id} className="flex items-center gap-2 text-sm text-zinc-100">
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-emerald-400" />
              <span className="truncate">{nomClient(c)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panneau>
  )
}

function Etat({ moi, membres, action }: { moi: Membre; membres: Membre[]; action: Action }) {
  const etat = useEtatTablette()
  const maintenant = useMaintenant(15_000)
  const enLigne = estEnLigne(etat.data, maintenant)
  const jeSuisPresent = estPresent(membres.find((m) => m.uid === moi.uid) ?? moi, maintenant)
  const presents = finDesPresences(membres, maintenant) !== null
  const [refus, setRefus] = useState(false)

  const raison = !etat.data?.activee
    ? 'Aucun Ballas ne l’a mise en ligne.'
    : 'Plus aucun Ballas n’était présent : elle est passée offline toute seule.'

  return (
    <Panneau title="État">
      <ErrorMessage>{etat.error}</ErrorMessage>
      {etat.loading ? (
        <Chargement />
      ) : (
        <div className="space-y-3">
          <p className={`flex items-center gap-2 text-lg font-semibold ${enLigne ? 'text-emerald-400' : 'text-zinc-400'}`}>
            <span aria-hidden="true" className={`size-2.5 rounded-full ${enLigne ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
            {enLigne ? 'En ligne' : 'Offline'}
          </p>
          <p className="text-sm text-zinc-400">
            {enLigne
              ? `Ouverte tant qu’un Ballas est présent (au moins jusqu’à ${heure(etat.data!.ouverteJusqua!.toMillis())}, prolongé par leur activité). Elle passe offline dès qu’il n’y a plus personne.`
              : raison}
          </p>
          {refus && !jeSuisPresent && (
            <ErrorMessage>Déclare-toi présent sur l’accueil pour mettre la tablette en ligne.</ErrorMessage>
          )}
          {enLigne ? (
            <Button variant="ghost" onClick={() => action(mettreHorsLigne(moi.uid))}>
              Mettre offline
            </Button>
          ) : (
            <Button
              onClick={() => {
                // La tablette ne vit que tant qu'un Ballas est présent : il faut l'être pour l'allumer
                if (!jeSuisPresent) return setRefus(true)
                setRefus(false)
                action(mettreEnLigne(moi, membres))
              }}
            >
              Mettre en ligne
            </Button>
          )}
          {!enLigne && !presents && (
            <p className="text-xs text-zinc-500">Aucun Ballas n’est présent en ce moment.</p>
          )}
        </div>
      )}
    </Panneau>
  )
}

function Lien({ peutGerer, action }: { peutGerer: boolean; action: Action }) {
  const config = useConfigTablette()
  const [copie, setCopie] = useState(false)
  const lien = config.data ? lienTablette(config.data.code) : null

  return (
    <Panneau>
      <ErrorMessage>{config.error}</ErrorMessage>
      {config.loading ? (
        <Chargement />
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-zinc-400">
            Un joueur extérieur demande l’accès par ce lien, avec son compte Google. Il ne voit que la tablette, jamais
            l’intranet.
          </p>
          {lien ? (
            <div className="flex gap-2">
              <input className={inputClass} value={lien} readOnly onFocus={(e) => e.target.select()} />
              <Button
                variant="ghost"
                onClick={() =>
                  navigator.clipboard.writeText(lien).then(() => {
                    setCopie(true)
                    setTimeout(() => setCopie(false), 2000)
                  })
                }
              >
                {copie ? 'Copié' : 'Copier'}
              </Button>
            </div>
          ) : (
            <p className="text-sm text-zinc-500">Pas encore de lien.</p>
          )}
          {peutGerer && (
            <Button
              variant="ghost"
              onClick={() => {
                if (
                  !lien ||
                  window.confirm('Changer le lien ? L’ancien ne permettra plus de demander l’accès. Les joueurs déjà acceptés gardent le leur.')
                ) {
                  action(regenererCode())
                }
              }}
            >
              {lien ? 'Changer le lien' : 'Créer le lien'}
            </Button>
          )}
        </div>
      )}
    </Panneau>
  )
}

function Joueurs({
  moi,
  clients,
  action,
}: {
  moi: Membre
  clients: ReturnType<typeof useClientsTablette>
  action: Action
}) {
  const peutGerer = peutGererLeGroupe(moi)
  const parDate = (a: ClientTablette, b: ClientTablette) =>
    (b.createdAt?.toMillis() ?? Infinity) - (a.createdAt?.toMillis() ?? Infinity)
  const groupes = [
    { titre: 'Demandes en attente', statut: 'en_attente' as const },
    { titre: 'Acceptées', statut: 'accepte' as const },
    { titre: 'Refusés', statut: 'refuse' as const },
  ]

  return (
    <Panneau>
      <ErrorMessage>{clients.error}</ErrorMessage>
      {clients.loading ? (
        <Chargement />
      ) : (
        <div className="space-y-5">
          {groupes.map(({ titre, statut }) => {
            const liste = clients.data.filter((c) => c.statut === statut).sort(parDate)
            return (
              <section key={statut} className="space-y-2">
                <h3 className="text-sm font-semibold text-zinc-300">
                  {titre} <span className="font-normal text-zinc-500">({liste.length})</span>
                </h3>
                {liste.length === 0 ? (
                  <p className="text-sm text-zinc-500">Personne.</p>
                ) : (
                  <ul className="divide-y divide-zinc-800">
                    {liste.map((c) => (
                      <li key={c.id} className="flex flex-wrap items-center gap-2 py-2">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-zinc-100">{nomClient(c)}</p>
                          <p className="text-xs text-zinc-500">Demande du {formatDate(c.createdAt, true)}</p>
                        </div>
                        {peutGerer && statut !== 'accepte' && (
                          <Button onClick={() => action(deciderClient(c.id, 'accepte', moi.uid))}>Accepter</Button>
                        )}
                        {peutGerer && statut === 'en_attente' && (
                          <Button variant="danger" onClick={() => action(deciderClient(c.id, 'refuse', moi.uid))}>
                            Refuser
                          </Button>
                        )}
                        {peutGerer && statut === 'accepte' && (
                          <Button
                            variant="danger"
                            onClick={() => {
                              if (window.confirm(`Retirer l’accès de ${nomClient(c)} à la tablette ?`)) {
                                action(deciderClient(c.id, 'refuse', moi.uid))
                              }
                            }}
                          >
                            Retirer l’accès
                          </Button>
                        )}
                        {peutGerer && statut === 'refuse' && (
                          <Button
                            variant="ghost"
                            title="Le joueur pourra refaire une demande"
                            onClick={() => {
                              if (window.confirm(`Supprimer la demande de ${nomClient(c)} ? Il pourra en refaire une.`)) {
                                action(supprimerClient(c.id))
                              }
                            }}
                          >
                            Supprimer
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          })}
        </div>
      )}
    </Panneau>
  )
}

function Activites({ action }: { action: Action }) {
  const activites = useActivitesTablette()
  const [nom, setNom] = useState('')
  const triees = [...activites.data].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))

  function ajouter(e: FormEvent) {
    e.preventDefault()
    if (!nom.trim()) return
    action(creerActivite(nom))
    setNom('')
  }

  return (
    <Panneau>
      <ErrorMessage>{activites.error}</ErrorMessage>
      <p className="mb-3 text-sm text-zinc-400">
        Les activités allumées sont visibles des joueurs acceptés quand la tablette est en ligne.
      </p>
      {activites.loading ? (
        <Chargement />
      ) : triees.length === 0 ? (
        <p className="text-sm text-zinc-500">Aucune activité pour le moment.</p>
      ) : (
        <ul className="divide-y divide-zinc-800">
          {triees.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2">
              <span className={`flex-1 text-sm ${a.active ? 'text-zinc-100' : 'text-zinc-500'}`}>{a.nom}</span>
              <button
                type="button"
                role="switch"
                aria-checked={a.active}
                aria-label={`${a.active ? 'Éteindre' : 'Allumer'} ${a.nom}`}
                className={`rounded-full border px-3 py-0.5 text-xs font-medium ${
                  a.active
                    ? 'border-emerald-700 bg-emerald-950 text-emerald-300'
                    : 'border-zinc-700 text-zinc-400 hover:bg-zinc-800'
                }`}
                onClick={() => action(basculerActivite(a.id, !a.active))}
              >
                {a.active ? 'Allumée' : 'Éteinte'}
              </button>
              <button
                type="button"
                aria-label={`Supprimer ${a.nom}`}
                className="text-zinc-500 hover:text-red-300"
                onClick={() => {
                  if (window.confirm(`Supprimer l’activité « ${a.nom} » ?`)) action(supprimerActivite(a.id))
                }}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={ajouter} className="mt-3 flex gap-2">
        <input
          className={inputClass}
          value={nom}
          maxLength={60}
          placeholder="Nouvelle activité"
          onChange={(e) => setNom(e.target.value)}
        />
        <Button type="submit">Ajouter</Button>
      </form>
      {/* Activité intégrée : elle a son application sur la tablette */}
      {!activites.loading && !activites.data.some((a) => a.id === ID_ACTIVITE_CAISSES) && (
        <Button variant="ghost" className="mt-2" onClick={() => action(ajouterActiviteCaisses())}>
          + Activité Caisses
        </Button>
      )}
    </Panneau>
  )
}
