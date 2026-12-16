import { GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Modal } from '../components/Modal'
import { Button, ErrorMessage, inputClass } from '../components/ui'
import {
  INTERVALLE_SIGNAL_MS,
  changerPseudo,
  demanderAcces,
  estEnLigne,
  nomClient,
  signalerConnexion,
} from '../features/tablette/api'
import { ID_ACTIVITE_CAISSES, useCaissesPetiteMain } from '../features/tablette/caisses'
import { Appareil, Batterie, IconeApp, Reseau } from './Appareil'
import { CaissesPetiteMain } from './CaissesPetiteMain'
import { useActivitesTablette, useEtatTablette, useMaDemande } from '../features/tablette/hooks'
import { auth } from '../lib/firebase'
import { useMaintenant } from '../lib/presence'
import type { ClientTablette, Membre } from '../types'

// Écran des joueurs extérieurs, ouvert par le lien de la tablette, habillé en tablette : cadre de l'appareil,
// barre d'état, écran verrouillé tant que la tablette n'est pas utilisable, écran d'accueil avec une application
// par activité. Il ne montre que la tablette : ni menu, ni lien vers l'intranet. La vraie barrière est dans
// firestore.rules : ces comptes n'ont aucune fiche membre.
export function TabletteApp({ user, membre }: { user: User | null; membre: Membre | null }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-zinc-950 sm:p-4">
      {/* Toujours entière à l'écran : sa largeur suit aussi la hauteur de la fenêtre */}
      <Appareil barre={<BarreEtat user={user} />} taille="sm:w-[min(94vw,calc((100svh-40px)*4/3))]">
        {!user ? (
          <Connexion />
        ) : membre ? (
          // Compte qui a déjà une fiche dans l'intranet (demande de membre en attente, joueur retiré…)
          <Verrou titre="Compte non autorisé">
            Ce compte Google est lié à l’intranet Ballas : il ne peut pas servir sur la tablette. Connecte-toi avec un
            autre compte.
          </Verrou>
        ) : (
          <Joueur user={user} />
        )}
      </Appareil>
    </main>
  )
}

// ---- Barre d'état ----

const heure = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

function BarreEtat({ user }: { user: User | null }) {
  const maintenant = useMaintenant(15_000)
  return (
    <>
      <span className="tabular-nums">{heure(maintenant)}</span>
      <span className="flex-1" />
      {/* L'état n'est lisible qu'une fois connecté */}
      {user && <ReseauEnDirect maintenant={maintenant} />}
      <Batterie />
      {user && <Reglages uid={user.uid} />}
      {user && (
        <button
          type="button"
          className="rounded-full px-2 py-0.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
          onClick={() =>
            // Disparaît tout de suite de la liste des connectés (sans effet pour un compte pas encore accepté)
            signalerConnexion(user.uid, false)
              .catch(() => {})
              .finally(() => signOut(auth))
          }
        >
          Déconnexion
        </button>
      )}
    </>
  )
}

// Roue dentée de la barre d'état : les réglages de la petite main (son pseudo pour le moment)
function Reglages({ uid }: { uid: string }) {
  const demande = useMaDemande(uid)
  const [ouvert, setOuvert] = useState(false)
  const client = demande.data
  // Seulement une fois la demande envoyée, et tant qu'elle n'est pas refusée
  if (!client || client.statut === 'refuse') return null

  return (
    <>
      <button
        type="button"
        aria-label="Paramètres"
        title="Paramètres"
        className="rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
        onClick={() => setOuvert(true)}
      >
        <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M10.3 4.3c.4-1.7 3-1.7 3.4 0a1.7 1.7 0 0 0 2.6 1.1c1.5-.9 3.3.8 2.4 2.4a1.7 1.7 0 0 0 1 2.5c1.8.4 1.8 3 0 3.4a1.7 1.7 0 0 0-1 2.6c.9 1.5-.9 3.3-2.4 2.4a1.7 1.7 0 0 0-2.6 1c-.4 1.8-3 1.8-3.4 0a1.7 1.7 0 0 0-2.5-1c-1.6.9-3.3-.9-2.4-2.4a1.7 1.7 0 0 0-1.1-2.6c-1.7-.4-1.7-3 0-3.4a1.7 1.7 0 0 0 1.1-2.5c-.9-1.6.8-3.3 2.4-2.4a1.7 1.7 0 0 0 2.5-1.1Z"
          />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
      {ouvert && <FenetreReglages client={client} onClose={() => setOuvert(false)} />}
    </>
  )
}

