import { janela } from './janela'
import { REGRAS_PADRAO, type Regras } from './regras'
import type { SituacaoEntrada } from './tipos'

export type Contagem = { presentes: number; atrasados: number; foraDoLocal: number; semResposta: number; aguardando: number }

/** Quantos itens há em cada situação de entrada. */
export function resumir(itens: { entrada: SituacaoEntrada }[]): Contagem {
  const c: Contagem = { presentes: 0, atrasados: 0, foraDoLocal: 0, semResposta: 0, aguardando: 0 }
  for (const i of itens) {
    if (i.entrada === 'presente') c.presentes++
    else if (i.entrada === 'atrasado') c.atrasados++
    else if (i.entrada === 'fora_do_local') c.foraDoLocal++
    else if (i.entrada === 'sem_resposta') c.semResposta++
    else c.aguardando++
  }
  return c
}

type Janelado = { inicio: Date; fim: Date; entrada: SituacaoEntrada }

/** A janela de chegada já fechou? (a rotina do banco que marca sem_resposta pode demorar alguns minutos) */
export function janelaFechada(i: { inicio: Date; fim: Date }, regras: Regras, agora: Date): boolean {
  return agora.getTime() > janela(i.inicio, i.fim, regras).fecha.getTime()
}

/** A situação que vale agora: quem segue aguardando, ou a caminho, depois que a janela fechou já está sem confirmação (sem_resposta). */
export function situacaoEfetiva(i: Janelado, regras: Regras, agora: Date): SituacaoEntrada {
  // quem tocou de longe e não voltou a tocar até a janela fechar não está mais "a caminho": ficou sem confirmação
  if ((i.entrada === 'aguardando' || i.entrada === 'fora_do_local') && janelaFechada(i, regras, agora)) return 'sem_resposta'
  return i.entrada
}

export type ItemDePresenca = Janelado & { vinculoId: string; nome: string }

export type PresencaPessoa = {
  vinculoId: string
  nome: string
  escalas: number
  /** Chegadas no horário (presente). */
  presentes: number
  /** Chegadas depois do início (atrasado). */
  atrasados: number
  /** Sem confirmação de chegada: sem_resposta, ou fora_do_local com a janela já fechada. */
  semConfirmacao: number
}

/**
 * Participação de cada pessoa nos itens cujo início está em [de, ate]. Só números, sem percentual.
 * - aguardando com a janela ainda aberta não entra nas escalas;
 * - sem confirmação é sem_resposta (inclusive aguardando que ficou para trás) ou fora_do_local com a janela já fechada;
 * - fora_do_local com a janela aberta (a caminho) conta como escala, mas ainda não é sem confirmação.
 */
export function presencaPorPessoa(
  itens: ItemDePresenca[],
  de: Date,
  ate: Date,
  opcoes: { regras?: Regras; agora?: Date } = {},
): PresencaPessoa[] {
  const regras = opcoes.regras ?? REGRAS_PADRAO
  const agora = opcoes.agora ?? new Date()
  const porPessoa = new Map<string, PresencaPessoa>()
  for (const i of itens) {
    const t = i.inicio.getTime()
    if (t < de.getTime() || t > ate.getTime()) continue
    const p = porPessoa.get(i.vinculoId) ?? { vinculoId: i.vinculoId, nome: i.nome, escalas: 0, presentes: 0, atrasados: 0, semConfirmacao: 0 }
    porPessoa.set(i.vinculoId, p)
    const situacao = situacaoEfetiva(i, regras, agora)
    if (situacao === 'aguardando') continue
    p.escalas++
    if (situacao === 'presente') p.presentes++
    else if (situacao === 'atrasado') p.atrasados++
    else if (situacao === 'sem_resposta' || (situacao === 'fora_do_local' && janelaFechada(i, regras, agora))) p.semConfirmacao++
  }
  return [...porPessoa.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Agrupa por ministério mantendo a ordem dos itens; com `nomeDe`, ordena os grupos pelo nome do ministério. */
export function agruparPorMinisterio<T extends { ministerioId: string }>(
  itens: T[],
  nomeDe?: (ministerioId: string) => string,
): { ministerioId: string; itens: T[] }[] {
  const grupos = new Map<string, T[]>()
  for (const i of itens) grupos.set(i.ministerioId, [...(grupos.get(i.ministerioId) ?? []), i])
  const lista = [...grupos].map(([ministerioId, doGrupo]) => ({ ministerioId, itens: doGrupo }))
  if (nomeDe) lista.sort((a, b) => nomeDe(a.ministerioId).localeCompare(nomeDe(b.ministerioId), 'pt-BR'))
  return lista
}
