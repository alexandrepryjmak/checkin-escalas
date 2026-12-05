// Banco real do notificador: cliente Supabase com a chave de serviço, no esquema checkin.
// Só roda na função Netlify enviar-avisos; nunca é importado pelas telas.
import { REGRAS_PADRAO, type Regras } from '../shared/regras'
import type { SituacaoEntrada, SituacaoSaida } from '../shared/tipos'
import type { BancoAvisos, CandidatoAviso } from './avisos'
import { criarClienteServico, falhou } from './bancoSupabase'

type LinhaItem = {
  id: string; igreja_id: string; evento_id: string; vinculo_id: string; local_id: string
  inicio: string; fim: string; entrada: SituacaoEntrada; saida: SituacaoSaida
  aviso_entrada_em: string | null; aviso_saida_em: string | null
}

const unicos = (v: string[]) => [...new Set(v)]

export function criarBancoAvisosSupabase(cliente: ReturnType<typeof criarClienteServico> = criarClienteServico()): BancoAvisos {
  return {
    async carregarCandidatos(desde, ate) {
      // janela de 25 h: poucos itens; a seleção fina (situação, marcas de aviso, regras) é de selecionarAvisos
      const { data, error } = await cliente
        .from('itens_escala')
        .select('id, igreja_id, evento_id, vinculo_id, local_id, inicio, fim, entrada, saida, aviso_entrada_em, aviso_saida_em')
        .gte('fim', desde.toISOString())
        .lte('inicio', ate.toISOString())
        .limit(5000)
      falhou('itens_escala', error)
      const itens = (data ?? []) as LinhaItem[]
      if (itens.length === 0) return []
      const [eventos, locais, vinculos] = await Promise.all([
        cliente.from('eventos').select('id, nome').in('id', unicos(itens.map((i) => i.evento_id))),
        cliente.from('locais').select('id, nome').in('id', unicos(itens.map((i) => i.local_id))),
        cliente.from('vinculos').select('id, usuario_id, ativo').in('id', unicos(itens.map((i) => i.vinculo_id))),
      ])
      falhou('eventos', eventos.error)
      falhou('locais', locais.error)
      falhou('vinculos', vinculos.error)
      const igrejas = await cliente.from('igrejas').select('id, ativa, fuso').in('id', unicos(itens.map((i) => i.igreja_id)))
      falhou('igrejas', igrejas.error)
      const nomeEvento = new Map((eventos.data ?? []).map((e: { id: string; nome: string }) => [e.id, e.nome]))
      const nomeLocal = new Map((locais.data ?? []).map((l: { id: string; nome: string }) => [l.id, l.nome]))
      const vinculo = new Map((vinculos.data ?? []).map((v: { id: string; usuario_id: string | null; ativo: boolean }) => [v.id, v]))
      const igreja = new Map((igrejas.data ?? []).map((g: { id: string; ativa: boolean; fuso: string }) => [g.id, g]))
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
      }))
    },

    async carregarRegras(igrejaIds) {
      const m = new Map<string, Regras>()
      if (igrejaIds.length === 0) return m
      const { data, error } = await cliente
        .from('regras_igreja')
        .select('igreja_id, aviso_min, abre_min, tolerancia_min, fecha_min')
        .in('igreja_id', igrejaIds)
      falhou('regras_igreja', error)
      for (const r of (data ?? []) as { igreja_id: string; aviso_min: number; abre_min: number; tolerancia_min: number; fecha_min: number }[]) {
        m.set(r.igreja_id, { ...REGRAS_PADRAO, avisoMin: r.aviso_min, abreMin: r.abre_min, toleranciaMin: r.tolerancia_min, fechaMin: r.fecha_min })
      }
      return m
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
