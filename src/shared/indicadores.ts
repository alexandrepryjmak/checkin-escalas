// Indicadores do painel e dos relatórios (versão 2). Funções puras: as telas e as exportações só formatam.
//
// Definições (plano da versão 2, Task 3):
// - escalados: itens do período cujo início já passou. Itens futuros ficam fora das contas e entram só em "A acontecer";
// - no horário = presente; depois do início = atrasado; longe do local = fora_do_local (tocou em Cheguei fora do raio
//   e não confirmou depois); sem confirmação = sem_resposta, ou aguardando com a janela de chegada já fechada;
// - quem ainda está dentro da janela, sem nenhum toque, conta em escalados e em "Em andamento";
// - percentual = parte sobre escalados, arredondado sem casas, e "sem dados" quando escalados é zero.
import { partesLocais, somarDias } from './escala'
import { ministeriosAbaixo, type Unidade } from './estrutura'
import { diasNoPeriodo } from './painel'
import type { Regras } from './regras'
import { janelaFechada } from './resumo'
import type { SituacaoEntrada } from './tipos'

export type Categoria = 'no_horario' | 'depois_do_inicio' | 'fora_do_local' | 'sem_confirmacao' | 'em_andamento' | 'a_acontecer'

/** O mínimo de um item de escala que os indicadores usam. */
export type ItemIndicador = {
  inicio: Date
  fim: Date
  entrada: SituacaoEntrada
  vinculoId: string
  ministerioId: string
  eventoId: string
  localId: string
  funcaoId?: string | null
  tipoEscalaId?: string | null
}

export type Indicadores = {
  escalados: number
  noHorario: number
  depoisDoInicio: number
  foraDoLocal: number
  semConfirmacao: number
  emAndamento: number
  aAcontecer: number
}

export const INDICADORES_ZERO: Indicadores = { escalados: 0, noHorario: 0, depoisDoInicio: 0, foraDoLocal: 0, semConfirmacao: 0, emAndamento: 0, aAcontecer: 0 }

/** Rótulos que a pessoa lê. Sem "atraso", "falta", "ausente", "fora do local" nem "sem resposta" (e2e/vocabulario.spec.ts). */
export const ROTULO_CATEGORIA: Record<Categoria, string> = {
  no_horario: 'No horário',
  depois_do_inicio: 'Depois do início',
  fora_do_local: 'Longe do local',
  sem_confirmacao: 'Sem confirmação',
  em_andamento: 'Em andamento',
  a_acontecer: 'A acontecer',
}

/** Em que conta o item entra agora. */
export function categoria(i: Pick<ItemIndicador, 'inicio' | 'fim' | 'entrada'>, regras: Regras, agora: Date): Categoria {
  if (i.inicio.getTime() > agora.getTime()) return 'a_acontecer'
  if (i.entrada === 'presente') return 'no_horario'
  if (i.entrada === 'atrasado') return 'depois_do_inicio'
  if (i.entrada === 'fora_do_local') return 'fora_do_local'
  if (i.entrada === 'sem_resposta') return 'sem_confirmacao'
  return janelaFechada(i, regras, agora) ? 'sem_confirmacao' : 'em_andamento'
}

/** Soma uma categoria ao acumulado (muda `ind`). */
function somar(ind: Indicadores, c: Categoria, n = 1): void {
  if (c === 'a_acontecer') {
    ind.aAcontecer += n
    return
  }
  ind.escalados += n
  if (c === 'no_horario') ind.noHorario += n
  else if (c === 'depois_do_inicio') ind.depoisDoInicio += n
  else if (c === 'fora_do_local') ind.foraDoLocal += n
  else if (c === 'sem_confirmacao') ind.semConfirmacao += n
  else ind.emAndamento += n
}

export function calcularIndicadores(itens: Pick<ItemIndicador, 'inicio' | 'fim' | 'entrada'>[], regras: Regras, agora: Date): Indicadores {
  const ind = { ...INDICADORES_ZERO }
  for (const i of itens) somar(ind, categoria(i, regras, agora))
  return ind
}

