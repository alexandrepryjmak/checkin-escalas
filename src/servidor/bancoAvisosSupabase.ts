// Banco real do notificador: cliente Supabase com a chave de serviço, no esquema checkin.
// Só roda na função Netlify enviar-avisos; nunca é importado pelas telas.
import { REGRAS_PADRAO } from '../shared/regras'
import type { SituacaoEntrada, SituacaoSaida } from '../shared/tipos'
import type { BancoAvisos, CandidatoAviso } from './avisos'
import { criarClienteServico, falhou } from './bancoSupabase'

type LinhaItem = {
  id: string; igreja_id: string; evento_id: string; vinculo_id: string; local_id: string
  inicio: string; fim: string; entrada: SituacaoEntrada; saida: SituacaoSaida
  aviso_entrada_em: string | null; aviso_saida_em: string | null
}

const unicos = (v: string[]) => [...new Set(v)]
const LOTE = 100

type Cliente = ReturnType<typeof criarClienteServico>

/** Detalhes de até LOTE itens: o item e, por id, evento, local, vínculo, igreja e a antecedência do aviso. */
async function detalhesDoLote(cliente: Cliente, ids: string[]): Promise<CandidatoAviso[]> {
  const { data, error } = await cliente
    .from('itens_escala')
    .select('id, igreja_id, evento_id, vinculo_id, local_id, inicio, fim, entrada, saida, aviso_entrada_em, aviso_saida_em')
    .in('id', ids)
  falhou('itens_escala', error)
  const itens = (data ?? []) as LinhaItem[]
  if (itens.length === 0) return []
  const idsIgrejas = unicos(itens.map((i) => i.igreja_id))
  const [eventos, locais, vinculos, igrejas, regras] = await Promise.all([
    cliente.from('eventos').select('id, nome').in('id', unicos(itens.map((i) => i.evento_id))),
    cliente.from('locais').select('id, nome').in('id', unicos(itens.map((i) => i.local_id))),
    cliente.from('vinculos').select('id, usuario_id, ativo').in('id', unicos(itens.map((i) => i.vinculo_id))),
    cliente.from('igrejas').select('id, ativa, fuso').in('id', idsIgrejas),
    cliente.from('regras_igreja').select('igreja_id, aviso_min').in('igreja_id', idsIgrejas),
  ])
  falhou('eventos', eventos.error)
  falhou('locais', locais.error)
  falhou('vinculos', vinculos.error)
  falhou('igrejas', igrejas.error)
  falhou('regras_igreja', regras.error)
  const nomeEvento = new Map((eventos.data ?? []).map((e: { id: string; nome: string }) => [e.id, e.nome]))
  const nomeLocal = new Map((locais.data ?? []).map((l: { id: string; nome: string }) => [l.id, l.nome]))
  const vinculo = new Map((vinculos.data ?? []).map((v: { id: string; usuario_id: string | null; ativo: boolean }) => [v.id, v]))
  const igreja = new Map((igrejas.data ?? []).map((g: { id: string; ativa: boolean; fuso: string }) => [g.id, g]))
  const avisoMin = new Map((regras.data ?? []).map((r: { igreja_id: string; aviso_min: number }) => [r.igreja_id, r.aviso_min]))
  return itens.map((i): CandidatoAviso => ({
    id: i.id,
    igrejaId: i.igreja_id,
    inicio: new Date(i.inicio),
    fim: new Date(i.fim),
    entrada: i.entrada,
    saida: i.saida,
    avisoEntradaEm: i.aviso_entrada_em ? new Date(i.aviso_entrada_em) : null,
    avisoSaidaEm: i.aviso_saida_em ? new Date(i.aviso_saida_em) : null,
    usuarioId: vinculo.get(i.vinculo_id)?.usuario_id ?? null,
    vinculoAtivo: vinculo.get(i.vinculo_id)?.ativo ?? false,
    igrejaAtiva: igreja.get(i.igreja_id)?.ativa ?? false,
    eventoNome: nomeEvento.get(i.evento_id) ?? '',
    localNome: nomeLocal.get(i.local_id) ?? '',
    fuso: igreja.get(i.igreja_id)?.fuso ?? 'America/Sao_Paulo',
    avisoMin: avisoMin.get(i.igreja_id) ?? REGRAS_PADRAO.avisoMin,
  }))
}

export function criarBancoAvisosSupabase(cliente: Cliente = criarClienteServico()): BancoAvisos {
  return {
    async listarDevidos(agora) {
      const { data, error } = await cliente.rpc('avisos_a_enviar', { p_agora: agora.toISOString() })
      falhou('avisos_a_enviar', error)
      return ((data ?? []) as { item_id: string; tipo: string }[])
        .filter((l) => l.tipo === 'entrada' || l.tipo === 'saida')
        .map((l) => ({ itemId: l.item_id, tipo: l.tipo as 'entrada' | 'saida' }))
    },

    async carregarDetalhes(itemIds) {
      const saida: CandidatoAviso[] = []
      // em lotes de no máximo 100 ids por pedido (também evita endereço longo demais)
      for (let i = 0; i < itemIds.length; i += LOTE) saida.push(...(await detalhesDoLote(cliente, itemIds.slice(i, i + LOTE))))
      return saida
    },

    async reivindicar(itemId, tipo, em) {
      const campo = tipo === 'entrada' ? 'aviso_entrada_em' : 'aviso_saida_em'
      // atualização condicional: só uma de duas rodadas sobrepostas recebe a linha de volta
      const { data, error } = await cliente.from('itens_escala').update({ [campo]: em.toISOString() }).eq('id', itemId).is(campo, null).select('id')
      falhou('itens_escala', error)
      return (data ?? []).length === 1
    },

    async listarInscricoes(usuarioId) {
      const { data, error } = await cliente.from('inscricoes_push').select('endpoint, chaves').eq('usuario_id', usuarioId)
      falhou('inscricoes_push', error)
      return ((data ?? []) as { endpoint: string; chaves: { p256dh?: string; auth?: string } }[])
        .filter((i) => typeof i.chaves?.p256dh === 'string' && typeof i.chaves?.auth === 'string')
        .map((i) => ({ endpoint: i.endpoint, chaves: { p256dh: i.chaves.p256dh!, auth: i.chaves.auth! } }))
    },

    async removerInscricao(endpoint) {
      const { error } = await cliente.from('inscricoes_push').delete().eq('endpoint', endpoint)
      falhou('inscricoes_push', error)
    },
  }
}
