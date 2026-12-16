// Tests des règles Firestore. Nécessite l'émulateur : `npm run test:rules`.
import { readFileSync } from 'node:fs'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

let env: RulesTestEnvironment

const fiche = (role: string) => ({ nomRP: '', telephoneRP: '', role, createdAt: new Date() })
const emailDe = (uid: string) => `${uid}@test.dev`
const dbDe = (uid: string) => env.authenticatedContext(uid, { email: emailDe(uid) }).firestore()

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-ballas',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  })
})

beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    for (const [uid, role] of [
      ['admin', 'admin'],
      ['admin2', 'admin'],
      ['n1', 'n1'],
      ['n1bis', 'n1'],
      ['n2', 'n2'],
      ['n2bis', 'n2'],
      ['violet', 'officier'],
      ['noir', 'membre'],
      ['attente', 'pending'],
      ['banni', 'revoque'],
    ]) {
      await setDoc(doc(db, 'users', uid), fiche(role))
      await setDoc(doc(db, 'users', uid, 'prive', 'compte'), { email: emailDe(uid) })
    }
    // Admin au grade Masque noir : le droit vit dans sa zone privée, rien ne le montre sur sa fiche
    await setDoc(doc(db, 'users', 'cache'), fiche('membre'))
    await setDoc(doc(db, 'users', 'cache', 'prive', 'droits'), { admin: true })
    // Fiche d'avant la séparation, avec des données personnelles
    await setDoc(doc(db, 'users', 'ancien'), {
      ...fiche('membre'),
      email: emailDe('ancien'),
      displayName: 'Vrai Nom',
      photoURL: null,
    })
    await setDoc(doc(db, 'annonces', 'a1'), {
      titre: 'Réunion',
      contenu: '',
      auteurUid: 'violet',
      auteurNom: 'Violet',
      createdAt: new Date(),
    })
    await setDoc(doc(db, 'logs', 'l1'), { action: 'validation', acteurUid: 'n1', createdAt: new Date() })
  })
})

afterAll(() => env.cleanup())

describe('users : création', () => {
  const nouvelle = (role: string) => ({ ...fiche(role), createdAt: serverTimestamp() })

  it('un nouveau compte se crée en pending', async () => {
    await assertSucceeds(setDoc(doc(dbDe('nouveau'), 'users', 'nouveau'), nouvelle('pending')))
  })
  it('impossible de se créer directement gradé ou membre', async () => {
    for (const role of ['admin', 'n1', 'n2', 'officier', 'membre']) {
      await assertFails(setDoc(doc(dbDe('nouveau'), 'users', 'nouveau'), nouvelle(role)))
    }
  })
  it('impossible de créer la fiche de quelqu’un d’autre', async () => {
    await assertFails(setDoc(doc(dbDe('nouveau'), 'users', 'autre'), nouvelle('pending')))
  })
  it('aucune donnée personnelle dans la fiche publique', async () => {
    await assertFails(
      setDoc(doc(dbDe('nouveau'), 'users', 'nouveau'), { ...nouvelle('pending'), email: emailDe('nouveau') }),
    )
    await assertFails(
      setDoc(doc(dbDe('nouveau'), 'users', 'nouveau'), { ...nouvelle('pending'), displayName: 'Vrai Nom' }),
    )
  })
  it('sans authentification, rien', async () => {
    const anonyme = env.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(anonyme, 'users', 'n1')))
    await assertFails(getDocs(collection(anonyme, 'annonces')))
  })
})

describe('zone privée', () => {
  const compte = (db: ReturnType<typeof dbDe>, uid: string) => doc(db, 'users', uid, 'prive', 'compte')

  it('chacun écrit son propre email, et seulement le sien', async () => {
    await assertSucceeds(setDoc(compte(dbDe('nouveau'), 'nouveau'), { email: emailDe('nouveau') }))
    await assertFails(setDoc(compte(dbDe('nouveau'), 'nouveau'), { email: 'usurpe@test.dev' }))
    await assertFails(setDoc(compte(dbDe('nouveau'), 'noir'), { email: emailDe('nouveau') }))
  })
  it('lisible par soi-même et par l’admin uniquement', async () => {
    await assertSucceeds(getDoc(compte(dbDe('noir'), 'noir')))
    await assertSucceeds(getDoc(compte(dbDe('admin'), 'noir')))
    for (const uid of ['n1', 'n2', 'violet', 'attente']) {
      await assertFails(getDoc(compte(dbDe(uid), 'noir')))
    }
  })
})

describe('users : lecture', () => {
  it('un pending ou un révoqué lit sa fiche mais pas celles des autres', async () => {
    for (const uid of ['attente', 'banni']) {
      await assertSucceeds(getDoc(doc(dbDe(uid), 'users', uid)))
      await assertFails(getDoc(doc(dbDe(uid), 'users', 'n1')))
      await assertFails(getDocs(collection(dbDe(uid), 'users')))
    }
  })
  it('un membre validé lit la liste', async () => {
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'users')))
  })
})

