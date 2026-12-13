import { useState, type FormEvent } from 'react'
import { Modal } from '../../components/Modal'
import { SelecteurReference } from '../../components/SelecteurReference'
import { Button, ErrorMessage, inputClass } from '../../components/ui'
import { formatNombre, formatPrix } from '../../lib/format'
import type { Article, Commande, Lieu, Reference, Repartition } from '../../types'
import { quantiteDans } from '../stock/useArticles'
import {
  entreesSaisie,
  lignesDe,
  montantAttendu,
  stockageParItem,
  titreCommande,
  validerCommande,
  variationsStock,
  type Cloture,
} from './api'
import { RecapStockage } from './RecapStockage'

interface ItemEchange {
  reference: Reference
  quantite: number
}

// Un côté du règlement : ce qu'on reçoit, ou ce qu'on donne
interface Reglement {
  propre: string
  sale: string
  items: ItemEchange[]
}

const montantSaisi = (valeur: string) => (valeur === '' ? null : Number(valeur))
const versEchanges = (items: ItemEchange[]) => items.map((i) => ({ reference: i.reference.cle, quantite: i.quantite }))

// Pré-rempli seulement quand une seule monnaie est possible ; sinon c'est au gradé de dire comment ça a été payé
function reglementInitial(attenduPropre: number | null, attenduSale: number | null): Reglement {
  return {
    propre: attenduPropre !== null && attenduSale === null ? String(attenduPropre) : '',
    sale: attenduSale !== null && attenduPropre === null ? String(attenduSale) : '',
    items: [],
  }
}

