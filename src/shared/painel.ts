import { instanteNoFuso, partesLocais, somarDias, type ItemEscala } from './escala'
import type { Regras } from './regras'
import type { SituacaoEntrada, SituacaoSaida } from './tipos'

/**
 * Um item de escala com o que os painéis precisam do registro de chegada. Nunca traz coordenadas: o banco
 * não as guarda. A distância de quem ainda não chegou vem nula quando o perfil não pode vê-la (visão registros_visiveis).
 */
export type ItemPresenca = ItemEscala & {
  saida: SituacaoSaida
  /** Horário do último registro de entrada. */
  entradaEm: Date | null
  /** Horário do registro de saída. */
  saidaEm: Date | null
  /** Distância, em metros, do último toque em Cheguei. Fora do raio, aproximada aos 100 metros. */
  distanciaM: number | null
}

export type PresencaPeriodo = { fuso: string; regras: Regras; itens: ItemPresenca[] }

export type OpcoesPresenca = {
  /** Lê também os registros (horários e, quando permitido, a distância aproximada). O relatório dispensa. */
  registros: boolean
  /** Só estes ministérios (o líder passa os que lidera). Lista vazia: nada. Sem a opção: o que o perfil lê. */
  ministerioIds?: string[]
}

/** Maior período que o relatório aceita, em dias corridos. */
export const MAX_DIAS_RELATORIO = 366

export const MSG_PERIODO_LONGO = `O período pode ter no máximo ${MAX_DIAS_RELATORIO} dias.`
export const MSG_PERIODO_INVERTIDO = 'A data final precisa ser igual ou depois da inicial.'
export const MSG_PERIODO_INVALIDO = 'Informe as duas datas do período.'

const formatoData = /^\d{4}-\d{2}-\d{2}$/

function dataValida(s: string): boolean {
  if (!formatoData.test(s)) return false
  const [a, m, d] = s.split('-').map(Number)
  const t = new Date(Date.UTC(a, m - 1, d))
  return t.getUTCFullYear() === a && t.getUTCMonth() === m - 1 && t.getUTCDate() === d
}

/** Dias corridos entre duas datas 'YYYY-MM-DD', contando as duas pontas. */
export function diasNoPeriodo(de: string, ate: string): number {
  const [a1, m1, d1] = de.split('-').map(Number)
  const [a2, m2, d2] = ate.split('-').map(Number)
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000) + 1
}

/** Mensagem de erro do período do relatório, ou null quando vale. */
export function validarPeriodo(de: string, ate: string): string | null {
  if (!dataValida(de) || !dataValida(ate)) return MSG_PERIODO_INVALIDO
  const dias = diasNoPeriodo(de, ate)
  if (dias < 1) return MSG_PERIODO_INVERTIDO
  if (dias > MAX_DIAS_RELATORIO) return MSG_PERIODO_LONGO
  return null
}

/** Do começo do primeiro dia ao começo do dia seguinte ao último (ponta final exclusiva), no fuso da igreja. */
export function limitesDoPeriodo(de: string, ate: string, fuso: string): { de: Date; ate: Date } {
  return { de: instanteNoFuso(de, '00:00', fuso), ate: instanteNoFuso(somarDias(ate, 1), '00:00', fuso) }
}

/** Hoje, no fuso da igreja ('YYYY-MM-DD'). */
export function hojeNoFuso(fuso: string, agora: Date = new Date()): string {
  return partesLocais(agora, fuso).data
}

/** Situação de cada pessoa como o líder lê. Os valores internos seguem os do banco. */
export const ROTULO_ENTRADA_PAINEL: Record<SituacaoEntrada, string> = {
  presente: 'chegou',
  atrasado: 'chegou depois do início',
  fora_do_local: 'a caminho',
  sem_resposta: 'sem confirmação',
  aguardando: 'aguardando',
}

export const ROTULO_SAIDA_PAINEL: Record<SituacaoSaida, string> = {
  aguardando: 'ainda no local',
  confirmada: 'saída confirmada',
  encerrada_antes: 'saiu antes do fim',
  nao_confirmada: 'saída sem confirmação',
}

/**
 * Distância aproximada de quem ainda não chegou, como o líder lê: "a cerca de 300 m do local" abaixo de 1 km,
 * "a cerca de 2,4 km do local" a partir de 1 km (vírgula decimal, uma casa) e "a cerca de 2 km do local" no quilômetro inteiro.
 */
export function rotuloDistancia(distanciaM: number): string {
  if (distanciaM < 1000) return `a cerca de ${Math.round(distanciaM)} m do local`
  // uma casa decimal; quilômetro inteiro sem a casa ("2 km", não "2,0 km")
  const km = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(Math.round(distanciaM / 100) / 10)
  return `a cerca de ${km} km do local`
}
