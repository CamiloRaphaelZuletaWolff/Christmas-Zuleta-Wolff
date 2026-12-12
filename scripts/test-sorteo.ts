// Prueba el algoritmo del sorteo: node --experimental-strip-types scripts/test-sorteo.ts
import { sortear, cambiarDestino, validarCorreccion, type Asignacion, type Fila } from '../src/lib/draw.ts'

let fallas = 0
const ok = (cond: boolean, msg: string) => {
  if (!cond) {
    fallas++
    console.log('FALLA:', msg)
  }
}
function valido(ids: string[], r: Asignacion[]) {
  const das = new Set(r.map((a) => a.da_id))
  const recibes = new Set(r.map((a) => a.recibe_id))
  return r.length === ids.length && das.size === ids.length && recibes.size === ids.length && r.every((a) => a.da_id !== a.recibe_id)
}
const gente = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`)

// 1) Al azar puro, muchos tamaños y muchas veces
for (let n = 2; n <= 30; n++) for (let k = 0; k < 200; k++) ok(valido(gente(n), sortear(gente(n), [])), `azar n=${n}`)

// 2) Sin parejas mutuas cuando hay 3 o más
for (let k = 0; k < 500; k++) {
  const r = sortear(gente(6), [])
  const m = new Map(r.map((a) => [a.da_id, a.recibe_id]))
  ok(!r.some((a) => m.get(a.recibe_id) === a.da_id), 'sin mutuas')
}

// 3) Parejas a mano se respetan
for (let k = 0; k < 500; k++) {
  const ids = gente(8)
  const r = sortear(ids, [{ da_id: 'p0', recibe_id: 'p5' }, { da_id: 'p3', recibe_id: 'p1' }])
  ok(valido(ids, r), 'manual válido')
  ok(r.find((a) => a.da_id === 'p0')?.recibe_id === 'p5' && r.find((a) => a.da_id === 'p0')!.manual, 'p0→p5 manual')
  ok(r.find((a) => a.da_id === 'p3')?.recibe_id === 'p1', 'p3→p1')
  ok(r.filter((a) => a.manual).length === 2, 'solo 2 manuales')
}

// 4) Todo a mano
{
  const ids = gente(3)
  const r = sortear(ids, [{ da_id: 'p0', recibe_id: 'p1' }, { da_id: 'p1', recibe_id: 'p2' }, { da_id: 'p2', recibe_id: 'p0' }])
  ok(valido(ids, r), 'todo a mano')
}

// 5) Caso imposible: el único que queda tendría que regalarse a sí mismo
{
  let lanzo = false
  try {
    sortear(gente(3), [{ da_id: 'p0', recibe_id: 'p1' }, { da_id: 'p1', recibe_id: 'p0' }])
  } catch {
    lanzo = true
  }
  ok(lanzo, 'imposible avisa')
}

// 6) Errores de parejas a mano
for (const [m, msg] of [
  [[{ da_id: 'p0', recibe_id: 'p0' }], 'a sí mismo'],
  [[{ da_id: 'p0', recibe_id: 'p1' }, { da_id: 'p0', recibe_id: 'p2' }], 'regala dos veces'],
  [[{ da_id: 'p0', recibe_id: 'p1' }, { da_id: 'p2', recibe_id: 'p1' }], 'recibe dos veces'],
] as const) {
  let lanzo = false
  try {
    sortear(gente(5), [...m])
  } catch {
    lanzo = true
  }
  ok(lanzo, msg)
}

// 7) Reparto uniforme aproximado (n=4: cada quien recibe de cada otro ~1/3 de las veces)
{
  const cuenta = new Map<string, number>()
  for (let k = 0; k < 30000; k++) for (const a of sortear(gente(4), [])) cuenta.set(a.da_id + a.recibe_id, (cuenta.get(a.da_id + a.recibe_id) ?? 0) + 1)
  const v = [...cuenta.values()]
  ok(v.length === 12 && Math.min(...v) > 0.25 * 30000, `uniforme ${v.join(',')}`)
}

// 8) Corrección con intercambio automático
{
  const n = (id: string) => id
  let f: Fila[] = [
    { da_id: 'A', recibe_id: 'B', manual: false },
    { da_id: 'B', recibe_id: 'C', manual: false },
    { da_id: 'C', recibe_id: 'D', manual: false },
    { da_id: 'D', recibe_id: 'A', manual: false },
  ]
  f = cambiarDestino(f, 'A', 'C') // B tenía a C; heredaría a B (a sí mismo), así que queda vacío
  ok(f.find((x) => x.da_id === 'A')!.recibe_id === 'C', 'A→C')
  ok(f.find((x) => x.da_id === 'B')!.recibe_id === '', 'B queda sin asignar (evita regalarse a sí mismo)')
  ok(validarCorreccion(f, n) !== null, 'detecta sin asignar')
  f = cambiarDestino(f, 'B', 'D') // C tenía a D; hereda el vacío de B
  f = cambiarDestino(f, 'C', 'B')
  ok(validarCorreccion(f, n) === null, `corrección válida ${JSON.stringify(f)}`)
  // intercambio simple
  let g: Fila[] = [
    { da_id: 'A', recibe_id: 'B', manual: false },
    { da_id: 'B', recibe_id: 'C', manual: false },
    { da_id: 'C', recibe_id: 'A', manual: false },
    { da_id: 'D', recibe_id: 'E', manual: false },
    { da_id: 'E', recibe_id: 'D', manual: false },
  ]
  g = cambiarDestino(g, 'A', 'D') // E tenía a D → E pasa a B
  ok(g.find((x) => x.da_id === 'E')!.recibe_id === 'B' && validarCorreccion(g, n) === null, 'intercambio simple')
  ok(g.filter((x) => x.manual).length === 2, 'solo cambian 2 filas')
}

console.log(fallas ? `${fallas} fallas` : 'Todas las pruebas pasaron')
process.exit(fallas ? 1 : 0)
