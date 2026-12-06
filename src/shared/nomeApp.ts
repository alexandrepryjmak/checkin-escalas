/** Maior rótulo que cabe sob o ícone na tela inicial sem ser cortado pelo sistema. */
export const MAX_NOME_CURTO = 12

/**
 * Nome curto do app instalado (short_name do manifesto), derivado do nome do app (VITE_NOME_APP):
 * o nome inteiro, se couber; senão a primeira palavra, se couber; senão o começo do nome.
 */
export function nomeCurto(nome: string): string {
  const limpo = nome.trim().replace(/\s+/g, ' ')
  if (limpo.length <= MAX_NOME_CURTO) return limpo
  const primeira = limpo.split(' ')[0]
  if (primeira.length <= MAX_NOME_CURTO) return primeira
  return limpo.slice(0, MAX_NOME_CURTO)
}
