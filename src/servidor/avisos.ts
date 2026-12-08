// Envio dos avisos no celular. Sem dependência de Supabase nem da biblioteca de push: a função Netlify
// (netlify/functions/enviar-avisos.ts) liga esta lógica ao banco real e ao serviço de push.
import { createHash, timingSafeEqual } from 'node:crypto'
import { partesLocais } from '../shared/escala'
import { chaveResumo, type AvisoDevido, type ItemAviso, type TipoAviso, type TipoAvisoPessoal } from '../shared/avisos'
import type { SituacaoEntrada } from '../shared/tipos'

/** Item candidato a aviso, com o que a notificação precisa. Nunca traz coordenadas nem outras pessoas. */
export type CandidatoAviso = ItemAviso & {
  usuarioId: string | null
  vinculoAtivo: boolean
  igrejaAtiva: boolean
  eventoNome: string
  localNome: string
  /** Horário ou local mudou depois de criado (texto "Sua escala mudou"). */
  escalaAlterada: boolean
  /** Antecedência do aviso de chegada da igreja (regras_igreja.aviso_min), lida a cada rodada. */
  avisoMin: number
}

export type Inscricao = { endpoint: string; chaves: { p256dh: string; auth: string } }

/** Grupo do resumo do líder: um evento, um ministério, um início. */
export type GrupoResumo = { igrejaId: string; eventoId: string; ministerioId: string; inicio: Date }

/** O que o resumo do líder mostra e para quem vai. Só nomes e situação de chegada, nunca coordenadas. */
export type DadosResumo = {
  eventoNome: string
  ministerioNome: string
  /** Pessoas do grupo com vínculo ativo, com ou sem conta. */
  pessoas: { nome: string; entrada: SituacaoEntrada }[]
  /** Usuários que recebem: líderes do ministério e administradores da igreja, com vínculo ativo. */
  destinatarios: string[]
}

/** Porta do banco do notificador (chave de serviço). bancoAvisosSupabase é a real; bancoAvisosMemoria serve aos testes. */
export interface BancoAvisos {
  /**
   * Avisos devidos em `agora`, decididos pelo banco (função avisos_a_enviar, a mesma que o tique usa para
   * decidir se chama a função). Em memória, quem decide é selecionarAvisos (src/shared/avisos.ts): as duas
   * regras são gêmeas e se mantêm juntas.
   */
  listarDevidos(agora: Date): Promise<AvisoDevido[]>
  /** Detalhes dos itens pedidos (evento, local, pessoa, fuso). Item que sumiu fica de fora. */
  carregarDetalhes(itemIds: string[]): Promise<CandidatoAviso[]>
  /** Reivindica o aviso de forma atômica: grava a marca só se ainda estava vazia. Devolve se foi esta chamada que ganhou. */
  reivindicar(itemId: string, tipo: TipoAvisoPessoal, em: Date): Promise<boolean>
  /** Reivindica o resumo do grupo (resumos_lider, único por evento, ministério e início). */
  reivindicarResumo(grupo: GrupoResumo, em: Date): Promise<boolean>
  carregarResumo(grupo: GrupoResumo): Promise<DadosResumo>
  listarInscricoes(usuarioId: string): Promise<Inscricao[]>
  removerInscricao(endpoint: string): Promise<void>
}

export type ResultadoPush = { ok: true } | { ok: false; status: number | null }
/** Envia uma carga já em texto JSON a uma inscrição. Não lança para falha do serviço de push: devolve o status. */
export type EnviarPush = (inscricao: Inscricao, carga: string, opcoes: { ttl: number }) => Promise<ResultadoPush>

export type ResumoAvisos = { enviados: number; falhas: number; inscricoes_removidas: number }
export type CargaAviso = { titulo: string; corpo: string; url: string; tag: string }

/**
 * Quanto tempo o serviço de push guarda o aviso se o aparelho estiver sem rede: 15 min para o que é da hora
 * (entrada, reforço, saída, resumo), 12 h para o que pode esperar (escalado, véspera).
 */
export function ttlDoAviso(tipo: TipoAviso): number {
  return tipo === 'escalado' || tipo === 'vespera' ? 43_200 : 900
}