/** Soma dois conjuntos de indicadores. */
export function somarIndicadores(a: Indicadores, b: Indicadores): Indicadores {
  return {
    escalados: a.escalados + b.escalados,
    noHorario: a.noHorario + b.noHorario,
    depoisDoInicio: a.depoisDoInicio + b.depoisDoInicio,
    foraDoLocal: a.foraDoLocal + b.foraDoLocal,
    semConfirmacao: a.semConfirmacao + b.semConfirmacao,
    emAndamento: a.emAndamento + b.emAndamento,
    aAcontecer: a.aAcontecer + b.aAcontecer,
  }
}

/** Parte sobre o total, arredondada sem casas; nulo quando o total é zero. */
export function percentual(parte: number, total: number): number | null {
  if (!(total > 0)) return null
  return Math.round((parte * 100) / total)
}

export const SEM_DADOS = 'sem dados'

export function rotuloPercentual(p: number | null): string {
  return p === null ? SEM_DADOS : `${p}%`
}

// ---------- Totais mensais (0016): o que a limpeza guardou, sem nomes de pessoas ----------

export type TotalMensal = {
  /** Primeiro dia do mês, 'YYYY-MM-01', no fuso da igreja. */
  mes: string
  ministerioId: string | null
  ministerioNome: string
  tipoEventoNome: string | null
  tipoEscalaNome: string | null
  localNome: string | null
  funcaoNome: string | null
  escalados: number
  noHorario: number
  depoisDoInicio: number
  foraDoLocal: number
  semConfirmacao: number
}

export type OpcoesTotais = { ministerioIds?: string[] }

export function indicadoresDoTotal(t: TotalMensal): Indicadores {
  return {
    escalados: t.escalados, noHorario: t.noHorario, depoisDoInicio: t.depoisDoInicio,
    foraDoLocal: t.foraDoLocal, semConfirmacao: t.semConfirmacao, emAndamento: 0, aAcontecer: 0,
  }
}

// ---------- Filtros ----------

export type Filtros = {
  unidadeId: string
  ministerioId: string
  tipoEventoId: string
  tipoEscalaId: string
  localId: string
  funcaoId: string
}

export const FILTROS_VAZIOS: Filtros = { unidadeId: '', ministerioId: '', tipoEventoId: '', tipoEscalaId: '', localId: '', funcaoId: '' }

/** O que os filtros precisam saber da igreja (nomes servem para os totais, que guardam nomes e não ids). */
export type ContextoFiltros = {
  unidades: Unidade[]
  ministerios: { id: string; nome: string; unidadeId?: string | null }[]
  eventos: { id: string; tipoEventoId?: string | null }[]
  tiposEvento: { id: string; nome: string }[]
  tiposEscala: { id: string; nome: string }[]
  locais: { id: string; nome: string }[]
  funcoes: { id: string; nome: string; ministerioId?: string }[]
}

/** Ministérios que o filtro de unidade e de ministério deixam passar; nulo quando nenhum dos dois está escolhido. */
export function ministeriosDoFiltro(f: Filtros, ctx: Pick<ContextoFiltros, 'unidades' | 'ministerios'>): Set<string> | null {
  let ids: Set<string> | null = null
  if (f.unidadeId) ids = new Set(ministeriosAbaixo(ctx.unidades, ctx.ministerios, [f.unidadeId]))
  if (f.ministerioId) ids = ids ? new Set([...ids].filter((m) => m === f.ministerioId)) : new Set([f.ministerioId])
  return ids
}

/** Os itens que passam em todos os filtros escolhidos. A unidade inclui todos os ministérios abaixo dela. */
export function aplicarFiltros<T extends ItemIndicador>(itens: T[], f: Filtros, ctx: ContextoFiltros): T[] {
  const ministerios = ministeriosDoFiltro(f, ctx)
  const tipoDoEvento = new Map(ctx.eventos.map((e) => [e.id, e.tipoEventoId ?? null]))
  return itens.filter(
    (i) =>
      (!ministerios || ministerios.has(i.ministerioId)) &&
      (!f.tipoEventoId || tipoDoEvento.get(i.eventoId) === f.tipoEventoId) &&
      (!f.tipoEscalaId || (i.tipoEscalaId ?? null) === f.tipoEscalaId) &&
      (!f.localId || i.localId === f.localId) &&
      (!f.funcaoId || (i.funcaoId ?? null) === f.funcaoId),
  )
}

