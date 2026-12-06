import { janela } from './janela'
import { REGRAS_PADRAO, type Regras } from './regras'
import type { SituacaoEntrada, SituacaoSaida } from './tipos'

/** O aviso de saída vale do fim da escala até este tempo depois; passado isso a saída vira nao_confirmada. */
export const MIN_AVISO_SAIDA_APOS_FIM = 60

/** O que a seleção precisa saber de um item. */
export type ItemAviso = {
  id: string
  igrejaId: string
  inicio: Date
  fim: Date
  entrada: SituacaoEntrada
  saida: SituacaoSaida
  avisoEntradaEm: Date | null
  avisoSaidaEm: Date | null
}

export type AvisoDevido = { itemId: string; tipo: 'entrada' | 'saida' }

/**
 * Quais avisos já estão devidos em `agora`. Pura: não envia nem grava nada.
 *
 * Entrada: do instante do aviso (início menos avisoMin) até o fechamento da janela, inclusive, com a
 * entrada ainda aguardando e sem aviso anterior. Saída: do fim da escala até 59 min 59 s depois dele,
 * com entrada presente ou atrasado, saída aguardando e sem aviso anterior. O horário não precisa ser
 * exato: uma rotina que pulou alguns minutos ainda manda o aviso, desde que a janela esteja aberta.
 * A regra espelha a função avisos_a_enviar do banco (0007); mantenha as duas juntas.
 */
export function selecionarAvisos(agora: Date, itens: ItemAviso[], regrasPorIgreja: Map<string, Regras>): AvisoDevido[] {
  const t = agora.getTime()
  const devidos: AvisoDevido[] = []
  for (const item of itens) {
    const regras = regrasPorIgreja.get(item.igrejaId) ?? REGRAS_PADRAO
    const j = janela(item.inicio, item.fim, regras)
    if (item.entrada === 'aguardando' && item.avisoEntradaEm === null && t >= j.avisoEntrada.getTime() && t <= j.fecha.getTime()) {
      devidos.push({ itemId: item.id, tipo: 'entrada' })
    }
    const limiteSaida = j.avisoSaida.getTime() + MIN_AVISO_SAIDA_APOS_FIM * 60_000
    if (
      (item.entrada === 'presente' || item.entrada === 'atrasado') &&
      item.saida === 'aguardando' &&
      item.avisoSaidaEm === null &&
      t >= j.avisoSaida.getTime() &&
      t < limiteSaida
    ) {
      devidos.push({ itemId: item.id, tipo: 'saida' })
    }
  }
  return devidos
}
