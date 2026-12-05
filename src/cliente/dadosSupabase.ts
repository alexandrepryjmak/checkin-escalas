import { EmailJaCadastrado, type EntradaLog, type Local, type Ministerio, type NovaPessoa, type Pessoa } from '../shared/gestao'
import { normalizarEmail } from '../shared/pessoas'
import { REGRAS_PADRAO, type Regras } from '../shared/regras'
import type { Perfil, Vinculo } from '../shared/tipos'
import { aceiteValido, VERSAO_TERMO } from '../shared/termo'
import type { Dados } from './dados'
import { obterCliente } from './supabase'

type LinhaVinculo = { id: string; igreja_id: string; nome: string; email: string; perfil: Perfil }

function falhou(contexto: string, erro: { message: string } | null): void {
  if (erro) throw new Error(`${contexto}: ${erro.message}`)
}

type Falha = { message: string; code?: string } | null

/** 23505 = violação de unicidade (e-mail repetido na igreja). */
function conferirEmail(erro: Falha): void {
  if (erro?.code === '23505') throw new EmailJaCadastrado()
}

type LinhaLocal = { id: string; nome: string; endereco: string | null; lat: number; lng: number; raio_m: number }
const paraLocal = (l: LinhaLocal): Local => ({ id: l.id, nome: l.nome, endereco: l.endereco ?? '', lat: l.lat, lng: l.lng, raioM: l.raio_m })
const colunasLocal = (l: { nome: string; endereco: string; lat: number; lng: number; raioM: number }) => ({
  nome: l.nome.trim(),
  endereco: l.endereco.trim() === '' ? null : l.endereco.trim(),
  lat: l.lat,
  lng: l.lng,
  raio_m: l.raioM,
})

