import { lazy, Suspense } from 'react'
import Hero from './components/Hero'
import Carta from './components/Carta'

const Admin = lazy(() => import('./components/Admin'))

const isAdmin = window.location.pathname.replace(/\/+$/, '') === '/admin'

export default function App() {
  if (isAdmin) {
    return (
      <Suspense fallback={null}>
        <Admin />
      </Suspense>
    )
  }
  return (
    <>
      <a className="skip" href="#carta">
        Ir a la carta
      </a>
      <Hero />
      <Carta />
    </>
  )
}
