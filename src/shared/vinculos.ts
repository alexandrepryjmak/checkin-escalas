import type { Vinculo } from './tipos'

/** Vínculo da igreja lembrada, se ainda existir; senão o primeiro. Sem vínculos, nulo. */
export function escolherVinculo(vinculos: Vinculo[], igrejaIdLembrada: string | null): Vinculo | null {
  if (vinculos.length === 0) return null
  return vinculos.find((v) => v.igrejaId === igrejaIdLembrada) ?? vinculos[0]
}
