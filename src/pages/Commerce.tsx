import { useState } from 'react'
import { useMembre } from '../auth/AuthContext'
import { ImageItem } from '../components/ImageItem'
import { useContacts } from '../features/annuaire/useContacts'
import { Button, Card, Chargement, ErrorMessage } from '../components/ui'
import { annulerCommande, lignesDe, majLignes, montantAttendu, nombreDeLieux, titreCommande } from '../features/commerce/api'
import { useCommandes } from '../features/commerce/useCommandes'
import { StockageModal } from '../features/commerce/RecapStockage'
import { ValidationModal } from '../features/commerce/ValidationModal'
import { useLieux } from '../features/gestion/useLieux'
import { useMembres } from '../features/members/useMembres'
import { useArticles } from '../features/stock/useArticles'
import { formatNombre, formatPoids, formatPrix } from '../lib/format'
import { formatDate, nomAffiche, peutGererLeGroupe } from '../lib/roles'
import { useReferences } from '../lib/useCatalogue'
import type { Commande, Echange, LigneCommande, StatutCommande } from '../types'

type Vue = 'en_cours' | 'historique'

const HISTORIQUE_MAX = 50
// Doit rester aligné sur PREFIXE_CONTACT dans Tarifs.tsx
const PREFIXE_CONTACT = 'contact-'

const STATUTS: Record<StatutCommande, { label: string; classe: string }> = {
  en_attente: { label: 'En attente', classe: 'bg-amber-950 text-amber-200' },
  validee: { label: 'Validée', classe: 'bg-emerald-950 text-emerald-300' },
  annulee: { label: 'Annulée', classe: 'bg-zinc-800 text-zinc-400' },
}

const millis = (c: Commande, champ: 'createdAt' | 'clotureAt') => c[champ]?.toMillis() ?? Infinity

// Un côté du règlement final d'une commande validée : argent propre, argent sale, items
function Reglement({
  titre,
  propre,
  sale,
  items = [],
  nomItem,
}: {
  titre: string
  propre: number | null | undefined
  sale: number | null | undefined
  items: Echange[] | undefined
  nomItem: (cle: string) => string
}) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-zinc-400">{titre}</dt>
      <dd className="text-right font-semibold tabular-nums">
        <span className="text-emerald-400">{formatPrix(propre)}</span> <span className="font-normal">propre</span> ·{' '}
        <span className="text-amber-400">{formatPrix(sale)}</span> <span className="font-normal">sale</span>
        {items.length > 0 && (
          <span className="block font-normal text-zinc-100">
            {items.map((i) => `${formatNombre(i.quantite)} × ${nomItem(i.reference)}`).join(', ')}
          </span>
        )}
      </dd>
    </div>
  )
}

