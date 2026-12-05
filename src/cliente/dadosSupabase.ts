import type { Perfil, Vinculo } from '../shared/tipos'
import { aceiteValido, VERSAO_TERMO } from '../shared/termo'
import type { Dados } from './dados'
import { obterCliente } from './supabase'

type LinhaVinculo = { id: string; igreja_id: string; nome: string; email: string; perfil: Perfil }

function falhou(contexto: string, erro: { message: string } | null): void {
  if (erro) throw new Error(`${contexto}: ${erro.message}`)
}

export const dadosSupabase: Dados = {
  async carregarSessao() {
    const cliente = obterCliente()
    // vincular_pessoa liga o e-mail do login aos vínculos cadastrados e devolve os da pessoa
    const { data: linhas, error } = await cliente.rpc('vincular_pessoa')
    falhou('vincular_pessoa', error)
    const lista = (linhas ?? []) as LinhaVinculo[]

    const { data: donoRes, error: erroDono } = await cliente.rpc('sou_dono')
    falhou('sou_dono', erroDono)
    const dono = donoRes === true

    if (lista.length === 0) return { vinculos: [], dono }

    const igrejaIds = [...new Set(lista.map((l) => l.igreja_id))]
    const vinculoIds = lista.map((l) => l.id)
    const [igrejas, ministerios] = await Promise.all([
      cliente.from('igrejas').select('id, nome').in('id', igrejaIds),
      cliente.from('vinculo_ministerios').select('vinculo_id, ministerio_id').in('vinculo_id', vinculoIds),
    ])
    falhou('igrejas', igrejas.error)
    falhou('vinculo_ministerios', ministerios.error)
    const nomes = new Map((igrejas.data ?? []).map((i: { id: string; nome: string }) => [i.id, i.nome]))

    const vinculos: Vinculo[] = lista.map((l) => ({
      id: l.id,
      igrejaId: l.igreja_id,
      igrejaNome: nomes.get(l.igreja_id) ?? '',
      nome: l.nome,
      email: l.email,
      perfil: l.perfil,
      ministerioIds: (ministerios.data ?? [])
        .filter((m: { vinculo_id: string }) => m.vinculo_id === l.id)
        .map((m: { ministerio_id: string }) => m.ministerio_id),
    }))
    return { vinculos, dono }
  },

  async termoAceito(igrejaId) {
    const { data, error } = await obterCliente()
      .from('aceites_termo')
      .select('versao, revogado_em')
      .eq('igreja_id', igrejaId)
      .order('aceito_em', { ascending: false })
      .limit(1)
    falhou('aceites_termo', error)
    const ultimo = data?.[0] as { versao: string; revogado_em: string | null } | undefined
    return aceiteValido(ultimo ? { versao: ultimo.versao, revogadoEm: ultimo.revogado_em } : null)
  },

  async aceitarTermo(igrejaId) {
    // usuario_id e aceito_em vêm do banco (auth.uid() e now())
    const { error } = await obterCliente().from('aceites_termo').insert({ igreja_id: igrejaId, versao: VERSAO_TERMO })
    falhou('aceites_termo', error)
  },

  async revogarTermo(igrejaId) {
    const { error } = await obterCliente()
      .from('aceites_termo')
      .update({ revogado_em: new Date().toISOString() })
      .eq('igreja_id', igrejaId)
      .is('revogado_em', null)
    falhou('aceites_termo', error)
  },
}
