import { useState } from 'react'
import { Button, ErrorMessage } from '../components/ui'
import { Carte, type Marqueur } from '../features/carte/Carte'
import {
  STATUTS_CAISSE,
  caisseRecuperee,
  contenuCaisse,
  lacherCaisse,
  prendreCaisse,
  useCaissesPetiteMain,
} from '../features/tablette/caisses'
import type { CaisseTablette, ClientTablette } from '../types'
import { EnteteApp } from './Appareil'

// Application Caisses de la tablette : la carte des caisses disponibles et de celles dont on s'occupe.
// On touche une caisse pour dire qu'on est dessus (plusieurs à la fois si on veut), puis on valide la récupération.
export function CaissesPetiteMain({ client, onRetour }: { client: ClientTablette; onRetour: () => void }) {
  const { disponibles, miennes, loading, error } = useCaissesPetiteMain(client.id)
  const [choisieId, setChoisieId] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  const enCours = miennes.filter((c) => c.statut === 'en_cours')
  const recuperees = miennes.filter((c) => c.statut === 'recuperee').length
  const visibles = [...disponibles, ...enCours]
  const choisie = visibles.find((c) => c.id === choisieId)

  const marqueurs: Marqueur[] = visibles.map((c) => ({
    id: c.id,
    x: c.x,
    y: c.y,
    couleur: STATUTS_CAISSE[c.statut].couleur,
    titre: contenuCaisse(c),
    etiquette: c.statut === 'en_cours' ? 'Tu es dessus' : '',
    accent: c.id === choisieId,
  }))

  function agir(promesse: Promise<void>, fermer = true) {
    setErreur(null)
    promesse.then(() => fermer && setChoisieId(null)).catch(() => setErreur('Action impossible. Réessaie.'))
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <EnteteApp
        titre="Caisses"
        onRetour={onRetour}
        droite={
          <p className="text-xs text-zinc-400">
            {disponibles.length} disponible{disponibles.length > 1 ? 's' : ''} · {enCours.length} en cours
            {recuperees > 0 && ` · ${recuperees} récupérée${recuperees > 1 ? 's' : ''}`}
          </p>
        }
      />
      <ErrorMessage>{error ?? erreur}</ErrorMessage>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,1fr)_16rem]">
        {/* La carte remplit l'écran de la tablette */}
        <div className="relative min-h-72">
          <Carte
            marqueurs={marqueurs}
            pose={false}
            taille="absolute inset-0"
            onClicCarte={() => setChoisieId(null)}
            onClicMarqueur={setChoisieId}
          />
          {loading && (
            <p className="absolute top-3 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-xs text-zinc-300">
              Chargement…
            </p>
          )}
          {/* Fiche de la caisse touchée, posée sur la carte */}
          {choisie && (
            <div className="absolute inset-x-3 bottom-3 z-10 space-y-3 rounded-2xl border border-white/10 bg-zinc-950/90 p-4 backdrop-blur">
              <FicheCaisse caisse={choisie} uid={client.id} onAgir={agir} onFermer={() => setChoisieId(null)} />
            </div>
          )}
        </div>

        {/* Ses caisses en cours, pour les retrouver et les valider sans chercher sur la carte */}
        <div className="space-y-2 lg:overflow-y-auto">
          <p className="text-sm font-medium text-zinc-200">Mes caisses en cours</p>
          {enCours.length === 0 ? (
            <p className="text-xs text-zinc-500">Touche une caisse violette sur la carte pour t’en occuper.</p>
          ) : (
            <ul className="space-y-2">
              {enCours.map((c) => (
                <li key={c.id} className="space-y-2 rounded-xl border border-amber-800/60 bg-black/40 p-3 text-sm">
                  <button
                    type="button"
                    className="block text-left font-medium text-zinc-100 hover:underline"
                    onClick={() => setChoisieId(c.id)}
                  >
                    {contenuCaisse(c)}
                  </button>
                  {c.note && <p className="text-xs text-zinc-400">{c.note}</p>}
                  <Button className="w-full" onClick={() => agir(caisseRecuperee(c.id), false)}>
                    Récupérée
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  )
}

function FicheCaisse({
  caisse,
  uid,
  onAgir,
  onFermer,
}: {
  caisse: CaisseTablette
  // Compte de la petite main
  uid: string
  onAgir: (promesse: Promise<void>) => void
  onFermer: () => void
}) {
  const mienne = caisse.statut === 'en_cours'
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-zinc-50">{contenuCaisse(caisse)}</p>
          <p className={`text-xs ${STATUTS_CAISSE[caisse.statut].texte}`}>
            {mienne ? 'Tu es dessus' : 'Disponible'}
          </p>
        </div>
        <button type="button" aria-label="Fermer" className="text-zinc-400 hover:text-zinc-100" onClick={onFermer}>
          ✕
        </button>
      </div>
      {caisse.note && <p className="text-sm text-zinc-300">{caisse.note}</p>}
      {mienne ? (
        <div className="flex gap-2">
          <Button variant="ghost" className="flex-1" onClick={() => onAgir(lacherCaisse(caisse.id))}>
            Abandonner
          </Button>
          <Button className="flex-1" onClick={() => onAgir(caisseRecuperee(caisse.id))}>
            Récupérée
          </Button>
        </div>
      ) : (
        <Button className="w-full" onClick={() => onAgir(prendreCaisse(caisse.id, uid))}>
          Je suis dessus
        </Button>
      )}
    </>
  )
}
