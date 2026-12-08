import { janela } from './janela'
import type { Regras } from './regras'
import type { SituacaoEntrada, SituacaoSaida } from './tipos'

/** Um item de escala visto pela própria pessoa escalada. Nunca traz coordenadas. */
export type MinhaEscala = {
  id: string
  eventoNome: string
  localNome: string
  /** Função da pessoa nesta escala, quando houver. */
  funcaoNome?: string | null
  inicio: Date
  fim: Date
  entrada: SituacaoEntrada
  saida: SituacaoSaida
  /** Horário do último registro de entrada (presente, atrasado ou fora do local). */
  entradaEm: Date | null
  /** Horário do registro de saída. */
  saidaEm: Date | null
}

export type MinhasEscalas = { fuso: string; regras: Regras; itens: MinhaEscala[] }

/** Por quantas horas depois do fim o item continua em Início, para avisar a saída pelo aviso. */
export const HORAS_DEPOIS_DO_FIM = 6

export type EstadoEscala =
  | { tipo: 'antes'; abre: Date }
  | { tipo: 'aberta' }
  | { tipo: 'fora_do_local'; janelaAberta: boolean }
  | { tipo: 'sem_resposta' }
  | { tipo: 'presente'; atrasado: boolean }

/** O que a tela mostra para o item agora. Espelha as regras do servidor; quem decide é a função. */
export function estadoDaEscala(item: Pick<MinhaEscala, 'inicio' | 'fim' | 'entrada'>, regras: Regras, agora: Date): EstadoEscala {
  if (item.entrada === 'presente' || item.entrada === 'atrasado') return { tipo: 'presente', atrasado: item.entrada === 'atrasado' }
  const j = janela(item.inicio, item.fim, regras)
  const t = agora.getTime()
  const aberta = t >= j.abre.getTime() && t <= j.fecha.getTime()
  if (item.entrada === 'fora_do_local') return { tipo: 'fora_do_local', janelaAberta: aberta }
  if (item.entrada === 'sem_resposta' || t > j.fecha.getTime()) return { tipo: 'sem_resposta' }
  if (t < j.abre.getTime()) return { tipo: 'antes', abre: j.abre }
  return { tipo: 'aberta' }
}

/** Como o voluntário lê a chegada no Histórico (escala que já terminou). */
export const ROTULO_ENTRADA: Record<SituacaoEntrada, string> = {
  aguardando: 'Aguardando',
  presente: 'Chegada confirmada',
  atrasado: 'Chegada confirmada depois do início',
  fora_do_local: 'Sem confirmação de chegada',
  sem_resposta: 'Sem confirmação de chegada',
}

/** Como o voluntário lê a saída no Histórico. Sair antes do fim também é uma saída confirmada. */
export const ROTULO_SAIDA: Record<SituacaoSaida, string> = {
  aguardando: 'Saída sem confirmação',
  confirmada: 'Saída confirmada',
  encerrada_antes: 'Saída confirmada',
  nao_confirmada: 'Saída sem confirmação',
}