describe('users : profil et présence', () => {
  it('chacun modifie son profil RP', async () => {
    await assertSucceeds(updateDoc(doc(dbDe('attente'), 'users', 'attente'), { nomRP: 'Jamal', telephoneRP: '555' }))
    await assertSucceeds(updateDoc(doc(dbDe('attente'), 'users', 'attente'), { surnomRP: 'Jay' }))
    await assertFails(updateDoc(doc(dbDe('attente'), 'users', 'attente'), { surnomRP: 'x'.repeat(31) }))
    await assertFails(updateDoc(doc(dbDe('n1'), 'users', 'noir'), { surnomRP: 'Faux' }))
  })
  it('un admin corrige le surnom d’un autre, et rien d’autre avec', async () => {
    await assertSucceeds(updateDoc(doc(dbDe('cache'), 'users', 'noir'), { surnomRP: 'Le Noir' }))
    await assertSucceeds(updateDoc(doc(dbDe('admin'), 'users', 'noir'), { surnomRP: '' }))
    await assertFails(updateDoc(doc(dbDe('cache'), 'users', 'noir'), { surnomRP: 'Le Noir', nomRP: 'Faux' }))
    await assertFails(updateDoc(doc(dbDe('cache'), 'users', 'noir'), { surnomRP: 'x'.repeat(31) }))
  })
  it('chacun déclare sa propre présence, à l’heure du serveur', async () => {
    const moi = doc(dbDe('noir'), 'users', 'noir')
    await assertSucceeds(updateDoc(moi, { present: true, presenceAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(moi, { present: false, presenceAt: serverTimestamp() }))
    await assertFails(updateDoc(moi, { present: true, presenceAt: new Date(2030, 0, 1) }))
    await assertFails(updateDoc(moi, { present: 'oui', presenceAt: serverTimestamp() }))
  })
  it('personne ne déclare la présence d’un autre, même un admin', async () => {
    const presence = { present: true, presenceAt: serverTimestamp() }
    await assertFails(updateDoc(doc(dbDe('n1'), 'users', 'noir'), presence))
    await assertFails(updateDoc(doc(dbDe('admin'), 'users', 'noir'), presence))
  })
  it('les anciennes données personnelles ne peuvent qu’être supprimées', async () => {
    const moi = doc(dbDe('ancien'), 'users', 'ancien')
    await assertFails(updateDoc(moi, { displayName: 'Autre Nom' }))
    await assertSucceeds(
      updateDoc(moi, { email: deleteField(), displayName: deleteField(), photoURL: deleteField() }),
    )
    await assertFails(updateDoc(moi, { email: emailDe('ancien') }))
  })
  it('un gradé ne modifie pas le profil d’un autre', async () => {
    await assertFails(updateDoc(doc(dbDe('n1'), 'users', 'noir'), { nomRP: 'Faux' }))
    await assertFails(updateDoc(doc(dbDe('admin'), 'users', 'noir'), { nomRP: 'Faux' }))
  })
})

describe('users : révocation avec raison', () => {
  const revocation = (par: string, raison?: string) => ({
    role: 'revoque',
    validatedBy: par,
    validatedAt: serverTimestamp(),
    ...(raison ? { raisonRevocation: raison } : {}),
  })

  it('une révocation exige une raison connue', async () => {
    await assertFails(updateDoc(doc(dbDe('n1'), 'users', 'noir'), revocation('n1')))
    await assertFails(updateDoc(doc(dbDe('n1'), 'users', 'noir'), revocation('n1', 'mort')))
    await assertSucceeds(updateDoc(doc(dbDe('n1'), 'users', 'noir'), revocation('n1', 'cavale')))
    await assertSucceeds(updateDoc(doc(dbDe('n1'), 'users', 'violet'), revocation('n1', 'absence')))
    await assertSucceeds(updateDoc(doc(dbDe('n1'), 'users', 'attente'), revocation('n1', 'refus')))
  })
  it('le joueur révoqué lit sa raison, et la réintégration l’efface', async () => {
    await updateDoc(doc(dbDe('n1'), 'users', 'noir'), revocation('n1', 'cavale'))
    await assertSucceeds(getDoc(doc(dbDe('noir'), 'users', 'noir')))
    const retour = { role: 'membre', validatedBy: 'n1', validatedAt: serverTimestamp() }
    await assertFails(updateDoc(doc(dbDe('n1'), 'users', 'noir'), retour))
    await assertSucceeds(updateDoc(doc(dbDe('n1'), 'users', 'noir'), { ...retour, raisonRevocation: deleteField() }))
  })
})

describe('users : suppression définitive', () => {
  const fiche = (db: ReturnType<typeof dbDe>, uid: string) => doc(db, 'users', uid)
  const compte = (db: ReturnType<typeof dbDe>, uid: string) => doc(db, 'users', uid, 'prive', 'compte')

  it('les Masques ne suppriment personne, et personne ne se supprime soi-même', async () => {
    await assertFails(deleteDoc(fiche(dbDe('violet'), 'noir')))
    await assertFails(deleteDoc(fiche(dbDe('noir'), 'noir')))
    await assertFails(deleteDoc(fiche(dbDe('admin'), 'admin')))
  })
  it('un gradé supprime un joueur de rang inférieur, fiche et zone privée', async () => {
    await assertSucceeds(deleteDoc(compte(dbDe('n2'), 'noir')))
    await assertSucceeds(deleteDoc(fiche(dbDe('n2'), 'noir')))
    await assertSucceeds(deleteDoc(fiche(dbDe('n2'), 'banni')))
    await assertSucceeds(deleteDoc(fiche(dbDe('n1'), 'n2')))
  })
  it('un gradé ne supprime ni son égal ni son supérieur', async () => {
    await assertFails(deleteDoc(fiche(dbDe('n2'), 'n2bis')))
    await assertFails(deleteDoc(fiche(dbDe('n2'), 'n1')))
    await assertFails(deleteDoc(compte(dbDe('n2'), 'n1')))
    await assertFails(deleteDoc(fiche(dbDe('n1'), 'admin')))
  })
  it('un admin supprime n’importe qui d’autre', async () => {
    await assertSucceeds(deleteDoc(fiche(dbDe('admin'), 'n1')))
    await assertSucceeds(deleteDoc(fiche(dbDe('admin'), 'admin2')))
  })
  it('le compte supprimé peut refaire une demande', async () => {
    await deleteDoc(fiche(dbDe('n2'), 'noir'))
    await assertSucceeds(
      setDoc(fiche(dbDe('noir'), 'noir'), { nomRP: '', telephoneRP: '', role: 'pending', createdAt: serverTimestamp() }),
    )
  })
})

describe('users : grades', () => {
  const grade = (role: string, par: string) => ({
    role,
    validatedBy: par,
    validatedAt: serverTimestamp(),
    ...(role === 'revoque' ? { raisonRevocation: 'cavale' } : {}),
  })
  const changer = (par: string, cible: string, role: string) =>
    updateDoc(doc(dbDe(par), 'users', cible), grade(role, par))

  it('personne ne modifie son propre grade', async () => {
    await assertFails(updateDoc(doc(dbDe('attente'), 'users', 'attente'), { role: 'membre' }))
    for (const uid of ['noir', 'violet', 'n2', 'n1', 'admin']) {
      await assertFails(changer(uid, uid, 'membre'))
    }
  })
  it('les Masques ne gèrent personne', async () => {
    await assertFails(changer('noir', 'attente', 'membre'))
    await assertFails(changer('violet', 'attente', 'membre'))
    await assertFails(changer('violet', 'noir', 'revoque'))
  })
  it('N2 valide, promeut jusqu’à Masque violet et révoque les Masques', async () => {
    await assertSucceeds(changer('n2', 'attente', 'membre'))
    await assertSucceeds(changer('n2', 'noir', 'officier'))
    await assertSucceeds(changer('n2', 'violet', 'revoque'))
    await assertSucceeds(changer('n2', 'banni', 'membre'))
  })
  it('N2 ne nomme pas de N2 et ne touche ni N2, ni N1, ni admin', async () => {
    await assertFails(changer('n2', 'noir', 'n2'))
    await assertFails(changer('n2', 'noir', 'n1'))
    await assertFails(changer('n2', 'n2bis', 'membre'))
    await assertFails(changer('n2', 'n1', 'membre'))
    await assertFails(changer('n2', 'admin', 'revoque'))
  })
  it('N1 gère N2 et les Masques', async () => {
    await assertSucceeds(changer('n1', 'noir', 'n2'))
    await assertSucceeds(changer('n1', 'n2', 'officier'))
    await assertSucceeds(changer('n1', 'n2bis', 'revoque'))
  })
  it('N1 ne nomme pas de N1 et ne touche ni N1, ni admin', async () => {
    await assertFails(changer('n1', 'noir', 'n1'))
    await assertFails(changer('n1', 'noir', 'admin'))
    await assertFails(changer('n1', 'n1bis', 'membre'))
    await assertFails(changer('n1', 'admin', 'membre'))
  })
  it('un admin gère tous les grades, y compris N1 et admin', async () => {
    await assertSucceeds(changer('admin', 'attente', 'membre'))
    await assertSucceeds(changer('admin', 'n1', 'n2'))
    await assertSucceeds(changer('admin', 'admin2', 'revoque'))
  })
  it('« admin » n’est plus un grade attribuable', async () => {
    await assertFails(changer('admin', 'noir', 'admin'))
    await assertFails(changer('cache', 'noir', 'admin'))
  })
  it('on ne signe pas pour un autre et on n’invente pas de grade', async () => {
    await assertFails(updateDoc(doc(dbDe('n1'), 'users', 'noir'), grade('officier', 'n1bis')))
    await assertFails(changer('admin', 'noir', 'chef'))
    await assertFails(changer('admin', 'noir', 'pending'))
  })
  it('un membre révoqué perd l’accès immédiatement', async () => {
    await changer('n1', 'noir', 'revoque')
    await assertFails(getDocs(collection(dbDe('noir'), 'users')))
  })
})

describe('droit admin, séparé du grade', () => {
  const droits = (db: ReturnType<typeof dbDe>, uid: string) => doc(db, 'users', uid, 'prive', 'droits')
  const grade = (role: string, par: string) => ({ role, validatedBy: par, validatedAt: serverTimestamp() })

  it('un admin au grade Masque noir a tous les droits', async () => {
    await assertSucceeds(updateDoc(doc(dbDe('cache'), 'users', 'n1'), grade('n2', 'cache')))
    await assertSucceeds(getDoc(doc(dbDe('cache'), 'users', 'noir', 'prive', 'compte')))
    await assertSucceeds(getDocs(collection(dbDe('cache'), 'logs')))
    await assertSucceeds(deleteDoc(doc(dbDe('cache'), 'users', 'n1bis')))
  })
  it('le droit est invisible : seuls le joueur et les admins le lisent', async () => {
    await assertSucceeds(getDoc(droits(dbDe('cache'), 'cache')))
    await assertSucceeds(getDoc(droits(dbDe('admin'), 'cache')))
    for (const uid of ['n1', 'n2', 'violet', 'noir']) {
      await assertFails(getDoc(droits(dbDe(uid), 'cache')))
    }
  })
  it('N1 et N2 ne touchent pas un admin, même affiché Masque noir', async () => {
    await assertFails(updateDoc(doc(dbDe('n1'), 'users', 'cache'), grade('officier', 'n1')))
    await assertFails(
      updateDoc(doc(dbDe('n1'), 'users', 'cache'), { ...grade('revoque', 'n1'), raisonRevocation: 'cavale' }),
    )
    await assertFails(updateDoc(doc(dbDe('n2'), 'users', 'cache'), { compteBancaire: 10 }))
    await assertFails(deleteDoc(doc(dbDe('n1'), 'users', 'cache')))
    await assertFails(deleteDoc(droits(dbDe('n1'), 'cache')))
  })
  it('seul un admin donne ou retire le droit, et jamais à lui-même', async () => {
    await assertSucceeds(setDoc(droits(dbDe('cache'), 'noir'), { admin: true }))
    await assertSucceeds(deleteDoc(droits(dbDe('cache'), 'noir')))
    await assertFails(setDoc(droits(dbDe('n1'), 'noir'), { admin: true }))
    await assertFails(setDoc(droits(dbDe('noir'), 'noir'), { admin: true }))
    await assertFails(setDoc(droits(dbDe('cache'), 'noir'), { admin: true, autre: 1 }))
    await assertFails(deleteDoc(droits(dbDe('cache'), 'cache')))
    await assertFails(setDoc(droits(dbDe('cache'), 'cache'), { admin: false }))
  })
  it('un admin change son propre grade, sans pouvoir se révoquer', async () => {
    await assertSucceeds(updateDoc(doc(dbDe('cache'), 'users', 'cache'), grade('n1', 'cache')))
    await assertFails(updateDoc(doc(dbDe('cache'), 'users', 'cache'), grade('revoque', 'cache')))
    await assertFails(updateDoc(doc(dbDe('cache'), 'users', 'cache'), grade('admin', 'cache')))
  })
  it('un droit laissé sur un compte en attente ou révoqué ne donne rien', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users', 'banni', 'prive', 'droits'), { admin: true })
    })
    await assertFails(getDocs(collection(dbDe('banni'), 'users')))
  })
  it('migration : l’ancien grade admin devient un droit privé et un grade RP, ensemble', async () => {
    const db = dbDe('admin')
    // Le grade seul, sans le droit : refusé
    await assertFails(updateDoc(doc(db, 'users', 'admin'), grade('membre', 'admin')))
    const batch = writeBatch(db)
    batch.set(droits(db, 'admin'), { admin: true })
    batch.update(doc(db, 'users', 'admin'), grade('membre', 'admin'))
    await assertSucceeds(batch.commit())
    // Toujours admin après la migration
    await assertSucceeds(updateDoc(doc(db, 'users', 'n1'), grade('n2', 'admin')))
  })
})

describe('gestion : solde et anniversaire', () => {
  it('chacun saisit son solde et son anniversaire', async () => {
    const moi = doc(dbDe('noir'), 'users', 'noir')
    await assertSucceeds(updateDoc(moi, { compteBancaire: 150000, anniversaireRP: '21/10' }))
    await assertSucceeds(updateDoc(moi, { anniversaireRP: '' }))
    await assertFails(updateDoc(moi, { compteBancaire: -5 }))
    await assertFails(updateDoc(moi, { compteBancaire: 'beaucoup' }))
    await assertFails(updateDoc(moi, { anniversaireRP: '32/01' }))
    await assertFails(updateDoc(moi, { anniversaireRP: '1 janvier' }))
  })
  it('un grade supérieur corrige le solde, et rien d’autre', async () => {
    await assertSucceeds(updateDoc(doc(dbDe('n2'), 'users', 'noir'), { compteBancaire: 10 }))
    await assertSucceeds(updateDoc(doc(dbDe('n1'), 'users', 'n2'), { compteBancaire: 10 }))
    await assertSucceeds(updateDoc(doc(dbDe('admin'), 'users', 'n1'), { compteBancaire: 10 }))
    await assertFails(updateDoc(doc(dbDe('n2'), 'users', 'noir'), { compteBancaire: 10, anniversaireRP: '01/01' }))
  })
  it('ni un Masque, ni un égal, ni un inférieur ne corrige le solde d’un autre', async () => {
    await assertFails(updateDoc(doc(dbDe('violet'), 'users', 'noir'), { compteBancaire: 10 }))
    await assertFails(updateDoc(doc(dbDe('n2'), 'users', 'n2bis'), { compteBancaire: 10 }))
    await assertFails(updateDoc(doc(dbDe('n2'), 'users', 'n1'), { compteBancaire: 10 }))
  })
})

