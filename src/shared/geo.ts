import type { Ponto } from './tipos'

const RAIO_TERRA_M = 6_371_000
const PRECISAO_MAXIMA_M = 150

const rad = (graus: number) => (graus * Math.PI) / 180

/** Distância em metros pela fórmula de haversine. */
export function distanciaMetros(a: Ponto, b: Ponto): number {
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * RAIO_TERRA_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Desconta a imprecisão da leitura (até 150 m) a favor do voluntário. */
export function dentroDoRaio(distanciaM: number, precisaoM: number, raioM: number): boolean {
  return distanciaM - Math.min(precisaoM, PRECISAO_MAXIMA_M) <= raioM
}

/**
 * Distância guardada de quem ainda não chegou: arredondada aos 100 metros mais próximos, no mínimo 100.
 * O número guardado já é aproximado, para não dizer onde exatamente a pessoa estava.
 */
export function distanciaAproximada(distanciaM: number): number {
  return Math.max(100, Math.round(distanciaM / 100) * 100)
}
