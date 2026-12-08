import { chaveResumo, selecionarAvisos } from '../shared/avisos'
import { REGRAS_PADRAO, type Regras } from '../shared/regras'
import type { BancoAvisos, CandidatoAviso, Inscricao } from './avisos'

export type InscricaoMemoria = Inscricao & { usuarioId: string; ultimoTesteEm?: Date }

/**
 * Candidato guardado em memória. A antecedência do aviso vem de `regras`, como no banco real, e `comUsuario`
 * sai de `usuarioId`. `pessoaNome` aparece no resumo do líder.
 */
export type CandidatoMemoria = Omit<CandidatoAviso, 'avisoMin' | 'comUsuario'> & { pessoaNome?: string }

export type BancoAvisosMemoria = BancoAvisos & {
  candidatos: CandidatoMemoria[]
  regras: Map<string, Regras>
  inscricoes: InscricaoMemoria[]
  /** Chaves (chaveResumo) dos resumos do líder já gravados. */
  resumosEnviados: Set<string>
  ministerios: Map<string, string>
  /** Líderes (vínculo ativo, com usuário) de cada ministério. */
  lideres: { usuarioId: string; ministerioId: string }[]
  /** Administradores (vínculo ativo, com usuário) de cada igreja. */
  admins: { usuarioId: string; igrejaId: string }[]
}

const comoItem = (c: CandidatoMemoria) => ({ ...c, comUsuario: c.usuarioId !== null })

/**
 * Banco em memória do notificador. A leitura devolve cópias depois de uma volta no laço de eventos
 * (pode ficar velha, como no banco real) e a reivindicação confere e grava no mesmo passo síncrono.
 */
export function criarBancoAvisosMemoria(): BancoAvisosMemoria {
  const b: BancoAvisosMemoria = {
    candidatos: [],
    regras: new Map(),
    inscricoes: [],
    resumosEnviados: new Set(),
    ministerios: new Map(),
    lideres: [],
    admins: [],

    async listarDevidos(agora) {
      // gêmea em memória de avisos_a_enviar: só vínculo ativo em igreja ativa
      const ativos = b.candidatos.filter((c) => c.vinculoAtivo && c.igrejaAtiva).map(comoItem)
      const enviados = new Set(b.resumosEnviados)
      await Promise.resolve()
      return selecionarAvisos(agora, ativos, b.regras, enviados)
    },
    async carregarDetalhes(itemIds) {
      const copia = b.candidatos
        .filter((c) => itemIds.includes(c.id))
        .map((c) => ({ ...comoItem(c), avisoMin: (b.regras.get(c.igrejaId) ?? REGRAS_PADRAO).avisoMin }))
      await Promise.resolve()
      return copia
    },
    async reivindicar(itemId, tipo, em) {
      const c = b.candidatos.find((x) => x.id === itemId)
      if (!c) return false
      const campo = ({ escalado: 'avisoEscaladoEm', vespera: 'avisoVesperaEm', entrada: 'avisoEntradaEm', reforco: 'avisoReforcoEm', saida: 'avisoSaidaEm' } as const)[tipo]
      if (c[campo] !== null) return false
      c[campo] = new Date(em)
      return true
    },
    async usuariosDosItens(itemIds) {
      const ids = new Set(itemIds)
      const mapa = new Map(b.candidatos.filter((c) => ids.has(c.id)).map((c) => [c.id, c.usuarioId] as const))
      await Promise.resolve()
      return mapa
    },
    async reivindicarVarios(itemIds, tipo, em) {
      const ganhos: string[] = []
      for (const id of itemIds) if (await b.reivindicar(id, tipo, em)) ganhos.push(id)
      return ganhos
    },
    async reivindicarResumo(grupo) {
      const chave = chaveResumo(grupo.eventoId, grupo.ministerioId, grupo.inicio)
      if (b.resumosEnviados.has(chave)) return false
      b.resumosEnviados.add(chave)
      return true
    },
    async carregarResumo(grupo) {
      const doGrupo = b.candidatos.filter(
        (c) => c.vinculoAtivo && c.eventoId === grupo.eventoId && c.ministerioId === grupo.ministerioId && c.inicio.getTime() === grupo.inicio.getTime(),
      )
      await Promise.resolve()
      return {
        eventoNome: doGrupo[0]?.eventoNome ?? '',
        ministerioNome: b.ministerios.get(grupo.ministerioId) ?? '',
        pessoas: doGrupo.map((c) => ({ nome: c.pessoaNome ?? '', entrada: c.entrada })),
        destinatarios: [
          ...new Set([
            ...b.lideres.filter((l) => l.ministerioId === grupo.ministerioId).map((l) => l.usuarioId),
            ...b.admins.filter((a) => a.igrejaId === grupo.igrejaId).map((a) => a.usuarioId),
          ]),
        ],
      }
    },
    async marcarAvisoTeste(usuarioId, agora) {
      // gêmea de checkin.marcar_aviso_teste: a marca fica nos aparelhos; sem aparelho, liberado
      const meus = b.inscricoes.filter((i) => i.usuarioId === usuarioId)
      const ultimo = Math.max(...meus.map((i) => i.ultimoTesteEm?.getTime() ?? -Infinity))
      if (Number.isFinite(ultimo) && agora.getTime() < ultimo + 30_000) return Math.ceil((ultimo + 30_000 - agora.getTime()) / 1000)
      for (const i of meus) i.ultimoTesteEm = new Date(agora)
      return 0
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
