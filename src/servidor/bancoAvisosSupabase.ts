// Banco real do notificador: cliente Supabase com a chave de serviço, no esquema checkin.
// Só roda na função Netlify enviar-avisos; nunca é importado pelas telas.
import { TIPOS_AVISO, type TipoAviso, type TipoAvisoPessoal } from '../shared/avisos'
import { REGRAS_PADRAO } from '../shared/regras'
import type { SituacaoEntrada, SituacaoSaida } from '../shared/tipos'
import type { BancoAvisos, CandidatoAviso } from './avisos'
import { criarClienteServico, falhou } from './bancoSupabase'

type LinhaItem = {
  id: string; igreja_id: string; evento_id: string; ministerio_id: string; vinculo_id: string; local_id: string
  inicio: string; fim: string; entrada: SituacaoEntrada; saida: SituacaoSaida
  aviso_entrada_em: string | null; aviso_saida_em: string | null
  aviso_escalado_em: string | null; aviso_vespera_em: string | null; aviso_reforco_em: string | null
  criado_em: string; escala_alterada: boolean; escala_alterada_em: string | null; funcao_id: string | null
}

const COLUNAS_ITEM =
  'id, igreja_id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada, saida, aviso_entrada_em, aviso_saida_em, ' +
  'aviso_escalado_em, aviso_vespera_em, aviso_reforco_em, criado_em, escala_alterada, escala_alterada_em, funcao_id'

/** Coluna da marca de cada aviso pessoal. */
export const COLUNA_DO_AVISO: Record<TipoAvisoPessoal, string> = {
  escalado: 'aviso_escalado_em',
  vespera: 'aviso_vespera_em',
  entrada: 'aviso_entrada_em',
  reforco: 'aviso_reforco_em',
  saida: 'aviso_saida_em',
}

const unicos = (v: string[]) => [...new Set(v)]
const data = (v: string | null) => (v ? new Date(v) : null)
const LOTE = 100

type Cliente = ReturnType<typeof criarClienteServico>

/** Detalhes de até LOTE itens: o item e, por id, evento, local, vínculo, igreja e a antecedência do aviso. */
async function detalhesDoLote(cliente: Cliente, ids: string[]): Promise<CandidatoAviso[]> {
  const { data: linhas, error } = await cliente.from('itens_escala').select(COLUNAS_ITEM).in('id', ids)
  falhou('itens_escala', error)
  const itens = (linhas ?? []) as unknown as LinhaItem[]
  if (itens.length === 0) return []
  const idsIgrejas = unicos(itens.map((i) => i.igreja_id))
  const idsFuncoes = unicos(itens.map((i) => i.funcao_id).filter((f): f is string => !!f))
  const [eventos, locais, vinculos, igrejas, regras, funcoes] = await Promise.all([
    cliente.from('eventos').select('id, nome').in('id', unicos(itens.map((i) => i.evento_id))),
    cliente.from('locais').select('id, nome').in('id', unicos(itens.map((i) => i.local_id))),
    cliente.from('vinculos').select('id, usuario_id, ativo').in('id', unicos(itens.map((i) => i.vinculo_id))),
    cliente.from('igrejas').select('id, ativa, fuso').in('id', idsIgrejas),
    cliente.from('regras_igreja').select('igreja_id, aviso_min').in('igreja_id', idsIgrejas),
    idsFuncoes.length === 0 ? Promise.resolve({ data: [], error: null }) : cliente.from('funcoes').select('id, nome').in('id', idsFuncoes),
  ])
  falhou('funcoes', funcoes.error)
  const nomeFuncao = new Map(((funcoes.data ?? []) as { id: string; nome: string }[]).map((f) => [f.id, f.nome]))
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
  return itens.map((i): CandidatoAviso => {
    const usuarioId = vinculo.get(i.vinculo_id)?.usuario_id ?? null
    return {
      id: i.id,
      igrejaId: i.igreja_id,
      eventoId: i.evento_id,
      ministerioId: i.ministerio_id,
      inicio: new Date(i.inicio),
      fim: new Date(i.fim),
      entrada: i.entrada,
      saida: i.saida,
      avisoEntradaEm: data(i.aviso_entrada_em),
      avisoSaidaEm: data(i.aviso_saida_em),
      avisoEscaladoEm: data(i.aviso_escalado_em),
      avisoVesperaEm: data(i.aviso_vespera_em),
      avisoReforcoEm: data(i.aviso_reforco_em),
      criadoEm: new Date(i.criado_em),
      escalaAlteradaEm: data(i.escala_alterada_em),
      escalaAlterada: i.escala_alterada,
      usuarioId,
      comUsuario: usuarioId !== null,
      vinculoAtivo: vinculo.get(i.vinculo_id)?.ativo ?? false,
      igrejaAtiva: igreja.get(i.igreja_id)?.ativa ?? false,
      eventoNome: nomeEvento.get(i.evento_id) ?? '',
      localNome: nomeLocal.get(i.local_id) ?? '',
      funcaoNome: i.funcao_id ? nomeFuncao.get(i.funcao_id) ?? null : null,
      fuso: igreja.get(i.igreja_id)?.fuso ?? 'America/Sao_Paulo',
      avisoMin: avisoMin.get(i.igreja_id) ?? REGRAS_PADRAO.avisoMin,
    }
  })
}

