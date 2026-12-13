import type { ReactNode } from 'react'
import fondEcran from '../assets/Ballas_logo.png'

// Habillage commun aux deux tablettes : celle des joueurs extérieurs (lien /tablette) et celle des Ballas (onglet
// Tablette de l'intranet). Cadre de l'appareil, barre d'état, panneaux et icônes d'application.

// Cadre de la tablette, au format paysage. `taille` : classes de largeur du cadre, propres à chaque page.
// Sur téléphone, l'écran prend toute la place, sans cadre.
export function Appareil({ barre, taille, children }: { barre: ReactNode; taille: string; children: ReactNode }) {
  return (
    <div
      className={`relative w-full ${taille} sm:rounded-[2.75rem] sm:border sm:border-zinc-700 sm:bg-zinc-900 sm:p-4 sm:shadow-2xl sm:shadow-purple-950/50`}
    >
      {/* Caméra frontale */}
      <span
        aria-hidden="true"
        className="absolute top-1.5 left-1/2 hidden size-1.5 -translate-x-1/2 rounded-full bg-zinc-700 sm:block"
      />
      <div className="relative flex min-h-svh flex-col overflow-hidden bg-zinc-950 sm:aspect-[4/3] sm:min-h-0 sm:rounded-[2rem] sm:border sm:border-black">
        {/* Fond d'écran : halo violet et logo en filigrane */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(126,34,206,0.45),transparent_60%),radial-gradient(ellipse_at_bottom_right,rgba(88,28,135,0.5),transparent_55%)]" />
          <img
            src={fondEcran}
            alt=""
            className="absolute top-1/2 left-1/2 w-2/3 max-w-md -translate-x-1/2 -translate-y-1/2 opacity-[0.07]"
          />
        </div>
        <div className="relative flex items-center gap-3 px-5 pt-3 pb-1 text-xs font-medium text-zinc-300 sm:px-8">
          {barre}
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-8 sm:px-10">{children}</div>
        {/* Barre d'accueil */}
        <span
          aria-hidden="true"
          className="absolute bottom-2 left-1/2 h-1 w-28 -translate-x-1/2 rounded-full bg-zinc-500/60"
        />
      </div>
    </div>
  )
}

export function Reseau({ enLigne }: { enLigne: boolean }) {
  return (
    <span className={`flex items-center gap-1.5 ${enLigne ? 'text-emerald-400' : 'text-zinc-500'}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${enLigne ? 'bg-emerald-400' : 'bg-zinc-500'}`} />
      {enLigne ? 'En ligne' : 'Offline'}
    </span>
  )
}

export function Batterie() {
  return (
    <span aria-hidden="true" className="flex items-center gap-0.5">
      <span className="flex h-2.5 w-5 rounded-[3px] border border-zinc-400 p-px">
        <span className="h-full w-4/5 rounded-[1px] bg-zinc-300" />
      </span>
      <span className="h-1 w-0.5 rounded-r-sm bg-zinc-400" />
    </span>
  )
}

// Panneau en verre dépoli posé sur le fond d'écran
export function Panneau({
  title,
  action,
  children,
  className = '',
}: {
  title?: string
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-2xl border border-white/10 bg-black/45 p-5 backdrop-blur ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="font-semibold text-zinc-50">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

// En-tête d'une application ouverte : retour à l'écran d'accueil, nom, et une action ou un résumé à droite
export function EnteteApp({ titre, onRetour, droite }: { titre: string; onRetour: () => void; droite?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 pt-3 pb-1">
      <button
        type="button"
        className="rounded-full px-3 py-1 text-sm text-zinc-300 hover:bg-white/10 hover:text-zinc-50"
        onClick={onRetour}
      >
        ← Accueil
      </button>
      <p className="flex-1 text-lg font-semibold text-zinc-50">{titre}</p>
      {droite}
    </div>
  )
}

// Teintes des icônes d'application, choisies d'après le nom : une application garde toujours la même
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

// Icône d'application et son nom. Avec `onOuvrir`, elle s'ouvre au toucher ; `badge` : pastille de compteur.
export function IconeApp({ nom, onOuvrir, badge = 0 }: { nom: string; onOuvrir?: () => void; badge?: number }) {
  const contenu = (
    <>
      <span
        aria-hidden="true"
        className={`relative flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br text-2xl font-bold text-white shadow-lg shadow-black/40 transition-transform sm:size-20 ${teinte(nom)} ${
          onOuvrir ? 'group-hover:scale-105 group-active:scale-95' : ''
        }`}
      >
        {nom.trim().charAt(0).toUpperCase()}
        {badge > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex min-w-6 items-center justify-center rounded-full border-2 border-zinc-950 bg-red-500 px-1 text-xs font-bold">
            {badge}
          </span>
        )}
      </span>
      <span className="line-clamp-2 text-xs font-medium text-zinc-200">{nom}</span>
    </>
  )
  return (
    <li className="flex flex-col items-center text-center">
      {onOuvrir ? (
        <button type="button" className="group flex flex-col items-center gap-2" onClick={onOuvrir}>
          {contenu}
        </button>
      ) : (
        <div className="flex flex-col items-center gap-2">{contenu}</div>
      )}
    </li>
  )
}