describe('gestion : véhicules', () => {
  const vehicule = (proprietaireUid: string) => ({
    modele: 'Sultan',
    plaque: '49HGY747',
    proprietaireUid,
    lieuId: null,
    note: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  const modif = (proprietaireUid: string) => ({ lieuId: 'qg', proprietaireUid, updatedAt: serverTimestamp() })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const base = { modele: 'Kuruma', plaque: '', lieuId: null, note: '', createdAt: new Date(), updatedAt: new Date() }
      await setDoc(doc(ctx.firestore(), 'vehicules', 'v-noir'), { ...base, proprietaireUid: 'noir' })
      await setDoc(doc(ctx.firestore(), 'vehicules', 'v-n1'), { ...base, proprietaireUid: 'n1' })
    })
  })

  it('lecture réservée aux comptes validés', async () => {
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'vehicules')))
    await assertFails(getDocs(collection(dbDe('attente'), 'vehicules')))
  })
  it('chacun ajoute ses propres véhicules', async () => {
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'vehicules', 'x1'), vehicule('noir')))
    await assertFails(setDoc(doc(dbDe('attente'), 'vehicules', 'x2'), vehicule('attente')))
    await assertFails(setDoc(doc(dbDe('noir'), 'vehicules', 'x3'), { ...vehicule('noir'), modele: '' }))
    // Lien facultatif au catalogue des véhicules, pour la photo
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'vehicules', 'x4'), { ...vehicule('noir'), spawn: 'sultan' }))
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'vehicules', 'x5'), { ...vehicule('noir'), spawn: null }))
    await assertFails(setDoc(doc(dbDe('noir'), 'vehicules', 'x6'), { ...vehicule('noir'), spawn: 42 }))
  })
  it('seul l’admin ajoute un véhicule à quelqu’un d’autre', async () => {
    await assertFails(setDoc(doc(dbDe('noir'), 'vehicules', 'x1'), vehicule('violet')))
    await assertFails(setDoc(doc(dbDe('n1'), 'vehicules', 'x2'), vehicule('noir')))
    await assertSucceeds(setDoc(doc(dbDe('admin'), 'vehicules', 'x3'), vehicule('noir')))
  })
  it('le propriétaire modifie le sien sans pouvoir le donner ; l’admin modifie tout', async () => {
    await assertSucceeds(updateDoc(doc(dbDe('noir'), 'vehicules', 'v-noir'), modif('noir')))
    await assertFails(updateDoc(doc(dbDe('noir'), 'vehicules', 'v-noir'), modif('violet')))
    await assertFails(updateDoc(doc(dbDe('violet'), 'vehicules', 'v-noir'), modif('noir')))
    await assertFails(updateDoc(doc(dbDe('n1'), 'vehicules', 'v-noir'), modif('noir')))
    await assertSucceeds(updateDoc(doc(dbDe('admin'), 'vehicules', 'v-noir'), modif('violet')))
  })
  it('suppression : le propriétaire, l’admin, ou un gradé de rang supérieur au propriétaire', async () => {
    await assertFails(deleteDoc(doc(dbDe('violet'), 'vehicules', 'v-noir')))
    await assertFails(deleteDoc(doc(dbDe('n2'), 'vehicules', 'v-n1')))
    await assertSucceeds(deleteDoc(doc(dbDe('n2'), 'vehicules', 'v-noir')))
    await assertSucceeds(deleteDoc(doc(dbDe('n1'), 'vehicules', 'v-n1')))
  })
})

describe('gestion : lieux', () => {
  const lieu = (capacite: unknown = 12) => ({ nom: 'QG', capacite, createdAt: serverTimestamp() })

  it('lecture par les comptes validés, écriture par les gradés', async () => {
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'lieux', 'qg'), lieu()))
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'lieux')))
    await assertFails(getDocs(collection(dbDe('attente'), 'lieux')))
    await assertFails(setDoc(doc(dbDe('violet'), 'lieux', 'autre'), lieu()))
    await assertSucceeds(updateDoc(doc(dbDe('n1'), 'lieux', 'qg'), { capacite: 14 }))
    await assertFails(deleteDoc(doc(dbDe('violet'), 'lieux', 'qg')))
    await assertSucceeds(deleteDoc(doc(dbDe('admin'), 'lieux', 'qg')))
  })
  it('capacité entière et positive', async () => {
    await assertFails(setDoc(doc(dbDe('n2'), 'lieux', 'a'), lieu(-1)))
    await assertFails(setDoc(doc(dbDe('n2'), 'lieux', 'b'), lieu(2.5)))
    await assertFails(setDoc(doc(dbDe('n2'), 'lieux', 'c'), lieu('douze')))
  })
})

describe('stock', () => {
  const categorie = () => ({ nom: 'Armes', createdAt: serverTimestamp() })
  const article = (quantites: unknown = { qg: 3 }) => ({
    categorieId: 'c1',
    quantites,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await setDoc(doc(db, 'categoriesStock', 'c1'), { nom: 'Drogue', createdAt: new Date() })
      await setDoc(doc(db, 'articles', '12'), {
        categorieId: 'c1',
        quantites: { qg: 5 },
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      await setDoc(doc(db, 'prixArticles', '12'), { prixAchat: 100, prixVente: null })
    })
  })

  it('tous les comptes validés lisent catégories et quantités', async () => {
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'categoriesStock')))
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'articles')))
    await assertFails(getDocs(collection(dbDe('attente'), 'articles')))
  })
  it('tout membre validé modifie les quantités et crée un article non classé (saisie journalière)', async () => {
    const maj = (champs: Record<string, unknown>) => ({ ...champs, updatedAt: serverTimestamp() })
    await assertSucceeds(updateDoc(doc(dbDe('noir'), 'articles', '12'), maj({ 'quantites.qg': 99 })))
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'articles', '20'), { ...article(), categorieId: '' }))
    // … mais ne classe pas un article et n'en supprime pas
    await assertFails(setDoc(doc(dbDe('noir'), 'articles', '21'), article()))
    await assertFails(updateDoc(doc(dbDe('noir'), 'articles', '12'), maj({ categorieId: 'autre' })))
    await assertFails(deleteDoc(doc(dbDe('noir'), 'articles', '12')))
    await assertFails(updateDoc(doc(dbDe('attente'), 'articles', '12'), maj({ 'quantites.qg': 1 })))
  })
  it('seuls les gradés gèrent les catégories et classent les articles', async () => {
    await assertFails(setDoc(doc(dbDe('violet'), 'categoriesStock', 'c2'), categorie()))
    await assertFails(setDoc(doc(dbDe('violet'), 'articles', '13'), article()))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'categoriesStock', 'c2'), categorie()))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'articles', '13'), article()))
    await assertSucceeds(updateDoc(doc(dbDe('n2'), 'articles', '12'), { 'quantites.qg': 9, updatedAt: serverTimestamp() }))
    await assertSucceeds(deleteDoc(doc(dbDe('admin'), 'articles', '12')))
  })
  it('données invalides refusées', async () => {
    await assertFails(setDoc(doc(dbDe('n2'), 'categoriesStock', 'c3'), { nom: '', createdAt: serverTimestamp() }))
    await assertFails(setDoc(doc(dbDe('n2'), 'articles', '14'), article('beaucoup')))
  })
  it('anciens prix du Stock : plus aucune écriture, lecture et nettoyage par les gradés', async () => {
    await assertFails(getDoc(doc(dbDe('violet'), 'prixArticles', '12')))
    await assertSucceeds(getDoc(doc(dbDe('n2'), 'prixArticles', '12')))
    await assertFails(setDoc(doc(dbDe('admin'), 'prixArticles', '13'), { prixAchat: 50, prixVente: 80 }))
    await assertFails(updateDoc(doc(dbDe('admin'), 'prixArticles', '12'), { prixAchat: 1 }))
    await assertFails(deleteDoc(doc(dbDe('violet'), 'prixArticles', '12')))
    await assertSucceeds(deleteDoc(doc(dbDe('n2'), 'prixArticles', '12')))
  })
})

describe('tarifs', () => {
  const partenaire = (type: unknown = 'groupe') => ({
    nom: 'Vagos',
    type,
    telephone: '',
    note: '',
    createdAt: serverTimestamp(),
  })
  const tarif = (prixPropre: unknown = 100, prixSale: unknown = null) => ({
    partenaireId: 'p1',
    reference: '12',
    sens: 'achat',
    prixPropre,
    prixSale,
    note: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  const modif = (champs: Record<string, unknown>) => ({ ...champs, updatedAt: serverTimestamp() })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await setDoc(doc(db, 'partenaires', 'p1'), { nom: 'Vagos', type: 'groupe', telephone: '', note: '', createdAt: new Date() })
      await setDoc(doc(db, 'tarifs', 'p1_vente_12'), {
        partenaireId: 'p1',
        reference: '12',
        sens: 'vente',
        prixPropre: 50,
        prixSale: 80,
        note: '',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    })
  })

  it('tous les comptes validés consultent partenaires et tarifs', async () => {
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'partenaires')))
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'tarifs')))
    await assertFails(getDocs(collection(dbDe('attente'), 'tarifs')))
  })
  it('seuls les gradés gèrent les partenaires', async () => {
    await assertFails(setDoc(doc(dbDe('violet'), 'partenaires', 'p2'), partenaire()))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'partenaires', 'p2'), partenaire('pm')))
    await assertFails(setDoc(doc(dbDe('n2'), 'partenaires', 'p3'), partenaire('allie')))
    await assertSucceeds(updateDoc(doc(dbDe('n1'), 'partenaires', 'p1'), { nom: 'Families' }))
    await assertFails(deleteDoc(doc(dbDe('noir'), 'partenaires', 'p1')))
    await assertSucceeds(deleteDoc(doc(dbDe('admin'), 'partenaires', 'p1')))
  })
  it('seuls les gradés gèrent les lignes, avec des prix facultatifs et positifs', async () => {
    await assertFails(setDoc(doc(dbDe('violet'), 'tarifs', 'p1_achat_12'), tarif()))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'tarifs', 'p1_achat_12'), tarif()))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'tarifs', 'p1_achat_13'), tarif(null, null)))
    await assertFails(setDoc(doc(dbDe('n2'), 'tarifs', 'p1_achat_14'), tarif(-5)))
    await assertFails(setDoc(doc(dbDe('n2'), 'tarifs', 'p1_achat_15'), tarif('cher')))
    await assertFails(updateDoc(doc(dbDe('violet'), 'tarifs', 'p1_vente_12'), modif({ prixSale: 1 })))
    await assertSucceeds(updateDoc(doc(dbDe('n2'), 'tarifs', 'p1_vente_12'), modif({ prixSale: 90, prixPropre: null })))
    await assertSucceeds(deleteDoc(doc(dbDe('n1'), 'tarifs', 'p1_vente_12')))
  })
  it('une ligne ne change ni de partenaire, ni de sens, ni d’item', async () => {
    await assertFails(updateDoc(doc(dbDe('admin'), 'tarifs', 'p1_vente_12'), modif({ sens: 'achat' })))
    await assertFails(updateDoc(doc(dbDe('admin'), 'tarifs', 'p1_vente_12'), modif({ reference: '99' })))
    await assertFails(updateDoc(doc(dbDe('admin'), 'tarifs', 'p1_vente_12'), modif({ partenaireId: 'p2' })))
  })
})

