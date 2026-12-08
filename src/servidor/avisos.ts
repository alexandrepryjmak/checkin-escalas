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
  /** Função da pessoa nesta escala (0015), quando houver: entra no aviso de escalado. */
  funcaoNome?: string | null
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
  /**
   * De quem é cada item (usuário do vínculo; nulo sem conta). Consulta leve, sem os detalhes: serve para cortar a
   * rodada sem separar os escalados de uma mesma pessoa.
   */
  usuariosDosItens(itemIds: string[]): Promise<Map<string, string | null>>
  /** Reivindica vários itens numa ida só (os escalados de uma pessoa). Devolve os ids que esta chamada ganhou. */
  reivindicarVarios(itemIds: string[], tipo: TipoAvisoPessoal, em: Date): Promise<string[]>
  /**
   * Marca o resumo do grupo como enviado (resumos_lider, único por evento, ministério e início). Chamada só
   * depois do envio: devolve falso se outra rodada já marcou.
   */
  reivindicarResumo(grupo: GrupoResumo, em: Date): Promise<boolean>
  carregarResumo(grupo: GrupoResumo): Promise<DadosResumo>
  listarInscricoes(usuarioId: string): Promise<Inscricao[]>
  removerInscricao(endpoint: string): Promise<void>
  /**
   * Aviso de teste: no máximo um a cada 30 s por pessoa (checkin.marcar_aviso_teste). Devolve quantos segundos
   * faltam; 0 quer dizer liberado, e o teste já fica marcado.
   */
  marcarAvisoTeste(usuarioId: string, agora: Date): Promise<number>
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

/** " Função: Vocal." quando o item tem função; vazio quando não tem. */
const textoFuncao = (c: Pick<CandidatoAviso, 'funcaoNome'>) => (c.funcaoNome ? ` Função: ${c.funcaoNome}.` : '')

/** Texto da notificação pessoal. Só evento, local, dia e hora; a hora segue o fuso da igreja. */
export function montarCarga(c: CandidatoAviso, tipo: TipoAvisoPessoal, agora: Date): CargaAviso {
  const tag = `${tipo}:${c.id}`
  const item = encodeURIComponent(c.id)
  switch (tipo) {
    case 'escalado':
      return {
        titulo: c.escalaAlterada ? 'Sua escala mudou' : 'Você foi escalado',
        corpo: `${c.eventoNome} em ${c.localNome}, ${diaEHora(c.inicio, c.fuso)}.${textoFuncao(c)}`,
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
    corpo: `A mais próxima: ${proximo.eventoNome} em ${proximo.localNome}, ${diaEHora(proximo.inicio, proximo.fuso)}.${textoFuncao(proximo)}`,
    url: `/?item=${encodeURIComponent(proximo.id)}`,
    tag: `escalado:${proximo.id}`,
  }
}

/** Quantos nomes o resumo do líder mostra antes de "e mais K". */
export const MAX_NOMES_RESUMO = 5

/**
 * "<evento>, <ministério>: N de M confirmaram a chegada. Sem confirmação: nomes" (até 5 nomes, depois "e mais K").
 * O plano dizia "Falta confirmar"; o vocabulário de chegada não usa "falta" (decisão do controlador, 08/12/2026).
 */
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
    corpo += ` Sem confirmação: ${lista}`
  }
  return { titulo: 'Quem já chegou', corpo, url: '/painel', tag: `resumo_lider:${chaveResumo(grupo.eventoId, grupo.ministerioId, grupo.inicio)}:${itemId}` }
}

/** Manda uma carga a todos os aparelhos de um usuário. Falha de um aparelho não para os outros. Devolve quantos receberam. */
async function enviarParaUsuario(banco: BancoAvisos, enviar: EnviarPush, usuarioId: string, carga: CargaAviso, ttl: number, resumo: ResumoAvisos): Promise<number> {
  const inscricoes = await banco.listarInscricoes(usuarioId)
  return enviarParaInscricoes(banco, enviar, inscricoes, carga, ttl, resumo)
}

async function enviarParaInscricoes(banco: BancoAvisos, enviar: EnviarPush, inscricoes: Inscricao[], carga: CargaAviso, ttl: number, resumo: ResumoAvisos): Promise<number> {
  const texto = JSON.stringify(carga)
  let receberam = 0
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
        receberam++
      } else if (r.status === 404 || r.status === 410) {
        // o aparelho não existe mais: apagar evita insistir em endpoint morto
        await banco.removerInscricao(inscricao.endpoint)
        resumo.inscricoes_removidas++
      } else {
        resumo.falhas++
      }
    }),
  )
  return receberam
}

