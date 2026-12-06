import type { Regras } from './regras'

const MIN = 60_000

export type Janela = { abre: Date; limiteAtraso: Date; fecha: Date; avisoEntrada: Date; avisoSaida: Date }

/** Horários da janela de check-in, em milissegundos UTC a partir do início e do fim. */
export function janela(inicio: Date, fim: Date, r: Regras): Janela {
  const t = inicio.getTime()
  return {
    abre: new Date(t - r.abreMin * MIN),
    avisoEntrada: new Date(t - r.avisoMin * MIN),
    limiteAtraso: new Date(t + r.toleranciaMin * MIN),
    fecha: new Date(t + r.fechaMin * MIN),
    avisoSaida: new Date(fim.getTime()),
  }
}
