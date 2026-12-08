import { instanteNoFuso, partesLocais, somarDias } from './escala'
import { janela } from './janela'
import { REGRAS_PADRAO, type Regras } from './regras'
import type { SituacaoEntrada, SituacaoSaida } from './tipos'

/** O aviso de saída vale do fim da escala até este tempo depois; passado isso a saída vira nao_confirmada. */
export const MIN_AVISO_SAIDA_APOS_FIM = 60
/** O reforço só sai este tempo depois do aviso de entrada. */
export const MIN_REFORCO_APOS_ENTRADA = 5
/** O resumo do líder vale do início até este tempo depois. */
export const MIN_RESUMO_APOS_INICIO = 30
/** A véspera não sai para item criado ou alterado menos que isto antes da hora do lembrete. */
export const HORAS_MINIMAS_ANTES_DA_VESPERA = 12

export type TipoAviso = 'escalado' | 'vespera' | 'entrada' | 'reforco' | 'saida' | 'resumo_lider'
export type TipoAvisoPessoal = Exclude<TipoAviso, 'resumo_lider'>
export const TIPOS_AVISO: readonly TipoAviso[] = ['escalado', 'vespera', 'entrada', 'reforco', 'saida', 'resumo_lider']

/**
 * O que a seleção precisa saber de um item. Quem chama já deixou de fora vínculo inativo e igreja inativa
 * (como o banco); `comUsuario` diz se o vínculo tem conta (só quem tem recebe aviso pessoal).
 */
export type ItemAviso = {
  id: string
  igrejaId: string
  eventoId: string
  ministerioId: string
  /** Fuso IANA da igreja; inválido vale como America/Sao_Paulo. */
  fuso: string
  comUsuario: boolean
  inicio: Date
  fim: Date
  entrada: SituacaoEntrada
  saida: SituacaoSaida
  avisoEntradaEm: Date | null
  avisoSaidaEm: Date | null
  avisoEscaladoEm: Date | null
  avisoVesperaEm: Date | null
  avisoReforcoEm: Date | null
  criadoEm: Date
  escalaAlteradaEm: Date | null
}

export type AvisoDevido = { itemId: string; tipo: TipoAviso; ministerioId: string }

/** Chave de um resumo do líder já enviado (tabela resumos_lider: evento, ministério e início). */
export const chaveResumo = (eventoId: string, ministerioId: string, inicio: Date) => `${eventoId}|${ministerioId}|${inicio.toISOString()}`

const FUSO_PADRAO = 'America/Sao_Paulo'
const MIN = 60_000

/** O fuso, se o ambiente o conhece; senão America/Sao_Paulo (igual à função do banco). */
export function fusoValido(fuso: string): string {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: fuso })
    return fuso
  } catch {
    return FUSO_PADRAO
  }
}

/** Período da véspera no relógio da igreja: da hora do lembrete do dia anterior até a meia-noite do dia do início. */
export function periodoVespera(inicio: Date, fuso: string, vesperaHora: number): { de: Date; ate: Date } {
  const f = fusoValido(fuso)
  const dia = partesLocais(inicio, f).data
  return {
    de: instanteNoFuso(somarDias(dia, -1), `${String(vesperaHora).padStart(2, '0')}:00`, f),
    ate: instanteNoFuso(dia, '00:00', f),
  }
}

const ativa = (e: SituacaoEntrada) => e === 'aguardando' || e === 'fora_do_local'

/**
 * Quais avisos já estão devidos em `agora`. Pura: não envia nem grava nada. Espelha avisos_a_enviar (0014);
 * mantenha as duas juntas.
 *
 * Pessoais (só vínculo com usuário):
 *  escalado: marca vazia, início no futuro e janela de entrada ainda fechada (se já abriu, o de entrada cobre).
 *  vespera:  no fuso da igreja, de vesperaHora do dia anterior até a meia-noite; marca vazia; item criado ou
 *            alterado pelo menos 12 h antes da hora do lembrete.
 *  entrada:  do instante do aviso até o fechamento, inclusive, aguardando ou fora do local, marca vazia.
 *  reforco:  do início ao fechamento, aguardando ou fora do local, marca vazia e aviso de entrada enviado há
 *            5 min ou mais (sem ele, vai o de entrada, nunca os dois).
 *  saida:    do fim até 59 min 59 s depois, entrada presente ou atrasado, saída aguardando, marca vazia.
 * Resumo do líder: do início até 30 min depois, um por evento, ministério e início ainda não enviado
 * (resumosEnviados), pelo item de menor id do grupo. O horário não precisa ser exato: uma rotina que pulou
 * alguns minutos ainda manda o aviso, desde que a janela esteja aberta.
 */
export function selecionarAvisos(
  agora: Date,
  itens: ItemAviso[],
  regrasPorIgreja: Map<string, Regras>,
  resumosEnviados: Set<string> = new Set(),
): AvisoDevido[] {
  const t = agora.getTime()
  const devidos: AvisoDevido[] = []
  const grupos = new Map<string, ItemAviso>()

  for (const item of itens) {
    const regras = regrasPorIgreja.get(item.igrejaId) ?? REGRAS_PADRAO
    const j = janela(item.inicio, item.fim, regras)
    const inicio = item.inicio.getTime()
    const fecha = j.fecha.getTime()
    const devido = (tipo: TipoAviso) => devidos.push({ itemId: item.id, tipo, ministerioId: item.ministerioId })

    if (t >= inicio && t <= inicio + MIN_RESUMO_APOS_INICIO * MIN) {
      const chave = chaveResumo(item.eventoId, item.ministerioId, item.inicio)
      const atual = grupos.get(chave)
      if (!resumosEnviados.has(chave) && (!atual || item.id < atual.id)) grupos.set(chave, item)
    }
    if (!item.comUsuario) continue

    if (item.avisoEscaladoEm === null && t < inicio && t < j.avisoEntrada.getTime()) devido('escalado')

    if (item.avisoVesperaEm === null) {
      const v = periodoVespera(item.inicio, item.fuso, regras.vesperaHora)
      const marco = Math.max(item.criadoEm.getTime(), item.escalaAlteradaEm?.getTime() ?? 0)
      if (t >= v.de.getTime() && t < v.ate.getTime() && marco <= v.de.getTime() - HORAS_MINIMAS_ANTES_DA_VESPERA * 3600_000) devido('vespera')
    }

    if (ativa(item.entrada) && item.avisoEntradaEm === null && t >= j.avisoEntrada.getTime() && t <= fecha) devido('entrada')

    if (
      ativa(item.entrada) &&
      item.avisoReforcoEm === null &&
      item.avisoEntradaEm !== null &&
      item.avisoEntradaEm.getTime() <= t - MIN_REFORCO_APOS_ENTRADA * MIN &&
      t >= inicio &&
      t <= fecha
    ) {
      devido('reforco')
    }

    const limiteSaida = j.avisoSaida.getTime() + MIN_AVISO_SAIDA_APOS_FIM * MIN
    if (
      (item.entrada === 'presente' || item.entrada === 'atrasado') &&
      item.saida === 'aguardando' &&
      item.avisoSaidaEm === null &&
      t >= j.avisoSaida.getTime() &&
      t < limiteSaida
    ) {
      devido('saida')
    }
  }
  for (const item of grupos.values()) devidos.push({ itemId: item.id, tipo: 'resumo_lider', ministerioId: item.ministerioId })
  return devidos
}