describe('saisie journalière', () => {
  const saisie = (quantites: unknown = { '71': 10000 }) => ({ quantites, updatedAt: serverTimestamp() })

  it('tout membre validé lit et alimente la saisie d’un jour', async () => {
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'saisies', '2026-10-03'), saisie()))
    await assertSucceeds(
      setDoc(doc(dbDe('violet'), 'saisies', '2026-10-03'), saisie({ '384': 5 }), { merge: true }),
    )
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'saisies')))
    await assertFails(setDoc(doc(dbDe('attente'), 'saisies', '2026-10-03'), saisie()))
    await assertFails(getDocs(collection(dbDe('attente'), 'saisies')))
  })
  it('identifiant de jour et contenu contrôlés, aucune suppression', async () => {
    await assertFails(setDoc(doc(dbDe('noir'), 'saisies', 'aujourdhui'), saisie()))
    await assertFails(setDoc(doc(dbDe('noir'), 'saisies', '2026-10-04'), saisie('beaucoup')))
    await setDoc(doc(dbDe('noir'), 'saisies', '2026-10-03'), saisie())
    await assertFails(deleteDoc(doc(dbDe('admin'), 'saisies', '2026-10-03')))
  })
})

describe('carjacking', () => {
  const fiche = (uid: string, champs: Record<string, unknown> = {}) => ({
    spawn: 'kuruma',
    modele: 'Kuruma',
    note: '',
    statut: 'a_voler',
    creeParUid: uid,
    createdAt: serverTimestamp(),
    ...champs,
  })
  const vol = (uid: string) => ({ statut: 'vole', voleParUid: uid, voleAt: serverTimestamp() })
  const depot = (uid: string) => ({ statut: 'depose', deposeParUid: uid, deposeAt: serverTimestamp() })
  const rachat = (uid: string) => ({
    statut: 'clos',
    rachete: true,
    montant: 5000,
    lieuId: 'qg',
    closParUid: uid,
    closAt: serverTimestamp(),
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      const base = { spawn: 'kuruma', modele: 'Kuruma', note: '', creeParUid: 'n1', createdAt: new Date() }
      await setDoc(doc(db, 'carjackings', 'cj1'), { ...base, statut: 'a_voler' })
      await setDoc(doc(db, 'carjackings', 'volee'), { ...base, statut: 'vole', voleParUid: 'noir', voleAt: new Date() })
      await setDoc(doc(db, 'carjackings', 'deposee'), { ...base, statut: 'depose' })
      await setDoc(doc(db, 'carjackings', 'close'), { ...base, statut: 'clos' })
    })
  })

  it('tous consultent, seuls les gradés ajoutent une voiture', async () => {
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'carjackings')))
    await assertFails(getDocs(collection(dbDe('attente'), 'carjackings')))
    await assertFails(setDoc(doc(dbDe('violet'), 'carjackings', 'x1'), fiche('violet')))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'carjackings', 'x2'), fiche('n2', { spawn: null, modele: 'Voiture du serveur' })))
    await assertFails(setDoc(doc(dbDe('n2'), 'carjackings', 'x3'), fiche('n2', { statut: 'vole' })))
    // Avec ou sans groupe demandeur
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'carjackings', 'x4'), fiche('n2', { partenaireId: 'p1' })))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'carjackings', 'x5'), fiche('n2', { partenaireId: null })))
  })
  it('tout membre validé vole puis dépose, en son nom et dans l’ordre', async () => {
    await assertFails(updateDoc(doc(dbDe('noir'), 'carjackings', 'cj1'), vol('violet')))
    await assertFails(updateDoc(doc(dbDe('noir'), 'carjackings', 'cj1'), depot('noir')))
    await assertSucceeds(updateDoc(doc(dbDe('noir'), 'carjackings', 'cj1'), vol('noir')))
    await assertSucceeds(updateDoc(doc(dbDe('violet'), 'carjackings', 'volee'), depot('violet')))
    await assertFails(updateDoc(doc(dbDe('attente'), 'carjackings', 'cj1'), vol('attente')))
  })
  it('seul un gradé renseigne le rachat, et une fiche close ne change plus', async () => {
    await assertFails(updateDoc(doc(dbDe('violet'), 'carjackings', 'deposee'), rachat('violet')))
    await assertFails(updateDoc(doc(dbDe('n2'), 'carjackings', 'cj1'), rachat('n2')))
    await assertSucceeds(updateDoc(doc(dbDe('n2'), 'carjackings', 'deposee'), rachat('n2')))
    await assertFails(updateDoc(doc(dbDe('admin'), 'carjackings', 'close'), rachat('admin')))
    await assertFails(deleteDoc(doc(dbDe('admin'), 'carjackings', 'close')))
  })
  it('un gradé revient à l’étape précédente ou supprime une fiche en cours', async () => {
    const retour = { statut: 'a_voler', voleParUid: deleteField(), voleAt: deleteField() }
    await assertFails(updateDoc(doc(dbDe('noir'), 'carjackings', 'volee'), retour))
    await assertSucceeds(updateDoc(doc(dbDe('n2'), 'carjackings', 'volee'), retour))
    await assertFails(deleteDoc(doc(dbDe('violet'), 'carjackings', 'cj1')))
    await assertSucceeds(deleteDoc(doc(dbDe('n1'), 'carjackings', 'cj1')))
  })
})

describe('blanchiment', () => {
  const commerce = (champs: Record<string, unknown> = {}) => ({
    zip: '9118',
    nom: '',
    description: '',
    proprietaireId: 'ballas',
    securise: true,
    taux: 80,
    dureeMinutes: 120,
    note: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...champs,
  })
  const depot = (uid: string, champs: Record<string, unknown> = {}) => ({
    commerceId: 'co1',
    commerceNom: 'Commerce 9118',
    montant: 10000,
    taux: 80,
    dureeMinutes: 120,
    debut: new Date(2026, 9, 3, 20, 0),
    fin: new Date(2026, 9, 3, 22, 0),
    lieuId: null,
    statut: 'en_cours',
    lanceParUid: uid,
    createdAt: serverTimestamp(),
    ...champs,
  })
  const recuperation = (uid: string) => ({
    statut: 'recupere',
    montantRecupere: 8000,
    recupereParUid: uid,
    recupereAt: serverTimestamp(),
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await setDoc(doc(db, 'commerces', 'co1'), { ...commerce(), createdAt: new Date(), updatedAt: new Date() })
      await setDoc(doc(db, 'blanchiments', 'b1'), { ...depot('n1'), createdAt: new Date() })
      await setDoc(doc(db, 'blanchiments', 'fini'), { ...depot('n1'), statut: 'recupere', createdAt: new Date() })
    })
  })

  it('tous les comptes validés consultent commerces et dépôts', async () => {
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'commerces')))
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'blanchiments')))
    await assertFails(getDocs(collection(dbDe('attente'), 'commerces')))
  })
  it('seuls les gradés recensent les commerces', async () => {
    await assertFails(setDoc(doc(dbDe('violet'), 'commerces', 'co2'), commerce()))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'commerces', 'co2'), commerce({ proprietaireId: null, taux: null })))
    await assertFails(setDoc(doc(dbDe('n2'), 'commerces', 'co3'), commerce({ zip: '' })))
    await assertFails(setDoc(doc(dbDe('n2'), 'commerces', 'co4'), commerce({ taux: 150 })))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'commerces', 'co5'), commerce({ montantMax: 50000 })))
    await assertFails(setDoc(doc(dbDe('n2'), 'commerces', 'co6'), commerce({ montantMax: -1 })))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'commerces', 'co7'), commerce({ genre: 'express', securise: false })))
    await assertFails(setDoc(doc(dbDe('n2'), 'commerces', 'co8'), commerce({ genre: 'luxe' })))
    await assertSucceeds(updateDoc(doc(dbDe('n1'), 'commerces', 'co1'), { taux: 75, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(dbDe('noir'), 'commerces', 'co1')))
  })
  it('plus aucun dépôt à l’ancienne n’est lancé', async () => {
    await assertFails(setDoc(doc(dbDe('n2'), 'blanchiments', 'b6'), depot('n2', { lieuId: 'qg' })))
    await assertFails(setDoc(doc(dbDe('admin'), 'blanchiments', 'b7'), depot('admin')))
  })
  it('le compte d’un commerce est tenu par les gradés, à l’heure du serveur', async () => {
    const compte = (modif: Record<string, unknown> = {}) => ({
      sale: 61375,
      propre: 9536,
      releveAt: serverTimestamp(),
      ...modif,
    })
    const ref = (uid: string) => doc(dbDe(uid), 'comptesBlanchiment', 'co1')
    await assertSucceeds(setDoc(ref('n2'), compte()))
    await assertSucceeds(setDoc(ref('cache'), compte({ propre: 0 })))
    await assertSucceeds(getDoc(ref('noir')))
    await assertFails(setDoc(ref('violet'), compte()))
    await assertFails(setDoc(ref('n2'), compte({ sale: -1 })))
    await assertFails(setDoc(ref('n2'), compte({ releveAt: new Date(2020, 0, 1) })))
    await assertFails(setDoc(ref('n2'), compte({ note: 'x' })))
  })
  it('le journal des opérations est signé et en ajout seul', async () => {
    const operation = (par: string, modif: Record<string, unknown> = {}) => ({
      type: 'depot',
      commerceId: 'co1',
      commerceNom: 'Diego’s',
      montant: 5000,
      sale: 66375,
      propre: 9536,
      lieuId: 'qg',
      parUid: par,
      createdAt: serverTimestamp(),
      ...modif,
    })
    const ref = (uid: string, id: string) => doc(dbDe(uid), 'operationsBlanchiment', id)
    await assertSucceeds(setDoc(ref('n2', 'o1'), operation('n2')))
    await assertSucceeds(setDoc(ref('n2', 'o2'), operation('n2', { type: 'releve', montant: null, lieuId: null })))
    await assertFails(setDoc(ref('violet', 'o3'), operation('violet')))
    await assertFails(setDoc(ref('n2', 'o4'), operation('n1')))
    await assertFails(setDoc(ref('n2', 'o5'), operation('n2', { montant: 0 })))
    await assertFails(setDoc(ref('n2', 'o6'), operation('n2', { type: 'releve' })))
    await assertFails(updateDoc(ref('admin', 'o1'), { montant: 1 }))
    await assertFails(deleteDoc(ref('admin', 'o1')))
  })
  it('récupération par un gradé, puis plus aucun changement', async () => {
    await assertFails(updateDoc(doc(dbDe('violet'), 'blanchiments', 'b1'), recuperation('violet')))
    await assertFails(updateDoc(doc(dbDe('n2'), 'blanchiments', 'b1'), { ...recuperation('n2'), montant: 1 }))
    await assertSucceeds(updateDoc(doc(dbDe('n2'), 'blanchiments', 'b1'), recuperation('n2')))
    await assertFails(updateDoc(doc(dbDe('admin'), 'blanchiments', 'fini'), recuperation('admin')))
    await assertFails(deleteDoc(doc(dbDe('admin'), 'blanchiments', 'fini')))
  })
  it('un dépôt en cours s’annule (suppression) par un gradé uniquement', async () => {
    await assertFails(deleteDoc(doc(dbDe('violet'), 'blanchiments', 'b1')))
    await assertSucceeds(deleteDoc(doc(dbDe('n2'), 'blanchiments', 'b1')))
  })
})

