import { lazy, Suspense, useEffect, useState } from 'react'
import Hero from './components/Hero'
import Carta from './components/Carta'
import { Spinner } from './components/icons'
import { estadoPublico, type EstadoPublico } from './lib/sorteo'

const Admin = lazy(() => import('./components/Admin'))
const Sorteo = lazy(() => import('./components/Sorteo'))

const isAdmin = window.location.pathname.replace(/\/+$/, '') === '/admin'

export default function App() {
  if (isAdmin) {
    return (
      <Suspense fallback={null}>
        <Admin />
      </Suspense>
    )
  }
  return <Publica />
}

/** La página principal: formulario de cartas o sorteo, según lo que active el panel. */
function Publica() {
  const [estado, setEstado] = useState<EstadoPublico | null>(null)

  useEffect(() => {
    estadoPublico()
      .then(setEstado)
      // Si el SQL del sorteo aún no se ha corrido, la página sigue recibiendo cartas.
      .catch(() => setEstado({ fase: 'cartas', participantes: [] }))
  }, [])

  const espera = (
    <main className="carta-wrap" id="carta">
      <div className="paper">
        <div className="paper__ribbon" aria-hidden />
        <div className="paper__loading">
          <Spinner size={32} /> Cargando…
        </div>
      </div>
    </main>
  )

  return (
    <>
      <a className="skip" href="#carta">
        Ir al contenido
      </a>
      <Hero modo={estado?.fase ?? null} />
      {!estado ? (
        espera
      ) : estado.fase === 'sorteo' ? (
        <Suspense fallback={espera}>
          <Sorteo inicial={estado.participantes} />
        </Suspense>
      ) : (
        <Carta />
      )}
    </>
  )
}
