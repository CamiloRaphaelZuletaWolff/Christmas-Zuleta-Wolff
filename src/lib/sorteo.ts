import { supabase } from './store'
import type { Deseo } from './types'

export type Fase = 'cartas' | 'sorteo'

export type Participante = { id: string; nombre: string; apodo: string | null; visto: boolean }
export type EstadoPublico = { fase: Fase; participantes: Participante[] }

export type { Asignacion } from './draw'
import type { Asignacion } from './draw'
export type EstadoAdmin = { fase: Fase; clave_publica: string; asignaciones: Asignacion[] }

export type Receptor = { nombre: string; apodo: string | null; deseos: Deseo[] }
export type RevelarError = 'clave' | 'ya_visto' | 'cerrado' | 'no_existe' | 'red'

/* ---------------- página pública ---------------- */

export async function estadoPublico(): Promise<EstadoPublico> {
  if (!supabase) return { fase: 'cartas', participantes: [] }
  const { data, error } = await supabase.rpc('estado_publico')
  if (error) throw error
  return data as EstadoPublico
}

export async function revelar(daId: string, clave: string): Promise<{ ok: true; recibe: Receptor } | { ok: false; error: RevelarError }> {
  if (!supabase) return { ok: false, error: 'cerrado' }
  const { data, error } = await supabase.rpc('revelar', { p_da: daId, p_clave: clave })
  if (error) return { ok: false, error: 'red' }
  const r = data as { ok?: boolean; error?: RevelarError; recibe?: Receptor }
  if (r.ok && r.recibe) return { ok: true, recibe: r.recibe }
  return { ok: false, error: r.error ?? 'red' }
}

/** Lo que un teléfono ya descubrió (se guarda ahí para poder verlo otra vez). */
export type MiResultado = { yo: { id: string; nombre: string }; recibe: Receptor; at: string }

/* ---------------- panel ---------------- */

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('sin_supabase')
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data as T
}

export const adminOk = (clave: string) => call<boolean>('admin_ok', { p_clave: clave })
export const adminEstado = (clave: string) => call<EstadoAdmin>('admin_estado', { p_clave: clave })
export const adminGuardarSorteo = (clave: string, asignaciones: Asignacion[]) =>
  call<void>('admin_guardar_sorteo', {
    p_clave: clave,
    p_asignaciones: asignaciones.map(({ da_id, recibe_id, manual }) => ({ da_id, recibe_id, manual })),
  })
export const adminBorrarSorteo = (clave: string) => call<void>('admin_borrar_sorteo', { p_clave: clave })
export const adminSetFase = (clave: string, fase: Fase) => call<void>('admin_set_fase', { p_clave: clave, p_fase: fase })
export const adminDesbloquear = (clave: string, daId: string) =>
  call<void>('admin_desbloquear', { p_clave: clave, p_da: daId })
export const adminSetClaves = (clave: string, publica: string | null, admin: string | null) =>
  call<void>('admin_set_claves', { p_clave: clave, p_publica: publica, p_admin: admin })

export { sortear, validarManuales, type Pareja } from './draw'
