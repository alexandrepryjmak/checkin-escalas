import { createClient } from '@supabase/supabase-js'

export type ClienteCheckin = ReturnType<typeof criarCliente>

/** Todas as tabelas do produto ficam no esquema checkin do banco compartilhado. */
export const ESQUEMA = 'checkin'

export function criarCliente(
  url: string = import.meta.env.VITE_SUPABASE_URL ?? '',
  chave: string = import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
) {
  return createClient(url, chave, { db: { schema: ESQUEMA } })
}
