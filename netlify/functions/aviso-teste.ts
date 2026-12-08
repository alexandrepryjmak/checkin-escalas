// POST /.netlify/functions/aviso-teste: manda um aviso de teste aos aparelhos de quem está logado.
// Fina de propósito: a regra mora em src/servidor/avisoTeste.ts, testada com banco em memória.
// O usuário vem do token (Authorization: Bearer), como em checkin.ts.
import { autenticar } from '../../src/servidor/auth'
import { tratarPedidoAvisoTeste } from '../../src/servidor/avisoTeste'
import { criarBancoAvisosSupabase } from '../../src/servidor/bancoAvisosSupabase'
import { json } from '../../src/servidor/checkin'
import { criarEnviarPush } from '../../src/servidor/enviarPush'

export default async (req: Request): Promise<Response> => {
  try {
    if (req.method !== 'POST') return json(405, { erro: 'metodo_nao_permitido' })
    // confere o token antes de montar o banco e o serviço de push: sem login, nada é acionado
    let usuario: Awaited<ReturnType<typeof autenticar>>
    try {
      usuario = await autenticar(req)
    } catch {
      return json(401, { erro: 'nao_autenticado' })
    }
    return await tratarPedidoAvisoTeste(req, { banco: criarBancoAvisosSupabase(), enviar: criarEnviarPush(), autenticar: async () => usuario, agora: () => new Date() })
  } catch (e) {
    console.error('aviso-teste: falha inesperada', e instanceof Error ? e.message : e)
    return json(500, { erro: 'falha_interna' })
  }
}
