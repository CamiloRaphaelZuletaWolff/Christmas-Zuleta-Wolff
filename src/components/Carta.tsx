import { useEffect, useRef, useState } from 'react'
import { getCarta, isDemo, saveCarta, uploadPhoto } from '../lib/store'
import type { Carta as CartaT, Deseo } from '../lib/types'
import { normalizeLink, prettyHost } from '../lib/image'
import WishCard, { type WishState } from './WishCard'
import { IconCheck, IconGift, IconLink, IconPencil, IconUserPlus, Spinner } from './icons'

const MY_KEY = 'navidad-mi-carta-id'

const emptyWish = (): WishState => ({ texto: '', link: '', fotos: [] })
const emptyWishes = () => [emptyWish(), emptyWish(), emptyWish()]

function hasContent(w: WishState) {
  return !!(w.texto.trim() || w.link.trim() || w.fotos.length)
}

type Mode = { kind: 'loading' } | { kind: 'form'; editing: CartaT | null } | { kind: 'sent'; carta: CartaT }

export default function Carta() {
  const [mode, setMode] = useState<Mode>({ kind: 'loading' })
  const sectionRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const id = localStorage.getItem(MY_KEY)
    if (!id) {
      setMode({ kind: 'form', editing: null })
      return
    }
    getCarta(id)
      .then((c) => setMode(c ? { kind: 'sent', carta: c } : { kind: 'form', editing: null }))
      .catch(() => setMode({ kind: 'form', editing: null }))
  }, [])

  function scrollTop() {
    requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  return (
    <main className="carta-wrap" id="carta" ref={sectionRef} tabIndex={-1}>
      <div className="paper">
        <div className="paper__ribbon" aria-hidden />
        {mode.kind === 'loading' && (
          <div className="paper__loading">
            <Spinner size={32} /> Abriendo tu carta…
          </div>
        )}
        {mode.kind === 'form' && (
          <CartaForm
            key={mode.editing?.id ?? 'new'}
            editing={mode.editing}
            onSent={(carta) => {
              localStorage.setItem(MY_KEY, carta.id)
              setMode({ kind: 'sent', carta })
              scrollTop()
            }}
          />
        )}
        {mode.kind === 'sent' && (
          <Sent
            carta={mode.carta}
            onEdit={() => {
              setMode({ kind: 'form', editing: mode.carta })
              scrollTop()
            }}
            onNew={() => {
              localStorage.removeItem(MY_KEY)
              setMode({ kind: 'form', editing: null })
              scrollTop()
            }}
          />
        )}
      </div>
      <p className="carta-foot">Hecho con cariño para la familia · Feliz Navidad</p>
      {isDemo && <p className="carta-foot carta-foot--demo">Modo de prueba: las cartas se guardan solo en este teléfono.</p>}
    </main>
  )
}

/* ------------------------------------------------------------------ */

