// POST /.netlify/functions/enviar-avisos: chamada pelo banco (pg_cron + pg_net) quando há aviso a mandar.
// Fina de propósito: a regra mora em src/servidor/avisos.ts, testada com banco em memória.
// Sem o cabeçalho x-avisos-segredo certo, recusa. Não é uma função agendada do Netlify (ver README, seção Avisos).
import { autorizado, tratarPedidoAvisos } from '../../src/servidor/avisos'
import { criarBancoAvisosSupabase } from '../../src/servidor/bancoAvisosSupabase'
import { criarEnviarPush } from '../../src/servidor/enviarPush'

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })

export default async (req: Request): Promise<Response> => {
  try {
    const segredo = process.env.AVISOS_SEGREDO
    if (!segredo) console.error('enviar-avisos: AVISOS_SEGREDO não configurada; todos os pedidos são recusados')
    // recusa antes de montar o banco e o serviço de push: quem não tem o segredo não aciona nada
    if (!autorizado(req, segredo)) return json(401, { erro: 'nao_autorizado' })
    return await tratarPedidoAvisos(req, { banco: criarBancoAvisosSupabase(), enviar: criarEnviarPush(), agora: () => new Date(), segredo })
  } catch (e) {
    console.error('enviar-avisos: falha inesperada', e instanceof Error ? e.message : e)
    return json(500, { erro: 'falha_interna' })
  }
}
