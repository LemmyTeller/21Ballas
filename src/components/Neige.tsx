import { useEffect, useRef, useState } from 'react'
import { ecouterNeige, lireNeige } from '../lib/preferences'

// ---- Feuille (essai) : verte aux reflets mauves, un peu givrée, dessinée une fois puis recopiée ----

const TAILLE_SPRITE = 96

// Une foliole dentelée, de la base (0, 0) à la pointe (0, -longueur)
function foliole(ctx: CanvasRenderingContext2D, longueur: number, largeur: number) {
  const dents = 9
  const profil = (t: number) => largeur * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.85)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  for (let i = 1; i <= dents * 2; i++) {
    const t = i / (dents * 2)
    ctx.lineTo(-profil(t) * (i % 2 === 0 ? 1 : 0.72), -t * longueur)
  }
  ctx.lineTo(0, -longueur)
  for (let i = dents * 2; i >= 1; i--) {
    const t = i / (dents * 2)
    ctx.lineTo(profil(t) * (i % 2 === 0 ? 1 : 0.72), -t * longueur)
  }
  ctx.closePath()
}

// Sept folioles en éventail : la centrale la plus longue, les plus basses les plus courtes
const FOLIOLES = [
  { angle: 0, longueur: 58 },
  { angle: 0.42, longueur: 50 },
  { angle: -0.42, longueur: 50 },
  { angle: 0.9, longueur: 38 },
  { angle: -0.9, longueur: 38 },
  { angle: 1.45, longueur: 22 },
  { angle: -1.45, longueur: 22 },
]

// Cristaux de neige posés sur la feuille : x, y, rayon
const CRISTAUX = [
  [-6, -44, 1.8],
  [4, -30, 1.3],
  [-20, -30, 1.5],
  [22, -36, 1.2],
  [-2, -12, 1.1],
  [14, -18, 1.4],
]

function dessinerFeuille(): HTMLCanvasElement {
  const sprite = document.createElement('canvas')
  sprite.width = TAILLE_SPRITE
  sprite.height = TAILLE_SPRITE
  const ctx = sprite.getContext('2d')
  if (!ctx) return sprite
  ctx.translate(TAILLE_SPRITE / 2, TAILLE_SPRITE / 2 + 26)

  // Tige
  ctx.strokeStyle = '#6b21a8'
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(0, 16)
  ctx.stroke()

  for (const { angle, longueur } of FOLIOLES) {
    ctx.save()
    ctx.rotate(angle)
    foliole(ctx, longueur, longueur * 0.15)
    // Vert, plus clair vers la pointe, qui tourne au mauve au cœur de la feuille
    const vert = ctx.createLinearGradient(0, 0, 0, -longueur)
    vert.addColorStop(0, '#5b2a86')
    vert.addColorStop(0.25, '#1f7a45')
    vert.addColorStop(0.7, '#22a04b')
    vert.addColorStop(1, '#5ee08f')
    ctx.fillStyle = vert
    ctx.fill()

    ctx.save()
    ctx.clip()
    // Reflet mauve marqué sur un côté, plus léger sur l'autre
    const mauve = ctx.createLinearGradient(-longueur * 0.15, 0, longueur * 0.15, 0)
    mauve.addColorStop(0, 'rgba(200, 140, 255, 0.7)')
    mauve.addColorStop(0.5, 'rgba(168, 85, 247, 0.18)')
    mauve.addColorStop(1, 'rgba(147, 51, 234, 0)')
    ctx.fillStyle = mauve
    ctx.fillRect(-longueur, -longueur, longueur * 2, longueur * 2)
    // Givre vers la pointe
    const givre = ctx.createLinearGradient(0, -longueur * 0.55, 0, -longueur)
    givre.addColorStop(0, 'rgba(255, 255, 255, 0)')
    givre.addColorStop(1, 'rgba(255, 255, 255, 0.7)')
    ctx.fillStyle = givre
    ctx.fillRect(-longueur, -longueur, longueur * 2, longueur)
    ctx.restore()

    // Nervure mauve
    ctx.strokeStyle = 'rgba(126, 34, 206, 0.85)'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, -longueur * 0.92)
    ctx.stroke()
    ctx.restore()
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
  for (const [x, y, r] of CRISTAUX) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  return sprite
}

// ---- Chute ----

interface Particule {
  // Feuille, ou simple flocon
  feuille: boolean
  x: number
  y: number
  rayon: number
  vitesse: number
  // Balancement horizontal : amplitude, rythme et point de départ propres à chacune
  amplitude: number
  rythme: number
  phase: number
  opacite: number
  // Feuille : orientation et vitesse de rotation
  angle: number
  rotation: number
}