/**
 * Os totais que passam nos filtros. Ministério e unidade pelo id do ministério; tipos, local e função pelo nome
 * (os totais guardam o nome do que existia quando a limpeza somou).
 */
export function filtrarTotais(totais: TotalMensal[], f: Filtros, ctx: ContextoFiltros): TotalMensal[] {
  const ministerios = ministeriosDoFiltro(f, ctx)
  const nome = (lista: { id: string; nome: string }[], id: string) => lista.find((x) => x.id === id)?.nome ?? null
  const mesmoNome = (a: string | null, b: string | null) => a !== null && b !== null && a.trim().toLowerCase() === b.trim().toLowerCase()
  return totais.filter(
    (t) =>
      (!ministerios || (t.ministerioId !== null && ministerios.has(t.ministerioId))) &&
      (!f.tipoEventoId || mesmoNome(t.tipoEventoNome, nome(ctx.tiposEvento, f.tipoEventoId))) &&
      (!f.tipoEscalaId || mesmoNome(t.tipoEscalaNome, nome(ctx.tiposEscala, f.tipoEscalaId))) &&
      (!f.localId || mesmoNome(t.localNome, nome(ctx.locais, f.localId))) &&
      // funções homônimas de ministérios diferentes não se misturam: o total precisa ser do ministério da função
      (!f.funcaoId ||
        (mesmoNome(t.funcaoNome, nome(ctx.funcoes, f.funcaoId)) &&
          (ctx.funcoes.find((x) => x.id === f.funcaoId)?.ministerioId ?? t.ministerioId) === t.ministerioId)),
  )
}

// ---------- Agrupamentos ----------

export type LinhaGrupo = { chave: string; rotulo: string; ind: Indicadores }

/**
 * Indicadores por grupo. Grupos sem nenhuma escala no período não aparecem. Ordem: mais escalados primeiro
 * (contando os que ainda vão acontecer no empate), depois o nome.
 */
export function agrupar<T extends ItemIndicador>(
  itens: T[],
  chaveDe: (i: T) => string,
  rotuloDe: (chave: string) => string,
  regras: Regras,
  agora: Date,
): LinhaGrupo[] {
  const mapa = new Map<string, Indicadores>()
  for (const i of itens) {
    const k = chaveDe(i)
    const ind = mapa.get(k) ?? { ...INDICADORES_ZERO }
    somar(ind, categoria(i, regras, agora))
    mapa.set(k, ind)
  }
  return ordenarGrupos([...mapa].map(([chave, ind]) => ({ chave, rotulo: rotuloDe(chave), ind })))
}

/** Mais escalados primeiro (contando os que ainda vão acontecer no empate), depois o nome. */
export function ordenarGrupos(grupos: LinhaGrupo[]): LinhaGrupo[] {
  return grupos.sort((a, b) => b.ind.escalados - a.ind.escalados || b.ind.aAcontecer - a.ind.aAcontecer || a.rotulo.localeCompare(b.rotulo, 'pt-BR'))
}

/** Chave usada para "sem tipo", "sem função" e afins. */
export const SEM_CLASSIFICACAO = ''

// ---------- Evolução no tempo ----------

export type Granularidade = 'semana' | 'mes'

/** Até 92 dias, por semana; acima disso, por mês. */
export function granularidade(de: string, ate: string): Granularidade {
  return diasNoPeriodo(de, ate) <= 92 ? 'semana' : 'mes'
}

/** Segunda-feira da semana da data 'YYYY-MM-DD' (calendário, sem fuso). */
export function inicioDaSemana(data: string): string {
  const [a, m, d] = data.split('-').map(Number)
  const dow = new Date(Date.UTC(a, m - 1, d)).getUTCDay() // 0 = domingo
  return somarDias(data, -((dow + 6) % 7))
}

/** Chave do balde de uma data local: a segunda-feira da semana, ou 'YYYY-MM-01'. */
export function chaveDoBalde(data: string, g: Granularidade): string {
  return g === 'semana' ? inicioDaSemana(data) : `${data.slice(0, 7)}-01`
}

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "07/12" para a semana que começa em 07/12, "dez/26" para o mês. */
export function rotuloDoBalde(chave: string, g: Granularidade): string {
  const [a, m, d] = chave.split('-')
  return g === 'semana' ? `${d}/${m}` : `${MESES[Number(m) - 1]}/${a.slice(2)}`
}

