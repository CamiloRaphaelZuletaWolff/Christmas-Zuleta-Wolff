export type Deseo = {
  texto: string
  link: string
  fotos: string[]
}

export type Carta = {
  id: string
  created_at: string
  updated_at: string
  nombre: string
  apodo: string | null
  deseos: Deseo[]
}

export type CartaInput = {
  nombre: string
  apodo: string
  deseos: Deseo[]
}