// Une particule pour 26 000 px² d'écran, plafonné : une chute légère, pas une tempête
const DENSITE = 26_000
const MAXIMUM = 80

// Deux particules sur trois sont des feuilles : elles tombent dans un peu de neige
function nouvelleParticule(largeur: number, hauteur: number, enHaut: boolean): Particule {
  const feuille = Math.random() < 0.67
  const rayon = feuille ? 8 + Math.random() * 7 : 0.8 + Math.random() * 1.8
  return {
    feuille,
    x: Math.random() * largeur,
    y: enHaut ? -30 - Math.random() * 40 : Math.random() * hauteur,
    rayon,
    // Les flocons plus gros, plus proches, tombent plus vite ; les feuilles planent
    vitesse: feuille ? 22 + rayon * 3 + Math.random() * 12 : 18 + rayon * 14 + Math.random() * 10,
    amplitude: 8 + Math.random() * 18,
    rythme: 0.4 + Math.random() * 0.8,
    phase: Math.random() * Math.PI * 2,
    opacite: feuille ? 0.55 + Math.random() * 0.35 : 0.35 + Math.random() * 0.5,
    angle: Math.random() * Math.PI * 2,
    rotation: (Math.random() - 0.5) * 1.2,
  }
}

// Thème d'hiver : des feuilles givrées et quelques flocons tombent par-dessus toute l'appli (intranet et tablettes),
// sans jamais gêner un clic. Se coupe dans Paramètres › Affichage, et n'apparaît pas pour qui demande à son système de
// réduire les animations.
export function Neige() {
  const [active, setActive] = useState(lireNeige)
  const [animationsReduites, setAnimationsReduites] = useState(
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => ecouterNeige(setActive), [])

  useEffect(() => {
    const requete = window.matchMedia('(prefers-reduced-motion: reduce)')
    const changer = () => setAnimationsReduites(requete.matches)
    requete.addEventListener('change', changer)
    return () => requete.removeEventListener('change', changer)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!active || animationsReduites || !canvas || !ctx) return

    const sprite = dessinerFeuille()
    let largeur = 0
    let hauteur = 0
    let particules: Particule[] = []

    const dimensionner = () => {
      const ratio = window.devicePixelRatio || 1
      largeur = window.innerWidth
      hauteur = window.innerHeight
      canvas.width = Math.round(largeur * ratio)
      canvas.height = Math.round(hauteur * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      const nombre = Math.min(MAXIMUM, Math.round((largeur * hauteur) / DENSITE))
      particules = particules.slice(0, nombre)
      while (particules.length < nombre) particules.push(nouvelleParticule(largeur, hauteur, false))
    }
    dimensionner()
    window.addEventListener('resize', dimensionner)

    let precedent = performance.now()
    let image = 0
    const dessiner = (maintenant: number) => {
      // Onglet revenu après une pause : pas de saut d'un coup
      const dt = Math.min((maintenant - precedent) / 1000, 0.05)
      precedent = maintenant
      const t = maintenant / 1000
      ctx.clearRect(0, 0, largeur, hauteur)
      ctx.fillStyle = '#ffffff'
      for (let i = 0; i < particules.length; i++) {
        const p = particules[i]
        p.y += p.vitesse * dt
        if (p.y - p.rayon * 2 > hauteur) {
          particules[i] = nouvelleParticule(largeur, hauteur, true)
          continue
        }
        const x = p.x + Math.sin(t * p.rythme + p.phase) * p.amplitude
        ctx.globalAlpha = p.opacite
        if (p.feuille) {
          p.angle += p.rotation * dt
          // Léger basculement en tombant, comme une feuille qui se retourne
          const bascule = 0.55 + 0.45 * Math.abs(Math.cos(t * p.rythme * 0.7 + p.phase))
          const taille = p.rayon * 3.2
          ctx.save()
          ctx.translate(x, p.y)
          ctx.rotate(p.angle)
          ctx.scale(bascule, 1)
          ctx.drawImage(sprite, -taille / 2, -taille / 2, taille, taille)
          ctx.restore()
        } else {
          ctx.beginPath()
          ctx.arc(x, p.y, p.rayon, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      image = requestAnimationFrame(dessiner)
    }
    image = requestAnimationFrame(dessiner)

    return () => {
      cancelAnimationFrame(image)
      window.removeEventListener('resize', dimensionner)
      ctx.clearRect(0, 0, largeur, hauteur)
    }
  }, [active, animationsReduites])

  if (!active || animationsReduites) return null
  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 size-full" />
}