type LinhaPessoa = { id: string; nome: string; email: string; perfil: Perfil; ativo: boolean }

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
  async listarLocais(igrejaId) {
    const { data, error } = await obterCliente()
      .from('locais')
      .select('id, nome, endereco, lat, lng, raio_m')
      .eq('igreja_id', igrejaId)
      .order('nome')
    falhou('locais', error)
    return ((data ?? []) as LinhaLocal[]).map(paraLocal)
  },

  async criarLocal(igrejaId, local) {
    const { data, error } = await obterCliente()
      .from('locais')
      .insert({ igreja_id: igrejaId, ...colunasLocal(local) })
      .select('id, nome, endereco, lat, lng, raio_m')
      .single()
    falhou('locais', error)
    return paraLocal(data as LinhaLocal)
  },

  async atualizarLocal(id, local) {
    const { error } = await obterCliente().from('locais').update(colunasLocal(local)).eq('id', id)
    falhou('locais', error)
  },

  async excluirLocal(id) {
    const { error } = await obterCliente().from('locais').delete().eq('id', id)
    // 23503 = chave estrangeira: o local já está em alguma escala
    if (error?.code === '23503') throw new Error('Este local já está em escalas e não pode ser excluído.')
    falhou('locais', error)
  },

  async listarMinisterios(igrejaId) {
    const { data, error } = await obterCliente().from('ministerios').select('id, nome').eq('igreja_id', igrejaId).order('nome')
    falhou('ministerios', error)
    return (data ?? []) as Ministerio[]
  },

  async criarMinisterio(igrejaId, nome) {
    const { data, error } = await obterCliente()
      .from('ministerios')
      .insert({ igreja_id: igrejaId, nome: nome.trim() })
      .select('id, nome')
      .single()
    falhou('ministerios', error)
    return data as Ministerio
  },

  async renomearMinisterio(id, nome) {
    const { error } = await obterCliente().from('ministerios').update({ nome: nome.trim() }).eq('id', id)
    falhou('ministerios', error)
  },

  async listarPessoas(igrejaId) {
    const cliente = obterCliente()
    const [pessoas, ligacoes] = await Promise.all([
      cliente.from('vinculos').select('id, nome, email, perfil, ativo').eq('igreja_id', igrejaId).order('nome'),
      cliente.from('vinculo_ministerios').select('vinculo_id, ministerio_id').eq('igreja_id', igrejaId),
    ])
    falhou('vinculos', pessoas.error)
    falhou('vinculo_ministerios', ligacoes.error)
    const porPessoa = new Map<string, string[]>()
    for (const l of (ligacoes.data ?? []) as { vinculo_id: string; ministerio_id: string }[]) {
      porPessoa.set(l.vinculo_id, [...(porPessoa.get(l.vinculo_id) ?? []), l.ministerio_id])
    }
    return ((pessoas.data ?? []) as LinhaPessoa[]).map((p) => ({ ...p, ministerioIds: porPessoa.get(p.id) ?? [] }))
  },

  async criarPessoa(igrejaId, pessoa: NovaPessoa) {
    const cliente = obterCliente()
    const { data, error } = await cliente
      .from('vinculos')
      .insert({ igreja_id: igrejaId, nome: pessoa.nome.trim(), email: normalizarEmail(pessoa.email), perfil: pessoa.perfil, ativo: pessoa.ativo })
      .select('id, nome, email, perfil, ativo')
      .single()
    conferirEmail(error)
    falhou('vinculos', error)
    const criada = data as LinhaPessoa
    if (pessoa.ministerioIds.length > 0) {
      const { error: erroLig } = await cliente
        .from('vinculo_ministerios')
        .insert(pessoa.ministerioIds.map((m) => ({ igreja_id: igrejaId, vinculo_id: criada.id, ministerio_id: m })))
      falhou('vinculo_ministerios', erroLig)
    }
    return { ...criada, ministerioIds: [...pessoa.ministerioIds] }
  },

  async atualizarPessoa(igrejaId, id, pessoa) {
    const cliente = obterCliente()
    const { error } = await cliente
      .from('vinculos')
      .update({ nome: pessoa.nome.trim(), email: normalizarEmail(pessoa.email), perfil: pessoa.perfil, ativo: pessoa.ativo })
      .eq('id', id)
    conferirEmail(error)
    falhou('vinculos', error)

    const { data, error: erroAtuais } = await cliente.from('vinculo_ministerios').select('ministerio_id').eq('vinculo_id', id)
    falhou('vinculo_ministerios', erroAtuais)
    const atuais = new Set(((data ?? []) as { ministerio_id: string }[]).map((l) => l.ministerio_id))
    const novos = new Set(pessoa.ministerioIds)
    const remover = [...atuais].filter((m) => !novos.has(m))
    const incluir = [...novos].filter((m) => !atuais.has(m))
    if (remover.length > 0) {
      const { error: e } = await cliente.from('vinculo_ministerios').delete().eq('vinculo_id', id).in('ministerio_id', remover)
      falhou('vinculo_ministerios', e)
    }
    if (incluir.length > 0) {
      const { error: e } = await cliente
        .from('vinculo_ministerios')
        .insert(incluir.map((m) => ({ igreja_id: igrejaId, vinculo_id: id, ministerio_id: m })))
      falhou('vinculo_ministerios', e)
    }
  },

  async desativarPessoa(id) {
    const { error } = await obterCliente().from('vinculos').update({ ativo: false }).eq('id', id)
    falhou('vinculos', error)
  },

  async criarPessoasEmLote(igrejaId, pessoas) {
    if (pessoas.length === 0) return 0
    const cliente = obterCliente()
    const { data, error } = await cliente
      .from('vinculos')
      .insert(
        pessoas.map((p) => ({ igreja_id: igrejaId, nome: p.nome.trim(), email: normalizarEmail(p.email), perfil: p.perfil, ativo: p.ativo })),
      )
      .select('id, email')
    conferirEmail(error)
    falhou('vinculos', error)
    const idPorEmail = new Map(((data ?? []) as { id: string; email: string }[]).map((l) => [normalizarEmail(l.email), l.id]))
    const ligacoes = pessoas.flatMap((p) =>
      p.ministerioIds.map((m) => ({ igreja_id: igrejaId, vinculo_id: idPorEmail.get(normalizarEmail(p.email)) as string, ministerio_id: m })),
    )
    if (ligacoes.length > 0) {
      const { error: erroLig } = await cliente.from('vinculo_ministerios').insert(ligacoes)
      falhou('vinculo_ministerios', erroLig)
    }
    return pessoas.length
  },

  async lerRegras(igrejaId) {
    const { data, error } = await obterCliente()
      .from('regras_igreja')
      .select('aviso_min, abre_min, tolerancia_min, fecha_min, raio_padrao_m, guarda_meses, local_exato_para')
      .eq('igreja_id', igrejaId)
      .maybeSingle()
    falhou('regras_igreja', error)
    if (!data) return { ...REGRAS_PADRAO, localExatoPara: [...REGRAS_PADRAO.localExatoPara] }
    const l = data as {
      aviso_min: number; abre_min: number; tolerancia_min: number; fecha_min: number
      raio_padrao_m: number; guarda_meses: number; local_exato_para: ('admin' | 'lider')[]
    }
    const regras: Regras = {
      avisoMin: l.aviso_min, abreMin: l.abre_min, toleranciaMin: l.tolerancia_min, fechaMin: l.fecha_min,
      raioPadraoM: l.raio_padrao_m, guardaMeses: l.guarda_meses, localExatoPara: l.local_exato_para,
    }
    return regras
  },

  async salvarRegras(igrejaId, r) {
    const { error } = await obterCliente()
      .from('regras_igreja')
      .upsert(
        {
          igreja_id: igrejaId, aviso_min: r.avisoMin, abre_min: r.abreMin, tolerancia_min: r.toleranciaMin,
          fecha_min: r.fechaMin, raio_padrao_m: r.raioPadraoM, guarda_meses: r.guardaMeses, local_exato_para: r.localExatoPara,
        },
        { onConflict: 'igreja_id' },
      )
    falhou('regras_igreja', error)
  },

  async listarLog(igrejaId) {
    const cliente = obterCliente()
    const { data, error } = await cliente
      .from('log_acoes')
      .select('id, usuario_id, acao, alvo, em')
      .eq('igreja_id', igrejaId)
      .order('em', { ascending: false })
      .limit(500)
    falhou('log_acoes', error)
    const linhas = (data ?? []) as { id: string; usuario_id: string | null; acao: string; alvo: string | null; em: string }[]
    const usuarioIds = [...new Set(linhas.map((l) => l.usuario_id).filter((u): u is string => u !== null))]
    const nomes = new Map<string, string>()
    if (usuarioIds.length > 0) {
      const { data: pessoas, error: erroPessoas } = await cliente
        .from('vinculos')
        .select('usuario_id, nome')
        .eq('igreja_id', igrejaId)
        .in('usuario_id', usuarioIds)
      falhou('vinculos', erroPessoas)
      for (const p of (pessoas ?? []) as { usuario_id: string; nome: string }[]) nomes.set(p.usuario_id, p.nome)
    }
    return linhas.map<EntradaLog>((l) => ({
      id: l.id,
      em: l.em,
      quem: (l.usuario_id && nomes.get(l.usuario_id)) || 'Pessoa removida',
      acao: l.acao,
      alvo: l.alvo ?? '',
    }))
  },

  async registrarAcao(igrejaId, acao, alvo) {
    // usuario_id e em vêm do banco (auth.uid() e now())
    const { error } = await obterCliente().from('log_acoes').insert({ igreja_id: igrejaId, acao, alvo })
    falhou('log_acoes', error)
  },
}