function partes(d: Date, fuso: string): { data: string; hora: string } {
  try {
    return partesLocais(d, fuso)
  } catch {
    return partesLocais(d, 'America/Sao_Paulo')
  }
}
const horaLocal = (d: Date, fuso: string) => partes(d, fuso).hora
/** "13/12 às 19:00" no relógio da igreja. */
function diaEHora(d: Date, fuso: string): string {
  const p = partes(d, fuso)
  const [, mes, dia] = p.data.split('-')
  return `${dia}/${mes} às ${p.hora}`
}

/**
 * Folga para o aviso ainda contar como "no horário": a rotina roda a cada minuto e a chamada à função leva
 * alguns segundos. Passou disso, o aviso saiu atrasado e o título não promete quantos minutos faltam.
 */
export const FOLGA_AVISO_NO_HORARIO_MS = 2 * 60_000

/** Título do aviso de chegada: quantos minutos faltam, pela antecedência da igreja, ou "está começando" quando saiu tarde. */
export function tituloAvisoChegada(c: Pick<CandidatoAviso, 'inicio' | 'avisoMin'>, agora: Date): string {
  const momentoDoAviso = c.inicio.getTime() - c.avisoMin * 60_000
  const noHorario = c.avisoMin > 0 && agora.getTime() - momentoDoAviso <= FOLGA_AVISO_NO_HORARIO_MS
  if (!noHorario) return 'Sua escala está começando'
  return `Sua escala começa em ${c.avisoMin} ${c.avisoMin === 1 ? 'minuto' : 'minutos'}`
}

/** Texto da notificação pessoal. Só evento, local, dia e hora; a hora segue o fuso da igreja. */
export function montarCarga(c: CandidatoAviso, tipo: TipoAvisoPessoal, agora: Date): CargaAviso {
  const tag = `${tipo}:${c.id}`
  const item = encodeURIComponent(c.id)
  switch (tipo) {
    case 'escalado':
      return {
        titulo: c.escalaAlterada ? 'Sua escala mudou' : 'Você foi escalado',
        corpo: `${c.eventoNome} em ${c.localNome}, ${diaEHora(c.inicio, c.fuso)}.`,
        url: `/?item=${item}`,
        tag,
      }
    case 'vespera':
      return { titulo: 'Sua escala é amanhã', corpo: `${c.eventoNome} em ${c.localNome}, às ${horaLocal(c.inicio, c.fuso)}.`, url: `/?item=${item}`, tag }
    case 'entrada':
      return {
        titulo: tituloAvisoChegada(c, agora),
        corpo: `${c.eventoNome} em ${c.localNome}, às ${horaLocal(c.inicio, c.fuso)}. Toque ao chegar para avisar sua equipe.`,
        url: `/?item=${item}&acao=entrada`,
        tag,
      }
    case 'reforco':
      return {
        titulo: 'Sua escala já começou',
        corpo: `${c.eventoNome} em ${c.localNome}. Se já chegou, toque em Cheguei para avisar sua equipe.`,
        url: `/?item=${item}&acao=entrada`,
        tag,
      }
    case 'saida':
      return { titulo: 'Sua escala terminou', corpo: `${c.eventoNome} em ${c.localNome}. Toque para avisar que está saindo.`, url: `/?item=${item}&acao=saida`, tag }
  }
}

/** Vários itens novos da mesma pessoa de uma vez (escala que repete por semanas): um aviso só, com a data mais próxima. */
export function montarCargaEscaladoAgrupado(itens: CandidatoAviso[]): CargaAviso {
  const ordenados = [...itens].sort((a, b) => a.inicio.getTime() - b.inicio.getTime() || (a.id < b.id ? -1 : 1))
  const proximo = ordenados[0]
  return {
    titulo: `Você foi escalado em ${ordenados.length} datas`,
    corpo: `A mais próxima: ${proximo.eventoNome} em ${proximo.localNome}, ${diaEHora(proximo.inicio, proximo.fuso)}.`,
    url: `/?item=${encodeURIComponent(proximo.id)}`,
    tag: `escalado:${proximo.id}`,
  }
}

/** Quantos nomes o resumo do líder mostra antes de "e mais K". */
export const MAX_NOMES_RESUMO = 5

