// Aviso de teste: a pessoa toca em "Enviar aviso de teste" e recebe um push só nos próprios aparelhos.
// Sem dependência de Supabase nem da biblioteca de push: netlify/functions/aviso-teste.ts liga esta lógica
// ao token do pedido, ao banco real e ao serviço de push.
import type { Autenticador } from './checkin'
import type { BancoAvisos, CargaAviso, EnviarPush } from './avisos'
import { ttlDoAviso } from './avisos'

export const CARGA_TESTE: CargaAviso = {
  titulo: 'Aviso de teste',
  corpo: 'Os avisos estão funcionando neste aparelho.',
  url: '/',
  tag: 'teste',
}

type PortaInscricoes = Pick<BancoAvisos, 'listarInscricoes' | 'removerInscricao'>
type PortaAvisoTeste = PortaInscricoes & Pick<BancoAvisos, 'marcarAvisoTeste'>

/** Manda o aviso de teste a todos os aparelhos do usuário. Devolve quantos receberam. */
export async function enviarAvisoTeste(banco: PortaInscricoes, enviar: EnviarPush, usuarioId: string): Promise<{ aparelhos: number }> {
  const inscricoes = await banco.listarInscricoes(usuarioId)
  const texto = JSON.stringify(CARGA_TESTE)
  let aparelhos = 0
  await Promise.all(
    inscricoes.map(async (inscricao) => {
      try {
        const r = await enviar(inscricao, texto, { ttl: ttlDoAviso('entrada') })
        if (r.ok) aparelhos++
        else if (r.status === 404 || r.status === 410) await banco.removerInscricao(inscricao.endpoint)
      } catch {
        // um aparelho com falha não impede os outros
      }
    }),
  )
  return { aparelhos }
}

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })

/**
 * Tudo o que a função HTTP faz: método, token, intervalo mínimo de 30 s por pessoa e o envio. O usuário vem
 * só do token, nunca do corpo. Antes do intervalo responde 429 com quantos segundos faltam, sem enviar nada.
 */
export async function tratarPedidoAvisoTeste(
  req: Request,
  deps: { banco: PortaAvisoTeste; enviar: EnviarPush; autenticar: Autenticador; agora: () => Date },
): Promise<Response> {
  if (req.method !== 'POST') return json(405, { erro: 'metodo_nao_permitido' })
  let usuarioId: string
  try {
    usuarioId = (await deps.autenticar(req)).usuarioId
  } catch {
    return json(401, { erro: 'nao_autenticado' })
  }
  const segundos = await deps.banco.marcarAvisoTeste(usuarioId, deps.agora())
  if (segundos > 0) return json(429, { erro: 'aguarde', segundos })
  return json(200, await enviarAvisoTeste(deps.banco, deps.enviar, usuarioId))
}