// Clôture d'une commande par un gradé : ce qui a réellement été reçu et donné (propre, sale, items),
// et le lieu dont le stock est mis à jour.
export function ValidationModal({
  commande,
  lieux,
  articles,
  catalogue,
  acteurUid,
  onClose,
}: {
  commande: Commande
  lieux: Lieu[]
  articles: Article[]
  catalogue: Reference[]
  acteurUid: string
  onClose: () => void
}) {
  const ventes = lignesDe(commande, 'vente')
  const achats = lignesDe(commande, 'achat')
  const attendu = {
    recuPropre: montantAttendu(ventes, 'prixPropre'),
    recuSale: montantAttendu(ventes, 'prixSale'),
    payePropre: montantAttendu(achats, 'prixPropre'),
    payeSale: montantAttendu(achats, 'prixSale'),
  }

  const [recu, setRecu] = useState(() => reglementInitial(attendu.recuPropre, attendu.recuSale))
  const [paye, setPaye] = useState(() => reglementInitial(attendu.payePropre, attendu.payeSale))
  const [lieuId, setLieuId] = useState(lieux[0]?.id ?? '')
  // Stockage multiple : une partie des items qui entrent est rangée dans d'autres lieux (les maisons, en général)
  const [multiple, setMultiple] = useState(false)
  const [repartition, setRepartition] = useState<Repartition[]>([])
  const [note, setNote] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const cloture: Cloture = {
    recuPropre: montantSaisi(recu.propre),
    recuSale: montantSaisi(recu.sale),
    recuItems: versEchanges(recu.items),
    payePropre: montantSaisi(paye.propre),
    payeSale: montantSaisi(paye.sale),
    payeItems: versEchanges(paye.items),
    lieuId: lieuId || null,
    repartition: multiple ? repartition : [],
    note,
  }
  const nom = (cle: string) => catalogue.find((r) => r.cle === cle)?.name ?? `Item ${cle}`
  const variations = [...variationsStock(commande, cloture)].map(([reference, delta]) => {
    const article = articles.find((a) => a.id === reference)
    const disponible = article && lieuId ? quantiteDans(article, lieuId) : 0
    return { reference, delta, disponible, insuffisant: delta < 0 && disponible < -delta }
  })

  const entrees = [...entreesSaisie(commande, cloture)]

  // Items qui entrent, à répartir ; une part ne peut pas dépasser ce qui entre
  const entrants = variations.filter((v) => v.delta > 0)
  const depassements = multiple
    ? entrants.filter((v) => reparti(repartition, v.reference) > v.delta).map((v) => nom(v.reference))
    : []

  async function valider(e: FormEvent) {
    e.preventDefault()
    if (depassements.length > 0) {
      setErreur(`Plus de stockage que d’items reçus pour : ${depassements.join(', ')}.`)
      return
    }
    setEnvoi(true)
    setErreur(null)
    try {
      await validerCommande(commande, cloture, acteurUid, articles)
      onClose()
    } catch (err) {
      setErreur((err as Error).message)
      setEnvoi(false)
    }
  }

  return (
    <Modal title={`Valider — ${titreCommande(commande)}`} onClose={onClose}>
      <form onSubmit={valider} className="space-y-4">
        <p className="text-sm text-zinc-400">
          Saisis ce qui a réellement changé de main, après négociation. Les montants et les items peuvent se combiner.
        </p>

        {/* Une vente fait rentrer quelque chose, un achat en fait sortir ; une commande mixte a les deux côtés */}
        {ventes.length > 0 && (
          <BlocReglement
            titre="Ce qu’on reçoit"
            libelleItems="Items repris en échange"
            attenduPropre={attendu.recuPropre}
            attenduSale={attendu.recuSale}
            reglement={recu}
            onChange={setRecu}
            catalogue={catalogue}
          />
        )}
        {achats.length > 0 && (
          <BlocReglement
            titre="Ce qu’on donne"
            libelleItems="Items donnés en échange"
            attenduPropre={attendu.payePropre}
            attenduSale={attendu.payeSale}
            reglement={paye}
            onChange={setPaye}
            catalogue={catalogue}
          />
        )}

        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">
            {multiple ? 'Lieu principal : reçoit ce qui n’est pas réparti, et d’où partent les sorties' : 'Lieu dont le stock est mis à jour'}
          </span>
          <select className={inputClass} value={lieuId} onChange={(e) => setLieuId(e.target.value)}>
            {lieux.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
            <option value="">Ne pas toucher au stock</option>
          </select>
        </label>

        {entrants.length > 0 &&
          (multiple ? (
            <StockageMultiple
              entrants={entrants}
              lieux={lieux}
              lieuPrincipal={lieux.find((l) => l.id === lieuId)?.nom ?? null}
              repartition={repartition}
              onChange={setRepartition}
              nomItem={nom}
              onFermer={() => {
                setMultiple(false)
                setRepartition([])
              }}
            />
          ) : (
            <Button variant="ghost" onClick={() => setMultiple(true)}>
              Stockage multiple
            </Button>
          ))}

        {multiple ? (
          <div className="space-y-2">
            <p className="text-sm text-zinc-400">Ce qui sera rangé, lieu par lieu</p>
            <RecapStockage stockage={stockageParItem(commande, cloture)} lieux={lieux} nomItem={nom} />
          </div>
        ) : lieuId && variations.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-sm">
            {variations.map((v) => (
              <li key={v.reference} className="flex items-baseline justify-between gap-3">
                <span className="text-zinc-300">{nom(v.reference)}</span>
                <span className={`font-semibold tabular-nums ${v.delta > 0 ? 'text-emerald-400' : 'text-red-300'}`}>
                  {v.delta > 0 ? '+' : '−'}
                  {formatNombre(Math.abs(v.delta))}
                  {v.insuffisant && (
                    <span className="ml-2 text-xs font-normal text-amber-300">
                      seulement {formatNombre(v.disponible)} dans ce lieu : le stock tombera à 0
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}

        {entrees.length > 0 && (
          <p className="text-xs text-zinc-500">
            Ajouté à la saisie journalière :{' '}
            {entrees.map(([reference, quantite]) => `${formatNombre(quantite)} ${nom(reference)}`).join(', ')}.
          </p>
        )}

        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">Note (facultatif)</span>
          <input className={inputClass} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </label>

        <ErrorMessage>{erreur}</ErrorMessage>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" disabled={envoi}>
            Valider
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function BlocReglement({
  titre,
  libelleItems,
  attenduPropre,
  attenduSale,
  reglement,
  onChange,
  catalogue,
}: {
  titre: string
  libelleItems: string
  attenduPropre: number | null
  attenduSale: number | null
  reglement: Reglement
  onChange: (reglement: Reglement) => void
  catalogue: Reference[]
}) {
  const [ajout, setAjout] = useState(false)
  const [selection, setSelection] = useState<Reference | null>(null)
  const [quantite, setQuantite] = useState('1')

  function ajouterItem() {
    if (!selection || !(Number(quantite) >= 1)) return
    const present = reglement.items.some((i) => i.reference.cle === selection.cle)
    onChange({
      ...reglement,
      items: present
        ? reglement.items.map((i) =>
            i.reference.cle === selection.cle ? { ...i, quantite: i.quantite + Number(quantite) } : i,
          )
        : [...reglement.items, { reference: selection, quantite: Number(quantite) }],
    })
    setSelection(null)
    setQuantite('1')
    setAjout(false)
  }

  return (
    <fieldset className="space-y-2 rounded-lg border border-zinc-800 p-3">
      <legend className="px-1 text-sm font-medium text-zinc-100">{titre}</legend>
      <p className="text-xs text-zinc-500">
        Attendu : propre <span className="text-emerald-400">{formatPrix(attenduPropre)}</span>, sale{' '}
        <span className="text-amber-400">{formatPrix(attenduSale)}</span>
      </p>
      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">En propre ($)</span>
          <input
            type="number"
            className={inputClass}
            value={reglement.propre}
            min={0}
            step="any"
            onChange={(e) => onChange({ ...reglement, propre: e.target.value })}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="text-zinc-400">En sale ($)</span>
          <input
            type="number"
            className={inputClass}
            value={reglement.sale}
            min={0}
            step="any"
            onChange={(e) => onChange({ ...reglement, sale: e.target.value })}
          />
        </label>
      </div>

      <p className="pt-1 text-sm text-zinc-400">{libelleItems}</p>
      {reglement.items.length > 0 && (
        <ul className="divide-y divide-zinc-800 text-sm">
          {reglement.items.map((item) => (
            <li key={item.reference.cle} className="flex items-center gap-3 py-1.5">
              <span className="flex-1 text-zinc-100">{item.reference.name}</span>
              <span className="font-semibold text-zinc-100 tabular-nums">{formatNombre(item.quantite)}</span>
              <button
                type="button"
                aria-label={`Retirer ${item.reference.name}`}
                className="text-zinc-500 hover:text-red-300"
                onClick={() => onChange({ ...reglement, items: reglement.items.filter((i) => i !== item) })}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
      {ajout ? (
        <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
          <SelecteurReference catalogue={catalogue} selection={selection} onSelection={setSelection} />
          {selection && (
            <div className="flex items-end gap-2">
              <label className="block flex-1 space-y-1 text-sm">
                <span className="text-zinc-400">Quantité</span>
                <input
                  type="number"
                  className={inputClass}
                  value={quantite}
                  min={1}
                  step={1}
                  onChange={(e) => setQuantite(e.target.value)}
                />
              </label>
              <Button onClick={ajouterItem}>Ajouter</Button>
            </div>
          )}
          <Button variant="ghost" onClick={() => setAjout(false)}>
            Fermer
          </Button>
        </div>
      ) : (
        <Button variant="ghost" onClick={() => setAjout(true)}>
          + Item
        </Button>
      )}
    </fieldset>
  )
}

// Quantité d'un item déjà répartie dans d'autres lieux
const reparti = (repartition: Repartition[], reference: string) =>
  repartition.filter((p) => p.reference === reference).reduce((total, p) => total + p.quantite, 0)

// Répartition des items qui entrent entre plusieurs lieux : pour chaque item, on ajoute des stockages
// (un lieu et une quantité) ; ce qui reste va dans le lieu principal
function StockageMultiple({
  entrants,
  lieux,
  lieuPrincipal,
  repartition,
  onChange,
  nomItem,
  onFermer,
}: {
  entrants: { reference: string; delta: number }[]
  lieux: Lieu[]
  lieuPrincipal: string | null
  repartition: Repartition[]
  onChange: (repartition: Repartition[]) => void
  nomItem: (cle: string) => string
  onFermer: () => void
}) {
  // Item dont on saisit un stockage
  const [ajout, setAjout] = useState<string | null>(null)
  const [lieuId, setLieuId] = useState(lieux[0]?.id ?? '')
  const [quantite, setQuantite] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)

  function ouvrir(reference: string, reste: number) {
    setAjout(reference)
    setLieuId(lieux[0]?.id ?? '')
    setQuantite(String(Math.max(0, reste)))
    setErreur(null)
  }

  function ajouter(reference: string, reste: number) {
    const q = Number(quantite)
    if (!lieuId) return setErreur('Choisis un lieu.')
    if (!Number.isInteger(q) || q < 1) return setErreur('Indique une quantité entière, au moins 1.')
    if (q > reste) return setErreur(`Il ne reste que ${formatNombre(reste)} à ranger.`)
    // Un même item dans un même lieu : les quantités s'additionnent
    const existante = repartition.find((p) => p.reference === reference && p.lieuId === lieuId)
    onChange(
      existante
        ? repartition.map((p) => (p === existante ? { ...p, quantite: p.quantite + q } : p))
        : [...repartition, { reference, lieuId, quantite: q }],
    )
    setAjout(null)
  }

  return (
    <fieldset className="space-y-3 rounded-lg border border-purple-800 p-3">
      <legend className="px-1 text-sm font-medium text-zinc-100">Stockage multiple</legend>
      <p className="text-xs text-zinc-500">
        Range une partie des items reçus dans d’autres lieux. Ce qui n’est pas réparti va dans le lieu principal
        {lieuPrincipal ? ` (${lieuPrincipal})` : ' ; sans lieu principal, il n’entre pas au stock'}.
      </p>
      {entrants.map(({ reference, delta }) => {
        const parts = repartition.filter((p) => p.reference === reference)
        const reste = delta - reparti(repartition, reference)
        return (
          <div key={reference} className="space-y-1.5 rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-medium text-zinc-100">{nomItem(reference)}</span>
              <span className="font-semibold text-emerald-400 tabular-nums">+{formatNombre(delta)}</span>
            </div>
            {parts.length > 0 && (
              <ul className="divide-y divide-zinc-800">
                {parts.map((p) => (
                  <li key={p.lieuId} className="flex items-center gap-3 py-1">
                    <span className="flex-1 text-zinc-300">
                      {lieux.find((l) => l.id === p.lieuId)?.nom ?? 'Lieu supprimé'}
                    </span>
                    <span className="font-semibold text-zinc-100 tabular-nums">{formatNombre(p.quantite)}</span>
                    <button
                      type="button"
                      aria-label={`Retirer le stockage dans ${lieux.find((l) => l.id === p.lieuId)?.nom ?? 'ce lieu'}`}
                      className="text-zinc-500 hover:text-red-300"
                      onClick={() => onChange(repartition.filter((x) => x !== p))}
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className={`text-xs ${reste < 0 ? 'text-red-400' : 'text-zinc-500'}`}>
              {reste < 0
                ? `${formatNombre(-reste)} de trop : retire un stockage.`
                : reste === 0
                  ? 'Tout est réparti.'
                  : `Reste ${formatNombre(reste)} → ${lieuPrincipal ?? 'pas stocké'}`}
            </p>
            {ajout === reference ? (
              <div className="space-y-2">
                <div className="flex items-end gap-2">
                  <label className="block flex-1 space-y-1">
                    <span className="text-zinc-400">Lieu</span>
                    <select className={inputClass} value={lieuId} onChange={(e) => setLieuId(e.target.value)}>
                      {lieux.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.nom}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block w-24 space-y-1">
                    <span className="text-zinc-400">Quantité</span>
                    <input
                      type="number"
                      className={inputClass}
                      value={quantite}
                      min={1}
                      step={1}
                      onChange={(e) => setQuantite(e.target.value)}
                    />
                  </label>
                </div>
                <ErrorMessage>{erreur}</ErrorMessage>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setAjout(null)}>
                    Annuler
                  </Button>
                  <Button onClick={() => ajouter(reference, reste)}>Ajouter</Button>
                </div>
              </div>
            ) : (
              reste > 0 && (
                <Button variant="ghost" onClick={() => ouvrir(reference, reste)}>
                  + Stockage
                </Button>
              )
            )}
          </div>
        )
      })}
      <Button variant="ghost" onClick={onFermer}>
        Revenir à un seul lieu
      </Button>
    </fieldset>
  )
}