function FenetreReglages({ client, onClose }: { client: ClientTablette; onClose: () => void }) {
  const [pseudo, setPseudo] = useState(client.pseudo)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  function valider(e: FormEvent) {
    e.preventDefault()
    setEnvoi(true)
    setErreur(null)
    changerPseudo(client.id, pseudo)
      .then(onClose)
      .catch(() => setErreur('Impossible d’enregistrer. Réessaie.'))
      .finally(() => setEnvoi(false))
  }

  return (
    <Modal title="Paramètres" onClose={onClose}>
      <form onSubmit={valider} className="space-y-3">
        <p className="text-sm text-zinc-400">
          {client.prenomRP} {client.nomRP}
        </p>
        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">Pseudo (facultatif)</span>
          <input
            className={inputClass}
            value={pseudo}
            maxLength={30}
            placeholder={client.prenomRP}
            autoFocus
            onChange={(e) => setPseudo(e.target.value)}
          />
          <span className="block text-xs text-zinc-500">Vide : la tablette t’appelle par ton prénom RP.</span>
        </label>
        <ErrorMessage>{erreur}</ErrorMessage>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" disabled={envoi || pseudo.trim() === client.pseudo}>
            Enregistrer
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function ReseauEnDirect({ maintenant }: { maintenant: number }) {
  const etat = useEtatTablette()
  return <Reseau enLigne={estEnLigne(etat.data, maintenant)} />
}

// Écran verrouillé : grande horloge, date, et un message
function Verrou({ titre, children, accent = false }: { titre?: string; children?: ReactNode; accent?: boolean }) {
  const maintenant = useMaintenant(15_000)
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 py-8 text-center">
      <div>
        <p className="text-6xl font-extralight tracking-tight text-zinc-50 tabular-nums sm:text-7xl">{heure(maintenant)}</p>
        <p className="mt-1 text-sm text-zinc-300 first-letter:uppercase">
          {new Date(maintenant).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </div>
      {(titre || children) && (
        <div className="max-w-sm space-y-2 rounded-2xl border border-white/10 bg-black/40 px-6 py-5 backdrop-blur">
          {titre && (
            <p className={`text-lg font-semibold ${accent ? 'tracking-[0.3em] text-zinc-400 uppercase' : 'text-zinc-100'}`}>
              {titre}
            </p>
          )}
          {children && <div className="space-y-3 text-sm text-zinc-300">{children}</div>}
        </div>
      )}
    </div>
  )
}

// ---- Les écrans ----

const ANNULATIONS = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request']

function Connexion() {
  const [erreur, setErreur] = useState<string | null>(null)
  const [enCours, setEnCours] = useState(false)

  async function connexion() {
    setErreur(null)
    setEnCours(true)
    try {
      await signInWithPopup(auth, new GoogleAuthProvider())
    } catch (e) {
      const code = (e as { code?: string }).code ?? ''
      if (!ANNULATIONS.includes(code)) setErreur(`Connexion impossible (${code || (e as Error).message})`)
    } finally {
      setEnCours(false)
    }
  }

  return (
    <Verrou titre="Tablette verrouillée">
      <p>Déverrouille-la avec ton compte Google. À ta première connexion, ta demande d’accès devra être validée.</p>
      <ErrorMessage>{erreur}</ErrorMessage>
      <Button className="w-full py-2.5" onClick={connexion} disabled={enCours}>
        Se connecter avec Google
      </Button>
    </Verrou>
  )
}

function Joueur({ user }: { user: User }) {
  const demande = useMaDemande(user.uid)

  if (demande.loading) return <Verrou />
  if (demande.error) return <Verrou titre="Erreur">{demande.error}</Verrou>
  if (!demande.data) return <Demande uid={user.uid} />

  switch (demande.data.statut) {
    case 'en_attente':
      return (
        <Verrou titre="Demande envoyée">
          <p>
            Au nom de <span className="font-medium text-zinc-100">{nomClient(demande.data)}</span>. Elle doit être
            validée avant que tu accèdes à la tablette.
          </p>
        </Verrou>
      )
    case 'refuse':
      return (
        <Verrou titre="Accès refusé">
          <p>Ta demande d’accès à la tablette a été refusée.</p>
        </Verrou>
      )
    case 'accepte':
      return <Ecran client={demande.data} />
  }
}

// Première connexion : nom et prénom RP séparés (pas d'inversion possible), pseudo facultatif
function Demande({ uid }: { uid: string }) {
  const code = new URLSearchParams(window.location.search).get('code') ?? ''
  const [prenomRP, setPrenomRP] = useState('')
  const [nomRP, setNomRP] = useState('')
  const [pseudo, setPseudo] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  if (!code) {
    return (
      <Verrou titre="Lien incomplet">
        <p>Demande le lien de la tablette à la personne qui te l’a donné.</p>
      </Verrou>
    )
  }

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!prenomRP.trim() || !nomRP.trim()) return setErreur('Indique ton prénom et ton nom RP.')
    setEnvoi(true)
    setErreur(null)
    try {
      await demanderAcces(uid, { nomRP, prenomRP, pseudo }, code)
    } catch {
      // Les règles refusent la demande quand le code ne correspond plus
      setErreur('Ce lien n’est plus valable. Demande un nouveau lien.')
      setEnvoi(false)
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center py-6">
      <form
        onSubmit={envoyer}
        className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-black/50 p-6 backdrop-blur"
      >
        <div>
          <p className="text-lg font-semibold text-zinc-100">Bienvenue</p>
          <p className="text-sm text-zinc-400">Première connexion : présente-toi avec ton identité RP.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1 text-sm">
            <span className="text-zinc-400">Prénom RP</span>
            <input
              className={inputClass}
              value={prenomRP}
              maxLength={30}
              placeholder="Prénom"
              autoComplete="off"
              onChange={(e) => setPrenomRP(e.target.value)}
            />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="text-zinc-400">Nom RP</span>
            <input
              className={inputClass}
              value={nomRP}
              maxLength={30}
              placeholder="Nom de famille"
              autoComplete="off"
              onChange={(e) => setNomRP(e.target.value)}
            />
          </label>
        </div>
        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">Pseudo (facultatif)</span>
          <input
            className={inputClass}
            value={pseudo}
            maxLength={30}
            autoComplete="off"
            onChange={(e) => setPseudo(e.target.value)}
          />
        </label>
        <ErrorMessage>{erreur}</ErrorMessage>
        <Button type="submit" className="w-full py-2.5" disabled={envoi}>
          Demander l’accès
        </Button>
      </form>
    </div>
  )
}

// Tablette d'un joueur accepté : écran verrouillé « Offline », ou l'écran d'accueil
// Tant que la tablette d'une petite main acceptée est ouverte et visible, elle envoie un signe de vie :
// les Ballas la voient dans la liste des petites mains connectées
function useSignalConnexion(uid: string) {
  useEffect(() => {
    const envoyer = () => {
      if (document.visibilityState === 'visible') signalerConnexion(uid, true).catch(() => {})
    }
    // Fermeture de la page : on tente de se retirer de la liste (sinon on en sort au bout de quelques minutes)
    const quitter = () => {
      signalerConnexion(uid, false).catch(() => {})
    }
    envoyer()
    const intervalle = setInterval(envoyer, INTERVALLE_SIGNAL_MS)
    document.addEventListener('visibilitychange', envoyer)
    window.addEventListener('pagehide', quitter)
    return () => {
      clearInterval(intervalle)
      document.removeEventListener('visibilitychange', envoyer)
      window.removeEventListener('pagehide', quitter)
    }
  }, [uid])
}

function Ecran({ client }: { client: ClientTablette }) {
  useSignalConnexion(client.id)
  const etat = useEtatTablette()
  const maintenant = useMaintenant(15_000)

  if (etat.loading) return <Verrou />
  if (!estEnLigne(etat.data, maintenant)) {
    return (
      <Verrou titre="Offline" accent>
        <p>La tablette n’est pas disponible pour le moment.</p>
      </Verrou>
    )
  }
  return <Accueil client={client} />
}

// Écran d'accueil : une application par activité ouverte.
// Monté seulement quand la tablette est en ligne : les règles refusent la lecture des activités sinon.
function Accueil({ client }: { client: ClientTablette }) {
  const activites = useActivitesTablette()
  const allumees = activites.data.filter((a) => a.active).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
  // Application ouverte ; elle se referme d'elle-même si son activité est éteinte
  const [ouverte, setOuverte] = useState<string | null>(null)

  // L'activité Caisses n'est en cours que s'il y a une caisse à prendre, ou une que la petite main suit déjà
  const caissesAllumees = allumees.some((a) => a.id === ID_ACTIVITE_CAISSES)
  const caisses = useCaissesPetiteMain(client.id, caissesAllumees)
  const caissesEnCours =
    caisses.disponibles.length + caisses.miennes.filter((c) => c.statut === 'en_cours').length
  const ouvertes = allumees.filter((a) => a.id !== ID_ACTIVITE_CAISSES || caissesEnCours > 0)
  const chargement = activites.loading || caisses.loading

  if (ouverte === ID_ACTIVITE_CAISSES && caissesAllumees) {
    return <CaissesPetiteMain client={client} onRetour={() => setOuverte(null)} />
  }

  return (
    <div className="flex flex-1 flex-col gap-8 pt-6">
      <div>
        <p className="text-2xl font-semibold text-zinc-50">Salut {client.pseudo || client.prenomRP}</p>
        {!chargement && ouvertes.length > 0 && (
          <p className="text-sm text-zinc-400">
            {`${ouvertes.length} application${ouvertes.length > 1 ? 's' : ''} disponible${ouvertes.length > 1 ? 's' : ''}`}
          </p>
        )}
      </div>
      <ErrorMessage>{activites.error}</ErrorMessage>
      {/* Tablette en ligne mais aucune activité allumée : on le dit au milieu de l'écran */}
      {!chargement && ouvertes.length === 0 && (
        <div className="flex flex-1 items-center justify-center pb-12">
          <p className="rounded-2xl border border-white/10 bg-black/45 px-8 py-5 text-lg font-medium text-zinc-300 backdrop-blur">
            Pas d’activité en cours
          </p>
        </div>
      )}
      {!chargement && ouvertes.length > 0 && (
        <ul className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-5 lg:grid-cols-6">
          {ouvertes.map((a) => (
            <IconeApp
              key={a.id}
              nom={a.nom}
              // Caisses : le nombre de caisses disponibles
              badge={a.id === ID_ACTIVITE_CAISSES ? caisses.disponibles.length : 0}
              // Seules les activités intégrées ont une application pour le moment
              onOuvrir={a.id === ID_ACTIVITE_CAISSES ? () => setOuverte(a.id) : undefined}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
