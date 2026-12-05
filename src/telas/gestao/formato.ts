import { partesLocais } from '../../shared/escala'

/** Dia da semana e data no fuso da igreja, por exemplo "domingo, 6 de dezembro". */
export function rotuloData(d: Date, fuso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, weekday: 'long', day: 'numeric', month: 'long' }).format(d)
}

/** Hora no fuso da igreja, por exemplo "19:00". */
export function rotuloHora(d: Date, fuso: string): string {
  return partesLocais(d, fuso).hora
}

/** Dia seguinte ao do início? Para avisar "(dia seguinte)" no fim. */
export function mudaDeDia(inicio: Date, fim: Date, fuso: string): boolean {
  return partesLocais(inicio, fuso).data !== partesLocais(fim, fuso).data
}
