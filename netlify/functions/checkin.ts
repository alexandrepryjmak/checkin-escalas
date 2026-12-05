// POST /.netlify/functions/checkin: única porta de gravação de check-in e check-out.
// Fina de propósito: a regra mora em src/servidor/checkin.ts, testada com banco em memória.
import { autenticar } from '../../src/servidor/auth'
import { criarBancoSupabase } from '../../src/servidor/bancoSupabase'
import { tratarPedido } from '../../src/servidor/checkin'

export default async (req: Request): Promise<Response> => {
  try {
    return await tratarPedido(req, { banco: criarBancoSupabase(), autenticar, agora: () => new Date() })
  } catch (e) {
    console.error('checkin: falha inesperada', e instanceof Error ? e.message : e)
    return new Response(JSON.stringify({ erro: 'falha_interna' }), { status: 500, headers: { 'Content-Type': 'application/json; charset=utf-8' } })
  }
}
