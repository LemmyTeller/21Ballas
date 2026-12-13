import { GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth'
import { useState, type FormEvent, type ReactNode } from 'react'
import fondEcran from '../assets/Ballas_logo.png'
import { Button, ErrorMessage, inputClass } from '../components/ui'
import { demanderAcces, estEnLigne, nomClient } from '../features/tablette/api'
import { useActivitesTablette, useEtatTablette, useMaDemande } from '../features/tablette/hooks'
import { auth } from '../lib/firebase'
import { useMaintenant } from '../lib/presence'
import type { ActiviteTablette, ClientTablette, Membre } from '../types'

// Écran des joueurs extérieurs, ouvert par le lien de la tablette, habillé en tablette : cadre de l'appareil,
// barre d'état, écran verrouillé tant que la tablette n'est pas utilisable, écran d'accueil avec une application
// par activité. Il ne montre que la tablette : ni menu, ni lien vers l'intranet. La vraie barrière est dans
// firestore.rules : ces comptes n'ont aucune fiche membre.
export function TabletteApp({ user, membre }: { user: User | null; membre: Membre | null }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-zinc-950 sm:p-4">
      <Appareil user={user}>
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

// ---- L'appareil ----

// Cadre de la tablette, au format paysage sur grand écran, et toujours entier à l'écran (sa largeur suit aussi la
// hauteur de la fenêtre) ; sur téléphone, l'écran prend toute la place
function Appareil({ user, children }: { user: User | null; children: ReactNode }) {
  return (
    <div className="relative w-full sm:w-[min(94vw,calc((100svh-40px)*4/3))] sm:rounded-[2.75rem] sm:border sm:border-zinc-700 sm:bg-zinc-900 sm:p-4 sm:shadow-2xl sm:shadow-purple-950/50">
      {/* Caméra frontale */}
      <span aria-hidden="true" className="absolute top-1.5 left-1/2 hidden size-1.5 -translate-x-1/2 rounded-full bg-zinc-700 sm:block" />
      <div className="relative flex min-h-svh flex-col overflow-hidden bg-zinc-950 sm:aspect-[4/3] sm:min-h-0 sm:rounded-[2rem] sm:border sm:border-black">
        {/* Fond d'écran : halo violet et logo en filigrane */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(126,34,206,0.45),transparent_60%),radial-gradient(ellipse_at_bottom_right,rgba(88,28,135,0.5),transparent_55%)]" />
          <img src={fondEcran} alt="" className="absolute top-1/2 left-1/2 w-2/3 max-w-md -translate-x-1/2 -translate-y-1/2 opacity-[0.07]" />
        </div>
        <BarreEtat user={user} />
        <div className="relative flex flex-1 flex-col overflow-y-auto px-5 pb-8 sm:px-10">{children}</div>
        {/* Barre d'accueil */}
        <span aria-hidden="true" className="absolute bottom-2 left-1/2 h-1 w-28 -translate-x-1/2 rounded-full bg-zinc-500/60" />
      </div>
    </div>
  )
}

const heure = (t: number) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

function BarreEtat({ user }: { user: User | null }) {
  const maintenant = useMaintenant(15_000)
  return (
    <div className="relative flex items-center gap-3 px-5 pt-3 pb-1 text-xs font-medium text-zinc-300 sm:px-8">
      <span className="tabular-nums">{heure(maintenant)}</span>
      <span className="flex-1" />
      {/* L'état n'est lisible qu'une fois connecté */}
      {user && <Reseau maintenant={maintenant} />}
      <Batterie />
      {user && (
        <button
          type="button"
          className="rounded-full px-2 py-0.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
          onClick={() => signOut(auth)}
        >
          Déconnexion
        </button>
      )}
    </div>
  )
}

function Reseau({ maintenant }: { maintenant: number }) {
  const etat = useEtatTablette()
  const enLigne = estEnLigne(etat.data, maintenant)
  return (
    <span className={`flex items-center gap-1.5 ${enLigne ? 'text-emerald-400' : 'text-zinc-500'}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${enLigne ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
      {enLigne ? 'En ligne' : 'Offline'}
    </span>
  )
}

function Batterie() {
  return (
    <span aria-hidden="true" className="flex items-center gap-0.5">
      <span className="flex h-2.5 w-5 rounded-[3px] border border-zinc-400 p-px">
        <span className="h-full w-4/5 rounded-[1px] bg-zinc-300" />
      </span>
      <span className="h-1 w-0.5 rounded-r-sm bg-zinc-400" />
    </span>
  )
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
function Ecran({ client }: { client: ClientTablette }) {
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
  const ouvertes = activites.data.filter((a) => a.active).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))

  return (
    <div className="flex flex-1 flex-col gap-8 pt-6">
      <div>
        <p className="text-2xl font-semibold text-zinc-50">Salut {client.pseudo || client.prenomRP}</p>
        <p className="text-sm text-zinc-400">
          {ouvertes.length === 0
            ? 'Aucune application ouverte pour le moment.'
            : `${ouvertes.length} application${ouvertes.length > 1 ? 's' : ''} disponible${ouvertes.length > 1 ? 's' : ''}`}
        </p>
      </div>
      <ErrorMessage>{activites.error}</ErrorMessage>
      {ouvertes.length > 0 && (
        <ul className="grid grid-cols-3 gap-x-4 gap-y-6 sm:grid-cols-5 lg:grid-cols-6">
          {ouvertes.map((a) => (
            <Application key={a.id} activite={a} />
          ))}
        </ul>
      )}
    </div>
  )
}

// Teintes des icônes d'application, choisies d'après le nom : une activité garde toujours la même
const TEINTES = [
  'from-purple-500 to-purple-800',
  'from-fuchsia-500 to-purple-700',
  'from-violet-500 to-indigo-800',
  'from-emerald-500 to-teal-700',
  'from-amber-400 to-orange-600',
  'from-sky-500 to-blue-700',
  'from-rose-500 to-pink-700',
]

function teinte(nom: string): string {
  let somme = 0
  for (const c of nom) somme = (somme * 31 + c.charCodeAt(0)) % 1_000_003
  return TEINTES[somme % TEINTES.length]
}

// Une activité : icône et nom. Le contenu des activités viendra plus tard.
function Application({ activite }: { activite: ActiviteTablette }) {
  return (
    <li className="flex flex-col items-center gap-2 text-center">
      <span
        aria-hidden="true"
        className={`flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br text-2xl font-bold text-white shadow-lg shadow-black/40 sm:size-20 ${teinte(activite.nom)}`}
      >
        {activite.nom.trim().charAt(0).toUpperCase()}
      </span>
      <span className="line-clamp-2 text-xs font-medium text-zinc-200">{activite.nom}</span>
    </li>
  )
}
