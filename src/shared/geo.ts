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
