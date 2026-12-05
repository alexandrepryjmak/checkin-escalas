import type { Regras } from '../shared/regras'
import type { BancoAvisos, CandidatoAviso, Inscricao } from './avisos'

export type InscricaoMemoria = Inscricao & { usuarioId: string }

export type BancoAvisosMemoria = BancoAvisos & {
  candidatos: CandidatoAviso[]
  regras: Map<string, Regras>
  inscricoes: InscricaoMemoria[]
}

/**
 * Banco em memória do notificador. A leitura devolve cópias depois de uma volta no laço de eventos
 * (pode ficar velha, como no banco real) e a reivindicação confere e grava no mesmo passo síncrono.
 */
export function criarBancoAvisosMemoria(): BancoAvisosMemoria {
  const b: BancoAvisosMemoria = {
    candidatos: [],
    regras: new Map(),
    inscricoes: [],

    async carregarCandidatos(desde, ate) {
      const copia = b.candidatos
        .filter((c) => c.fim.getTime() >= desde.getTime() && c.inicio.getTime() <= ate.getTime())
        .map((c) => ({ ...c }))
      await Promise.resolve()
      return copia
    },
    async carregarRegras(igrejaIds) {
      const m = new Map<string, Regras>()
      for (const id of igrejaIds) {
        const r = b.regras.get(id)
        if (r) m.set(id, { ...r })
      }
      return m
    },
    async reivindicar(itemId, tipo, em) {
      const c = b.candidatos.find((x) => x.id === itemId)
      if (!c) return false
      const campo = tipo === 'entrada' ? 'avisoEntradaEm' : 'avisoSaidaEm'
      if (c[campo] !== null) return false
      c[campo] = new Date(em)
      return true
    },
    async listarInscricoes(usuarioId) {
      return b.inscricoes.filter((i) => i.usuarioId === usuarioId).map(({ endpoint, chaves }) => ({ endpoint, chaves: { ...chaves } }))
    },
    async removerInscricao(endpoint) {
      const i = b.inscricoes.findIndex((x) => x.endpoint === endpoint)
      if (i >= 0) b.inscricoes.splice(i, 1)
    },
  }
  return b
}