export function Commerce() {
  const moi = useMembre()
  const commandes = useCommandes()
  const membres = useMembres()
  const lieux = useLieux()
  const articles = useArticles()
  const catalogue = useReferences()
  const contacts = useContacts()
  const [vue, setVue] = useState<Vue>('en_cours')
  const [aValider, setAValider] = useState<Commande | null>(null)
  // Commande validée dont on regarde le récapitulatif du stockage
  const [recap, setRecap] = useState<Commande | null>(null)
  const [erreurAction, setErreurAction] = useState<string | null>(null)

  const estGrade = peutGererLeGroupe(moi)
  const chargement = commandes.loading || membres.loading || lieux.loading || articles.loading || !catalogue.items

  const enCours = commandes.data
    .filter((c) => c.statut === 'en_attente')
    .sort((a, b) => millis(a, 'createdAt') - millis(b, 'createdAt'))
  const historique = commandes.data
    .filter((c) => c.statut !== 'en_attente')
    .sort((a, b) => millis(b, 'clotureAt') - millis(a, 'clotureAt'))
    .slice(0, HISTORIQUE_MAX)
  const affichees = vue === 'en_cours' ? enCours : historique

  const reference = (cle: string) => catalogue.items?.find((r) => r.cle === cle)
  const nomItem = (cle: string) => reference(cle)?.name ?? `Item ${cle}`
  // Quantité × poids unitaire du catalogue, en kg
  const poidsLigne = (ligne: LigneCommande) => ligne.quantite * (reference(ligne.reference)?.weight ?? 0)
  // Une transaction avec une petite main porte l'id de sa fiche de l'Annuaire, préfixé (voir Tarifs) :
  // on y retrouve son numéro. Vide pour un groupe, ou si la fiche a été supprimée.
  const telephonePM = (commande: Commande) =>
    commande.partenaireId.startsWith(PREFIXE_CONTACT)
      ? contacts.data.find((c) => c.id === commande.partenaireId.slice(PREFIXE_CONTACT.length))?.telephone
      : undefined
  const nomMembre = (uid: string | undefined) => nomAffiche(membres.data.find((m) => m.uid === uid))

  const agir = (action: Promise<void>) => {
    setErreurAction(null)
    action.catch((e: Error) => setErreurAction(e.message))
  }

  function retirerLigne(commande: Commande, ligne: LigneCommande) {
    if (window.confirm(`Retirer ${nomItem(ligne.reference)} de la commande ?`)) {
      agir(
        majLignes(
          commande.id,
          commande.lignes.filter((l) => l !== ligne),
        ),
      )
    }
  }

  function annuler(commande: Commande) {
    if (window.confirm(`Annuler la commande « ${titreCommande(commande)} » ? Le stock ne sera pas modifié.`)) {
      agir(annulerCommande(commande.id, moi.uid))
    }
  }

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-zinc-50">Transactions</h1>
          <p className="text-sm text-zinc-400">
            Ventes et achats avec les groupes et petites mains. Une transaction se crée depuis l’onglet Tarifs ; à la
            validation, ce qui entre (argent sale, items) s’ajoute à la saisie journalière.
          </p>
        </div>
        <div className="flex rounded-lg border border-zinc-800 p-0.5">
          {(['en_cours', 'historique'] as const).map((v) => (
            <button
              key={v}
              type="button"
              className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                vue === v ? 'bg-purple-800 text-white' : 'text-zinc-300 hover:bg-zinc-800'
              }`}
              onClick={() => setVue(v)}
            >
              {v === 'en_cours' ? `En cours (${enCours.length})` : 'Historique'}
            </button>
          ))}
        </div>
      </header>

      <ErrorMessage>
        {commandes.error ?? membres.error ?? lieux.error ?? articles.error ?? catalogue.erreur ?? erreurAction}
      </ErrorMessage>

      {chargement ? (
        !catalogue.erreur && <Chargement />
      ) : affichees.length === 0 ? (
        <p className="text-sm text-zinc-500">
          {vue === 'en_cours'
            ? 'Aucune vente ni achat en cours.'
            : 'Aucune commande validée ou annulée pour le moment.'}
        </p>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          {affichees.map((commande) => {
            const enAttente = commande.statut === 'en_attente'
            const statut = STATUTS[commande.statut]
            return (
              <Card
                key={commande.id}
                title={titreCommande(commande)}
                action={
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${statut.classe}`}>
                    {statut.label}
                  </span>
                }
              >
                <p className="-mt-2 mb-3 text-xs text-zinc-500">
                  {telephonePM(commande) && (
                    <span className="mb-1 block text-sm font-medium text-zinc-200 tabular-nums">
                      Tél. {telephonePM(commande)}
                    </span>
                  )}
                  Créée le {formatDate(commande.createdAt, true)} par {nomMembre(commande.creeParUid)}
                  {!enAttente && (
                    <>
                      {' '}
                      · {commande.statut === 'validee' ? 'validée' : 'annulée'} le{' '}
                      {formatDate(commande.clotureAt, true)} par {nomMembre(commande.clotureParUid)}
                    </>
                  )}
                </p>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs tracking-wide text-zinc-500 uppercase">
                      <tr>
                        <th className="pb-2 font-medium" colSpan={2}>
                          Item
                        </th>
                        <th className="pb-2 text-right font-medium">Qté</th>
                        <th className="pb-2 pl-3 text-right font-medium">Poids</th>
                        <th className="pb-2 pl-3 text-right font-medium">Propre</th>
                        <th className="pb-2 pl-3 text-right font-medium">Sale</th>
                        {enAttente && <th className="pb-2" />}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800">
                      {/* Les ventes d'abord, puis les achats */}
                      {[...lignesDe(commande, 'vente'), ...lignesDe(commande, 'achat')].map((ligne) => (
                        <tr key={`${ligne.sens}-${ligne.reference}`}>
                          <td className="w-12 py-2 pr-3">
                            <ImageItem
                              item={reference(ligne.reference)}
                              dossier={reference(ligne.reference)?.dossier}
                            />
                          </td>
                          <td className="py-2 pr-3">
                            <p className="font-medium text-zinc-100">{nomItem(ligne.reference)}</p>
                            <p className={`text-xs ${ligne.sens === 'vente' ? 'text-purple-300' : 'text-sky-300'}`}>
                              {ligne.sens === 'vente' ? 'On vend' : 'On achète'}
                            </p>
                          </td>
                          <td className="py-2 text-right font-semibold text-zinc-100 tabular-nums">
                            {formatNombre(ligne.quantite)}
                          </td>
                          <td className="py-2 pl-3 text-right whitespace-nowrap text-zinc-300 tabular-nums">
                            {formatPoids(poidsLigne(ligne))}
                          </td>
                          <td className="py-2 pl-3 text-right whitespace-nowrap text-emerald-400 tabular-nums">
                            {formatPrix(ligne.prixPropre === null ? null : ligne.quantite * ligne.prixPropre)}
                          </td>
                          <td className="py-2 pl-3 text-right whitespace-nowrap text-amber-400 tabular-nums">
                            {formatPrix(ligne.prixSale === null ? null : ligne.quantite * ligne.prixSale)}
                          </td>
                          {enAttente && (
                            <td className="py-2 pl-2 text-right">
                              {/* La dernière ligne ne se retire pas : une commande vide s'annule */}
                              {commande.lignes.length > 1 && (
                                <button
                                  type="button"
                                  aria-label={`Retirer ${nomItem(ligne.reference)}`}
                                  title="Retirer la ligne"
                                  className="text-zinc-500 hover:text-red-300"
                                  onClick={() => retirerLigne(commande, ligne)}
                                >
                                  ✕
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="border-t border-zinc-700">
                      {(['vente', 'achat'] as const)
                        .filter((sens) => lignesDe(commande, sens).length > 0)
                        .map((sens) => (
                          <tr key={sens} className="font-semibold">
                            <td colSpan={4} className="pt-2 text-xs font-normal tracking-wide text-zinc-500 uppercase">
                              {sens === 'vente' ? 'À recevoir (ventes)' : 'À payer (achats)'}
                            </td>
                            <td className="pt-2 pl-3 text-right whitespace-nowrap text-emerald-400 tabular-nums">
                              {formatPrix(montantAttendu(lignesDe(commande, sens), 'prixPropre'))}
                            </td>
                            <td className="pt-2 pl-3 text-right whitespace-nowrap text-amber-400 tabular-nums">
                              {formatPrix(montantAttendu(lignesDe(commande, sens), 'prixSale'))}
                            </td>
                            {enAttente && <td />}
                          </tr>
                        ))}
                      {/* Transaction mixte : ventes et achats se compensent, monnaie par monnaie */}
                      {lignesDe(commande, 'vente').length > 0 && lignesDe(commande, 'achat').length > 0 && (
                        <tr className="font-semibold">
                          <td colSpan={4} className="pt-2 text-xs font-normal tracking-wide text-zinc-300 uppercase">
                            Solde
                          </td>
                          {(['prixPropre', 'prixSale'] as const).map((monnaie) => {
                            const recu = montantAttendu(lignesDe(commande, 'vente'), monnaie)
                            const paye = montantAttendu(lignesDe(commande, 'achat'), monnaie)
                            const solde = recu === null && paye === null ? null : (recu ?? 0) - (paye ?? 0)
                            return (
                              <td key={monnaie} className="pt-2 pl-3 text-right whitespace-nowrap tabular-nums">
                                {solde === null || solde === 0 ? (
                                  <span className="text-zinc-500">{solde === 0 ? 'Équilibré' : '—'}</span>
                                ) : (
                                  <>
                                    <span className="block text-base text-zinc-50">{formatPrix(Math.abs(solde))}</span>
                                    <span className={`block text-xs font-medium ${solde > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                      {solde > 0 ? 'à recevoir' : 'à payer'}
                                    </span>
                                  </>
                                )}
                              </td>
                            )
                          })}
                          {enAttente && <td />}
                        </tr>
                      )}
                      {/* Poids sur une ligne : ce qu'on vend (mauve) et ce qu'on achète (bleu), aux couleurs des lignes
                          du tableau, puis le total. Une transaction à un seul sens n'a que le total. */}
                      <tr className="font-semibold">
                        <td colSpan={2} className="pt-2 text-xs font-normal tracking-wide text-zinc-500 uppercase">
                          Poids
                        </td>
                        <td colSpan={enAttente ? 5 : 4} className="pt-2 text-right">
                          <span className="inline-flex flex-wrap justify-end gap-x-4 gap-y-1 whitespace-nowrap tabular-nums">
                            {lignesDe(commande, 'vente').length > 0 && lignesDe(commande, 'achat').length > 0 && (
                              <>
                                <span className="text-purple-300">
                                  {formatPoids(lignesDe(commande, 'vente').reduce((total, l) => total + poidsLigne(l), 0))}
                                  <span className="ml-1 text-xs font-normal">on vend</span>
                                </span>
                                <span className="text-sky-300">
                                  {formatPoids(lignesDe(commande, 'achat').reduce((total, l) => total + poidsLigne(l), 0))}
                                  <span className="ml-1 text-xs font-normal">on achète</span>
                                </span>
                              </>
                            )}
                            <span className="text-zinc-50">
                              {formatPoids(commande.lignes.reduce((total, l) => total + poidsLigne(l), 0))}
                              <span className="ml-1 text-xs font-normal text-zinc-400">au total</span>
                            </span>
                          </span>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {commande.statut === 'validee' && (
                  <dl className="mt-4 space-y-1 rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-sm">
                    {lignesDe(commande, 'vente').length > 0 && (
                      <Reglement
                        titre="Reçu"
                        propre={commande.recuPropre}
                        sale={commande.recuSale}
                        items={commande.recuItems}
                        nomItem={nomItem}
                      />
                    )}
                    {lignesDe(commande, 'achat').length > 0 && (
                      <Reglement
                        titre="Donné"
                        propre={commande.payePropre}
                        sale={commande.payeSale}
                        items={commande.payeItems}
                        nomItem={nomItem}
                      />
                    )}
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-zinc-400">Stock mis à jour</dt>
                      <dd className="text-right text-zinc-100">
                        {(commande.repartition?.length ?? 0) > 0
                          ? `${nombreDeLieux(commande)} lieux`
                          : commande.lieuId
                            ? (lieux.data.find((l) => l.id === commande.lieuId)?.nom ?? 'Lieu supprimé')
                            : 'Non'}
                        {(commande.lieuId || (commande.repartition?.length ?? 0) > 0) && (
                          <button
                            type="button"
                            className="ml-2 text-xs font-medium text-purple-300 hover:underline"
                            onClick={() => setRecap(commande)}
                          >
                            Voir le stockage
                          </button>
                        )}
                      </dd>
                    </div>
                    {commande.note && (
                      <div className="flex justify-between gap-3">
                        <dt className="text-zinc-400">Note</dt>
                        <dd className="text-right text-zinc-100">{commande.note}</dd>
                      </div>
                    )}
                  </dl>
                )}

                {enAttente && estGrade && (
                  <div className="mt-4 flex justify-end gap-2">
                    <Button variant="danger" onClick={() => annuler(commande)}>
                      Annuler la commande
                    </Button>
                    <Button onClick={() => setAValider(commande)}>Valider</Button>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {recap && <StockageModal commande={recap} lieux={lieux.data} nomItem={nomItem} onClose={() => setRecap(null)} />}
      {aValider && catalogue.items && (
        <ValidationModal
          commande={aValider}
          lieux={lieux.data}
          articles={articles.data}
          catalogue={catalogue.items}
          acteurUid={moi.uid}
          onClose={() => setAValider(null)}
        />
      )}
    </>
  )
}