/** "<evento>, <ministério>: N de M confirmaram a chegada. Falta confirmar: nomes" (até 5 nomes, depois "e mais K"). */
export function montarCargaResumo(d: DadosResumo, grupo: GrupoResumo, itemId: string): CargaAviso {
  const chegaram = d.pessoas.filter((p) => p.entrada === 'presente' || p.entrada === 'atrasado').length
  const faltam = d.pessoas
    .filter((p) => p.entrada !== 'presente' && p.entrada !== 'atrasado')
    .map((p) => p.nome)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
  let corpo = `${d.eventoNome}, ${d.ministerioNome}: ${chegaram} de ${d.pessoas.length} confirmaram a chegada.`
  if (faltam.length > 0) {
    const mostrados = faltam.slice(0, MAX_NOMES_RESUMO)
    const resto = faltam.length - mostrados.length
    const lista = resto > 0 ? `${mostrados.join(', ')} e mais ${resto}` : mostrados.join(', ')
    corpo += ` Falta confirmar: ${lista}`
  }
  return { titulo: 'Quem já chegou', corpo, url: '/painel', tag: `resumo_lider:${chaveResumo(grupo.eventoId, grupo.ministerioId, grupo.inicio)}:${itemId}` }
}

/** Manda uma carga a todos os aparelhos de um usuário. Falha de um aparelho não para os outros. */
async function enviarParaUsuario(banco: BancoAvisos, enviar: EnviarPush, usuarioId: string, carga: CargaAviso, ttl: number, resumo: ResumoAvisos) {
  const inscricoes = await banco.listarInscricoes(usuarioId)
  const texto = JSON.stringify(carga)
  await Promise.all(
    inscricoes.map(async (inscricao) => {
      let r: ResultadoPush
      try {
        r = await enviar(inscricao, texto, { ttl })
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
 * fica reivindicado; a pessoa ainda pode abrir o app). Vários avisos de escalado da mesma pessoa na mesma
 * rodada viram um só. Não registra nada pessoal.
 */
export async function enviarAvisos(banco: BancoAvisos, enviar: EnviarPush, agora: Date): Promise<ResumoAvisos> {
  const resumo: ResumoAvisos = { enviados: 0, falhas: 0, inscricoes_removidas: 0 }
  const devidos: AvisoDevido[] = await banco.listarDevidos(agora)
  if (devidos.length === 0) return resumo

  const detalhes = await banco.carregarDetalhes([...new Set(devidos.map((d) => d.itemId))])
  const porId = new Map(detalhes.filter((c) => c.vinculoAtivo && c.igrejaAtiva).map((c) => [c.id, c]))
  const escaladosPorUsuario = new Map<string, CandidatoAviso[]>()

  for (const aviso of devidos) {
    const c = porId.get(aviso.itemId)
    if (!c) continue
    try {
      if (aviso.tipo === 'resumo_lider') {
        const grupo: GrupoResumo = { igrejaId: c.igrejaId, eventoId: c.eventoId, ministerioId: c.ministerioId, inicio: c.inicio }
        if (!(await banco.reivindicarResumo(grupo, agora))) continue
        const dados = await banco.carregarResumo(grupo)
        const carga = montarCargaResumo(dados, grupo, c.id)
        for (const usuarioId of new Set(dados.destinatarios)) {
          await enviarParaUsuario(banco, enviar, usuarioId, carga, ttlDoAviso('resumo_lider'), resumo)
        }
        continue
      }
      if (c.usuarioId === null) continue
      if (!(await banco.reivindicar(aviso.itemId, aviso.tipo, agora))) continue
      if (aviso.tipo === 'escalado') {
        // junta os da mesma pessoa e manda depois do laço
        escaladosPorUsuario.set(c.usuarioId, [...(escaladosPorUsuario.get(c.usuarioId) ?? []), c])
        continue
      }
      await enviarParaUsuario(banco, enviar, c.usuarioId, montarCarga(c, aviso.tipo, agora), ttlDoAviso(aviso.tipo), resumo)
    } catch {
      resumo.falhas++
    }
  }

  for (const [usuarioId, itens] of escaladosPorUsuario) {
    try {
      const carga = itens.length === 1 ? montarCarga(itens[0], 'escalado', agora) : montarCargaEscaladoAgrupado(itens)
      await enviarParaUsuario(banco, enviar, usuarioId, carga, ttlDoAviso('escalado'), resumo)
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
