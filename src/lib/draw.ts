// Algoritmo del sorteo, sin dependencias (se puede probar con: node --experimental-strip-types scripts/test-sorteo.ts)

export type Asignacion = { da_id: string; recibe_id: string; manual: boolean; visto_at?: string | null }

export type Pareja = { da_id: string; recibe_id: string }

/** Revisa que las parejas a mano no se contradigan. Devuelve el problema o null. */
export function validarManuales(manuales: Pareja[], ids: string[]): string | null {
  const das = new Set<string>()
  const recibes = new Set<string>()
  for (const p of manuales) {
    if (!p.da_id || !p.recibe_id) return 'Completa las dos personas de cada pareja a mano.'
    if (p.da_id === p.recibe_id) return 'Una persona no puede regalarse a sí misma.'
    if (!ids.includes(p.da_id) || !ids.includes(p.recibe_id)) return 'Alguien de las parejas a mano ya no tiene carta.'
    if (das.has(p.da_id)) return 'Hay una persona que regala dos veces en las parejas a mano.'
    if (recibes.has(p.recibe_id)) return 'Hay una persona que recibe dos veces en las parejas a mano.'
    das.add(p.da_id)
    recibes.add(p.recibe_id)
  }
  return null
}

/**
 * Respeta las parejas a mano y reparte al azar el resto, sin que nadie se
 * regale a sí mismo. Si se puede, evita además que dos personas se regalen
 * mutuamente (A→B y B→A).
 */
export function sortear(ids: string[], manuales: Pareja[]): Asignacion[] {
  if (ids.length < 2) throw new Error('Se necesitan al menos 2 cartas para hacer el sorteo.')
  const problema = validarManuales(manuales, ids)
  if (problema) throw new Error(problema)

  const fijas: Asignacion[] = manuales.map((p) => ({ ...p, manual: true }))
  const das = ids.filter((id) => !manuales.some((m) => m.da_id === id))
  const recibes = ids.filter((id) => !manuales.some((m) => m.recibe_id === id))

  let mejor: Asignacion[] | null = null
  for (let intento = 0; intento < 4000; intento++) {
    const mezcla = shuffle(recibes)
    if (das.some((d, i) => d === mezcla[i])) continue
    const todas = [...fijas, ...das.map((d, i) => ({ da_id: d, recibe_id: mezcla[i], manual: false }))]
    if (!hayMutuas(todas)) return todas
    mejor ??= todas
  }
  if (mejor) return mejor
  throw new Error(
    'Con esas parejas a mano no se puede completar el sorteo (alguien quedaría regalándose a sí mismo). Cambia o quita una pareja a mano.',
  )
}

function hayMutuas(lista: Asignacion[]) {
  const m = new Map(lista.map((a) => [a.da_id, a.recibe_id]))
  return lista.some((a) => m.get(a.recibe_id) === a.da_id && lista.length > 2)
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  const rnd = new Uint32Array(a.length)
  crypto.getRandomValues(rnd)
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd[i] % (i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/* ---------------- corrección a mano del sorteo guardado ---------------- */

/** Fila editable: recibe_id vacío ('') significa "sin asignar". */
export type Fila = { da_id: string; recibe_id: string; manual: boolean }

/**
 * Cambia a quién le regala `daId`. Si otra persona ya tenía a `nuevo`,
 * intercambian: esa persona pasa a regalarle al destino anterior de `daId`.
 * Así nadie queda repetido. Si el intercambio la dejara regalándose a sí
 * misma, queda "sin asignar" para que la elijas tú.
 */
export function cambiarDestino(filas: Fila[], daId: string, nuevo: string): Fila[] {
  const actual = filas.find((f) => f.da_id === daId)
  if (!actual || actual.recibe_id === nuevo) return filas
  const anterior = actual.recibe_id
  return filas.map((f) => {
    if (f.da_id === daId) return { ...f, recibe_id: nuevo, manual: true }
    if (nuevo && f.recibe_id === nuevo) return { ...f, recibe_id: anterior === f.da_id ? '' : anterior, manual: true }
    return f
  })
}

/** Revisa que la corrección sea un sorteo completo y válido. Devuelve el problema o null. */
export function validarCorreccion(filas: Fila[], nombre: (id: string) => string): string | null {
  const sinAsignar = filas.filter((f) => !f.recibe_id)
  if (sinAsignar.length)
    return `Falta elegir a quién le regala: ${sinAsignar.map((f) => nombre(f.da_id)).join(', ')}.`
  const propia = filas.find((f) => f.da_id === f.recibe_id)
  if (propia) return `${nombre(propia.da_id)} no puede regalarse a sí mismo.`
  const vistos = new Set<string>()
  for (const f of filas) {
    if (vistos.has(f.recibe_id)) return `${nombre(f.recibe_id)} recibe dos regalos.`
    vistos.add(f.recibe_id)
  }
  return null
}
