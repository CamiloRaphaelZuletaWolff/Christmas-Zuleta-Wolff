import { useEffect, useRef, useState } from 'react'
import {
  estadoPublico,
  revelar,
  type MiResultado,
  type Participante,
  type RevelarError,
} from '../lib/sorteo'
import { prettyHost } from '../lib/image'
import { IconGift, IconLink, IconLock, IconUserPlus, Spinner } from './icons'

const RESULTS_KEY = 'navidad-mis-resultados'

function leerResultados(): MiResultado[] {
  try {
    return JSON.parse(localStorage.getItem(RESULTS_KEY) || '[]') as MiResultado[]
  } catch {
    return []
  }
}

/**
 * Descarta los resultados guardados que ya no valen: si el organizador corrigió,
 * desbloqueó o rehízo el sorteo, esa persona aparece como "no visto" (o ya no
 * aparece) y debe volver a descubrirlo.
 */
function vigentes(guardados: MiResultado[], participantes: Participante[]): MiResultado[] {
  const lista = guardados.filter((r) => participantes.some((p) => p.id === r.yo.id && p.visto))
  if (lista.length !== guardados.length) localStorage.setItem(RESULTS_KEY, JSON.stringify(lista))
  return lista
}

const ERRORES: Record<RevelarError, string> = {
  clave: 'Esa clave no es correcta. Pídesela a quien organiza el intercambio.',
  ya_visto:
    'Este nombre ya fue abierto. Si fuiste tú y no alcanzaste a verlo, pídele a quien organiza que lo desbloquee.',
  cerrado: 'El sorteo todavía no está abierto. Intenta más tarde.',
  no_existe: 'Este nombre no está en el sorteo. Avísale a quien organiza.',
  red: 'No pudimos conectarnos. Revisa que tengas internet e inténtalo otra vez.',
}

type Vista =
  | { kind: 'lista' }
  | { kind: 'clave'; persona: Participante }
  | { kind: 'resultado'; r: MiResultado; recien: boolean }