/** Todos os baldes do período, em ordem, inclusive os vazios. */
export function baldesDoPeriodo(de: string, ate: string, g: Granularidade): string[] {
  const saida: string[] = []
  let k = chaveDoBalde(de, g)
  const fim = chaveDoBalde(ate, g)
  while (k <= fim) {
    saida.push(k)
    if (g === 'semana') k = somarDias(k, 7)
    else {
      const [a, m] = k.split('-').map(Number)
      k = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, '0')}-01`
    }
  }
  return saida
}

export type Balde = { chave: string; rotulo: string; ind: Indicadores; /** O balde tem totais guardados (sem detalhe por pessoa). */ comTotais: boolean }

/**
 * Série do gráfico de evolução: os dados vivos mais os totais mensais. Com totais no período a série vai por mês,
 * mesmo em período curto: os totais não se dividem por semana.
 */
export function serieEvolucao(
  itens: ItemIndicador[],
  totais: TotalMensal[],
  periodo: { de: string; ate: string },
  fuso: string,
  regras: Regras,
  agora: Date,
): { granularidade: Granularidade; baldes: Balde[] } {
  const g: Granularidade = totais.length > 0 ? 'mes' : granularidade(periodo.de, periodo.ate)
  const baldes = new Map<string, Balde>(baldesDoPeriodo(periodo.de, periodo.ate, g).map((k) => [k, { chave: k, rotulo: rotuloDoBalde(k, g), ind: { ...INDICADORES_ZERO }, comTotais: false }]))
  for (const i of itens) {
    const b = baldes.get(chaveDoBalde(partesLocais(i.inicio, fuso).data, g))
    if (b) somar(b.ind, categoria(i, regras, agora))
  }
  for (const t of totais) {
    const b = baldes.get(chaveDoBalde(t.mes, g))
    if (!b) continue
    b.ind = somarIndicadores(b.ind, indicadoresDoTotal(t))
    b.comTotais = true
  }
  return { granularidade: g, baldes: [...baldes.values()] }
}

/** Meses ('YYYY-MM-01') que só têm totais guardados, sem nenhum item vivo: a tela avisa. */
export function mesesSoComTotais(itens: ItemIndicador[], totais: TotalMensal[], fuso: string): string[] {
  const vivos = new Set(itens.map((i) => `${partesLocais(i.inicio, fuso).data.slice(0, 7)}-01`))
  return [...new Set(totais.map((t) => t.mes))].filter((m) => !vivos.has(m)).sort()
}

// ---------- Períodos ----------

export type Atalho = 'mes_atual' | 'mes_passado' | 'ano_atual' | 'ultimos_12_meses'

export const ROTULO_ATALHO: Record<Atalho, string> = {
  mes_atual: 'Mês atual',
  mes_passado: 'Mês passado',
  ano_atual: 'Ano atual',
  ultimos_12_meses: 'Últimos 12 meses',
}

function ultimoDiaDoMes(primeiro: string): string {
  const [a, m] = primeiro.split('-').map(Number)
  const proximo = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, '0')}-01`
  return somarDias(proximo, -1)
}

/** Datas 'YYYY-MM-DD' de cada atalho, a partir de hoje no fuso da igreja. Meses inteiros; 12 meses = este e os 11 anteriores. */
export function periodoDoAtalho(atalho: Atalho, hoje: string): { de: string; ate: string } {
  const primeiro = `${hoje.slice(0, 7)}-01`
  if (atalho === 'mes_atual') return { de: primeiro, ate: ultimoDiaDoMes(primeiro) }
  if (atalho === 'mes_passado') {
    const anterior = `${somarDias(primeiro, -1).slice(0, 7)}-01`
    return { de: anterior, ate: ultimoDiaDoMes(anterior) }
  }
  if (atalho === 'ano_atual') return { de: `${hoje.slice(0, 4)}-01-01`, ate: `${hoje.slice(0, 4)}-12-31` }
  const [a, m] = hoje.split('-').map(Number)
  const mesInicial = m - 11
  const de = mesInicial >= 1 ? `${a}-${String(mesInicial).padStart(2, '0')}-01` : `${a - 1}-${String(mesInicial + 12).padStart(2, '0')}-01`
  return { de, ate: hoje }
}
