import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { IconArrowDown } from './icons'

const HeroScene = lazy(() => import('./HeroScene'))

function canUse3D() {
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') || c.getContext('webgl')
    // Ahorro de datos activado → no descargamos el 3D.
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    return !!gl && !saveData
  } catch {
    return false
  }
}

export default function Hero({ modo }: { modo: 'cartas' | 'sorteo' | null }) {
  const ref = useRef<HTMLElement>(null)
  const progress = useRef(0)
  const freeTop = useRef(0.55)
  const copyRef = useRef<HTMLDivElement>(null)
  const [want3D, setWant3D] = useState(false)
  const [ready, setReady] = useState(false)
  const [active, setActive] = useState(true)
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [isPhone] = useState(
    () => window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820,
  )

  // El 3D se carga después de pintar la página y de un momento libre,
  // para que el formulario se pueda usar de inmediato.
  useEffect(() => {
    if (!canUse3D()) return
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    const start = () => setWant3D(true)
    if (w.requestIdleCallback) w.requestIdleCallback(start, { timeout: 1200 })
    else setTimeout(start, 300)
  }, [])

  // Progreso del scroll dentro del hero (0 → 1) para mover la cámara.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onScroll = () => {
      progress.current = Math.min(1, Math.max(0, window.scrollY / (el.offsetHeight || 1)))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    // Cuánto espacio deja libre el texto arriba: la cámara encuadra el árbol ahí.
    const measure = () => {
      const copy = copyRef.current
      if (copy && el.offsetHeight) freeTop.current = copy.offsetTop / el.offsetHeight
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    if (copyRef.current) ro.observe(copyRef.current)
    document.fonts?.ready.then(measure)
    const io = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting), { threshold: 0 })
    io.observe(el)
    return () => {
      window.removeEventListener('scroll', onScroll)
      io.disconnect()
      ro.disconnect()
    }
  }, [])

  const year = new Date().getFullYear()

  return (
    <header className="hero" ref={ref}>
      <div className="hero__stage" aria-hidden>
        <Poster />
        {want3D && (
          <div className={`hero__canvas ${ready ? 'is-ready' : ''}`}>
            <Suspense fallback={null}>
              <SceneMount onReady={() => setReady(true)}>
                <HeroScene progress={progress} freeTop={freeTop} reducedMotion={reducedMotion} isPhone={isPhone} active={active} />
              </SceneMount>
            </Suspense>
          </div>
        )}
      </div>
      <div className="hero__scrim" aria-hidden />
      <div className={`hero__copy ${modo ? '' : 'is-pending'}`} ref={copyRef}>
        <p className="hero__kicker">Intercambio de regalos {year}</p>
        {modo === 'sorteo' ? (
          <>
            <h1 className="hero__title">
              ¿A quién le <span>vas a regalar?</span>
            </h1>
            <p className="hero__lead">Ya hicimos el sorteo. Toca tu nombre y descúbrelo. Solo lo puedes ver una vez.</p>
            <a className="btn btn--primary btn--lg hero__cta" href="#carta">
              Descubrir mi amigo secreto
              <IconArrowDown size={24} />
            </a>
          </>
        ) : (
          <>
            <h1 className="hero__title">
              Escribe tu carta <span>de Navidad</span>
            </h1>
            <p className="hero__lead">Cuéntanos qué te gustaría recibir este año. Son solo 3 pasos.</p>
            <a className="btn btn--primary btn--lg hero__cta" href="#carta">
              Empezar mi carta
              <IconArrowDown size={24} />
            </a>
          </>
        )}
      </div>
    </header>
  )
}

/** Avisa cuando el chunk 3D ya está montado (tras dos frames, para no mostrar un lienzo vacío). */
function SceneMount({ onReady, children }: { onReady: () => void; children: React.ReactNode }) {
  useEffect(() => {
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(onReady)
    })
    return () => cancelAnimationFrame(id)
  }, [onReady])
  return <>{children}</>
}

/** Ilustración plana: se ve mientras carga el 3D, o siempre si el teléfono no puede con él. */
function Poster() {
  return (
    <svg className="hero__poster" viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#060f1c" />
          <stop offset="0.55" stopColor="#0d2236" />
          <stop offset="1" stopColor="#2c4a63" />
        </linearGradient>
      </defs>
      <rect width="400" height="600" fill="url(#sky)" />
      <circle cx="120" cy="70" r="12" fill="#f6efdc" opacity="0.9" />
      <g fill="#16382c" opacity="0.85">
        <path d="M10 282 l26 -84 26 84z" />
        <path d="M44 280 l18 -58 18 58z" />
        <path d="M318 280 l26 -84 26 84z" />
        <path d="M352 284 l18 -58 18 58z" />
      </g>
      <path d="M0 270 Q100 258 200 266 T400 262 V600 H0Z" fill="#dfe9f3" />
      <g transform="translate(86 -14) scale(0.57)">
        <path d="M200 120 L262 230 H138Z" fill="#2b6a4c" />
        <path d="M200 170 L285 300 H115Z" fill="#255f45" />
        <path d="M200 230 L305 370 H95Z" fill="#20573f" />
        <path d="M200 290 L322 430 H78Z" fill="#1b4a37" />
        <rect x="190" y="430" width="20" height="18" fill="#5a3a26" />
        <path d="M200 92 l7 15 16 2 -12 11 3 16 -14 -8 -14 8 3 -16 -12 -11 16 -2z" fill="#f3c862" />
        <g fill="#c3283b">
          <circle cx="170" cy="260" r="6" />
          <circle cx="235" cy="330" r="6" />
          <circle cx="150" cy="400" r="6" />
          <circle cx="262" cy="405" r="6" />
        </g>
        <g fill="#e0b35a">
          <circle cx="222" cy="215" r="5" />
          <circle cx="180" cy="340" r="5" />
          <circle cx="215" cy="395" r="5" />
        </g>
        <rect x="120" y="425" width="44" height="34" fill="#c3283b" />
        <rect x="138" y="425" width="8" height="34" fill="#e0b35a" />
        <rect x="236" y="420" width="40" height="40" fill="#f4ead6" />
        <rect x="252" y="420" width="8" height="40" fill="#c3283b" />
      </g>
    </svg>
  )
}
