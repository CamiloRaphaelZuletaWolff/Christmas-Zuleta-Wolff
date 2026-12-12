import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Carta } from '../lib/types'
import {
  adminBorrarSorteo,
  adminDesbloquear,
  adminEstado,
  adminGuardarSorteo,
  adminSetClaves,
  adminSetFase,
  sortear,
  validarManuales,
  type Asignacion,
  type EstadoAdmin,
  type Pareja,
} from '../lib/sorteo'
import { deleteCarta, isDemo } from '../lib/store'
import { cambiarDestino, validarCorreccion, type Fila } from '../lib/draw'
import { IconEye, IconEyeOff, IconLock, IconPencil, IconPlus, IconShuffle, IconTrash, IconX, Spinner } from './icons'

type Props = {
  clave: string
  cartas: Carta[] | null
  onRecargarCartas: () => void
  onClaveCambiada: (nueva: string) => void
}

export default function AdminSorteo({ clave, cartas, onRecargarCartas, onClaveCambiada }: Props) {
  const [estado, setEstado] = useState<EstadoAdmin | null>(null)
  const [falla, setFalla] = useState<'sql' | 'red' | null>(null)
  const [manuales, setManuales] = useState<Pareja[]>([])
  const [propuesta, setPropuesta] = useState<Asignacion[] | null>(null)
  const [problema, setProblema] = useState<string | null>(null)
  const [mostrar, setMostrar] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [corrigiendo, setCorrigiendo] = useState<Fila[] | null>(null)

  const cargar = useCallback(async () => {
    try {
      const e = await adminEstado(clave)
      setEstado(e)
      setFalla(null)
      setManuales(e.asignaciones.filter((a) => a.manual).map(({ da_id, recibe_id }) => ({ da_id, recibe_id })))
    } catch (err) {
      console.error(err)
      const msg = String((err as { message?: string; code?: string })?.message ?? '')
      const code = (err as { code?: string })?.code
      setFalla(code === 'PGRST202' || /function|schema cache/i.test(msg) ? 'sql' : 'red')
    }
  }, [clave])

  useEffect(() => {
    if (!isDemo) cargar()
  }, [cargar])

  const porId = useMemo(() => new Map((cartas ?? []).map((c) => [c.id, c])), [cartas])
  const nombre = (id: string) => {
    const c = porId.get(id)
    return c ? c.nombre + (c.apodo ? ` «${c.apodo}»` : '') : 'Carta borrada'
  }
  const ids = useMemo(() => (cartas ?? []).map((c) => c.id), [cartas])

  if (isDemo) {
    return (
      <div className="notice">
        El sorteo necesita Supabase conectado. Agrega las claves de Supabase y vuelve a entrar.
      </div>
    )
  }
  if (falla === 'sql') {
    return (
      <div className="notice notice--error">
        <strong>Falta un paso en Supabase.</strong> Abre Supabase → SQL Editor, pega el archivo{' '}
        <code>supabase/sorteo.sql</code> y dale Run. Luego recarga esta página.
      </div>
    )
  }
  if (falla === 'red') {
    return (
      <div className="notice notice--error">
        No se pudo cargar el sorteo. Revisa la conexión.{' '}
        <button className="btn btn--soft btn--sm" onClick={cargar}>
          Reintentar
        </button>
      </div>
    )
  }
  if (!estado || !cartas) {
    return (
      <div className="admin__empty">
        <Spinner size={32} /> Cargando sorteo…
      </div>
    )
  }

  const guardado = estado.asignaciones
  const vistos = guardado.filter((a) => a.visto_at).length
  const sinSorteo = ids.filter((id) => !guardado.some((a) => a.da_id === id))
  const abierto = estado.fase === 'sorteo'

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label)
    try {
      await fn()
      await cargar()
    } catch (err) {
      console.error(err)
      window.alert('Algo falló. Revisa la conexión e intenta otra vez.')
    } finally {
      setBusy(null)
    }
  }

  function hacerSorteo() {
    setProblema(null)
    try {
      setPropuesta(sortear(ids, manuales))
    } catch (err) {
      setPropuesta(null)
      setProblema((err as Error).message)
    }
  }

  async function guardar() {
    if (!propuesta) return
    if (
      vistos > 0 &&
      !window.confirm(
        `${vistos} ${vistos === 1 ? 'persona ya vio' : 'personas ya vieron'} su resultado. Si guardas este sorteo nuevo, todo cambia y tendrás que avisarles. ¿Seguro?`,
      )
    )
      return
    await run('guardar', async () => {
      await adminGuardarSorteo(clave, propuesta)
      setPropuesta(null)
    })
  }

  const manualProblema = validarManuales(manuales.filter((m) => m.da_id && m.recibe_id), ids)

  return (
    <div className="draw-admin">
      {/* 1. Página principal */}
      <section className="panel-card" aria-labelledby="pc-fase">
        <div className="panel-card__head">
          <h2 className="panel-card__title" id="pc-fase">
            Página principal
          </h2>
          <span className={`pill ${abierto ? 'pill--on' : ''}`}>{abierto ? 'Mostrando el sorteo' : 'Recibiendo cartas'}</span>
        </div>
        {abierto ? (
          <>
            <p className="panel-card__text">
              La familia ya puede entrar a descubrir a quién le regala. El formulario de cartas está cerrado.
            </p>
            <Progreso vistos={vistos} total={guardado.length} />
            <button
              className="btn btn--soft btn--block"
              disabled={!!busy}
              aria-busy={busy === 'fase'}
              onClick={() => {
                if (window.confirm('La página volverá a mostrar el formulario de cartas. El sorteo guardado no se borra. ¿Continuar?'))
                  run('fase', () => adminSetFase(clave, 'cartas'))
              }}
            >
              {busy === 'fase' && <Spinner />} Cerrar el sorteo y volver a recibir cartas
            </button>
          </>
        ) : (
          <>
            <p className="panel-card__text">
              {guardado.length
                ? 'El sorteo ya está guardado. Cuando quieras, ábrelo: la página dejará de recibir cartas y mostrará los nombres.'
                : 'Primero haz y guarda el sorteo (abajo). Después podrás abrirlo en la página principal.'}
            </p>
            <button
              className="btn btn--primary btn--lg btn--block"
              disabled={!guardado.length || !!busy}
              aria-busy={busy === 'fase'}
              onClick={() => {
                if (
                  window.confirm(
                    'La página principal dejará de recibir cartas y mostrará los nombres para que cada uno descubra a quién le regala. ¿Abrir el sorteo?',
                  )
                )
                  run('fase', () => adminSetFase(clave, 'sorteo'))
              }}
            >
              {busy === 'fase' && <Spinner />} Abrir el sorteo en la página
            </button>
          </>
        )}
      </section>

      {/* 2. Hacer el sorteo */}
      <section className="panel-card" aria-labelledby="pc-sortear">
        <h2 className="panel-card__title" id="pc-sortear">
          {guardado.length ? 'Hacer el sorteo otra vez' : 'Hacer el sorteo'}
        </h2>
        <p className="panel-card__text">
          Participan las <strong>{ids.length}</strong> personas que mandaron carta.{' '}
          <button className="link-btn" onClick={onRecargarCartas}>
            Actualizar cartas
          </button>
        </p>

        <h3 className="panel-card__sub">Parejas a mano (opcional)</h3>
        <p className="panel-card__text">Si quieres decidir tú a quién le regala alguien, agrégalo aquí. El resto se sortea al azar.</p>
        {manuales.length > 0 && (
          <ul className="pairs">
            {manuales.map((m, i) => {
              const usadosDa = new Set(manuales.filter((_, j) => j !== i).map((x) => x.da_id))
              const usadosRecibe = new Set(manuales.filter((_, j) => j !== i).map((x) => x.recibe_id))
              const set = (patch: Partial<Pareja>) => {
                setPropuesta(null)
                setManuales((prev) => prev.map((x, j) => (j === i ? { ...x, ...patch } : x)))
              }
              return (
                <li key={i} className="pair">
                  <label className="pair__field">
                    <span className="pair__label">Quién regala</span>
                    <select className="input" value={m.da_id} onChange={(e) => set({ da_id: e.target.value })}>
                      <option value="">Elegir…</option>
                      {cartas.map((c) => (
                        <option key={c.id} value={c.id} disabled={usadosDa.has(c.id)}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="pair__field">
                    <span className="pair__label">Le regala a</span>
                    <select className="input" value={m.recibe_id} onChange={(e) => set({ recibe_id: e.target.value })}>
                      <option value="">Elegir…</option>
                      {cartas.map((c) => (
                        <option key={c.id} value={c.id} disabled={usadosRecibe.has(c.id) || c.id === m.da_id}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="icon-btn pair__remove"
                    aria-label="Quitar esta pareja"
                    onClick={() => {
                      setPropuesta(null)
                      setManuales((prev) => prev.filter((_, j) => j !== i))
                    }}
                  >
                    <IconX size={20} />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {manualProblema && <p className="field__error">{manualProblema}</p>}
        <button
          className="btn btn--soft"
          disabled={manuales.length >= ids.length}
          onClick={() => setManuales((prev) => [...prev, { da_id: '', recibe_id: '' }])}
        >
          <IconPlus size={20} /> Agregar pareja a mano
        </button>

        <div className="panel-card__actions">
          <button className="btn btn--primary btn--lg btn--block" onClick={hacerSorteo} disabled={ids.length < 2}>
            <IconShuffle /> {propuesta ? 'Sortear otra vez' : 'Sortear'}
          </button>
        </div>
        {ids.length < 2 && <p className="panel-card__text">Se necesitan al menos 2 cartas.</p>}
        {problema && (
          <div className="notice notice--error" role="alert">
            {problema}
          </div>
        )}

        {propuesta && (
          <div className="proposal">
            <div className="panel-card__head">
              <h3 className="panel-card__sub">Resultado (todavía sin guardar)</h3>
              <MostrarToggle mostrar={mostrar} onToggle={() => setMostrar((v) => !v)} />
            </div>
            <ListaParejas lista={propuesta} nombre={nombre} mostrar={mostrar} />
            <button className="btn btn--primary btn--lg btn--block" onClick={guardar} disabled={!!busy} aria-busy={busy === 'guardar'}>
              {busy === 'guardar' && <Spinner />} Guardar este sorteo
            </button>
          </div>
        )}
      </section>

      {/* 3. Sorteo guardado */}
      {guardado.length > 0 && (
        <section className="panel-card" aria-labelledby="pc-guardado">
          <div className="panel-card__head">
            <h2 className="panel-card__title" id="pc-guardado">
              {corrigiendo ? 'Corregir el sorteo' : 'Sorteo guardado'}
            </h2>
            {!corrigiendo && (
              <div className="panel-card__tools">
                <MostrarToggle mostrar={mostrar} onToggle={() => setMostrar((v) => !v)} />
                <button
                  className="btn btn--soft btn--sm"
                  onClick={() => {
                    setPropuesta(null)
                    setCorrigiendo(
                      ids.map((id) => {
                        const a = guardado.find((x) => x.da_id === id)
                        return { da_id: id, recibe_id: a?.recibe_id ?? '', manual: a?.manual ?? true }
                      }),
                    )
                  }}
                >
                  <IconPencil size={20} /> Corregir
                </button>
              </div>
            )}
          </div>

          {corrigiendo ? (
            <Correccion
              filas={corrigiendo}
              guardado={guardado}
              cartas={cartas}
              nombre={nombre}
              busy={busy === 'corregir'}
              onChange={setCorrigiendo}
              onCancelar={() => setCorrigiendo(null)}
              onGuardar={async (filas) => {
                const desbloquea = filas.filter((f) => {
                  const a = guardado.find((x) => x.da_id === f.da_id)
                  return a?.visto_at && a.recibe_id !== f.recibe_id
                })
                if (
                  desbloquea.length &&
                  !window.confirm(
                    `${desbloquea.map((f) => nombre(f.da_id)).join(', ')} ya ${desbloquea.length === 1 ? 'había' : 'habían'} visto su resultado. Al cambiarlo ${desbloquea.length === 1 ? 'queda desbloqueado y tendrá' : 'quedan desbloqueados y tendrán'} que volver a entrar para ver el nuevo. ¿Guardar?`,
                  )
                )
                  return
                await run('corregir', async () => {
                  await adminGuardarSorteo(clave, filas)
                  setCorrigiendo(null)
                })
              }}
            />
          ) : (
            <>
              <Progreso vistos={vistos} total={guardado.length} />
              {sinSorteo.length > 0 && (
                <div className="notice notice--error">
                  {sinSorteo.length === 1 ? 'Esta carta llegó' : 'Estas cartas llegaron'} después del sorteo y no{' '}
                  {sinSorteo.length === 1 ? 'está' : 'están'} incluidas:{' '}
                  <strong>{sinSorteo.map((id) => porId.get(id)?.nombre).join(', ')}</strong>. Usa «Corregir» para
                  agregarlas, o haz el sorteo otra vez.
                </div>
              )}
              <ListaParejas
                lista={[...guardado].sort((a, b) => nombre(a.da_id).localeCompare(nombre(b.da_id)))}
                nombre={nombre}
                mostrar={mostrar}
                onDesbloquear={(a) => {
                  if (window.confirm(`¿Dejar que ${nombre(a.da_id)} vuelva a ver su resultado? Úsalo si lo perdió o lo abrió por error.`))
                    run('desbloquear', () => adminDesbloquear(clave, a.da_id))
                }}
              />
            </>
          )}
        </section>
      )}

      {/* 4. Empezar de cero */}
      {(guardado.length > 0 || cartas.length > 0) && (
        <section className="panel-card panel-card--danger" aria-labelledby="pc-cero">
          <h2 className="panel-card__title" id="pc-cero">
            Empezar de cero
          </h2>
          <p className="panel-card__text">Úsalo si quieres repetir todo el intercambio, o para el próximo año.</p>
          <button
            className="btn btn--soft btn--block"
            disabled={!!busy || !guardado.length}
            aria-busy={busy === 'borrar'}
            onClick={() => {
              if (
                window.confirm(
                  'Se borra el sorteo (quién le regala a quién) y la página vuelve a recibir cartas. Las cartas se mantienen. ¿Seguro?',
                )
              )
                run('borrar', () => adminBorrarSorteo(clave))
            }}
          >
            {busy === 'borrar' ? <Spinner /> : <IconShuffle size={20} />} Borrar solo el sorteo
          </button>
          <button
            className="btn btn--ghost btn--danger btn--block"
            disabled={!!busy}
            aria-busy={busy === 'todo'}
            onClick={async () => {
              const r = window.prompt(
                `Se borran el sorteo y las ${cartas.length} cartas con sus fotos. No se puede deshacer.\n\nEscribe BORRAR para confirmar:`,
              )
              if (r?.trim().toUpperCase() !== 'BORRAR') return
              await run('todo', async () => {
                await adminBorrarSorteo(clave)
                for (const c of cartas) await deleteCarta(c)
                setManuales([])
                setPropuesta(null)
                setCorrigiendo(null)
                onRecargarCartas()
              })
            }}
          >
            {busy === 'todo' ? <Spinner /> : <IconTrash size={20} />} Borrar todo: sorteo y cartas
          </button>
        </section>
      )}

      {/* 4. Claves */}
      <Claves clave={clave} publica={estado.clave_publica} onGuardado={cargar} onClaveCambiada={onClaveCambiada} />
    </div>
  )
}

/* ------------------------------------------------------------------ */

function Correccion({
  filas,
  guardado,
  cartas,
  nombre,
  busy,
  onChange,
  onCancelar,
  onGuardar,
}: {
  filas: Fila[]
  guardado: Asignacion[]
  cartas: Carta[]
  nombre: (id: string) => string
  busy: boolean
  onChange: (f: Fila[]) => void
  onCancelar: () => void
  onGuardar: (f: Fila[]) => void
}) {
  const problema = validarCorreccion(filas, nombre)
  const cambiadas = filas.filter((f) => guardado.find((a) => a.da_id === f.da_id)?.recibe_id !== f.recibe_id).length
  return (
    <div className="fix">
      <p className="panel-card__text">
        Cambia a quién le regala cada persona. Si eliges a alguien que ya tenía otra persona, se intercambian solos para
        que nadie quede repetido.
      </p>
      <ul className="fix__list">
        {[...filas]
          .sort((a, b) => nombre(a.da_id).localeCompare(nombre(b.da_id)))
          .map((f) => {
            const original = guardado.find((a) => a.da_id === f.da_id)
            const cambio = original?.recibe_id !== f.recibe_id
            return (
              <li key={f.da_id} className={`fix__row ${cambio ? 'is-changed' : ''} ${!f.recibe_id ? 'is-empty' : ''}`}>
                <label className="pair__field">
                  <span className="fix__from">{nombre(f.da_id)} le regala a</span>
                  <select
                    className="input"
                    value={f.recibe_id}
                    onChange={(e) => onChange(cambiarDestino(filas, f.da_id, e.target.value))}
                  >
                    <option value="">Elegir…</option>
                    {cartas
                      .filter((c) => c.id !== f.da_id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                  </select>
                </label>
                <div className="result__meta">
                  {!original && <span className="pill pill--sm">Nueva carta</span>}
                  {cambio && original && <span className="pill pill--sm pill--warn">Cambiado</span>}
                  {cambio && original?.visto_at && <span className="pill pill--sm pill--warn">Se desbloqueará</span>}
                  {!cambio && original?.visto_at && (
                    <span className="pill pill--sm pill--on">
                      <IconLock size={14} /> Ya lo vio
                    </span>
                  )}
                </div>
              </li>
            )
          })}
      </ul>
      {problema && (
        <p className="field__error" role="alert">
          {problema}
        </p>
      )}
      <div className="fix__actions">
        <button
          className="btn btn--primary btn--lg btn--block"
          disabled={!!problema || !cambiadas || busy}
          aria-busy={busy}
          onClick={() => onGuardar(filas)}
        >
          {busy && <Spinner />} Guardar corrección{cambiadas ? ` (${cambiadas})` : ''}
        </button>
        <button className="btn btn--ghost btn--block" onClick={onCancelar} disabled={busy}>
          Cancelar
        </button>
      </div>
    </div>
  )
}

function Progreso({ vistos, total }: { vistos: number; total: number }) {
  const pct = total ? Math.round((vistos / total) * 100) : 0
  return (
    <div className="progress">
      <p className="progress__text">
        <strong>{vistos}</strong> de {total} ya descubrieron a quién le regalan
      </p>
      <div className="progress__bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function MostrarToggle({ mostrar, onToggle }: { mostrar: boolean; onToggle: () => void }) {
  return (
    <button className="btn btn--soft btn--sm" onClick={onToggle} aria-pressed={mostrar}>
      {mostrar ? <IconEyeOff size={20} /> : <IconEye size={20} />}
      {mostrar ? 'Ocultar' : 'Ver quién le toca'}
    </button>
  )
}

function ListaParejas({
  lista,
  nombre,
  mostrar,
  onDesbloquear,
}: {
  lista: Asignacion[]
  nombre: (id: string) => string
  mostrar: boolean
  onDesbloquear?: (a: Asignacion) => void
}) {
  return (
    <ul className="results">
      {lista.map((a) => (
        <li key={a.da_id} className="result">
          <div className="result__pair">
            <span className="result__from">{nombre(a.da_id)}</span>
            <span className="result__arrow" aria-hidden>
              le regala a
            </span>
            <span className={`result__to ${mostrar ? '' : 'is-hidden'}`}>{mostrar ? nombre(a.recibe_id) : 'oculto'}</span>
          </div>
          <div className="result__meta">
            {a.manual && <span className="pill pill--sm">A mano</span>}
            {onDesbloquear &&
              (a.visto_at ? (
                <>
                  <span className="pill pill--sm pill--on">
                    <IconLock size={14} /> Ya lo vio · {fmt(a.visto_at)}
                  </span>
                  <button className="link-btn" onClick={() => onDesbloquear(a)}>
                    Desbloquear
                  </button>
                </>
              ) : (
                <span className="pill pill--sm">Aún no lo ve</span>
              ))}
          </div>
        </li>
      ))}
    </ul>
  )
}

function Claves({
  clave,
  publica,
  onGuardado,
  onClaveCambiada,
}: {
  clave: string
  publica: string
  onGuardado: () => void
  onClaveCambiada: (nueva: string) => void
}) {
  const [pub, setPub] = useState(publica)
  const [adm, setAdm] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function guardar(publicaNueva: string | null, adminNueva: string | null) {
    setBusy(true)
    setMsg(null)
    try {
      await adminSetClaves(clave, publicaNueva, adminNueva)
      if (adminNueva) {
        onClaveCambiada(adminNueva.trim())
        setAdm('')
      }
      setMsg(adminNueva ? 'Contraseña del panel cambiada.' : 'Clave de la familia guardada.')
      onGuardado()
    } catch (err) {
      console.error(err)
      setMsg('No se pudo guardar. Intenta otra vez.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel-card" aria-labelledby="pc-claves">
      <h2 className="panel-card__title" id="pc-claves">
        Claves
      </h2>
      <div className="field">
        <label className="field__label" htmlFor="clave-pub">
          Clave para la familia
        </label>
        <p className="field__hint">Es la que cada persona escribe para descubrir a quién le regala. Mándasela por WhatsApp.</p>
        <div className="link-row">
          <input id="clave-pub" className="input" value={pub} onChange={(e) => setPub(e.target.value)} />
          <button className="btn btn--soft" disabled={busy || !pub.trim() || pub.trim() === publica} onClick={() => guardar(pub, null)}>
            Guardar
          </button>
        </div>
      </div>
      <div className="field">
        <label className="field__label" htmlFor="clave-adm">
          Nueva contraseña del panel
        </label>
        <div className="link-row">
          <input
            id="clave-adm"
            className="input"
            type="password"
            autoComplete="new-password"
            value={adm}
            onChange={(e) => setAdm(e.target.value)}
          />
          <button className="btn btn--soft" disabled={busy || adm.trim().length < 4} onClick={() => guardar(null, adm)}>
            Cambiar
          </button>
        </div>
      </div>
      {msg && (
        <p className="panel-card__text" role="status">
          {msg}
        </p>
      )}
    </section>
  )
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString('es', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}
