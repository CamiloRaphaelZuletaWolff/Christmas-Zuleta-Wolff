import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Carta, CartaInput } from './types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

const TABLE = 'cartas'
const BUCKET = 'fotos'

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null

/** Sin claves de Supabase la app funciona en "modo demo", guardando en este navegador. */
export const isDemo = !supabase

const DEMO_KEY = 'navidad-demo-cartas'

function demoRead(): Carta[] {
  try {
    return JSON.parse(localStorage.getItem(DEMO_KEY) || '[]') as Carta[]
  } catch {
    return []
  }
}
function demoWrite(list: Carta[]) {
  localStorage.setItem(DEMO_KEY, JSON.stringify(list))
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

export async function uploadPhoto(blob: Blob): Promise<string> {
  if (!supabase) return blobToDataUrl(blob)
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg'
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false })
  if (error) throw error
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl
}

export async function saveCarta(input: CartaInput, id?: string | null): Promise<Carta> {
  const row = {
    nombre: input.nombre.trim(),
    apodo: input.apodo.trim() || null,
    deseos: input.deseos,
  }
  const now = new Date().toISOString()

  if (!supabase) {
    const list = demoRead()
    const existing = id ? list.find((c) => c.id === id) : undefined
    const carta: Carta = existing
      ? { ...existing, ...row, updated_at: now }
      : { id: crypto.randomUUID(), created_at: now, updated_at: now, ...row }
    demoWrite([carta, ...list.filter((c) => c.id !== carta.id)])
    return carta
  }

  if (id) {
    const { data, error } = await supabase
      .from(TABLE)
      .update({ ...row, updated_at: now })
      .eq('id', id)
      .select()
      .maybeSingle()
    if (error) throw error
    if (data) return data as Carta
    // Si la carta fue borrada desde el panel, se crea de nuevo.
  }
  const { data, error } = await supabase.from(TABLE).insert(row).select().single()
  if (error) throw error
  return data as Carta
}

export async function getCarta(id: string): Promise<Carta | null> {
  if (!supabase) return demoRead().find((c) => c.id === id) ?? null
  const { data, error } = await supabase.from(TABLE).select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return (data as Carta) ?? null
}

export async function listCartas(): Promise<Carta[]> {
  if (!supabase) return demoRead()
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data as Carta[]) ?? []
}

export async function deleteCarta(carta: Carta): Promise<void> {
  if (!supabase) {
    demoWrite(demoRead().filter((c) => c.id !== carta.id))
    return
  }
  const marker = `/storage/v1/object/public/${BUCKET}/`
  const paths = carta.deseos
    .flatMap((d) => d.fotos)
    .map((u) => (u.includes(marker) ? decodeURIComponent(u.split(marker)[1]) : null))
    .filter((p): p is string => !!p)
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths)
  const { error } = await supabase.from(TABLE).delete().eq('id', carta.id)
  if (error) throw error
}