export function criarBancoAvisosSupabase(cliente: Cliente = criarClienteServico()): BancoAvisos {
  return {
    async listarDevidos(agora) {
      const { data: linhas, error } = await cliente.rpc('avisos_a_enviar', { p_agora: agora.toISOString() })
      falhou('avisos_a_enviar', error)
      return ((linhas ?? []) as { item_id: string; tipo: string; ministerio_id: string }[])
        .filter((l) => (TIPOS_AVISO as readonly string[]).includes(l.tipo))
        .map((l) => ({ itemId: l.item_id, tipo: l.tipo as TipoAviso, ministerioId: l.ministerio_id }))
    },

    async carregarDetalhes(itemIds) {
      const saida: CandidatoAviso[] = []
      // em lotes de no máximo 100 ids por pedido (também evita endereço longo demais)
      for (let i = 0; i < itemIds.length; i += LOTE) saida.push(...(await detalhesDoLote(cliente, itemIds.slice(i, i + LOTE))))
      return saida
    },

    async reivindicar(itemId, tipo, em) {
      const campo = COLUNA_DO_AVISO[tipo]
      // atualização condicional: só uma de duas rodadas sobrepostas recebe a linha de volta
      const { data: linhas, error } = await cliente.from('itens_escala').update({ [campo]: em.toISOString() }).eq('id', itemId).is(campo, null).select('id')
      falhou('itens_escala', error)
      return (linhas ?? []).length === 1
    },

    async usuariosDosItens(itemIds) {
      // só item e vínculo, em lotes de 100 pedidos em paralelo de 5 em 5 (leve perto de carregarDetalhes)
      const lotes: string[][] = []
      for (let i = 0; i < itemIds.length; i += LOTE) lotes.push(itemIds.slice(i, i + LOTE))
      const vinculoDoItem = new Map<string, string>()
      for (let i = 0; i < lotes.length; i += 5) {
        const respostas = await Promise.all(lotes.slice(i, i + 5).map((ids) => cliente.from('itens_escala').select('id, vinculo_id').in('id', ids)))
        for (const r of respostas) {
          falhou('itens_escala', r.error)
          for (const l of (r.data ?? []) as { id: string; vinculo_id: string }[]) vinculoDoItem.set(l.id, l.vinculo_id)
        }
      }
      const idsVinculos = unicos([...vinculoDoItem.values()])
      const usuarioDoVinculo = new Map<string, string | null>()
      for (let i = 0; i < idsVinculos.length; i += LOTE) {
        const { data: linhas, error } = await cliente.from('vinculos').select('id, usuario_id').in('id', idsVinculos.slice(i, i + LOTE))
        falhou('vinculos', error)
        for (const v of (linhas ?? []) as { id: string; usuario_id: string | null }[]) usuarioDoVinculo.set(v.id, v.usuario_id)
      }
      return new Map([...vinculoDoItem].map(([item, vinculo]) => [item, usuarioDoVinculo.get(vinculo) ?? null]))
    },

    async reivindicarVarios(itemIds, tipo, em) {
      if (itemIds.length === 0) return []
      const campo = COLUNA_DO_AVISO[tipo]
      // atualização condicional em lotes de 100 ids (os escalados de uma escala nova cabem num pedido só: até 12 semanas)
      const ganhos: string[] = []
      for (let i = 0; i < itemIds.length; i += LOTE) {
        const { data: linhas, error } = await cliente
          .from('itens_escala')
          .update({ [campo]: em.toISOString() })
          .in('id', itemIds.slice(i, i + LOTE))
          .is(campo, null)
          .select('id')
        falhou('itens_escala', error)
        ganhos.push(...((linhas ?? []) as { id: string }[]).map((l) => l.id))
      }
      return ganhos
    },

    async reivindicarResumo(grupo, em) {
      // a chave única (evento, ministério, início) decide: quem chega depois recebe a lista vazia
      const { data: linhas, error } = await cliente
        .from('resumos_lider')
        .upsert(
          { igreja_id: grupo.igrejaId, evento_id: grupo.eventoId, ministerio_id: grupo.ministerioId, inicio: grupo.inicio.toISOString(), enviado_em: em.toISOString() },
          { onConflict: 'evento_id,ministerio_id,inicio', ignoreDuplicates: true },
        )
        .select('id')
      falhou('resumos_lider', error)
      return (linhas ?? []).length === 1
    },

    async carregarResumo(grupo) {
      const [itens, evento, ministerio, lideres, admins] = await Promise.all([
        cliente.from('itens_escala').select('vinculo_id, entrada')
          .eq('evento_id', grupo.eventoId).eq('ministerio_id', grupo.ministerioId).eq('inicio', grupo.inicio.toISOString()),
        cliente.from('eventos').select('nome').eq('id', grupo.eventoId).maybeSingle(),
        cliente.from('ministerios').select('nome').eq('id', grupo.ministerioId).maybeSingle(),
        cliente.from('vinculo_ministerios').select('vinculo_id').eq('ministerio_id', grupo.ministerioId),
        cliente.from('vinculos').select('usuario_id').eq('igreja_id', grupo.igrejaId).eq('perfil', 'admin').eq('ativo', true).not('usuario_id', 'is', null),
      ])
      falhou('itens_escala', itens.error)
      falhou('eventos', evento.error)
      falhou('ministerios', ministerio.error)
      falhou('vinculo_ministerios', lideres.error)
      falhou('vinculos', admins.error)
      const linhas = (itens.data ?? []) as { vinculo_id: string; entrada: SituacaoEntrada }[]
      const idsLideres = unicos(((lideres.data ?? []) as { vinculo_id: string }[]).map((l) => l.vinculo_id))
      const [pessoas, vinculosLideres] = await Promise.all([
        cliente.from('vinculos').select('id, nome, ativo').in('id', unicos(linhas.map((l) => l.vinculo_id))),
        idsLideres.length === 0
          ? Promise.resolve({ data: [], error: null })
          : cliente.from('vinculos').select('usuario_id').in('id', idsLideres).eq('perfil', 'lider').eq('ativo', true).not('usuario_id', 'is', null),
      ])
      falhou('vinculos', pessoas.error)
      falhou('vinculos', vinculosLideres.error)
      const pessoa = new Map(((pessoas.data ?? []) as { id: string; nome: string; ativo: boolean }[]).map((p) => [p.id, p]))
      return {
        eventoNome: (evento.data as { nome: string } | null)?.nome ?? '',
        ministerioNome: (ministerio.data as { nome: string } | null)?.nome ?? '',
        pessoas: linhas
          .filter((l) => pessoa.get(l.vinculo_id)?.ativo)
          .map((l) => ({ nome: pessoa.get(l.vinculo_id)!.nome, entrada: l.entrada })),
        destinatarios: unicos([
          ...((vinculosLideres.data ?? []) as { usuario_id: string }[]).map((v) => v.usuario_id),
          ...((admins.data ?? []) as { usuario_id: string }[]).map((v) => v.usuario_id),
        ]),
      }
    },

    async marcarAvisoTeste(usuarioId) {
      // sem p_agora: o banco usa now(), o mesmo relógio para todas as instâncias da função
      const { data: segundos, error } = await cliente.rpc('marcar_aviso_teste', { p_usuario: usuarioId })
      falhou('marcar_aviso_teste', error)
      return typeof segundos === 'number' ? segundos : 0
    },

    async listarInscricoes(usuarioId) {
      const { data: linhas, error } = await cliente.from('inscricoes_push').select('endpoint, chaves').eq('usuario_id', usuarioId)
      falhou('inscricoes_push', error)
      return ((linhas ?? []) as { endpoint: string; chaves: { p256dh?: string; auth?: string } }[])
        .filter((i) => typeof i.chaves?.p256dh === 'string' && typeof i.chaves?.auth === 'string')
        .map((i) => ({ endpoint: i.endpoint, chaves: { p256dh: i.chaves.p256dh!, auth: i.chaves.auth! } }))
    },

    async removerInscricao(endpoint) {
      const { error } = await cliente.from('inscricoes_push').delete().eq('endpoint', endpoint)
      falhou('inscricoes_push', error)
    },
  }
}
