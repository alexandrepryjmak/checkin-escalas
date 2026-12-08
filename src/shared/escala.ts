import { janela } from './janela'
import type { Regras } from './regras'
import type { SituacaoEntrada } from './tipos'

export type Periodo = { inicio: Date; fim: Date }

/** Um evento nomeado, por exemplo "Culto de domingo, 19h". */
export type Evento = { id: string; nome: string; repeteSemanal: boolean; tipoEventoId?: string | null }

/** Uma pessoa em um local por um período. */
export type ItemEscala = {
  id: string
  eventoId: string
  ministerioId: string
  vinculoId: string
  localId: string
  inicio: Date
  fim: Date
  entrada: SituacaoEntrada
  /** Função da pessoa nesta escala (do mesmo ministério), quando houver. */
  funcaoId?: string | null
  tipoEscalaId?: string | null
}

export type NovoItemEscala = Omit<ItemEscala, 'id' | 'entrada'>

export type ResultadoCriacao = { criados: number; jaEscalados: number }

export const MAX_SEMANAS = 12
const HORA_MS = 3600_000

export const MSG_ESCALA_COMECOU = 'Esta escala já começou e não pode ser alterada'

const formatadores = new Map<string, Intl.DateTimeFormat>()
function formatador(fuso: string): Intl.DateTimeFormat {
  let f = formatadores.get(fuso)
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: fuso, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    })
    formatadores.set(fuso, f)
  }
  return f
}

type Numeros = { ano: number; mes: number; dia: number; h: number; min: number; s: number }

function numerosLocais(d: Date, fuso: string): Numeros {
  const v: Record<string, number> = {}
  for (const p of formatador(fuso).formatToParts(d)) if (p.type !== 'literal') v[p.type] = Number(p.value)
  return { ano: v.year, mes: v.month, dia: v.day, h: v.hour, min: v.minute, s: v.second }
}

const dois = (n: number) => String(n).padStart(2, '0')

/** Data ('YYYY-MM-DD') e hora ('HH:MM') que o relógio do fuso marca no instante. */
export function partesLocais(d: Date, fuso: string): { data: string; hora: string } {
  const n = numerosLocais(d, fuso)
  return { data: `${n.ano}-${dois(n.mes)}-${dois(n.dia)}`, hora: `${dois(n.h)}:${dois(n.min)}` }
}

/** Diferença, em ms, entre o relógio local do fuso e o UTC naquele instante. */
function deslocamento(d: Date, fuso: string): number {
  const n = numerosLocais(d, fuso)
  return Date.UTC(n.ano, n.mes - 1, n.dia, n.h, n.min, n.s) - Math.floor(d.getTime() / 1000) * 1000
}

/** Soma dias a uma data 'YYYY-MM-DD' (calendário, sem fuso). */
export function somarDias(data: string, dias: number): string {
  const [a, m, d] = data.split('-').map(Number)
  const r = new Date(Date.UTC(a, m - 1, d + dias))
  return `${r.getUTCFullYear()}-${dois(r.getUTCMonth() + 1)}-${dois(r.getUTCDate())}`
}

/**
 * O instante em que o relógio do fuso marca a data e a hora dadas (sem biblioteca de datas).
 * Hora repetida (fim do horário de verão): vale a primeira vez. Hora que não existe (início do horário
 * de verão): vale o primeiro instante depois da lacuna.
 */
export function instanteNoFuso(data: string, hora: string, fuso: string): Date {
  const [a, m, d] = data.split('-').map(Number)
  const [h, min] = hora.split(':').map(Number)
  const relogio = Date.UTC(a, m - 1, d, h, min)
  const DIA = 24 * 3600_000
  const antes = deslocamento(new Date(relogio - DIA), fuso)
  const depois = deslocamento(new Date(relogio + DIA), fuso)
  const candidatos = [...new Set([antes, depois])]
    .map((o) => relogio - o)
    .filter((t) => deslocamento(new Date(t), fuso) === relogio - t)
    .sort((x, y) => x - y)
  if (candidatos.length > 0) return new Date(candidatos[0])
  // lacuna: o relógio local pulou a hora pedida; acha o primeiro instante já com o deslocamento novo
  let baixo = relogio - Math.max(antes, depois)
  let alto = relogio - Math.min(antes, depois)
  while (alto - baixo > 60_000) {
    const meio = baixo + Math.floor((alto - baixo) / 2 / 60_000) * 60_000
    if (deslocamento(new Date(meio), fuso) === depois) alto = meio
    else baixo = meio
  }
  return new Date(alto)
}

/** Repete a ocorrência por `semanas` semanas (a primeira é a própria base), no mesmo horário local. */
export function gerarRepeticoes(base: Periodo, fuso: string, semanas: number): Periodo[] {
  const i = partesLocais(base.inicio, fuso)
  const f = partesLocais(base.fim, fuso)
  const saida: Periodo[] = []
  for (let k = 0; k < semanas; k++) {
    if (k === 0) {
      saida.push({ inicio: new Date(base.inicio), fim: new Date(base.fim) })
      continue
    }
    saida.push({
      inicio: instanteNoFuso(somarDias(i.data, 7 * k), i.hora, fuso),
      fim: instanteNoFuso(somarDias(f.data, 7 * k), f.hora, fuso),
    })
  }
  return saida
}

/**
 * Monta início e fim a partir do que o formulário pede. Fim com hora menor que o início
 * só cai no dia seguinte quando a pessoa marca "Termina no dia seguinte".
 */
export function montarPeriodo(data: string, horaInicio: string, horaFim: string, fuso: string, terminaNoDiaSeguinte: boolean): Periodo {
  return {
    inicio: instanteNoFuso(data, horaInicio, fuso),
    fim: instanteNoFuso(terminaNoDiaSeguinte ? somarDias(data, 1) : data, horaFim, fuso),
  }
}

export function validarEscala(e: { inicio: Date; fim: Date; agora: Date; pessoas: number; semanas: number }): string[] {
  const erros: string[] = []
  const duracao = e.fim.getTime() - e.inicio.getTime()
  if (Number.isNaN(duracao) || duracao <= 0) erros.push('O fim precisa ser depois do início')
  else if (duracao > 24 * HORA_MS) erros.push('A escala não pode passar de 24 horas')
  if (!(e.inicio.getTime() > e.agora.getTime())) erros.push('O início precisa estar no futuro')
  if (e.pessoas < 1) erros.push('Escolha pelo menos uma pessoa')
  if (!Number.isInteger(e.semanas) || e.semanas < 1 || e.semanas > MAX_SEMANAS) erros.push('Repetir por 1 a 12 semanas')
  return erros
}

/** Item só muda enquanto aguarda e a janela de check-in ainda não abriu. */
export function podeAlterarItem(item: { entrada: SituacaoEntrada; inicio: Date }, regras: Regras, agora: Date): boolean {
  if (item.entrada !== 'aguardando') return false
  return agora.getTime() < janela(item.inicio, item.inicio, regras).abre.getTime()
}

/** Chave de uma ocorrência: mesmo evento, local e período. */
export const chaveOcorrencia = (i: { eventoId: string; localId: string; inicio: Date; fim: Date }) =>
  `${i.eventoId}|${i.localId}|${i.inicio.getTime()}|${i.fim.getTime()}`

/** Chave que o banco usa para recusar o mesmo item duas vezes. */
export const chaveDuplicidade = (i: { vinculoId: string; eventoId: string; localId: string; inicio: Date }) =>
  `${i.vinculoId}|${i.eventoId}|${i.localId}|${i.inicio.getTime()}`