/** Envios simultâneos por rodada. */
export const PARALELOS_POR_RODADA = 5
/**
 * Tempo que a rodada pode gastar começando trabalho novo. A função síncrona da Netlify tem 10 s: o que não
 * começou até aqui fica para o próximo tique, sem marca (a seleção do banco devolve de novo).
 */
export const ORCAMENTO_RODADA_MS = 7000

/** Ordem de envio: primeiro o que é da hora, depois o que pode esperar. */
const PRIORIDADE: Record<TipoAviso, number> = { entrada: 0, reforco: 0, saida: 0, resumo_lider: 0, vespera: 1, escalado: 2 }

/**
 * Teto de avisos por rodada. A lista é ordenada por prioridade e cortada antes de carregar os detalhes, para a
 * leitura não gastar o orçamento: o que fica de fora não é marcado e sai no tique seguinte.
 */
export const MAX_AVISOS_POR_RODADA = 300

export type OpcoesRodada = {
  maxAvisos?: number
  paralelos?: number
  orcamentoMs?: number
  /** Relógio em ms para o orçamento (os testes trocam por um relógio falso). */
  relogio?: () => number
}

/** Roda as tarefas na ordem dada, com no máximo `paralelos` ao mesmo tempo, enquanto `podeComecar` deixar. */
async function executarComLimite(tarefas: (() => Promise<void>)[], paralelos: number, podeComecar: () => boolean): Promise<void> {
  let proxima = 0
  const trabalhador = async () => {
    while (proxima < tarefas.length && podeComecar()) {
      const tarefa = tarefas[proxima++]
      await tarefa()
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(paralelos, tarefas.length)) }, trabalhador))
}

/**
 * Uma rodada do notificador. Cada aviso pessoal é reivindicado no banco logo antes do envio (duas rodadas
 * sobrepostas nunca mandam o mesmo aviso duas vezes); os escalados de uma pessoa são reivindicados juntos,
 * numa ida só, e mandados num aviso agrupado em seguida. O resumo do líder só é marcado depois de chegar a
 * pelo menos um destinatário, ou quando ninguém tem aviso ativo. A rodada manda primeiro o que é da hora
 * (entrada, reforço, saída, resumo), depois véspera e escalado, com paralelismo limitado e um orçamento de
 * tempo: o que não começou fica para o próximo tique, sem marca. Quem não tem aparelho é pulado (o aviso
 * pessoal fica reivindicado; a pessoa ainda pode abrir o app). Não registra nada pessoal.
 */
export async function enviarAvisos(banco: BancoAvisos, enviar: EnviarPush, agora: Date, opcoes: OpcoesRodada = {}): Promise<ResumoAvisos> {
  const relogio = opcoes.relogio ?? Date.now
  const inicioRodada = relogio()
  const orcamento = opcoes.orcamentoMs ?? ORCAMENTO_RODADA_MS
  const podeComecar = () => relogio() - inicioRodada < orcamento

  const resumo: ResumoAvisos = { enviados: 0, falhas: 0, inscricoes_removidas: 0 }
  const todos: AvisoDevido[] = await banco.listarDevidos(agora)
  if (todos.length === 0) return resumo
  const devidos = await cortarRodada(banco, todos, opcoes.maxAvisos ?? MAX_AVISOS_POR_RODADA)

  const detalhes = await banco.carregarDetalhes([...new Set(devidos.map((d) => d.itemId))])
  const porId = new Map(detalhes.filter((c) => c.vinculoAtivo && c.igrejaAtiva).map((c) => [c.id, c]))

  const tarefas: { prioridade: number; ordem: number; rodar: () => Promise<void> }[] = []
  const escaladosPorUsuario = new Map<string, CandidatoAviso[]>()
  const protegida = (rodar: () => Promise<void>) => async () => {
    try {
      await rodar()
    } catch {
      resumo.falhas++
    }
  }

  for (const aviso of devidos) {
    const c = porId.get(aviso.itemId)
    if (!c) continue
    if (aviso.tipo === 'resumo_lider') {
      tarefas.push({ prioridade: PRIORIDADE.resumo_lider, ordem: tarefas.length, rodar: protegida(() => enviarResumo(banco, enviar, c, agora, resumo)) })
      continue
    }
    if (c.usuarioId === null) continue
    if (aviso.tipo === 'escalado') {
      escaladosPorUsuario.set(c.usuarioId, [...(escaladosPorUsuario.get(c.usuarioId) ?? []), c])
      continue
    }
    const tipo = aviso.tipo
    const usuarioId = c.usuarioId
    tarefas.push({
      prioridade: PRIORIDADE[tipo],
      ordem: tarefas.length,
      rodar: protegida(async () => {
        if (!(await banco.reivindicar(c.id, tipo, agora))) return
        await enviarParaUsuario(banco, enviar, usuarioId, montarCarga(c, tipo, agora), ttlDoAviso(tipo), resumo)
      }),
    })
  }

  for (const [usuarioId, itens] of escaladosPorUsuario) {
    tarefas.push({
      prioridade: PRIORIDADE.escalado,
      ordem: tarefas.length,
      rodar: protegida(async () => {
        // uma ida só ao banco: ou a pessoa fica com todos os itens marcados e recebe o aviso, ou nada muda
        const ganhos = new Set(await banco.reivindicarVarios(itens.map((i) => i.id), 'escalado', agora))
        const meus = itens.filter((i) => ganhos.has(i.id))
        if (meus.length === 0) return
        const carga = meus.length === 1 ? montarCarga(meus[0], 'escalado', agora) : montarCargaEscaladoAgrupado(meus)
        await enviarParaUsuario(banco, enviar, usuarioId, carga, ttlDoAviso('escalado'), resumo)
      }),
    })
  }

  tarefas.sort((a, b) => a.prioridade - b.prioridade || a.ordem - b.ordem)
  await executarComLimite(tarefas.map((t) => t.rodar), opcoes.paralelos ?? PARALELOS_POR_RODADA, podeComecar)
  return resumo
}