describe('map : points de la carte', () => {
  const point = (par: string, modif: Record<string, unknown> = {}) => ({
    type: 'interet',
    x: 0.5,
    y: 0.5,
    nom: 'Planque',
    commentaire: '',
    proprietaireId: null,
    quantite: null,
    etape: null,
    etapeDebut: null,
    creeParUid: par,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...modif,
  })
  const plan = (par: string, modif: Record<string, unknown> = {}) =>
    point(par, { type: 'plan', nom: '', quantite: 12, etape: 'germination', etapeDebut: serverTimestamp(), ...modif })
  const arrosage = (etape: string) => ({ etape, etapeDebut: serverTimestamp(), updatedAt: serverTimestamp() })
  const ref = (uid: string, id: string) => doc(dbDe(uid), 'pointsCarte', id)

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      const ilYA = (minutes: number) => new Date(Date.now() - minutes * 60_000)
      // Point de « violet » ; plan de « violet » en germination depuis 40 min (arrosable), et un autre depuis 5 min
      await setDoc(doc(db, 'pointsCarte', 'p1'), { ...point('violet'), createdAt: ilYA(60), updatedAt: ilYA(60) })
      for (const [id, minutes] of [['mur', 40], ['jeune', 5]] as const) {
        await setDoc(doc(db, 'pointsCarte', id), {
          ...plan('violet'),
          etapeDebut: ilYA(minutes),
          createdAt: ilYA(minutes),
          updatedAt: ilYA(minutes),
        })
      }
    })
  })

  it('tout membre validé pose un point bien formé', async () => {
    await assertSucceeds(setDoc(ref('noir', 'a'), point('noir')))
    await assertSucceeds(setDoc(ref('noir', 'b'), point('noir', { type: 'commerce', proprietaireId: 'ballas' })))
    await assertSucceeds(setDoc(ref('noir', 'c'), plan('noir')))
    await assertFails(setDoc(ref('attente', 'd'), point('attente')))
    await assertFails(setDoc(ref('noir', 'e'), point('violet')))
    await assertFails(setDoc(ref('noir', 'f'), point('noir', { x: 1.5 })))
    await assertFails(setDoc(ref('noir', 'g'), point('noir', { type: 'tresor' })))
    await assertSucceeds(setDoc(ref('noir', 'i'), point('noir', { type: 'adresse', nom: '9102', commentaire: 'Planque' })))
    await assertFails(setDoc(ref('noir', 'h'), point('noir', { quantite: 3 })))
  })
  it('seul un commerce se rattache à une fiche du Blanchiment', async () => {
    await assertSucceeds(setDoc(ref('noir', 'a'), point('noir', { type: 'commerce', commerceId: 'c1' })))
    await assertSucceeds(setDoc(ref('noir', 'b'), point('noir', { type: 'commerce', commerceId: null })))
    await assertFails(setDoc(ref('noir', 'c'), point('noir', { commerceId: 'c1' })))
    await assertFails(setDoc(ref('noir', 'd'), point('noir', { type: 'commerce', commerceId: 12 })))
    // Le rattachement d'un point existant : par son auteur
    await assertFails(updateDoc(ref('noir', 'p1'), { commerceId: null, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref('violet', 'p1'), { commerceId: null, updatedAt: serverTimestamp() }))
  })
  it('un plan naît en germination, à l’heure du serveur', async () => {
    await assertFails(setDoc(ref('noir', 'a'), plan('noir', { etape: 'floraison' })))
    await assertFails(setDoc(ref('noir', 'b'), plan('noir', { etapeDebut: new Date(Date.now() - 3_600_000) })))
    await assertFails(setDoc(ref('noir', 'c'), plan('noir', { quantite: 0 })))
  })
  it('informations et position : l’auteur ou un gradé', async () => {
    const modif = { nom: 'Nouvelle planque', x: 0.2, updatedAt: serverTimestamp() }
    await assertSucceeds(updateDoc(ref('violet', 'p1'), modif))
    await assertSucceeds(updateDoc(ref('n2', 'p1'), modif))
    await assertFails(updateDoc(ref('noir', 'p1'), modif))
    await assertFails(updateDoc(ref('violet', 'p1'), { type: 'danger', updatedAt: serverTimestamp() }))
  })
  it('arrosage : par tous, l’étape suivante seulement, après 30 minutes', async () => {
    await assertFails(updateDoc(ref('noir', 'jeune'), arrosage('croissance')))
    await assertFails(updateDoc(ref('noir', 'mur'), arrosage('floraison')))
    await assertFails(updateDoc(ref('noir', 'mur'), { ...arrosage('croissance'), etapeDebut: new Date() }))
    await assertSucceeds(updateDoc(ref('noir', 'mur'), arrosage('croissance')))
    // La croissance vient de commencer : pas d'arrosage immédiat
    await assertFails(updateDoc(ref('noir', 'mur'), arrosage('floraison')))
  })
  it('suppression : l’auteur ou un gradé ; un plan se récolte par tous', async () => {
    await assertFails(deleteDoc(ref('noir', 'p1')))
    await assertSucceeds(deleteDoc(ref('violet', 'p1')))
    await assertSucceeds(deleteDoc(ref('noir', 'mur')))
  })
})

describe('bizness : caisses, établi, récoltes', () => {
  const ilYA = (minutes: number) => new Date(Date.now() - minutes * 60_000)
  const commande = (par: string, modif: Record<string, unknown> = {}) => ({
    quantite: 3,
    statut: 'commandee',
    creeParUid: par,
    createdAt: serverTimestamp(),
    ...modif,
  })
  // Clôture en graines : une caisse (10 graines) peut n'être vidée qu'en partie
  const cloture = (par: string, graines: number) => ({
    statut: 'close',
    graines,
    recuperees: Math.floor(graines / 10),
    lieuId: 'qg',
    closParUid: par,
    closAt: serverTimestamp(),
  })
  const lot = (par: string, modif: Record<string, unknown> = {}) => ({
    tetes: 20,
    dureeSecondes: 60,
    debut: serverTimestamp(),
    statut: 'en_cours',
    lieuId: 'qg',
    lanceParUid: par,
    createdAt: serverTimestamp(),
    ...modif,
  })
  const recuperation = (par: string, pochons: number) => ({
    statut: 'recupere',
    pochons,
    lieuPochonsId: 'qg',
    recupereParUid: par,
    recupereAt: serverTimestamp(),
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await setDoc(doc(db, 'caisses', 'c1'), { ...commande('violet'), createdAt: ilYA(10) })
      // Lot de 20 têtes (une minute) : l'un terminé, l'autre tout juste lancé
      await setDoc(doc(db, 'transformations', 'fini'), { ...lot('violet'), debut: ilYA(5), createdAt: ilYA(5) })
      await setDoc(doc(db, 'transformations', 'frais'), { ...lot('violet'), debut: new Date(), createdAt: new Date() })
    })
  })

  it('tout membre validé commande des caisses et clôt une commande', async () => {
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'caisses', 'a'), commande('noir')))
    await assertFails(setDoc(doc(dbDe('attente'), 'caisses', 'b'), commande('attente')))
    await assertFails(setDoc(doc(dbDe('noir'), 'caisses', 'c'), commande('noir', { quantite: 0 })))
    await assertFails(setDoc(doc(dbDe('noir'), 'caisses', 'd'), commande('noir', { statut: 'close' })))
    // 3 caisses commandées : 30 graines au plus
    await assertFails(updateDoc(doc(dbDe('noir'), 'caisses', 'c1'), cloture('noir', 31)))
    await assertFails(updateDoc(doc(dbDe('noir'), 'caisses', 'c1'), cloture('violet', 12)))
    await assertFails(updateDoc(doc(dbDe('noir'), 'caisses', 'c1'), { ...cloture('noir', 12), graines: 1.5 }))
    // Interrompu en route : 12 graines sur 30
    await assertSucceeds(updateDoc(doc(dbDe('noir'), 'caisses', 'c1'), cloture('noir', 12)))
    // Close : figée, ni modifiable ni supprimable
    await assertFails(updateDoc(doc(dbDe('n1'), 'caisses', 'c1'), cloture('n1', 30)))
    await assertFails(deleteDoc(doc(dbDe('admin'), 'caisses', 'c1')))
  })
  it('une commande en attente se supprime par son auteur ou un gradé', async () => {
    await assertFails(deleteDoc(doc(dbDe('noir'), 'caisses', 'c1')))
    await assertSucceeds(deleteDoc(doc(dbDe('violet'), 'caisses', 'c1')))
  })
  it('un lot : nombre pair de têtes, 500 au plus, 3 secondes par tête', async () => {
    const creer = (id: string, modif: Record<string, unknown> = {}) =>
      setDoc(doc(dbDe('noir'), 'transformations', id), lot('noir', modif))
    await assertSucceeds(creer('a'))
    await assertSucceeds(creer('b', { tetes: 500, dureeSecondes: 1500 }))
    await assertFails(creer('c', { tetes: 21, dureeSecondes: 63 }))
    await assertFails(creer('d', { tetes: 502, dureeSecondes: 1506 }))
    await assertFails(creer('e', { dureeSecondes: 1 }))
    await assertFails(creer('f', { debut: ilYA(60) }))
  })
  it('les pochons ne se récupèrent qu’une fois le lot terminé, deux têtes pour un pochon', async () => {
    await assertFails(updateDoc(doc(dbDe('noir'), 'transformations', 'frais'), recuperation('noir', 10)))
    await assertFails(updateDoc(doc(dbDe('noir'), 'transformations', 'fini'), recuperation('noir', 20)))
    await assertSucceeds(updateDoc(doc(dbDe('noir'), 'transformations', 'fini'), recuperation('noir', 10)))
    await assertFails(deleteDoc(doc(dbDe('admin'), 'transformations', 'fini')))
  })
  it('un lot en cours s’annule par celui qui l’a lancé ou un gradé', async () => {
    await assertFails(deleteDoc(doc(dbDe('noir'), 'transformations', 'frais')))
    await assertSucceeds(deleteDoc(doc(dbDe('n2'), 'transformations', 'frais')))
  })
  it('une récolte se note une fois, dix têtes par plant, et ne se retouche pas', async () => {
    const recolte = (modif: Record<string, unknown> = {}) => ({
      plants: 4,
      tetes: 40,
      parUid: 'noir',
      createdAt: serverTimestamp(),
      ...modif,
    })
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'recoltes', 'r1'), recolte()))
    await assertFails(setDoc(doc(dbDe('noir'), 'recoltes', 'r2'), recolte({ tetes: 400 })))
    await assertFails(setDoc(doc(dbDe('noir'), 'recoltes', 'r3'), recolte({ parUid: 'violet' })))
    await assertFails(deleteDoc(doc(dbDe('admin'), 'recoltes', 'r1')))
  })
})

