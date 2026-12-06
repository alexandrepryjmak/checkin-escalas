/** Versão do termo de consentimento. Mudou o texto, muda a versão e o aceite precisa ser refeito. */
export const VERSAO_TERMO = '2026-12-v1'

export type AceiteTermo = { versao: string; revogadoEm: string | null }

/** O aceite vale só se for da versão atual e não tiver sido revogado. */
export function aceiteValido(aceite: AceiteTermo | null | undefined): boolean {
  return !!aceite && aceite.versao === VERSAO_TERMO && !aceite.revogadoEm
}
