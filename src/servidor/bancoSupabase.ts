// Banco real do servidor: cliente Supabase com a chave de serviço, no esquema checkin.
// Só roda na função Netlify; nunca é importado pelas telas.
import { createClient } from '@supabase/supabase-js'
import { REGRAS_PADRAO, type Regras } from '../shared/regras'
import type { SituacaoEntrada, SituacaoSaida } from '../shared/tipos'
import type { Banco } from './checkin'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function exigir(nome: string, valor: string | undefined): string {
  if (!valor) throw new Error(`Variável de ambiente ausente: ${nome}`)
  return valor
}

export function urlSupabase(): string {
  return exigir('SUPABASE_URL', process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL)
}

export function falhou(contexto: string, erro: { message: string } | null): void {
  if (erro) throw new Error(`${contexto}: ${erro.message}`)
}

export function criarClienteServico() {
  return createClient(urlSupabase(), exigir('SUPABASE_SERVICE_ROLE_KEY', process.env.SUPABASE_SERVICE_ROLE_KEY), {
    db: { schema: 'checkin' },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export function criarBancoSupabase(cliente: ReturnType<typeof criarClienteServico> = criarClienteServico()): Banco {
  return {
    async carregarItem(itemId) {
      if (!UUID.test(itemId)) return null
      const { data: item, error } = await cliente
        .from('itens_escala')
        .select('id, igreja_id, vinculo_id, local_id, inicio, fim, entrada, saida')
        .eq('id', itemId)
        .maybeSingle()
      falhou('itens_escala', error)
      if (!item) return null
      const i = item as {
        id: string; igreja_id: string; vinculo_id: string; local_id: string
        inicio: string; fim: string; entrada: SituacaoEntrada; saida: SituacaoSaida
      }
      const [vinculo, igreja, local] = await Promise.all([
        cliente.from('vinculos').select('usuario_id, ativo').eq('id', i.vinculo_id).maybeSingle(),
        cliente.from('igrejas').select('ativa').eq('id', i.igreja_id).maybeSingle(),
        cliente.from('locais').select('lat, lng, raio_m').eq('id', i.local_id).maybeSingle(),
      ])
      falhou('vinculos', vinculo.error)
      falhou('igrejas', igreja.error)
      falhou('locais', local.error)
      const v = vinculo.data as { usuario_id: string | null; ativo: boolean } | null
      const g = igreja.data as { ativa: boolean } | null
      const l = local.data as { lat: number; lng: number; raio_m: number } | null
      if (!l) return null
      return {
        id: i.id,
        igrejaId: i.igreja_id,
        vinculoUsuarioId: v?.usuario_id ?? null,
        vinculoAtivo: v?.ativo ?? false,
        igrejaAtiva: g?.ativa ?? false,
        inicio: new Date(i.inicio),
        fim: new Date(i.fim),
        entrada: i.entrada,
        saida: i.saida,
        local: { lat: l.lat, lng: l.lng, raioM: l.raio_m },
      }
    },

    async carregarRegras(igrejaId): Promise<Regras> {
      const { data, error } = await cliente
        .from('regras_igreja')
        .select('aviso_min, abre_min, tolerancia_min, fecha_min, raio_padrao_m, guarda_meses, local_exato_para')
        .eq('igreja_id', igrejaId)
        .maybeSingle()
      falhou('regras_igreja', error)
      if (!data) return REGRAS_PADRAO
      const r = data as {
        aviso_min: number; abre_min: number; tolerancia_min: number; fecha_min: number
        raio_padrao_m: number; guarda_meses: number; local_exato_para: ('admin' | 'lider')[]
      }
      return {
        avisoMin: r.aviso_min, abreMin: r.abre_min, toleranciaMin: r.tolerancia_min, fechaMin: r.fecha_min,
        raioPadraoM: r.raio_padrao_m, guardaMeses: r.guarda_meses, localExatoPara: r.local_exato_para,
      }
    },

    async termoVigente(usuarioId, igrejaId, versao) {
      const { data, error } = await cliente
        .from('aceites_termo')
        .select('id')
        .eq('usuario_id', usuarioId)
        .eq('igreja_id', igrejaId)
        .eq('versao', versao)
        .is('revogado_em', null)
        .limit(1)
      falhou('aceites_termo', error)
      return (data ?? []).length > 0
    },

    async aplicarEntrada(e) {
      const { data, error } = await cliente.rpc('registrar_entrada', {
        p_item: e.itemId,
        p_situacao: e.situacao,
        p_em: e.em.toISOString(),
        p_distancia_m: e.distanciaM,
        p_lat: e.coordenadas?.lat ?? null,
        p_lng: e.coordenadas?.lng ?? null,
        p_precisao_m: e.coordenadas?.precisaoM ?? null,
      })
      falhou('registrar_entrada', error)
      return data === true
    },

    async aplicarSaida(e) {
      const { data, error } = await cliente.rpc('registrar_saida', { p_item: e.itemId, p_situacao: e.situacao, p_em: e.em.toISOString() })
      falhou('registrar_saida', error)
      return data === true
    },
  }
}