describe('amendes', () => {
  const amende = (par: string, modif: Record<string, unknown> = {}) => ({
    membreUid: 'noir',
    membreNom: 'Noir',
    delit: 'effraction',
    date: serverTimestamp(),
    note: '',
    creeParUid: par,
    createdAt: serverTimestamp(),
    ...modif,
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      // Amende de « noir », saisie par « violet »
      await setDoc(doc(ctx.firestore(), 'amendes', 'am1'), {
        ...amende('violet'),
        date: new Date(),
        createdAt: new Date(),
      })
    })
  })

  it('tout membre validé note une amende, pour lui ou pour un autre', async () => {
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'amendes', 'a'), amende('noir')))
    await assertSucceeds(setDoc(doc(dbDe('violet'), 'amendes', 'b'), amende('violet', { note: 'En fuite' })))
    await assertSucceeds(
      setDoc(doc(dbDe('violet'), 'amendes', 'c'), amende('violet', { date: new Date(Date.now() - 3_600_000) })),
    )
    await assertFails(setDoc(doc(dbDe('attente'), 'amendes', 'd'), amende('attente')))
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'amendes')))
    await assertFails(getDocs(collection(dbDe('attente'), 'amendes')))
  })
  it('amende signée, délit connu, sans montant, jamais dans le futur', async () => {
    const creer = (modif: Record<string, unknown>) =>
      setDoc(doc(dbDe('violet'), 'amendes', 'x'), amende('violet', modif))
    await assertFails(creer({ creeParUid: 'n1' }))
    await assertFails(creer({ delit: 'inconnu' }))
    await assertFails(creer({ montant: 1500 }))
    await assertFails(creer({ date: new Date(Date.now() + 3_600_000) }))
    await assertFails(creer({ recidive: true }))
  })
  it('note corrigée par l’auteur, le joueur concerné ou un gradé, et rien d’autre', async () => {
    for (const uid of ['violet', 'noir', 'n2', 'cache']) {
      await assertSucceeds(updateDoc(doc(dbDe(uid), 'amendes', 'am1'), { note: `ok ${uid}` }))
    }
    await assertFails(updateDoc(doc(dbDe('ancien'), 'amendes', 'am1'), { note: 'non' }))
    await assertFails(updateDoc(doc(dbDe('violet'), 'amendes', 'am1'), { montant: 1 }))
    await assertFails(updateDoc(doc(dbDe('violet'), 'amendes', 'am1'), { delit: 'dab' }))
    await assertFails(updateDoc(doc(dbDe('n1'), 'amendes', 'am1'), { membreUid: 'violet' }))
  })
  it('suppression : mêmes droits que la correction', async () => {
    await assertFails(deleteDoc(doc(dbDe('ancien'), 'amendes', 'am1')))
    await assertSucceeds(deleteDoc(doc(dbDe('noir'), 'amendes', 'am1')))
  })
})

describe('contrats', () => {
  const contrat = (champs: Record<string, unknown> = {}) => ({
    libelle: 'Philippe',
    montant: 50000,
    echeance: new Date(2026, 9, 9, 21, 0),
    heureFixee: true,
    paye: false,
    note: '',
    createdAt: serverTimestamp(),
    ...champs,
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'contrats', 'ct1'), { ...contrat(), createdAt: new Date() })
    })
  })

  it('tous les comptes validés consultent', async () => {
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'contrats')))
    await assertFails(getDocs(collection(dbDe('attente'), 'contrats')))
  })
  it('seuls les gradés créent, marquent payé, modifient et suppriment', async () => {
    await assertFails(setDoc(doc(dbDe('violet'), 'contrats', 'ct2'), contrat()))
    await assertFails(updateDoc(doc(dbDe('violet'), 'contrats', 'ct1'), { paye: true }))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'contrats', 'ct2'), contrat({ libelle: 'Benny’s', heureFixee: false })))
    await assertSucceeds(updateDoc(doc(dbDe('n1'), 'contrats', 'ct1'), { paye: true }))
    await assertFails(deleteDoc(doc(dbDe('noir'), 'contrats', 'ct1')))
    await assertSucceeds(deleteDoc(doc(dbDe('admin'), 'contrats', 'ct1')))
  })
  it('données invalides refusées', async () => {
    await assertFails(setDoc(doc(dbDe('n2'), 'contrats', 'ct3'), contrat({ montant: -1 })))
    await assertFails(setDoc(doc(dbDe('n2'), 'contrats', 'ct4'), contrat({ libelle: '' })))
    await assertFails(setDoc(doc(dbDe('n2'), 'contrats', 'ct5'), contrat({ echeance: 'vendredi' })))
    await assertFails(setDoc(doc(dbDe('n2'), 'contrats', 'ct6'), contrat({ hebdo: 'oui' })))
  })
  it('un contrat peut être hebdomadaire, et son échéance avance une fois payée', async () => {
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'contrats', 'ct7'), contrat({ hebdo: true })))
    await assertSucceeds(
      updateDoc(doc(dbDe('n2'), 'contrats', 'ct7'), { paye: true, echeance: new Date(2026, 9, 16, 21, 0) }),
    )
  })
})

describe('annuaire', () => {
  const contact = (champs: Record<string, unknown> = {}) => ({
    nom: 'Marcus Reed',
    telephone: '5550142',
    role: 'Chef',
    partenaireId: null,
    informations: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...champs,
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'contacts', 'k1'), {
        nom: 'Lena Cruz',
        telephone: '',
        role: '',
        partenaireId: 'p1',
        informations: '',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    })
  })

  it('tous les comptes validés consultent', async () => {
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'contacts')))
    await assertFails(getDocs(collection(dbDe('attente'), 'contacts')))
  })
  it('seuls les gradés ajoutent, modifient et suppriment', async () => {
    await assertFails(setDoc(doc(dbDe('violet'), 'contacts', 'k2'), contact()))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'contacts', 'k2'), contact({ partenaireId: 'p1' })))
    await assertFails(updateDoc(doc(dbDe('noir'), 'contacts', 'k1'), { role: 'Patron', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(dbDe('n1'), 'contacts', 'k1'), { partenaireId: null, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(dbDe('violet'), 'contacts', 'k1')))
    await assertSucceeds(deleteDoc(doc(dbDe('admin'), 'contacts', 'k1')))
  })
  it('un contact a toujours un nom', async () => {
    await assertFails(setDoc(doc(dbDe('n2'), 'contacts', 'k3'), contact({ nom: '' })))
  })
  it('un partenaire peut être une entreprise ou le Cartel, avec une couleur', async () => {
    const organisation = (type: string, couleur?: unknown) => ({
      nom: 'Benny’s',
      type,
      telephone: '',
      note: '',
      createdAt: serverTimestamp(),
      ...(couleur === undefined ? {} : { couleur }),
    })
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'partenaires', 'e1'), organisation('entreprise')))
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'partenaires', 'e2'), organisation('cartel', '#dc2626')))
    await assertFails(setDoc(doc(dbDe('n2'), 'partenaires', 'e3'), organisation('groupe', 'rouge')))
    // Une fiche créée avant les couleurs en reçoit une à la modification
    await assertSucceeds(updateDoc(doc(dbDe('n2'), 'partenaires', 'p1'), { couleur: '#16a34a' }))
  })
})

describe('commerce', () => {
  const ligne = { reference: '12', sens: 'vente', quantite: 100, prixPropre: 50, prixSale: null }
  const commande = (uid: string, statut = 'en_attente') => ({
    partenaireId: 'p1',
    partenaireNom: 'Vagos',
    sens: 'vente',
    statut,
    lignes: [ligne],
    creeParUid: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  const cloture = (uid: string, statut: string) => ({
    statut,
    recuPropre: null,
    recuSale: 2500,
    recuItems: [{ reference: '40', quantite: 50 }],
    payePropre: null,
    payeSale: null,
    payeItems: [],
    lieuId: 'qg',
    note: '',
    clotureParUid: uid,
    clotureAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const base = { partenaireId: 'p1', partenaireNom: 'Vagos', sens: 'vente', lignes: [ligne], creeParUid: 'noir' }
      const dates = { createdAt: new Date(), updatedAt: new Date() }
      await setDoc(doc(ctx.firestore(), 'commandes', 'c1'), { ...base, ...dates, statut: 'en_attente' })
      await setDoc(doc(ctx.firestore(), 'commandes', 'close'), { ...base, ...dates, statut: 'validee' })
    })
  })

  it('tout membre validé consulte et crée une commande en attente, en son nom', async () => {
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'commandes')))
    await assertFails(getDocs(collection(dbDe('attente'), 'commandes')))
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'commandes', 'n1'), commande('noir')))
    await assertFails(setDoc(doc(dbDe('noir'), 'commandes', 'n2'), commande('violet')))
    await assertFails(setDoc(doc(dbDe('noir'), 'commandes', 'n3'), commande('noir', 'validee')))
    await assertFails(setDoc(doc(dbDe('noir'), 'commandes', 'n4'), { ...commande('noir'), lignes: [] }))
    await assertFails(setDoc(doc(dbDe('attente'), 'commandes', 'n5'), commande('attente')))
  })
  it('tout membre validé modifie les lignes d’une commande en attente, et rien d’autre', async () => {
    // Une même commande peut mêler une vente et un achat
    const lignes = [ligne, { reference: '13', sens: 'achat', quantite: 2, prixPropre: null, prixSale: 10 }]
    await assertSucceeds(updateDoc(doc(dbDe('violet'), 'commandes', 'c1'), { lignes, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(dbDe('violet'), 'commandes', 'c1'), { lignes: [], updatedAt: serverTimestamp() }))
    await assertFails(
      updateDoc(doc(dbDe('violet'), 'commandes', 'c1'), { partenaireNom: 'Autre', updatedAt: serverTimestamp() }),
    )
  })
  it('seul un gradé valide ou annule, en son nom', async () => {
    await assertFails(updateDoc(doc(dbDe('violet'), 'commandes', 'c1'), cloture('violet', 'validee')))
    await assertFails(updateDoc(doc(dbDe('n2'), 'commandes', 'c1'), cloture('n1', 'validee')))
    await assertFails(updateDoc(doc(dbDe('n2'), 'commandes', 'c1'), { ...cloture('n2', 'validee'), recuSale: -1 }))
    await assertFails(updateDoc(doc(dbDe('n2'), 'commandes', 'c1'), { ...cloture('n2', 'validee'), payeItems: 'rien' }))
    await assertFails(updateDoc(doc(dbDe('n2'), 'commandes', 'c1'), { ...cloture('n2', 'validee'), repartition: 'rien' }))
    await assertSucceeds(updateDoc(doc(dbDe('n2'), 'commandes', 'c1'), cloture('n2', 'validee')))
  })
  it('un gradé valide avec un stockage multiple', async () => {
    const repartition = [{ reference: '40', lieuId: 'maison1', quantite: 20 }]
    await assertSucceeds(updateDoc(doc(dbDe('n2'), 'commandes', 'c1'), { ...cloture('n2', 'validee'), repartition }))
  })
  it('une commande close ne change plus et rien ne se supprime', async () => {
    await assertFails(updateDoc(doc(dbDe('admin'), 'commandes', 'close'), cloture('admin', 'annulee')))
    await assertFails(
      updateDoc(doc(dbDe('admin'), 'commandes', 'close'), { lignes: [ligne], updatedAt: serverTimestamp() }),
    )
    await assertFails(deleteDoc(doc(dbDe('admin'), 'commandes', 'c1')))
  })
})

