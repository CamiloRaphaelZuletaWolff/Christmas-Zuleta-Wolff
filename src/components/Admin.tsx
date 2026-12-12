import { useCallback, useEffect, useMemo, useState } from 'react'
import { deleteCarta, isDemo, listCartas, supabase } from '../lib/store'
import { adminOk } from '../lib/sorteo'
import AdminSorteo from './AdminSorteo'
import type { Carta } from '../lib/types'
import { prettyHost } from '../lib/image'
import {
  IconDownload,
  IconExternal,
  IconGift,
  IconLogOut,
  IconRefresh,
  IconSearch,
  IconShare,
  IconTrash,
  IconX,
  Spinner,
} from './icons'

const ENV_PASSWORD = (import.meta.env.VITE_ADMIN_PASSWORD as string | undefined) || 'navidad2026'
const AUTH_KEY = 'navidad-admin-clave'

/** La contraseña vive en Supabase (tabla ajustes). Si aún no se corrió sorteo.sql, se usa la de Vercel. */
async function verificar(clave: string): Promise<boolean> {
  const v = clave.trim()
  if (!v) return false
  if (supabase) {
    try {
      return await adminOk(v)
    } catch {
      return v === ENV_PASSWORD
    }
  }
  return v === ENV_PASSWORD
}

export default function Admin() {
  const [clave, setClave] = useState<string | null>(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    document.title = 'Panel · Cartas de Navidad'
    const guardada = localStorage.getItem(AUTH_KEY)
    if (!guardada) {
      setChecking(false)
      return
    }
    verificar(guardada).then((ok) => {
      if (ok) setClave(guardada)
      else localStorage.removeItem(AUTH_KEY)
      setChecking(false)
    })
  }, [])

  if (checking) {
    return (
      <div className="admin-login">
        <Spinner size={32} />
      </div>
    )
  }
  return clave ? (
    <Dashboard
      clave={clave}
      onClaveCambiada={(nueva) => {
        localStorage.setItem(AUTH_KEY, nueva)
        setClave(nueva)
      }}
      onLogout={() => {
        localStorage.removeItem(AUTH_KEY)
        setClave(null)
      }}
    />
  ) : (
    <Login
      onOk={(v) => {
        localStorage.setItem(AUTH_KEY, v)
        setClave(v)
      }}
    />
  )
}

function Login({ onOk }: { onOk: (clave: string) => void }) {
  const [value, setValue] = useState('')
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <div className="admin-login">
      <form
        className="paper paper--narrow"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          const ok = await verificar(value)
          setBusy(false)
          if (ok) onOk(value.trim())
          else setError(true)
        }}
      >
        <div className="paper__ribbon" aria-hidden />
        <div className="admin-login__icon" aria-hidden>
          <IconGift size={36} />
        </div>
        <h1 className="paper__title">Panel de la familia</h1>
        <p className="step__intro">Aquí ves todas las cartas y haces el sorteo. Solo para quien organiza.</p>
        <div className="field">
          <label className="field__label" htmlFor="pw">
            Contraseña
          </label>
          <input
            id="pw"
            className="input"
            type="password"
            autoComplete="current-password"
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setError(false)
            }}
            aria-invalid={error}
            aria-describedby={error ? 'pw-e' : undefined}
            autoFocus
          />
          {error && (
            <p className="field__error" id="pw-e" role="alert">
              Esa no es la contraseña.
            </p>
          )}
        </div>
        <button className="btn btn--primary btn--lg btn--block" type="submit" disabled={busy} aria-busy={busy}>
          {busy && <Spinner />} Entrar
        </button>
        <a className="admin-login__back" href="/">
          Volver a la página
        </a>
      </form>
    </div>
  )
}

