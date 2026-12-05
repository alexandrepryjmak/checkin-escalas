// Envio dos avisos no celular. Sem dependência de Supabase nem da biblioteca de push: a função Netlify
// (netlify/functions/enviar-avisos.ts) liga esta lógica ao banco real e ao serviço de push.
import { createHash, timingSafeEqual } from 'node:crypto'
import { partesLocais } from '../shared/escala'
import { selecionarAvisos, type AvisoDevido, type ItemAviso } from '../shared/avisos'
import type { Regras } from '../shared/regras'

/** Item candidato a aviso, com o que a notificação precisa. Nunca traz coordenadas nem outras pessoas. */
export type CandidatoAviso = ItemAviso & {
  usuarioId: string | null
  vinculoAtivo: boolean
  igrejaAtiva: boolean
  eventoNome: string
  localNome: string
  fuso: string
}

export type Inscricao = { endpoint: string; chaves: { p256dh: string; auth: string } }

/** Porta do banco do notificador (chave de serviço). bancoAvisosSupabase é a real; bancoAvisosMemoria serve aos testes. */
export interface BancoAvisos {
  /** Itens que ainda podem ter aviso: terminam em `desde` ou depois e começam até `ate`. */
  carregarCandidatos(desde: Date, ate: Date): Promise<CandidatoAviso[]>
  /** Regras das igrejas pedidas; igreja sem regras gravadas fica de fora (vale o padrão). */
  carregarRegras(igrejaIds: string[]): Promise<Map<string, Regras>>
  /** Reivindica o aviso de forma atômica: grava a marca só se ainda estava vazia. Devolve se foi esta chamada que ganhou. */
  reivindicar(itemId: string, tipo: 'entrada' | 'saida', em: Date): Promise<boolean>
  listarInscricoes(usuarioId: string): Promise<Inscricao[]>
  removerInscricao(endpoint: string): Promise<void>
}

export type ResultadoPush = { ok: true } | { ok: false; status: number | null }
/** Envia uma carga já em texto JSON a uma inscrição. Não lança para falha do serviço de push: devolve o status. */
export type EnviarPush = (inscricao: Inscricao, carga: string) => Promise<ResultadoPush>

export type ResumoAvisos = { enviados: number; falhas: number; inscricoes_removidas: number }
export type CargaAviso = { titulo: string; corpo: string; url: string }

/** Margem de busca: itens que começam até 24 h adiante entram no cálculo (avisos e janelas são de minutos). */
const HORIZONTE_MS = 24 * 3600_000
/** O aviso de saída vale até 60 min depois do fim; uma hora de folga na leitura cobre isso. */
const FOLGA_FIM_MS = 3600_000

function horaLocal(d: Date, fuso: string): string {
  try {
    return partesLocais(d, fuso).hora
  } catch {
    return partesLocais(d, 'America/Sao_Paulo').hora
  }
}

/** Texto da notificação. Só evento, local e hora; a hora segue o fuso da igreja. */
export function montarCarga(c: CandidatoAviso, tipo: 'entrada' | 'saida'): CargaAviso {
  const url = `/?item=${encodeURIComponent(c.id)}&acao=${tipo}`
  if (tipo === 'entrada') {
    return {
      titulo: 'Hora do check-in',
      corpo: `${c.eventoNome} em ${c.localNome}, às ${horaLocal(c.inicio, c.fuso)}. Toque para confirmar sua presença.`,
      url,
    }
  }
  return { titulo: 'Hora do check-out', corpo: `${c.eventoNome} em ${c.localNome}. Toque para confirmar sua saída.`, url }
}

/** Manda um aviso devido a todos os aparelhos da pessoa. Falha de um aparelho não para os outros. */
async function enviarUm(banco: BancoAvisos, enviar: EnviarPush, c: CandidatoAviso, tipo: 'entrada' | 'saida', resumo: ResumoAvisos) {
  const inscricoes = await banco.listarInscricoes(c.usuarioId!)
  const carga = JSON.stringify(montarCarga(c, tipo))
  await Promise.all(
    inscricoes.map(async (inscricao) => {
      let r: ResultadoPush
      try {
        r = await enviar(inscricao, carga)
      } catch {
        r = { ok: false, status: null }
      }
      if (r.ok) {
        resumo.enviados++
      } else if (r.status === 404 || r.status === 410) {
        // o aparelho não existe mais: apagar evita insistir em endpoint morto
        await banco.removerInscricao(inscricao.endpoint)
        resumo.inscricoes_removidas++
      } else {
        resumo.falhas++
      }
    }),
  )
}

/**
 * Uma rodada do notificador. Cada aviso é reivindicado no banco antes do envio, então duas rodadas
 * sobrepostas nunca mandam o mesmo aviso duas vezes. Quem não tem aparelho cadastrado é pulado (o aviso
 * fica reivindicado; a pessoa ainda pode abrir o app). Não registra nada pessoal.
 */
export async function enviarAvisos(banco: BancoAvisos, enviar: EnviarPush, agora: Date): Promise<ResumoAvisos> {
  const resumo: ResumoAvisos = { enviados: 0, falhas: 0, inscricoes_removidas: 0 }
  const todos = await banco.carregarCandidatos(new Date(agora.getTime() - FOLGA_FIM_MS), new Date(agora.getTime() + HORIZONTE_MS))
  const candidatos = todos.filter((c) => c.usuarioId !== null && c.vinculoAtivo && c.igrejaAtiva)
  if (candidatos.length === 0) return resumo

  // igreja sem regras gravadas fica fora do mapa e selecionarAvisos usa o padrão
  const regrasPorIgreja = await banco.carregarRegras([...new Set(candidatos.map((c) => c.igrejaId))])
  const porId = new Map(candidatos.map((c) => [c.id, c]))
  const devidos: AvisoDevido[] = selecionarAvisos(agora, candidatos, regrasPorIgreja)

  for (const aviso of devidos) {
    const c = porId.get(aviso.itemId)!
    try {
      if (!(await banco.reivindicar(aviso.itemId, aviso.tipo, agora))) continue
      await enviarUm(banco, enviar, c, aviso.tipo, resumo)
    } catch {
      resumo.falhas++
    }
  }
  return resumo
}

const json = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })

/** Comparação em tempo constante: compara os resumos SHA-256, que têm sempre o mesmo tamanho. */
function segredoConfere(recebido: string, esperado: string): boolean {
  const a = createHash('sha256').update(recebido).digest()
  const b = createHash('sha256').update(esperado).digest()
  return timingSafeEqual(a, b)
}

/** O pedido traz o segredo certo? Sem segredo configurado, nunca. */
export function autorizado(req: Request, segredo: string | undefined): boolean {
  return !!segredo && segredoConfere(req.headers.get('x-avisos-segredo') ?? '', segredo)
}

/** Tudo o que a função HTTP faz: confere o segredo, o método e roda uma rodada. A resposta só tem contagens. */
export async function tratarPedidoAvisos(
  req: Request,
  deps: { banco: BancoAvisos; enviar: EnviarPush; agora: () => Date; segredo: string | undefined },
): Promise<Response> {
  if (!autorizado(req, deps.segredo)) return json(401, { erro: 'nao_autorizado' })
  if (req.method !== 'POST') return json(405, { erro: 'metodo_nao_permitido' })
  return json(200, await enviarAvisos(deps.banco, deps.enviar, deps.agora()))
}