function CartaForm({ editing, onSent }: { editing: CartaT | null; onSent: (c: CartaT) => void }) {
  const [nombre, setNombre] = useState(editing?.nombre ?? '')
  const [apodo, setApodo] = useState(editing?.apodo ?? '')
  const [wishes, setWishes] = useState<WishState[]>(() => {
    if (!editing) return emptyWishes()
    const list: WishState[] = editing.deseos.map((d) => ({
      texto: d.texto,
      link: d.link,
      fotos: d.fotos.map((url) => ({ id: crypto.randomUUID(), url })),
    }))
    while (list.length < 3) list.push(emptyWish())
    return list.slice(0, 3)
  })
  const [errors, setErrors] = useState<{ nombre?: string; deseo?: string }>({})
  const [status, setStatus] = useState<{ kind: 'idle' } | { kind: 'sending'; msg: string } | { kind: 'error' }>({
    kind: 'idle',
  })

  const nombreRef = useRef<HTMLInputElement>(null)
  const deseoRef = useRef<HTMLTextAreaElement>(null)

  const filled = wishes.filter(hasContent).length

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (status.kind === 'sending') return

    const errs: typeof errors = {}
    if (!nombre.trim()) errs.nombre = 'Escribe tu nombre para saber de quién es la carta.'
    if (!filled) errs.deseo = 'Cuéntanos al menos un regalo que te gustaría recibir.'
    setErrors(errs)
    if (errs.nombre) {
      focusField(nombreRef.current)
      return
    }
    if (errs.deseo) {
      focusField(deseoRef.current)
      return
    }

    try {
      const pending = wishes.flatMap((w) => w.fotos.filter((f) => f.blob))
      let done = 0
      const deseos: Deseo[] = []
      for (const w of wishes) {
        if (!hasContent(w)) continue
        const fotos: string[] = []
        for (const f of w.fotos) {
          if (f.blob) {
            done++
            setStatus({ kind: 'sending', msg: `Subiendo fotos (${done} de ${pending.length})…` })
            fotos.push(await uploadPhoto(f.blob))
          } else {
            fotos.push(f.url)
          }
        }
        deseos.push({ texto: w.texto.trim(), link: normalizeLink(w.link), fotos })
      }
      setStatus({ kind: 'sending', msg: 'Enviando tu carta…' })
      const carta = await saveCarta({ nombre, apodo, deseos }, editing?.id)
      onSent(carta)
    } catch (err) {
      console.error(err)
      setStatus({ kind: 'error' })
    }
  }

  const sending = status.kind === 'sending'

  return (
    <form className="form" onSubmit={submit} noValidate>
      <header className="paper__head">
        <p className="paper__dear">{editing ? 'Cambiando tu carta' : 'Querida familia:'}</p>
        <h2 className="paper__title">{editing ? 'Corrige lo que quieras' : 'Esta Navidad me gustaría…'}</h2>
      </header>

      {/* Paso 1 */}
      <section className="step" aria-labelledby="paso1">
        <StepTitle n={1} id="paso1" title="¿Quién eres?" />
        <div className="field">
          <label className="field__label" htmlFor="nombre">
            Tu nombre
          </label>
          <input
            id="nombre"
            ref={nombreRef}
            className="input"
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            placeholder="Ej: Marta, Juan Carlos"
            value={nombre}
            onChange={(e) => {
              setNombre(e.target.value)
              if (errors.nombre) setErrors({ ...errors, nombre: undefined })
            }}
            aria-invalid={!!errors.nombre}
            aria-describedby={errors.nombre ? 'nombre-e' : undefined}
          />
          {errors.nombre && (
            <p className="field__error" id="nombre-e" role="alert">
              {errors.nombre}
            </p>
          )}
        </div>
        <div className="field">
          <label className="field__label" htmlFor="apodo">
            ¿Cómo te dicen en la familia? <span className="field__muted">(opcional)</span>
          </label>
          <input
            id="apodo"
            className="input"
            type="text"
            autoCapitalize="words"
            placeholder="Ej: Tato, Cae, Yay"
            value={apodo}
            onChange={(e) => setApodo(e.target.value)}
          />
        </div>
      </section>

      {/* Paso 2 */}
      <section className="step" aria-labelledby="paso2">
        <StepTitle n={2} id="paso2" title="Tus 3 deseos" />
        <p className="step__intro">
          Escribe tres cosas que te gustaría recibir. Así quien te regale tiene de dónde escoger.
        </p>
        <div className="wishes">
          {wishes.map((w, i) => (
            <WishCard
              key={i}
              index={i}
              value={w}
              textRef={i === 0 ? deseoRef : undefined}
              error={i === 0 ? errors.deseo : undefined}
              onChange={(next) => {
                setWishes((prev) => prev.map((x, j) => (j === i ? next : x)))
                if (errors.deseo && hasContent(next)) setErrors({ ...errors, deseo: undefined })
              }}
            />
          ))}
        </div>
      </section>

      {/* Paso 3 */}
      <section className="step step--last" aria-labelledby="paso3">
        <StepTitle n={3} id="paso3" title="Enviar tu carta" />
        <p className="step__intro">
          {filled === 0
            ? 'Cuando termines, toca el botón rojo.'
            : filled < 3
              ? `Llevas ${filled} de 3 deseos. Puedes enviarla así o agregar más.`
              : '¡Muy bien! Tienes los 3 deseos. Ya puedes enviarla.'}
        </p>

        {status.kind === 'error' && (
          <div className="notice notice--error" role="alert">
            <strong>No pudimos enviar tu carta.</strong> Revisa que tengas internet y vuelve a tocar el botón.
          </div>
        )}

        <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={sending} aria-busy={sending} aria-live="polite">
          {sending ? <Spinner /> : <IconGift />}
          {sending ? status.msg : editing ? 'Guardar cambios' : 'Enviar mi carta'}
        </button>
      </section>
    </form>
  )
}

function StepTitle({ n, id, title }: { n: number; id: string; title: string }) {
  return (
    <h3 className="step__title" id={id}>
      <span className="step__n">Paso {n}</span>
      {title}
    </h3>
  )
}

function focusField(el: HTMLElement | null) {
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  setTimeout(() => el.focus({ preventScroll: true }), 350)
}

/* ------------------------------------------------------------------ */

function Sent({ carta, onEdit, onNew }: { carta: CartaT; onEdit: () => void; onNew: () => void }) {
  const who = carta.apodo || carta.nombre.split(' ')[0]
  return (
    <div className="sent">
      <div className="seal" aria-hidden>
        <IconCheck size={44} strokeWidth={3} />
      </div>
      <h2 className="sent__title">¡Tu carta llegó!</h2>
      <p className="sent__lead">
        Gracias, <strong>{who}</strong>. Ya guardamos tus deseos para el intercambio.
      </p>

      <ol className="sent__list">
        {carta.deseos.map((d, i) => (
          <li key={i} className="sent__item">
            <span className="wish__num" aria-hidden>
              {i + 1}
            </span>
            <div>
              {d.texto && <p className="sent__text">{d.texto}</p>}
              {d.fotos.length > 0 && (
                <div className="sent__fotos">
                  {d.fotos.map((u, j) => (
                    <img key={j} src={u} alt={`Foto ${j + 1} del deseo ${i + 1}`} loading="lazy" />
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

      <div className="sent__actions">
        <button type="button" className="btn btn--soft btn--lg btn--block" onClick={onEdit}>
          <IconPencil /> Cambiar mi carta
        </button>
        <button type="button" className="btn btn--ghost btn--block" onClick={onNew}>
          <IconUserPlus /> Escribir para otra persona
        </button>
      </div>
      <p className="sent__note">Si te equivocaste, puedes cambiarla desde este mismo teléfono cuando quieras.</p>
    </div>
  )
}