describe('tâches', () => {
  const tache = (uid: string) => ({
    titre: 'Ravitailler le QG',
    ordre: 1,
    fait: false,
    auteurUid: uid,
    createdAt: serverTimestamp(),
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'taches', 't1'), {
        titre: 'Recruter',
        ordre: 1,
        fait: false,
        auteurUid: 'n1',
        createdAt: new Date(),
      })
    })
  })

  it('lecture par les comptes validés', async () => {
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'taches')))
    await assertFails(getDocs(collection(dbDe('attente'), 'taches')))
  })
  it('les gradés créent, cochent, réordonnent et suppriment', async () => {
    await assertSucceeds(setDoc(doc(dbDe('n2'), 'taches', 't2'), tache('n2')))
    await assertSucceeds(updateDoc(doc(dbDe('n2'), 'taches', 't1'), { fait: true }))
    await assertSucceeds(updateDoc(doc(dbDe('admin'), 'taches', 't1'), { ordre: 5 }))
    await assertSucceeds(deleteDoc(doc(dbDe('n1'), 'taches', 't1')))
  })
  it('tout membre validé coche et décoche, sans rien changer d’autre', async () => {
    await assertSucceeds(updateDoc(doc(dbDe('noir'), 'taches', 't1'), { fait: true }))
    await assertSucceeds(updateDoc(doc(dbDe('violet'), 'taches', 't1'), { fait: false }))
    await assertFails(updateDoc(doc(dbDe('noir'), 'taches', 't1'), { fait: true, titre: 'Autre' }))
    await assertFails(updateDoc(doc(dbDe('noir'), 'taches', 't1'), { ordre: 9 }))
    await assertFails(updateDoc(doc(dbDe('attente'), 'taches', 't1'), { fait: true }))
  })
  it('les Masques ne créent ni ne suppriment de tâche', async () => {
    await assertFails(setDoc(doc(dbDe('violet'), 'taches', 't3'), tache('violet')))
    await assertFails(deleteDoc(doc(dbDe('noir'), 'taches', 't1')))
  })
  it('une tâche se crée en son propre nom, avec un titre', async () => {
    await assertFails(setDoc(doc(dbDe('n2'), 'taches', 't4'), tache('n1')))
    await assertFails(setDoc(doc(dbDe('n2'), 'taches', 't5'), { ...tache('n2'), titre: '' }))
    await assertFails(updateDoc(doc(dbDe('n2'), 'taches', 't1'), { fait: 'oui' }))
  })
})

describe('annonces', () => {
  const annonce = (uid: string) => ({
    titre: 'Titre',
    contenu: 'Texte',
    auteurUid: uid,
    auteurNom: uid,
    createdAt: serverTimestamp(),
  })

  it('lecture réservée aux comptes validés', async () => {
    await assertSucceeds(getDocs(collection(dbDe('noir'), 'annonces')))
    await assertFails(getDocs(collection(dbDe('attente'), 'annonces')))
  })
  it('publication à partir de Masque violet, en son propre nom', async () => {
    await assertSucceeds(setDoc(doc(dbDe('violet'), 'annonces', 'n1'), annonce('violet')))
    await assertFails(setDoc(doc(dbDe('noir'), 'annonces', 'n2'), annonce('noir')))
    await assertFails(setDoc(doc(dbDe('violet'), 'annonces', 'n3'), annonce('n1')))
  })
  it('suppression par l’auteur Masque violet ou par un gradé', async () => {
    await assertFails(deleteDoc(doc(dbDe('noir'), 'annonces', 'a1')))
    await assertSucceeds(deleteDoc(doc(dbDe('violet'), 'annonces', 'a1')))
  })
  it('titre et message corrigés par l’auteur Masque violet ou par un gradé, et rien d’autre', async () => {
    const a1 = (uid: string) => doc(dbDe(uid), 'annonces', 'a1')
    await assertSucceeds(updateDoc(a1('violet'), { titre: 'Réunion à 21 h', contenu: 'Au QG' }))
    await assertSucceeds(updateDoc(a1('n2'), { contenu: 'Au QG, tenue correcte' }))
    await assertFails(updateDoc(a1('noir'), { titre: 'Non' }))
    await assertFails(updateDoc(a1('violet'), { titre: '' }))
    await assertFails(updateDoc(a1('n2'), { auteurUid: 'n2' }))
  })
  it('chacun met ou retire son propre j’aime, et seulement le sien', async () => {
    const a1 = (uid: string) => doc(dbDe(uid), 'annonces', 'a1')
    await assertSucceeds(updateDoc(a1('noir'), { likes: ['noir'] }))
    await assertSucceeds(updateDoc(a1('n1'), { likes: ['noir', 'n1'] }))
    await assertFails(updateDoc(a1('noir'), { likes: ['noir', 'n1', 'violet'] }))
    await assertFails(updateDoc(a1('noir'), { likes: ['noir'] }))
    await assertSucceeds(updateDoc(a1('noir'), { likes: ['n1'] }))
    await assertFails(updateDoc(a1('attente'), { likes: ['n1', 'attente'] }))
  })
  it('un N2 supprime l’annonce d’un autre', async () => {
    await assertSucceeds(deleteDoc(doc(dbDe('n2'), 'annonces', 'a1')))
  })
})

describe('logs', () => {
  const log = (uid: string) => ({
    action: 'validation',
    acteurUid: uid,
    acteurNom: uid,
    cibleUid: 'attente',
    cibleNom: 'attente',
    ancienRole: 'pending',
    nouveauRole: 'membre',
    createdAt: serverTimestamp(),
  })

  it('lecture et écriture réservées à N2, N1 et admin', async () => {
    for (const uid of ['admin', 'n1', 'n2']) {
      await assertSucceeds(getDocs(collection(dbDe(uid), 'logs')))
      await assertSucceeds(setDoc(doc(dbDe(uid), 'logs', `nouveau-${uid}`), log(uid)))
    }
    await assertFails(getDocs(collection(dbDe('violet'), 'logs')))
    await assertFails(setDoc(doc(dbDe('violet'), 'logs', 'x'), log('violet')))
  })
  it('journal non modifiable, même par un admin', async () => {
    await assertFails(updateDoc(doc(dbDe('admin'), 'logs', 'l1'), { action: 'autre' }))
    await assertFails(deleteDoc(doc(dbDe('admin'), 'logs', 'l1')))
  })
})

