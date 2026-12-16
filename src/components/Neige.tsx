import { useEffect, useRef, useState } from 'react'
import { ecouterNeige, lireNeige } from '../lib/preferences'

interface Flocon {
  x: number
  y: number
  rayon: number
  vitesse: number
  // Balancement horizontal : amplitude, rythme et point de départ propres à chaque flocon
  amplitude: number
  rythme: number
  phase: number
  opacite: number
}

// Un flocon pour 14 000 px² d'écran, plafonné : une neige légère, pas une tempête
const DENSITE = 14_000
const MAXIMUM = 140

function nouveauFlocon(largeur: number, hauteur: number, enHaut: boolean): Flocon {
  const rayon = 0.8 + Math.random() * 2.2
  return {
    x: Math.random() * largeur,
    y: enHaut ? -10 - Math.random() * 40 : Math.random() * hauteur,
    rayon,
    // Les gros flocons, plus proches, tombent plus vite
    vitesse: 18 + rayon * 14 + Math.random() * 10,
    amplitude: 8 + Math.random() * 18,
    rythme: 0.4 + Math.random() * 0.8,
    phase: Math.random() * Math.PI * 2,
    opacite: 0.35 + Math.random() * 0.5,
  }
}

// Thème d'hiver : des flocons qui tombent par-dessus toute l'appli (intranet et tablettes), sans jamais gêner un clic.
// Se coupe dans Paramètres › Affichage, et n'apparaît pas pour qui demande à son système de réduire les animations.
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

    let largeur = 0
    let hauteur = 0
    let flocons: Flocon[] = []

    const dimensionner = () => {
      const ratio = window.devicePixelRatio || 1
      largeur = window.innerWidth
      hauteur = window.innerHeight
      canvas.width = Math.round(largeur * ratio)
      canvas.height = Math.round(hauteur * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      const nombre = Math.min(MAXIMUM, Math.round((largeur * hauteur) / DENSITE))
      flocons = flocons.slice(0, nombre)
      while (flocons.length < nombre) flocons.push(nouveauFlocon(largeur, hauteur, false))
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
      for (let i = 0; i < flocons.length; i++) {
        const f = flocons[i]
        f.y += f.vitesse * dt
        if (f.y - f.rayon > hauteur) {
          flocons[i] = nouveauFlocon(largeur, hauteur, true)
          continue
        }
        const x = f.x + Math.sin(t * f.rythme + f.phase) * f.amplitude
        ctx.globalAlpha = f.opacite
        ctx.beginPath()
        ctx.arc(x, f.y, f.rayon, 0, Math.PI * 2)
        ctx.fill()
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
