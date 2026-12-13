import { useState, type FormEvent } from 'react'
import { Modal } from '../../components/Modal'
import { Button, Chargement, ErrorMessage, inputClass } from '../../components/ui'
import { formatDate } from '../../lib/roles'
import type { CaisseTablette, ClientTablette } from '../../types'
import { Carte, type Marqueur } from '../carte/Carte'
import { nomClient } from './api'
import {
  CONTENU_CAISSE,
  STATUTS_CAISSE,
  contenuCaisse,
  creerCaisse,
  remettreDisponible,
  supprimerCaisse,
  useCaisses,
} from './caisses'

// Activité Caisses, côté Ballas : on pose les caisses sur la carte et on suit qui s'en occupe
export function CaissesBallas({
  moiUid,
  clients,
  action,
  bloquage,
}: {
  moiUid: string
  clients: ClientTablette[]
  action: (promesse: Promise<void>) => void
  // Pourquoi les petites mains ne voient pas les caisses en ce moment, et de quoi y remédier ; null : elles les voient
  bloquage: { message: string; bouton?: { label: string; onClick: () => void } } | null
}) {
  const caisses = useCaisses()
  // true : le prochain clic sur la carte pose une caisse
  const [pose, setPose] = useState(false)
  const [nouvelle, setNouvelle] = useState<{ x: number; y: number } | null>(null)
  const [ficheId, setFicheId] = useState<string | null>(null)
  const fiche = caisses.data.find((c) => c.id === ficheId)

  const nomDe = (c: CaisseTablette) => {
    const client = clients.find((x) => x.id === c.clientUid)
    return client ? nomClient(client) : 'Petite main inconnue'
  }

  const marqueurs: Marqueur[] = caisses.data.map((c) => ({
    id: c.id,
    x: c.x,
    y: c.y,
    couleur: STATUTS_CAISSE[c.statut].couleur,
    titre: `${contenuCaisse(c)} · ${STATUTS_CAISSE[c.statut].label}${c.clientUid ? ` · ${nomDe(c)}` : ''}`,
    etiquette: c.statut === 'disponible' ? '' : STATUTS_CAISSE[c.statut].label,
    accent: c.statut === 'recuperee',
  }))

  // Ce qui demande une action d'abord : récupérées (à clôturer), puis en cours, puis disponibles
  const ORDRE = { recuperee: 0, en_cours: 1, disponible: 2 }
  const liste = [...caisses.data].sort(
    (a, b) => ORDRE[a.statut] - ORDRE[b.statut] || (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0),
  )

  return (
    // Remplit l'écran de la tablette : la carte prend toute la place laissée par la consigne et la liste
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <ErrorMessage>{caisses.error}</ErrorMessage>
      {bloquage && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-700/60 bg-amber-950/60 px-4 py-2 text-sm text-amber-100">
          <p className="flex-1">{bloquage.message}</p>
          {bloquage.bouton && (
            <Button variant="ghost" onClick={bloquage.bouton.onClick}>
              {bloquage.bouton.label}
            </Button>
          )}
        </div>
      )}
      <div className="flex items-center gap-3">
        <p className="flex-1 text-sm text-zinc-400">
          {pose
            ? 'Clique sur la carte à l’endroit de la caisse.'
            : 'Les petites mains voient les caisses disponibles quand la tablette est en ligne et l’activité Caisses allumée.'}
        </p>
        <Button variant={pose ? 'ghost' : 'primary'} onClick={() => setPose(!pose)}>
          {pose ? 'Annuler' : '+ Caisse'}
        </Button>
      </div>
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="relative min-h-72">
          <Carte
            marqueurs={marqueurs}
            pose={pose}
            taille="absolute inset-0"
            onClicCarte={(position) => {
              if (!pose) return
              setPose(false)
              setNouvelle(position)
            }}
            onClicMarqueur={setFicheId}
          />
        </div>
        <div className="rounded-2xl border border-white/10 bg-black/45 p-3 backdrop-blur lg:overflow-y-auto">
          {caisses.loading ? (
            <Chargement />
          ) : liste.length === 0 ? (
            <p className="text-sm text-zinc-500">Aucune caisse posée.</p>
          ) : (
            <ul className="divide-y divide-zinc-800">
              {liste.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="flex w-full items-start gap-3 rounded-md px-1 py-2 text-left text-sm hover:bg-zinc-800"
                    onClick={() => setFicheId(c.id)}
                  >
                    <span
                      aria-hidden="true"
                      className="mt-1 size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: STATUTS_CAISSE[c.statut].couleur }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-zinc-100">{contenuCaisse(c)}</span>
                      <span className={`block text-xs ${STATUTS_CAISSE[c.statut].texte}`}>
                        {STATUTS_CAISSE[c.statut].label}
                        {c.clientUid && ` · ${nomDe(c)}`}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {nouvelle && (
        <NouvelleCaisse
          onClose={() => setNouvelle(null)}
          onValider={(saisie) => {
            action(creerCaisse(nouvelle, saisie, moiUid))
            setNouvelle(null)
          }}
        />
      )}
      {fiche && (
        <Modal title={contenuCaisse(fiche)} onClose={() => setFicheId(null)}>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-zinc-400">État</dt>
              <dd className={STATUTS_CAISSE[fiche.statut].texte}>{STATUTS_CAISSE[fiche.statut].label}</dd>
            </div>
            {fiche.clientUid && (
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-400">Petite main</dt>
                <dd className="text-zinc-100">{nomDe(fiche)}</dd>
              </div>
            )}
            {fiche.prisAt && (
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-400">Prise en charge</dt>
                <dd className="text-zinc-100">{formatDate(fiche.prisAt, true)}</dd>
              </div>
            )}
            {fiche.recupereeAt && (
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-400">Récupérée</dt>
                <dd className="text-zinc-100">{formatDate(fiche.recupereeAt, true)}</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-zinc-400">Posée</dt>
              <dd className="text-zinc-100">{formatDate(fiche.createdAt, true)}</dd>
            </div>
            {fiche.note && (
              <div className="flex justify-between gap-3">
                <dt className="text-zinc-400">Note</dt>
                <dd className="text-right text-zinc-100">{fiche.note}</dd>
              </div>
            )}
          </dl>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            {fiche.statut !== 'disponible' && (
              <Button
                variant="ghost"
                onClick={() => {
                  action(remettreDisponible(fiche.id))
                  setFicheId(null)
                }}
              >
                Remettre disponible
              </Button>
            )}
            <Button
              variant={fiche.statut === 'recuperee' ? 'primary' : 'danger'}
              onClick={() => {
                if (
                  fiche.statut === 'recuperee' ||
                  window.confirm(`Supprimer la caisse « ${contenuCaisse(fiche)} » ?`)
                ) {
                  action(supprimerCaisse(fiche.id))
                  setFicheId(null)
                }
              }}
            >
              {fiche.statut === 'recuperee' ? 'Clôturer' : 'Supprimer'}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function NouvelleCaisse({
  onClose,
  onValider,
}: {
  onClose: () => void
  onValider: (saisie: { quantite: number; note: string }) => void
}) {
  const [quantite, setQuantite] = useState(String(CONTENU_CAISSE.quantite))
  const [note, setNote] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  function valider(e: FormEvent) {
    e.preventDefault()
    const q = Number(quantite)
    if (!Number.isInteger(q) || q < 1) return setErreur('Indique une quantité entière, au moins 1.')
    onValider({ quantite: q, note })
  }

  return (
    <Modal title="Nouvelle caisse" onClose={onClose}>
      <form onSubmit={valider} className="space-y-3">
        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">Graines de Weed dans la caisse</span>
          <input
            type="number"
            className={inputClass}
            value={quantite}
            min={1}
            step={1}
            onChange={(e) => setQuantite(e.target.value)}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">Note pour la petite main (facultatif)</span>
          <input
            className={inputClass}
            value={note}
            maxLength={200}
            placeholder="Derrière le garage"
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <ErrorMessage>{erreur}</ErrorMessage>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit">Poser la caisse</Button>
        </div>
      </form>
    </Modal>
  )
}
