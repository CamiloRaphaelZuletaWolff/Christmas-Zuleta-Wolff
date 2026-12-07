import { useId, useRef, useState } from 'react'
import { compressImage, normalizeLink, prettyHost } from '../lib/image'
import { IconCamera, IconClipboard, IconLink, IconX, Spinner } from './icons'

export type FotoLocal = { id: string; url: string; blob?: Blob }
export type WishState = { texto: string; link: string; fotos: FotoLocal[] }

export const MAX_FOTOS = 3

const EJEMPLOS = [
  'Ej: Una bufanda de lana color vino',
  'Ej: Un libro de recetas o de crucigramas',
  'Ej: Unas pantuflas cómodas, talla 38',
]

type Props = {
  index: number
  value: WishState
  onChange: (next: WishState) => void
  error?: string
  textRef?: React.Ref<HTMLTextAreaElement>
}

export default function WishCard({ index, value, onChange, error, textRef }: Props) {
  const uid = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText
  const linkOk = /^https?:\/\/\S+\.\S+/.test(value.link)

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    const room = MAX_FOTOS - value.fotos.length
    const picked = Array.from(files).slice(0, room)
    const added: FotoLocal[] = []
    for (const f of picked) {
      const blob = await compressImage(f)
      added.push({ id: crypto.randomUUID(), url: URL.createObjectURL(blob), blob })
    }
    onChange({ ...value, fotos: [...value.fotos, ...added] })
    setBusy(false)
    if (fileRef.current) fileRef.current.value = ''
  }

  function removeFoto(id: string) {
    const f = value.fotos.find((x) => x.id === id)
    if (f?.blob) URL.revokeObjectURL(f.url)
    onChange({ ...value, fotos: value.fotos.filter((x) => x.id !== id) })
  }

  async function paste() {
    try {
      const txt = await navigator.clipboard.readText()
      if (txt) onChange({ ...value, link: normalizeLink(txt) })
    } catch {
      /* el usuario negó el permiso: no pasa nada, puede pegar a mano */
    }
  }

  const optional = index > 0

  return (
    <fieldset className={`wish ${error ? 'has-error' : ''}`}>
      <legend className="wish__legend">
        <span className="wish__num" aria-hidden>
          {index + 1}
        </span>
        <span>
          Deseo {index + 1}
          {optional && <span className="wish__opt"> (opcional)</span>}
        </span>
      </legend>

      <div className="field">
        <label className="field__label" htmlFor={`${uid}-t`}>
          ¿Qué te gustaría recibir?
        </label>
        <textarea
          id={`${uid}-t`}
          ref={textRef}
          className="input input--area"
          rows={3}
          placeholder={EJEMPLOS[index]}
          value={value.texto}
          onChange={(e) => onChange({ ...value, texto: e.target.value })}
          aria-invalid={!!error}
          aria-describedby={error ? `${uid}-e` : undefined}
        />
        {error && (
          <p className="field__error" id={`${uid}-e`} role="alert">
            {error}
          </p>
        )}
      </div>

      <div className="field">
        <span className="field__label" id={`${uid}-fl`}>
          Foto <span className="field__muted">(opcional)</span>
        </span>
        <p className="field__hint">Una foto del regalo o una captura de pantalla.</p>
        {value.fotos.length > 0 && (
          <ul className="thumbs" aria-labelledby={`${uid}-fl`}>
            {value.fotos.map((f, i) => (
              <li key={f.id} className="thumb">
                <img src={f.url} alt={`Foto ${i + 1} del deseo ${index + 1}`} />
                <button
                  type="button"
                  className="thumb__remove"
                  onClick={() => removeFoto(f.id)}
                  aria-label={`Quitar foto ${i + 1}`}
                >
                  <IconX size={20} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {value.fotos.length < MAX_FOTOS && (
          <>
            <input
              ref={fileRef}
              id={`${uid}-f`}
              className="sr-only"
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => onFiles(e.target.files)}
            />
            <label htmlFor={`${uid}-f`} className={`btn btn--soft btn--block ${busy ? 'is-busy' : ''}`}>
              {busy ? <Spinner /> : <IconCamera />}
              {busy ? 'Preparando foto…' : value.fotos.length ? 'Agregar otra foto' : 'Agregar foto'}
            </label>
          </>
        )}
      </div>

      <div className="field">
        <label className="field__label" htmlFor={`${uid}-l`}>
          Enlace de internet <span className="field__muted">(opcional)</span>
        </label>
        <p className="field__hint">Si lo viste en una tienda en línea, pega aquí el enlace.</p>
        <div className="link-row">
          <div className="input-icon">
            <IconLink className="input-icon__icon" />
            <input
              id={`${uid}-l`}
              className="input"
              type="text"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              placeholder="https://…"
              value={value.link}
              onChange={(e) => onChange({ ...value, link: e.target.value })}
              onBlur={(e) => onChange({ ...value, link: normalizeLink(e.target.value) })}
            />
          </div>
          {canPaste && !value.link && (
            <button type="button" className="btn btn--soft link-row__paste" onClick={paste}>
              <IconClipboard size={22} />
              Pegar
            </button>
          )}
          {value.link && (
            <button
              type="button"
              className="btn btn--ghost link-row__paste"
              onClick={() => onChange({ ...value, link: '' })}
              aria-label="Borrar enlace"
            >
              <IconX size={22} />
            </button>
          )}
        </div>
        {linkOk && (
          <a className="link-chip" href={value.link} target="_blank" rel="noreferrer">
            <IconLink size={18} /> Revisar: {prettyHost(value.link)}
          </a>
        )}
      </div>
    </fieldset>
  )
}
