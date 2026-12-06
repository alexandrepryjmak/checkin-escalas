import type { SituacaoEntrada, SituacaoSaida } from './tipos'

/** Contrato de POST /.netlify/functions/checkin, usado pelo cliente e pelo servidor. */
export const CAMINHO_FUNCAO_CHECKIN = '/.netlify/functions/checkin'

export type TipoToque = 'entrada' | 'saida'

export type CorpoCheckin = { itemId: string; tipo: TipoToque; lat?: number; lng?: number; precisaoM?: number }

export type CodigoErroCheckin =
  | 'nao_autenticado'
  | 'leitura_invalida'
  | 'item_inexistente'
  | 'item_de_outra_pessoa'
  | 'sem_termo'
  | 'fora_da_janela'
  | 'ja_registrado'
  | 'sem_entrada'

/** Situações que um toque pode produzir. */
export type SituacaoToqueEntrada = Extract<SituacaoEntrada, 'presente' | 'atrasado' | 'fora_do_local'>
export type SituacaoToqueSaida = Extract<SituacaoSaida, 'confirmada' | 'encerrada_antes'>

/** Resposta ao voluntário: só a situação. Nenhuma distância volta ao celular. */
export type RespostaEntrada = { situacao: SituacaoToqueEntrada }
export type RespostaSaida = { situacao: SituacaoToqueSaida }

/** Maior imprecisão (em metros) considerada no cálculo; acima disso vale este valor. Nada da leitura é guardado. */
export const PRECISAO_MAXIMA_LEITURA_M = 100_000

/** Falha de check-in vista pelo cliente: o código da função, ou falha de rede ou do servidor. */
export class ErroCheckin extends Error {
  constructor(public readonly codigo: CodigoErroCheckin | 'falha_rede' | 'falha_interna') {
    super(codigo)
    this.name = 'ErroCheckin'
  }
}