function Dashboard({
  clave,
  onLogout,
  onClaveCambiada,
}: {
  clave: string
  onLogout: () => void
  onClaveCambiada: (nueva: string) => void
}) {
  const [tab, setTab] = useState<'cartas' | 'sorteo'>(() =>
    sessionStorage.getItem('navidad-admin-tab') === 'sorteo' ? 'sorteo' : 'cartas',
  )
  const [cartas, setCartas] = useState<Carta[] | null>(null)
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const [q, setQ] = useState('')
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(false)
    try {
      setCartas(await listCartas())
    } catch (e) {
      console.error(e)
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    if (!cartas) return []
    const s = norm(q)
    if (!s) return cartas
    return cartas.filter((c) => norm(`${c.nombre} ${c.apodo ?? ''}`).includes(s))
  }, [cartas, q])

  const totalDeseos = cartas?.reduce((n, c) => n + c.deseos.length, 0) ?? 0

  async function remove(c: Carta) {
    if (!window.confirm(`¿Borrar la carta de ${c.nombre}? Esto no se puede deshacer.`)) return
    try {
      await deleteCarta(c)
      setCartas((prev) => prev?.filter((x) => x.id !== c.id) ?? null)
    } catch (e) {
      console.error(e)
      window.alert('No se pudo borrar. Intenta de nuevo.')
    }
  }

  async function share() {
    const url = window.location.origin + '/'
    const text = '¡Hola familia! Escriban aquí su carta de Navidad para el intercambio de regalos 🎁'
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Carta de Navidad', text, url })
        return
      } catch {
        /* cancelado */
      }
    }
    await navigator.clipboard?.writeText(`${text} ${url}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2200)
  }

  return (
    <div className="admin">
      <header className="admin__bar">
        <div className="admin__bar-inner">
          <div>
            <p className="admin__kicker">Panel de la familia</p>
            <h1 className="admin__title">{tab === 'cartas' ? 'Cartas recibidas' : 'Sorteo'}</h1>
          </div>
          <button className="btn btn--ghost btn--on-dark btn--sm" onClick={onLogout}>
            <IconLogOut size={20} /> Salir
          </button>
        </div>
        <nav className="tabs" aria-label="Secciones del panel">
          {(['cartas', 'sorteo'] as const).map((t) => (
            <button
              key={t}
              type="button"
              className="tabs__btn"
              aria-current={tab === t ? 'page' : undefined}
              onClick={() => {
                setTab(t)
                sessionStorage.setItem('navidad-admin-tab', t)
              }}
            >
              {t === 'cartas' ? `Cartas${cartas ? ` (${cartas.length})` : ''}` : 'Sorteo'}
            </button>
          ))}
        </nav>
      </header>

      {tab === 'sorteo' ? (
        <div className="admin__body">
          <AdminSorteo clave={clave} cartas={cartas} onRecargarCartas={load} onClaveCambiada={onClaveCambiada} />
        </div>
      ) : (
      <div className="admin__body">
        {isDemo && (
          <div className="notice">
            <strong>Modo de prueba.</strong> Supabase no está conectado: solo ves las cartas enviadas desde este
            navegador.
          </div>
        )}

        <section className="stats" aria-label="Resumen">
          <div className="stat">
            <span className="stat__n">{cartas?.length ?? '–'}</span>
            <span className="stat__l">{cartas?.length === 1 ? 'carta' : 'cartas'}</span>
          </div>
          <div className="stat">
            <span className="stat__n">{cartas ? totalDeseos : '–'}</span>
            <span className="stat__l">{totalDeseos === 1 ? 'deseo' : 'deseos'}</span>
          </div>
        </section>

        <div className="toolbar">
          <div className="input-icon toolbar__search">
            <IconSearch className="input-icon__icon" />
            <input
              className="input"
              type="search"
              placeholder="Buscar por nombre"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Buscar por nombre"
            />
          </div>
          <div className="toolbar__actions">
            <button className="btn btn--soft btn--sm" onClick={load} disabled={loading}>
              {loading ? <Spinner size={20} /> : <IconRefresh size={20} />} Actualizar
            </button>
            <button className="btn btn--soft btn--sm" onClick={() => cartas && downloadCsv(cartas)} disabled={!cartas?.length}>
              <IconDownload size={20} /> Excel
            </button>
            <button className="btn btn--soft btn--sm" onClick={share}>
              <IconShare size={20} /> {copied ? '¡Copiado!' : 'Compartir enlace'}
            </button>
          </div>
        </div>

        {error && (
          <div className="notice notice--error" role="alert">
            No se pudieron cargar las cartas. Revisa la conexión y toca «Actualizar».
          </div>
        )}

        {!cartas && !error && (
          <div className="admin__empty">
            <Spinner size={32} /> Cargando cartas…
          </div>
        )}

        {cartas && cartas.length === 0 && (
          <div className="admin__empty">
            <IconGift size={40} />
            <p>
              Todavía no ha llegado ninguna carta.
              <br />
              Comparte el enlace con la familia por WhatsApp.
            </p>
          </div>
        )}

        {cartas && cartas.length > 0 && filtered.length === 0 && (
          <div className="admin__empty">
            <p>Nadie se llama «{q}».</p>
          </div>
        )}

        <ul className="letters">
          {filtered.map((c) => (
            <li key={c.id} className="letter">
              <header className="letter__head">
                <div>
                  <h2 className="letter__name">{c.nombre}</h2>
                  {c.apodo && <p className="letter__alias">«{c.apodo}»</p>}
                </div>
                <button className="icon-btn" onClick={() => remove(c)} aria-label={`Borrar la carta de ${c.nombre}`}>
                  <IconTrash size={20} />
                </button>
              </header>
              <p className="letter__date">
                {fmtDate(c.created_at)}
                {c.updated_at && Math.abs(+new Date(c.updated_at) - +new Date(c.created_at)) > 60_000 && ' · editada'}
              </p>
              <ol className="letter__wishes">
                {c.deseos.map((d, i) => (
                  <li key={i} className="letter__wish">
                    <span className="wish__num wish__num--sm" aria-hidden>
                      {i + 1}
                    </span>
                    <div className="letter__wish-body">
                      {d.texto ? <p>{d.texto}</p> : <p className="field__muted">Sin descripción</p>}
                      {d.fotos.length > 0 && (
                        <div className="letter__fotos">
                          {d.fotos.map((u, j) => (
                            <button key={j} className="letter__foto" onClick={() => setLightbox(u)} aria-label="Ver foto en grande">
                              <img src={u} alt="" loading="lazy" />
                            </button>
                          ))}
                        </div>
                      )}
                      {d.link && (
                        <a className="link-chip" href={d.link} target="_blank" rel="noreferrer">
                          <IconExternal size={18} /> {prettyHost(d.link)}
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      </div>
      )}

      {lightbox && <Lightbox src={lightbox} onClose={() => setLightbox(null)} />}
    </div>
  )
}

function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="Foto" onClick={onClose}>
      <img src={src} alt="Foto del deseo" onClick={(e) => e.stopPropagation()} />
      <button className="lightbox__close" onClick={onClose} aria-label="Cerrar" autoFocus>
        <IconX size={28} />
      </button>
    </div>
  )
}

function norm(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString('es', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function downloadCsv(cartas: Carta[]) {
  const head = ['Nombre', 'Apodo', 'Fecha']
  for (let i = 1; i <= 3; i++) head.push(`Deseo ${i}`, `Enlace ${i}`, `Fotos ${i}`)
  const rows = cartas.map((c) => {
    const r = [c.nombre, c.apodo ?? '', new Date(c.created_at).toLocaleString('es')]
    for (let i = 0; i < 3; i++) {
      const d = c.deseos[i]
      r.push(d?.texto ?? '', d?.link ?? '', d?.fotos.filter((u) => !u.startsWith('data:')).join(' ') ?? '')
    }
    return r
  })
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`
  const csv = '﻿' + [head, ...rows].map((r) => r.map(esc).join(';')).join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = `cartas-navidad-${new Date().getFullYear()}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
