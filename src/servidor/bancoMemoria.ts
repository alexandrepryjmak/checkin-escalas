import { REGRAS_PADRAO, type Regras } from '../shared/regras'
import type { SituacaoEntrada, SituacaoSaida } from '../shared/tipos'
import type { Banco } from './checkin'

export type RegistroMemoria = {
  itemId: string
  tipo: 'entrada' | 'saida'
  situacao: string
  em: Date
  distanciaM: number | null
  lat: number | null
  lng: number | null
  precisaoM: number | null
}

type ItemMemoria = {
  id: string
  igrejaId: string
  vinculoId: string
  localId: string
  inicio: Date
  fim: Date
  entrada: SituacaoEntrada
  saida: SituacaoSaida
}

export type BancoMemoria = Banco & {
  igrejas: Map<string, { ativa: boolean }>
  vinculos: Map<string, { usuarioId: string | null; ativo: boolean; igrejaId: string }>
  locais: Map<string, { lat: number; lng: number; raioM: number }>
  regras: Map<string, Regras>
  itens: Map<string, ItemMemoria>
  aceites: { usuarioId: string; igrejaId: string; versao: string; revogadoEm: Date | null }[]
  registros: RegistroMemoria[]
}

/**
 * Banco em memória com a mesma semântica condicional das funções registrar_entrada e
 * registrar_saida (0006): a leitura devolve cópia (pode ficar velha, como no banco real)
 * e a gravação confere a situação atual no mesmo passo síncrono em que muda.
 */
export function criarBancoMemoria(): BancoMemoria {
  const b: BancoMemoria = {
    igrejas: new Map(),
    vinculos: new Map(),
    locais: new Map(),
    regras: new Map(),
    itens: new Map(),
    aceites: [],
    registros: [],

    async carregarItem(itemId) {
      const i = b.itens.get(itemId)
      if (!i) return null
      const v = b.vinculos.get(i.vinculoId)
      const local = b.locais.get(i.localId)
      if (!local) return null
      return {
        id: i.id,
        igrejaId: i.igrejaId,
        vinculoUsuarioId: v?.usuarioId ?? null,
        vinculoAtivo: v?.ativo ?? false,
        igrejaAtiva: b.igrejas.get(i.igrejaId)?.ativa ?? false,
        inicio: new Date(i.inicio),
        fim: new Date(i.fim),
        entrada: i.entrada,
        saida: i.saida,
        local: { ...local },
      }
    },
    async carregarRegras(igrejaId) {
      return b.regras.get(igrejaId) ?? REGRAS_PADRAO
    },
    async termoVigente(usuarioId, igrejaId, versao) {
      return b.aceites.some((a) => a.usuarioId === usuarioId && a.igrejaId === igrejaId && a.versao === versao && a.revogadoEm === null)
    },
    async aplicarEntrada(e) {
      if (e.situacao !== 'fora_do_local' && e.coordenadas) throw new Error('Coordenadas só são guardadas fora do local')
      const i = b.itens.get(e.itemId)
      if (!i || (i.entrada !== 'aguardando' && i.entrada !== 'fora_do_local')) return false
      i.entrada = e.situacao
      b.registros.push({
        itemId: e.itemId, tipo: 'entrada', situacao: e.situacao, em: new Date(e.em), distanciaM: e.distanciaM,
        lat: e.coordenadas?.lat ?? null, lng: e.coordenadas?.lng ?? null, precisaoM: e.coordenadas?.precisaoM ?? null,
      })
      return true
    },
    async aplicarSaida(e) {
      const i = b.itens.get(e.itemId)
      if (!i || i.saida !== 'aguardando' || (i.entrada !== 'presente' && i.entrada !== 'atrasado')) return false
      i.saida = e.situacao
      b.registros.push({ itemId: e.itemId, tipo: 'saida', situacao: e.situacao, em: new Date(e.em), distanciaM: null, lat: null, lng: null, precisaoM: null })
      return true
    },
  }
  return b
}