describe('tablette', () => {
  const CODE = 'code-secret-1234'
  const demande = (code = CODE) => ({
    nomRP: 'Diaz',
    prenomRP: 'Carlos',
    pseudo: '',
    statut: 'en_attente',
    code,
    createdAt: serverTimestamp(),
  })
  const etat = (uid: string, activee: boolean, dansMs: number | null) => ({
    activee,
    ouverteJusqua: dansMs === null ? null : new Date(Date.now() + dansMs),
    majParUid: uid,
    majAt: serverTimestamp(),
  })
  const activite = { nom: 'Livraison', active: true, createdAt: new Date() }

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await setDoc(doc(db, 'tablettePrive', 'config'), { code: CODE, majAt: new Date() })
      await setDoc(doc(db, 'tabletteClients', 'accepte'), { ...demande(), statut: 'accepte', createdAt: new Date() })
      await setDoc(doc(db, 'tabletteClients', 'refuse'), { ...demande(), statut: 'refuse', createdAt: new Date() })
      await setDoc(doc(db, 'tabletteActivites', 'a1'), activite)
      await setDoc(doc(db, 'tablette', 'etat'), {
        activee: true,
        ouverteJusqua: new Date(Date.now() + 3_600_000),
        majParUid: 'noir',
        majAt: new Date(),
      })
    })
  })

  it('un joueur extérieur demande l’accès avec le bon code, pour lui-même, sans fiche membre', async () => {
    await assertFails(setDoc(doc(dbDe('exterieur'), 'tabletteClients', 'exterieur'), demande('mauvais-code-000')))
    await assertFails(setDoc(doc(dbDe('exterieur'), 'tabletteClients', 'autre'), demande()))
    await assertFails(setDoc(doc(dbDe('exterieur'), 'tabletteClients', 'exterieur'), { ...demande(), statut: 'accepte' }))
    await assertFails(setDoc(doc(dbDe('exterieur'), 'tabletteClients', 'exterieur'), { ...demande(), prenomRP: '' }))
    // Un compte qui a une fiche dans l'intranet, même en attente, ne passe pas par la tablette
    await assertFails(setDoc(doc(dbDe('attente'), 'tabletteClients', 'attente'), demande()))
    await assertSucceeds(setDoc(doc(dbDe('exterieur'), 'tabletteClients', 'exterieur'), demande()))
    await assertSucceeds(getDoc(doc(dbDe('exterieur'), 'tabletteClients', 'exterieur')))
  })

  it('un compte de la tablette ne devient jamais une demande de membre', async () => {
    await assertFails(
      setDoc(doc(dbDe('accepte'), 'users', 'accepte'), {
        nomRP: '',
        telephoneRP: '',
        role: 'pending',
        createdAt: serverTimestamp(),
      }),
    )
  })

  it('un joueur extérieur ne lit rien de l’intranet', async () => {
    for (const uid of ['accepte', 'exterieur']) {
      await assertFails(getDocs(collection(dbDe(uid), 'users')))
      await assertFails(getDocs(collection(dbDe(uid), 'contrats')))
      await assertFails(getDocs(collection(dbDe(uid), 'articles')))
      await assertFails(getDocs(collection(dbDe(uid), 'tabletteClients')))
      await assertFails(getDoc(doc(dbDe(uid), 'tablettePrive', 'config')))
      await assertFails(getDoc(doc(dbDe(uid), 'tabletteClients', 'refuse')))
    }
  })

  it('un joueur accepté voit les activités seulement quand la tablette est en ligne', async () => {
    await assertSucceeds(getDoc(doc(dbDe('accepte'), 'tablette', 'etat')))
    await assertSucceeds(getDocs(collection(dbDe('accepte'), 'tabletteActivites')))
    await assertFails(getDocs(collection(dbDe('refuse'), 'tabletteActivites')))
    await assertFails(getDocs(collection(dbDe('exterieur'), 'tabletteActivites')))
    // Plus aucun Ballas présent : l'heure de fermeture est passée
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'tablette', 'etat'), { ouverteJusqua: new Date(Date.now() - 60_000) })
    })
    await assertFails(getDocs(collection(dbDe('accepte'), 'tabletteActivites')))
  })

  it('seuls les membres validés mettent en ligne, et jamais plus de 5 h devant', async () => {
    await assertFails(setDoc(doc(dbDe('accepte'), 'tablette', 'etat'), etat('accepte', true, 3_600_000)))
    await assertFails(setDoc(doc(dbDe('attente'), 'tablette', 'etat'), etat('attente', true, 3_600_000)))
    await assertFails(setDoc(doc(dbDe('noir'), 'tablette', 'etat'), etat('noir', true, 6 * 3_600_000)))
    await assertFails(setDoc(doc(dbDe('noir'), 'tablette', 'etat'), etat('violet', true, 3_600_000)))
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'tablette', 'etat'), etat('noir', true, 4 * 3_600_000)))
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'tablette', 'etat'), etat('noir', false, null)))
  })

  it('un joueur change son pseudo, et seulement le sien', async () => {
    await assertSucceeds(updateDoc(doc(dbDe('accepte'), 'tabletteClients', 'accepte'), { pseudo: 'Le Rapide' }))
    await assertSucceeds(updateDoc(doc(dbDe('accepte'), 'tabletteClients', 'accepte'), { pseudo: '' }))
    await assertFails(updateDoc(doc(dbDe('accepte'), 'tabletteClients', 'accepte'), { pseudo: 'x'.repeat(31) }))
    await assertFails(
      updateDoc(doc(dbDe('accepte'), 'tabletteClients', 'accepte'), { pseudo: 'Rapide', nomRP: 'Autre' }),
    )
    await assertFails(updateDoc(doc(dbDe('refuse'), 'tabletteClients', 'refuse'), { pseudo: 'Rapide' }))
    await assertFails(updateDoc(doc(dbDe('accepte'), 'tabletteClients', 'refuse'), { pseudo: 'Rapide' }))
  })

  it('un joueur accepté signale que sa tablette est ouverte, et rien d’autre', async () => {
    await assertSucceeds(updateDoc(doc(dbDe('accepte'), 'tabletteClients', 'accepte'), { vuAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(dbDe('accepte'), 'tabletteClients', 'accepte'), { vuAt: null }))
    await assertFails(updateDoc(doc(dbDe('accepte'), 'tabletteClients', 'accepte'), { vuAt: new Date(2099, 0, 1) }))
    await assertFails(updateDoc(doc(dbDe('accepte'), 'tabletteClients', 'accepte'), { statut: 'en_attente' }))
    await assertFails(updateDoc(doc(dbDe('refuse'), 'tabletteClients', 'refuse'), { vuAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(dbDe('accepte'), 'tabletteClients', 'refuse'), { vuAt: serverTimestamp() }))
  })

  it('les membres valident les joueurs et gèrent les activités', async () => {
    const decision = (uid: string, statut: string) => ({ statut, decideParUid: uid, decideAt: serverTimestamp() })
    await assertFails(updateDoc(doc(dbDe('accepte'), 'tabletteClients', 'refuse'), decision('accepte', 'accepte')))
    await assertFails(updateDoc(doc(dbDe('noir'), 'tabletteClients', 'refuse'), { ...decision('noir', 'accepte'), nomRP: 'X' }))
    await assertSucceeds(updateDoc(doc(dbDe('noir'), 'tabletteClients', 'refuse'), decision('noir', 'accepte')))
    await assertSucceeds(deleteDoc(doc(dbDe('noir'), 'tabletteClients', 'accepte')))
    await assertFails(updateDoc(doc(dbDe('accepte'), 'tabletteActivites', 'a1'), { active: false }))
    await assertSucceeds(updateDoc(doc(dbDe('noir'), 'tabletteActivites', 'a1'), { active: false }))
    await assertSucceeds(getDoc(doc(dbDe('noir'), 'tablettePrive', 'config')))
    await assertFails(setDoc(doc(dbDe('noir'), 'tablettePrive', 'config'), { code: 'court', majAt: serverTimestamp() }))
  })
})

describe('tablette : caisses', () => {
  const caisse = (statut: string, clientUid: string | null) => ({
    x: 0.5,
    y: 0.5,
    reference: '610',
    quantite: 10,
    note: '',
    statut,
    clientUid,
    prisAt: null,
    recupereeAt: null,
    creeParUid: 'noir',
    createdAt: new Date(),
  })

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await setDoc(doc(db, 'tabletteClients', 'pm'), {
        nomRP: 'Diaz',
        prenomRP: 'Carlos',
        pseudo: '',
        statut: 'accepte',
        code: 'code-secret-1234',
        createdAt: new Date(),
      })
      await setDoc(doc(db, 'tabletteClients', 'pm2'), {
        nomRP: 'Ruiz',
        prenomRP: 'Ana',
        pseudo: '',
        statut: 'accepte',
        code: 'code-secret-1234',
        createdAt: new Date(),
      })
      await setDoc(doc(db, 'tablette', 'etat'), {
        activee: true,
        ouverteJusqua: new Date(Date.now() + 3_600_000),
        majParUid: 'noir',
        majAt: new Date(),
      })
      await setDoc(doc(db, 'tabletteActivites', 'caisses'), { nom: 'Caisses', active: true, createdAt: new Date() })
      await setDoc(doc(db, 'tabletteCaisses', 'libre'), caisse('disponible', null))
      await setDoc(doc(db, 'tabletteCaisses', 'autre'), caisse('en_cours', 'pm2'))
    })
  })

  it('un membre pose une caisse ; une petite main ne peut pas', async () => {
    const nouvelle = { ...caisse('disponible', null), createdAt: serverTimestamp(), lanceeAt: serverTimestamp() }
    await assertSucceeds(setDoc(doc(dbDe('noir'), 'tabletteCaisses', 'n1'), nouvelle))
    // Le minuteur part forcément de la pose
    await assertFails(setDoc(doc(dbDe('noir'), 'tabletteCaisses', 'n4'), { ...nouvelle, lanceeAt: new Date(2099, 0, 1) }))
    await assertFails(setDoc(doc(dbDe('pm'), 'tabletteCaisses', 'n2'), { ...nouvelle, creeParUid: 'pm' }))
    await assertFails(setDoc(doc(dbDe('noir'), 'tabletteCaisses', 'n3'), { ...nouvelle, statut: 'en_cours' }))
  })

  it('une petite main voit les caisses disponibles et les siennes, pas celles des autres', async () => {
    const col = collection(dbDe('pm'), 'tabletteCaisses')
    await assertSucceeds(getDocs(query(col, where('statut', '==', 'disponible'))))
    await assertSucceeds(getDocs(query(col, where('clientUid', '==', 'pm'))))
    await assertFails(getDocs(col))
    await assertFails(getDoc(doc(dbDe('pm'), 'tabletteCaisses', 'autre')))
    await assertFails(getDocs(collection(dbDe('pm'), 'pointsCarte')))
  })

  it('une caisse dont les 10 minutes sont écoulées ne se récupère plus', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore()
      await setDoc(doc(db, 'tabletteCaisses', 'vieille'), {
        ...caisse('disponible', null),
        lanceeAt: new Date(Date.now() - 11 * 60_000),
      })
      await setDoc(doc(db, 'tabletteCaisses', 'fraiche'), {
        ...caisse('disponible', null),
        lanceeAt: new Date(Date.now() - 2 * 60_000),
      })
    })
    const recup = { statut: 'recuperee', clientUid: 'pm', prisAt: serverTimestamp(), recupereeAt: serverTimestamp() }
    await assertFails(updateDoc(doc(dbDe('pm'), 'tabletteCaisses', 'vieille'), recup))
    await assertSucceeds(updateDoc(doc(dbDe('pm'), 'tabletteCaisses', 'fraiche'), recup))
    // Un Ballas la relance pour 10 minutes
    await assertSucceeds(
      updateDoc(doc(dbDe('noir'), 'tabletteCaisses', 'vieille'), { lanceeAt: serverTimestamp() }),
    )
    await assertSucceeds(updateDoc(doc(dbDe('pm'), 'tabletteCaisses', 'vieille'), recup))
  })

  it('une petite main touche une caisse : récupérée en un geste', async () => {
    const ref = doc(dbDe('pm'), 'tabletteCaisses', 'libre')
    const recup = (uid: string) => ({
      statut: 'recuperee',
      clientUid: uid,
      prisAt: serverTimestamp(),
      recupereeAt: serverTimestamp(),
    })
    // Plus d'étape « Je suis dessus »
    await assertFails(updateDoc(ref, { statut: 'en_cours', clientUid: 'pm', prisAt: serverTimestamp() }))
    await assertFails(updateDoc(ref, recup('pm2')))
    await assertFails(updateDoc(ref, { statut: 'recuperee', recupereeAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(ref, recup('pm')))
    // Déjà récupérée : ni la reprendre, ni la remettre disponible
    await assertFails(updateDoc(ref, { statut: 'disponible', clientUid: null, prisAt: null, recupereeAt: null }))
    // La caisse d'une autre petite main n'est pas à elle
    await assertFails(
      updateDoc(doc(dbDe('pm'), 'tabletteCaisses', 'autre'), { statut: 'recuperee', recupereeAt: serverTimestamp() }),
    )
    await assertFails(deleteDoc(doc(dbDe('pm'), 'tabletteCaisses', 'autre')))
  })

  it('activité éteinte ou tablette offline : plus rien pour la petite main', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'tabletteActivites', 'caisses'), { active: false })
    })
    const col = collection(dbDe('pm'), 'tabletteCaisses')
    await assertFails(getDocs(query(col, where('statut', '==', 'disponible'))))
    await assertFails(
      updateDoc(doc(dbDe('pm'), 'tabletteCaisses', 'libre'), {
        statut: 'recuperee',
        clientUid: 'pm',
        prisAt: serverTimestamp(),
        recupereeAt: serverTimestamp(),
      }),
    )
  })
})