export default function Sorteo({ inicial }: { inicial: Participante[] }) {
  const [participantes, setParticipantes] = useState(inicial)
  const [resultados, setResultados] = useState<MiResultado[]>(() => vigentes(leerResultados(), inicial))
  const [vista, setVista] = useState<Vista>(() => {
    const r = vigentes(leerResultados(), inicial)
    return r.length ? { kind: 'resultado', r: r[r.length - 1], recien: false } : { kind: 'lista' }
  })
  const sectionRef = useRef<HTMLElement>(null)

  function ir(v: Vista) {
    setVista(v)
    requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  async function refrescar() {
    try {
      const e = await estadoPublico()
      setParticipantes(e.participantes)
      setResultados(vigentes(leerResultados(), e.participantes))
    } catch {
      /* se queda con la lista que tiene */
    }
  }

  return (
    <main className="carta-wrap" id="carta" ref={sectionRef} tabIndex={-1}>
      <div className="paper">
        <div className="paper__ribbon" aria-hidden />

        {vista.kind === 'lista' && (
          <Lista
            participantes={participantes}
            resultados={resultados}
            onElegir={(p) => ir({ kind: 'clave', persona: p })}
            onVer={(r) => ir({ kind: 'resultado', r, recien: false })}
          />
        )}

        {vista.kind === 'clave' && (
          <Clave
            persona={vista.persona}
            onVolver={() => ir({ kind: 'lista' })}
            onYaVisto={refrescar}
            onRevelado={(r) => {
              const lista = [...resultados.filter((x) => x.yo.id !== r.yo.id), r]
              localStorage.setItem(RESULTS_KEY, JSON.stringify(lista))
              setResultados(lista)
              refrescar()
              ir({ kind: 'resultado', r, recien: true })
            }}
          />
        )}

        {vista.kind === 'resultado' && (
          <Resultado r={vista.r} recien={vista.recien} onOtra={() => ir({ kind: 'lista' })} />
        )}
      </div>
      <p className="carta-foot">Hecho con cariño para la familia · Feliz Navidad</p>
    </main>
  )
}

/* ------------------------------------------------------------------ */

function Lista({
  participantes,
  resultados,
  onElegir,
  onVer,
}: {
  participantes: Participante[]
  resultados: MiResultado[]
  onElegir: (p: Participante) => void
  onVer: (r: MiResultado) => void
}) {
  return (
    <div className="draw">
      <header className="paper__head">
        <p className="paper__dear">Llegó el sorteo</p>
        <h2 className="paper__title">¿Quién eres?</h2>
      </header>
      <p className="step__intro draw__intro">Toca tu nombre para descubrir a quién le vas a regalar.</p>

      {participantes.length === 0 ? (
        <p className="step__intro">Todavía no hay nombres en el sorteo.</p>
      ) : (
        <ul className="names">
          {participantes.map((p) => (
            <li key={p.id}>
              <button type="button" className="name-btn" disabled={p.visto} onClick={() => onElegir(p)}>
                <span className="name-btn__text">
                  <span className="name-btn__name">{p.nombre}</span>
                  {p.apodo && <span className="name-btn__alias">«{p.apodo}»</span>}
                </span>
                {p.visto ? (
                  <span className="name-btn__state">
                    <IconLock size={18} /> Ya lo descubrió
                  </span>
                ) : (
                  <IconGift className="name-btn__icon" />
                )}
              </button>
            </li>
          ))}
        </ul>
      )}

      {resultados.length > 0 && (
        <div className="saved">
          <p className="field__label">Guardados en este teléfono</p>
          <div className="saved__list">
            {resultados.map((r) => (
              <button key={r.yo.id} type="button" className="btn btn--soft" onClick={() => onVer(r)}>
                Ver el de {r.yo.nombre.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Clave({
  persona,
  onVolver,
  onRevelado,
  onYaVisto,
}: {
  persona: Participante
  onVolver: () => void
  onRevelado: (r: MiResultado) => void
  onYaVisto: () => void
}) {
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 400)
    return () => clearTimeout(t)
  }, [])

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!clave.trim()) {
      setError('Escribe la clave para continuar.')
      inputRef.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    const res = await revelar(persona.id, clave)
    setBusy(false)
    if (res.ok) {
      onRevelado({ yo: { id: persona.id, nombre: persona.nombre }, recibe: res.recibe, at: new Date().toISOString() })
      return
    }
    setError(ERRORES[res.error])
    if (res.error === 'ya_visto') onYaVisto()
  }

  const nombre = persona.apodo || persona.nombre.split(' ')[0]

  return (
    <form className="draw" onSubmit={enviar} noValidate>
      <header className="paper__head">
        <p className="paper__dear">Hola, {nombre}</p>
        <h2 className="paper__title">Escribe la clave</h2>
      </header>

      <div className="notice draw__warn">
        <strong>Solo lo puedes ver una vez.</strong> Asegúrate de que nadie esté mirando tu pantalla. Después
        quedará guardado en este teléfono.
      </div>

      <div className="field">
        <label className="field__label" htmlFor="clave">
          Clave que te dio quien organiza
        </label>
        <input
          id="clave"
          ref={inputRef}
          className="input input--code"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={clave}
          onChange={(e) => {
            setClave(e.target.value)
            setError(null)
          }}
          aria-invalid={!!error}
          aria-describedby={error ? 'clave-e' : undefined}
        />
        {error && (
          <p className="field__error" id="clave-e" role="alert">
            {error}
          </p>
        )}
      </div>

      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy} aria-busy={busy}>
        {busy ? <Spinner /> : <IconGift />}
        {busy ? 'Abriendo…' : 'Descubrir a quién le regalo'}
      </button>
      <button type="button" className="btn btn--ghost btn--block" onClick={onVolver}>
        No soy {persona.nombre.split(' ')[0]}, volver
      </button>
    </form>
  )
}

/* ------------------------------------------------------------------ */

function Resultado({ r, recien, onOtra }: { r: MiResultado; recien: boolean; onOtra: () => void }) {
  const { recibe } = r
  return (
    <div className="sent reveal">
      <p className="paper__dear">{r.yo.nombre.split(' ')[0]}, este año le regalas a</p>
      <div className={`reveal__box ${recien ? 'is-new' : ''}`}>
        <h2 className="reveal__name">{recibe.nombre}</h2>
        {recibe.apodo && <p className="reveal__alias">«{recibe.apodo}»</p>}
      </div>
      <p className="sent__lead">Es un secreto: no se lo cuentes a nadie.</p>

      {recibe.deseos.length > 0 && (
        <>
          <h3 className="reveal__wishes-title">Esto es lo que le gustaría</h3>
          <ol className="sent__list">
            {recibe.deseos.map((d, i) => (
              <li key={i} className="sent__item">
                <span className="wish__num" aria-hidden>
                  {i + 1}
                </span>
                <div>
                  {d.texto && <p className="sent__text">{d.texto}</p>}
                  {d.fotos.length > 0 && (
                    <div className="sent__fotos">
                      {d.fotos.map((u, j) => (
                        <a key={j} href={u} target="_blank" rel="noreferrer">
                          <img src={u} alt={`Foto ${j + 1} del deseo ${i + 1}`} loading="lazy" />
                        </a>
                      ))}
                    </div>
                  )}
                  {d.link && (
                    <a className="link-chip" href={d.link} target="_blank" rel="noreferrer">
                      <IconLink size={18} /> {prettyHost(d.link)}
                    </a>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}

      <p className="sent__note">Esto queda guardado en este teléfono para que lo vuelvas a mirar cuando quieras.</p>
      <div className="sent__actions">
        <button type="button" className="btn btn--ghost btn--block" onClick={onOtra}>
          <IconUserPlus /> Otra persona va a usar este teléfono
        </button>
      </div>
    </div>
  )
}
