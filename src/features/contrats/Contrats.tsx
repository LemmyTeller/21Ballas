import { useState } from 'react'
import { Button, Card, Chargement, ErrorMessage } from '../../components/ui'
import { formatPrix } from '../../lib/format'
import { useMaintenant } from '../../lib/presence'
import { nomAffiche, peutGererLeGroupe } from '../../lib/roles'
import type { Contrat, Membre } from '../../types'
import { useMembres } from '../members/useMembres'
import { usePartenaires } from '../tarifs/usePartenaires'
import { ArdoiseModal } from './ArdoiseModal'
import { useArdoises, useMouvementsArdoise } from './ardoises'
import { echeanceCourante, etatContrat, joursRestants, marquerPaye, type EtatContrat } from './api'
import { ContratModal } from './ContratModal'
import { useContrats } from './useContrats'

// Vert : payé. Orange : à payer demain. Rouge : à payer aujourd'hui, ou délai dépassé.
const ETATS: Record<EtatContrat, { label: string; barre: string; texte: string }> = {
  paye: { label: 'Payé', barre: 'border-l-emerald-500 bg-emerald-950/30', texte: 'text-emerald-400' },
  proche: { label: 'Échéance proche', barre: 'border-l-amber-500 bg-amber-950/30', texte: 'text-amber-400' },
  du: { label: 'À payer aujourd’hui', barre: 'border-l-red-500 bg-red-950/40', texte: 'text-red-400' },
  retard: { label: 'Délai dépassé', barre: 'border-l-red-500 bg-red-950/40', texte: 'text-red-400' },
  a_venir: { label: 'À payer', barre: 'border-l-zinc-600', texte: 'text-zinc-400' },
}

// « vendredi 9 octobre à 21:00 », ou sans l'heure quand seule la date compte
function formatEcheance(contrat: Contrat, echeance: number): string {
  const date = new Date(echeance)
  const jour = date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return contrat.heureFixee ? `${jour} à ${date.toLocaleTimeString('fr-FR', { timeStyle: 'short' })}` : jour
}

const UNE_SEMAINE = 7 * 24 * 3_600_000

// « vendredi 18 »
const jourCourt = (t: number) => new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric' })

const jours = (n: number) => `${n} jour${n > 1 ? 's' : ''}`

// Délai écrit sous le libellé : « Dans 3 jours », « À payer demain », « En retard de 2 jours »…
function delai(contrat: Contrat, etat: EtatContrat, echeance: number, maintenant: number): string {
  const heure = contrat.heureFixee
    ? ` avant ${new Date(echeance).toLocaleTimeString('fr-FR', { timeStyle: 'short' })}`
    : ''
  switch (etat) {
    case 'paye': {
      if (!contrat.hebdo) return 'Payé'
      // Contrat hebdomadaire : on dit quelle échéance est réglée, la suivante tombe une semaine plus tard
      const n = joursRestants(echeance + UNE_SEMAINE, maintenant)
      return `${jourCourt(echeance)} payé · prochain dans ${jours(n)}`
    }
    case 'retard': {
      const n = -joursRestants(echeance, maintenant)
      return n > 0 ? `En retard de ${jours(n)}` : 'Délai dépassé aujourd’hui'
    }
    case 'du':
      return `À payer aujourd’hui${heure}`
    case 'proche':
      return `À payer demain${heure}`
    case 'a_venir':
      return `Dans ${jours(joursRestants(echeance, maintenant))}`
  }
}

