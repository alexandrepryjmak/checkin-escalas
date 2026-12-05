import { createClient } from '@supabase/supabase-js'
import { urlSupabase } from './bancoSupabase'

/**
 * Lê "Authorization: Bearer <jwt>" e valida o token com o Supabase (chave anônima).
 * O id do usuário vem só daqui, nunca do corpo do pedido. Falha com Error('nao_autenticado').
 */
export async function autenticar(req: Request): Promise<{ usuarioId: string; email: string }> {
  const cabecalho = req.headers.get('Authorization') ?? ''
  const m = /^Bearer\s+(\S+)$/i.exec(cabecalho)
  if (!m) throw new Error('nao_autenticado')
  const chaveAnonima = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!chaveAnonima) throw new Error('Variável de ambiente ausente: SUPABASE_ANON_KEY')
  const cliente = createClient(urlSupabase(), chaveAnonima, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await cliente.auth.getUser(m[1])
  if (error || !data.user) throw new Error('nao_autenticado')
  return { usuarioId: data.user.id, email: data.user.email ?? '' }
}