/**
 * Ordena os devidos por prioridade (da hora, depois véspera, depois escalado) e fica com no máximo `teto`.
 * Os escalados entram por pessoa, inteiros: se os de uma pessoa não cabem, ficam todos para o próximo tique
 * (a não ser que ela seja a primeira da rodada, e então entram todos). Só consulta de quem é cada escalado
 * quando sobra lugar para eles.
 */
async function cortarRodada(banco: BancoAvisos, devidos: AvisoDevido[], teto: number): Promise<AvisoDevido[]> {
  const ordenados = devidos.map((d, i) => ({ d, i })).sort((a, b) => PRIORIDADE[a.d.tipo] - PRIORIDADE[b.d.tipo] || a.i - b.i).map((x) => x.d)
  const escalados = ordenados.filter((d) => d.tipo === 'escalado')
  const selecionados = ordenados.filter((d) => d.tipo !== 'escalado').slice(0, teto)
  let lugares = teto - selecionados.length
  if (lugares <= 0 || escalados.length === 0) return selecionados

  const donos = await banco.usuariosDosItens([...new Set(escalados.map((d) => d.itemId))])
  const grupos = new Map<string, AvisoDevido[]>()
  for (const d of escalados) {
    // item sem dono conhecido fica sozinho (a rodada o descarta depois, como antes)
    const chave = donos.get(d.itemId) ?? `item:${d.itemId}`
    grupos.set(chave, [...(grupos.get(chave) ?? []), d])
  }
  for (const grupo of grupos.values()) {
    if (grupo.length > lugares && selecionados.length > 0) break
    selecionados.push(...grupo)
    lugares -= grupo.length
    if (lugares <= 0) break
  }
  return selecionados
}

/** Resumo do líder: carrega, envia e só então marca (ou marca direto quando ninguém tem aviso ativo). */
async function enviarResumo(banco: BancoAvisos, enviar: EnviarPush, c: CandidatoAviso, agora: Date, resumo: ResumoAvisos): Promise<void> {
  const grupo: GrupoResumo = { igrejaId: c.igrejaId, eventoId: c.eventoId, ministerioId: c.ministerioId, inicio: c.inicio }
  const dados = await banco.carregarResumo(grupo)
  const carga = montarCargaResumo(dados, grupo, c.id)
  const porUsuario = await Promise.all([...new Set(dados.destinatarios)].map((u) => banco.listarInscricoes(u)))
  const inscricoes = porUsuario.flat()
  if (inscricoes.length === 0) {
    await banco.reivindicarResumo(grupo, agora)
    return
  }
  const receberam = await enviarParaInscricoes(banco, enviar, inscricoes, carga, ttlDoAviso('resumo_lider'), resumo)
  if (receberam > 0) await banco.reivindicarResumo(grupo, agora)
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