// Sommes que le groupe doit payer. Tout le monde les voit ; les gradés (Admin, N1, N2) les gèrent.
export function Contrats({ membre }: { membre: Membre }) {
  const contrats = useContrats()
  // Réévalué chaque minute : un contrat passe à l'orange puis au rouge sans recharger la page,
  // et un contrat hebdomadaire payé repasse « à payer » une fois son échéance passée
  const maintenant = useMaintenant()
  // `null` : fenêtre fermée ; `{}` : ajout ; `{ contrat }` : modification
  const [fenetre, setFenetre] = useState<{ contrat?: Contrat } | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const estGrade = peutGererLeGroupe(membre)

  // Les contrats à payer d'abord, du plus urgent au plus lointain, puis ceux déjà payés
  const tries = contrats.data
    .map((contrat) => ({ contrat, ...echeanceCourante(contrat, maintenant) }))
    .sort((a, b) => Number(a.paye) - Number(b.paye) || a.echeance - b.echeance)
  const reste = tries.filter((c) => !c.paye).reduce((total, c) => total + c.contrat.montant, 0)

  // Ardoises : les plus lourdes d'abord, les soldées à la fin
  const ardoises = useArdoises()
  const mouvements = useMouvementsArdoise()
  const membres = useMembres()
  const partenaires = usePartenaires()
  // id de l'ardoise ouverte, 'nouvelle' pour en ouvrir une, null : fenêtre fermée
  const [ardoiseOuverte, setArdoiseOuverte] = useState<string | null>(null)
  const ardoisesTriees = [...ardoises.data].sort((a, b) => b.solde - a.solde || a.nom.localeCompare(b.nom, 'fr'))
  const totalArdoises = ardoises.data.reduce((total, a) => total + Math.max(0, a.solde), 0)
  // Entreprises de l'Annuaire d'abord, puis les autres organisations, pour proposer un nom à l'ouverture
  const entreprises = [...partenaires.data]
    .sort((a, b) => Number(b.type === 'entreprise') - Number(a.type === 'entreprise') || a.nom.localeCompare(b.nom, 'fr'))
    .map((p) => p.nom)

  return (
    <Card
      className="p-4!"
      title="Contrats en cours"
      action={
        estGrade && (
          <Button aria-label="Ajouter un contrat" title="Ajouter un contrat" onClick={() => setFenetre({})}>
            +
          </Button>
        )
      }
    >
      <ErrorMessage>{contrats.error ?? erreur}</ErrorMessage>
      {contrats.loading ? (
        <Chargement />
      ) : tries.length === 0 ? (
        <p className="text-sm text-zinc-500">Aucun contrat en cours.</p>
      ) : (
        <>
          <ul className="space-y-2">
            {tries.map(({ contrat, echeance, paye }) => {
              const code = etatContrat(contrat, maintenant)
              const etat = ETATS[code]
              return (
                <li
                  key={contrat.id}
                  className={`rounded-md border-l-4 px-3 py-2 ${etat.barre}`}
                  // La couleur et le délai disent où en est le paiement ; l'infobulle donne la date exacte
                  title={`${etat.label} · ${formatEcheance(contrat, echeance)}${contrat.hebdo ? ' · chaque semaine' : ''}`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    {estGrade ? (
                      <button
                        type="button"
                        title="Modifier le contrat"
                        className="min-w-0 truncate text-left text-sm font-medium text-zinc-100 hover:underline"
                        onClick={() => setFenetre({ contrat })}
                      >
                        {contrat.libelle}
                      </button>
                    ) : (
                      <p className="min-w-0 truncate text-sm font-medium text-zinc-100">{contrat.libelle}</p>
                    )}
                    <span className={`text-sm font-semibold whitespace-nowrap tabular-nums ${etat.texte}`}>
                      {formatPrix(contrat.montant)}
                    </span>
                  </div>
                  <p className={`text-xs ${etat.texte} ${code === 'du' || code === 'retard' ? 'font-semibold' : ''}`}>
                    {delai(contrat, code, echeance, maintenant)}
                  </p>
                  {contrat.note && <p className="text-xs text-zinc-500">{contrat.note}</p>}
                  {estGrade && (
                    <button
                      type="button"
                      className="mt-1 text-xs font-medium text-purple-300 hover:underline"
                      onClick={() => {
                        // Payer d'avance une échéance encore lointaine est presque toujours une erreur de clic :
                        // on demande confirmation, en disant quelle échéance sera réglée
                        if (
                          !paye &&
                          code === 'a_venir' &&
                          !window.confirm(
                            `L’échéance du ${jourCourt(echeance)} n’est que dans ${jours(joursRestants(echeance, maintenant))}. La marquer payée d’avance ?`,
                          )
                        )
                          return
                        setErreur(null)
                        marquerPaye(contrat, maintenant, !paye).catch((e: Error) => setErreur(e.message))
                      }}
                    >
                      {paye ? 'Marquer non payé' : 'Marquer payé'}
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
          <p className="mt-3 text-right text-sm text-zinc-400">
            Reste à payer : <span className="font-semibold text-zinc-100 tabular-nums">{formatPrix(reste)}</span>
          </p>
        </>
      )}
      {/* Ardoises : ce que le groupe doit à une entreprise, au fil des commandes et des règlements */}
      <div className="mt-4 border-t border-zinc-800 pt-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-zinc-100">Ardoises</h3>
          {estGrade && (
            <button
              type="button"
              className="text-xs font-medium text-purple-300 hover:underline"
              onClick={() => setArdoiseOuverte('nouvelle')}
            >
              + Ardoise
            </button>
          )}
        </div>
        <ErrorMessage>{ardoises.error ?? mouvements.error}</ErrorMessage>
        {ardoises.loading ? (
          <Chargement />
        ) : ardoisesTriees.length === 0 ? (
          <p className="text-sm text-zinc-500">Aucune ardoise ouverte.</p>
        ) : (
          <>
            <ul className="space-y-1">
              {ardoisesTriees.map((a) => (
                <li key={a.id}>
                  <button
                    type="button"
                    title="Historique, commande ou règlement"
                    className="flex w-full items-baseline justify-between gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-zinc-800"
                    onClick={() => setArdoiseOuverte(a.id)}
                  >
                    <span className="min-w-0 truncate font-medium text-zinc-100">{a.nom}</span>
                    <span
                      className={`font-semibold whitespace-nowrap tabular-nums ${a.solde > 0 ? 'text-red-400' : 'text-emerald-400'}`}
                    >
                      {a.solde > 0 ? formatPrix(a.solde) : 'Soldée'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-right text-sm text-zinc-400">
              Total des ardoises :{' '}
              <span className="font-semibold text-zinc-100 tabular-nums">{formatPrix(totalArdoises)}</span>
            </p>
          </>
        )}
      </div>

      {fenetre && <ContratModal contrat={fenetre.contrat} onClose={() => setFenetre(null)} />}
      {ardoiseOuverte && (
        <ArdoiseModal
          ardoise={ardoises.data.find((a) => a.id === ardoiseOuverte)}
          mouvements={mouvements.data.filter((m) => m.ardoiseId === ardoiseOuverte)}
          entreprises={entreprises}
          nomMembre={(uid) => nomAffiche(membres.data.find((m) => m.uid === uid))}
          peutGerer={estGrade}
          moiUid={membre.uid}
          onClose={() => setArdoiseOuverte(null)}
        />
      )}
    </Card>
  )
}
