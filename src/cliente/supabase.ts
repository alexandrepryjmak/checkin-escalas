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

let clienteUnico: ClienteCheckin | null = null

/** Cliente compartilhado pelo app (um só, para a sessão de login ser a mesma em todo lugar). */
export function obterCliente(): ClienteCheckin {
  clienteUnico ??= criarCliente()
  return clienteUnico
}
