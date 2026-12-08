import { autorDoRegistro, EmailJaCadastrado, MinisterioJaExiste, type EntradaLog, type Local, type Ministerio, type NovaPessoa, type Pessoa } from '../shared/gestao'
import { CAMINHO_FUNCAO_AVISO_TESTE, ErroAvisoTeste, mensagemAguarde } from '../shared/avisoTesteApi'
import { MSG_ESCALA_COMECOU, type Evento, type ItemEscala } from '../shared/escala'
import { MENSAGEM_ULTIMO_ADMIN, normalizarEmail } from '../shared/pessoas'
import { REGRAS_PADRAO, type Regras } from '../shared/regras'
import type { Perfil, SituacaoEntrada, SituacaoSaida, Vinculo } from '../shared/tipos'
import { CAMINHO_FUNCAO_CHECKIN, ErroCheckin, type CodigoErroCheckin, type CorpoCheckin, type RespostaEntrada, type RespostaSaida } from '../shared/checkinApi'
import type { MinhaEscala } from '../shared/minhasEscalas'
import type { ItemPresenca } from '../shared/painel'
import type { TotalMensal } from '../shared/indicadores'
import { aceiteValido, VERSAO_TERMO } from '../shared/termo'
import { MSG_DONO_ADMIN, type IgrejaPlataforma, type NovaIgreja, type NumerosIgreja } from '../shared/plataforma'
import {
  MSG_CICLO, MSG_FUNCAO_EM_USO, MSG_LIDER_PERFIL, MSG_PAI_INEXISTENTE, MSG_NIVEL_EM_USO, MSG_TIPO_EM_USO, MSG_UNIDADE_OCUPADA,
  type Classificacao, type Funcao, type Lideranca, type Nivel, type NovaUnidade, type TipoClassificacao, type Unidade,
} from '../shared/estrutura'
import type { Dados } from './dados'
import { ESQUEMA, obterCliente } from './supabase'

type LinhaVinculo = { id: string; igreja_id: string; nome: string; email: string; perfil: Perfil }

function falhou(contexto: string, erro: { message: string } | null): void {
  if (erro) throw new Error(`${contexto}: ${erro.message}`)
}

type Falha = { message: string; code?: string } | null

/** 23505 = violação de unicidade (e-mail repetido na igreja). */
function conferirEmail(erro: Falha): void {
  if (erro?.code === '23505') throw new EmailJaCadastrado()
}

/** O banco recusa mexer em escala iniciada com 42501 e esta mensagem; a tela mostra a mensagem limpa. */
function conferirEscalaIniciada(erro: Falha): void {
  if (erro && erro.message.includes(MSG_ESCALA_COMECOU)) throw new Error(MSG_ESCALA_COMECOU)
}

/** O banco recusa o e-mail do dono da plataforma no cadastro de pessoas (22023); a tela mostra a mensagem limpa. */
const MSG_EMAIL_DO_DONO = 'Este e-mail é do dono da plataforma e não pode ser cadastrado em uma igreja'
function conferirEmailDoDono(erro: Falha): void {
  if (erro && erro.message.includes(MSG_EMAIL_DO_DONO)) throw new Error(`${MSG_EMAIL_DO_DONO}. Use outra conta Google para essa pessoa.`)
}

function conferirMinisterio(erro: Falha): void {
  if (erro?.code === '23505') throw new MinisterioJaExiste()
}

const SEM_PERMISSAO = 'Sem permissão para esta ação'

/** Mensagens dos gatilhos da 0015 (23514): já são as da tela e passam como vieram. */
const MENSAGENS_DOS_GATILHOS = [MSG_CICLO, MSG_PAI_INEXISTENTE, MSG_LIDER_PERFIL]

/**
 * Erros da estrutura, funções e tipos em mensagem de tela, cada um pela causa certa:
 *  23505 nome repetido; 23503 pela restrição que falhou (`restricoes`: trecho do nome da restrição para a
 *  mensagem) ou, nas exclusões, "em uso" (`emUso`); 23514 só as mensagens conhecidas dos gatilhos; 42501 sem
 *  permissão. O resto segue como erro com contexto.
 */
function falhouCadastro(
  contexto: string,
  erro: Falha,
  mensagens: { repetido?: string; emUso?: string; restricoes?: Record<string, string> } = {},
): void {
  if (!erro) return
  if (erro.code === '23505' && mensagens.repetido) throw new Error(mensagens.repetido)
  if (erro.code === '23503') {
    for (const [restricao, mensagem] of Object.entries(mensagens.restricoes ?? {})) if (erro.message.includes(restricao)) throw new Error(mensagem)
    if (mensagens.emUso) throw new Error(mensagens.emUso)
  }
  if (erro.code === '23514') {
    const conhecida = MENSAGENS_DOS_GATILHOS.find((m) => erro.message.includes(m))
    if (conhecida) throw new Error(conhecida)
  }
  if (erro.code === '42501') throw new Error(SEM_PERMISSAO)
  falhou(contexto, erro)
}

/** Update ou exclusão que não volta linha nenhuma: a segurança por linha não deixou (ou o registro sumiu). */
function exigirLinha(linhas: unknown[] | null): void {
  if (!linhas || linhas.length === 0) throw new Error(SEM_PERMISSAO)
}

const TABELA_TIPO: Record<TipoClassificacao, string> = { evento: 'tipos_evento', escala: 'tipos_escala' }
const MSG_TIPO_REPETIDO = 'Já existe um tipo com este nome.'
const MSG_FUNCAO_REPETIDA = 'Este ministério já tem uma função com este nome.'
const MSG_UNIDADE_REPETIDA = 'Já existe uma unidade com este nome no mesmo lugar da estrutura.'

type LinhaUnidade = { id: string; nivel_id: string; pai_id: string | null; nome: string }
const paraUnidade = (u: LinhaUnidade): Unidade => ({ id: u.id, nivelId: u.nivel_id, paiId: u.pai_id, nome: u.nome })
const colunasUnidade = (u: NovaUnidade) => ({ nivel_id: u.nivelId, pai_id: u.paiId, nome: u.nome.trim() })

/** Nome e ordem de nível são únicos na igreja: a mensagem diz qual dos dois repetiu. */
function falhouNivel(erro: Falha): void {
  if (erro?.code === '23505') throw new Error(erro.message.includes('ordem') ? 'Já existe um nível com esta ordem.' : 'Já existe um nível com este nome.')
  falhouCadastro('niveis', erro, { emUso: MSG_NIVEL_EM_USO })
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

/** Grava pessoa e ministérios numa transação só (função salvar_pessoa); p_vinculo nulo cria. */
async function salvarPessoaRpc(igrejaId: string, id: string | null, pessoa: NovaPessoa): Promise<string> {
  const { data, error } = await obterCliente().rpc('salvar_pessoa', {
    p_igreja: igrejaId,
    p_vinculo: id,
    p_nome: pessoa.nome.trim(),
    p_email: normalizarEmail(pessoa.email),
    p_perfil: pessoa.perfil,
    p_ativo: pessoa.ativo,
    p_ministerios: pessoa.ministerioIds,
  })
  conferirEmail(error)
  conferirEmailDoDono(error)
  if (error?.code === '23514') throw new Error(MENSAGEM_ULTIMO_ADMIN)
  falhou('salvar_pessoa', error)
  return data as string
}

/** Funções do dono: 22023 traz a mensagem clara do banco; 42501 é quem não é dono. */
function falhouDono(contexto: string, erro: Falha): void {
  if (!erro) return
  if (erro.code === '42501') throw new Error(erro.message.includes(MSG_DONO_ADMIN) ? MSG_DONO_ADMIN : 'Sem permissão para esta ação')
  if (erro.code === '22023') throw new Error(erro.message)
  falhou(contexto, erro)
}

type LinhaMeuItem = { id: string; evento_id: string; local_id: string; inicio: string; fim: string; entrada: SituacaoEntrada; saida: SituacaoSaida; funcao_id?: string | null }

/** Completa meus itens com nome do evento, nome do local e horário dos registros (sem coordenadas). */
async function montarMinhas(linhas: LinhaMeuItem[]): Promise<MinhaEscala[]> {
  if (linhas.length === 0) return []
  const cliente = obterCliente()
  const ids = linhas.map((l) => l.id)
  const idsFuncoes = [...new Set(linhas.map((l) => l.funcao_id).filter((f): f is string => !!f))]
  const [eventos, locais, registros, funcoes] = await Promise.all([
    cliente.from('eventos').select('id, nome').in('id', [...new Set(linhas.map((l) => l.evento_id))]),
    cliente.from('locais').select('id, nome').in('id', [...new Set(linhas.map((l) => l.local_id))]),
    // só colunas sem localização; a ordem por horário deixa o último registro de cada tipo por cima
    cliente.from('registros').select('item_id, tipo, em').in('item_id', ids).order('em'),
    // a política funcoes_ler deixa a pessoa ler a função dos próprios itens
    idsFuncoes.length === 0 ? Promise.resolve({ data: [], error: null }) : cliente.from('funcoes').select('id, nome').in('id', idsFuncoes),
  ])
  falhou('eventos', eventos.error)
  falhou('locais', locais.error)
  falhou('registros', registros.error)
  falhou('funcoes', funcoes.error)
  const nomeFuncao = new Map(((funcoes.data ?? []) as { id: string; nome: string }[]).map((f) => [f.id, f.nome]))
  const nomeEvento = new Map((eventos.data ?? []).map((e: { id: string; nome: string }) => [e.id, e.nome]))
  const nomeLocal = new Map((locais.data ?? []).map((l: { id: string; nome: string }) => [l.id, l.nome]))
  const ultimo = new Map<string, Date>()
  for (const r of (registros.data ?? []) as { item_id: string; tipo: 'entrada' | 'saida'; em: string }[]) ultimo.set(`${r.item_id}|${r.tipo}`, new Date(r.em))
  return linhas.map((l) => ({
    id: l.id,
    eventoNome: nomeEvento.get(l.evento_id) ?? '',
    localNome: nomeLocal.get(l.local_id) ?? '',
    funcaoNome: l.funcao_id ? nomeFuncao.get(l.funcao_id) ?? null : null,
    inicio: new Date(l.inicio),
    fim: new Date(l.fim),
    entrada: l.entrada,
    saida: l.saida,
    entradaEm: ultimo.get(`${l.id}|entrada`) ?? null,
    saidaEm: ultimo.get(`${l.id}|saida`) ?? null,
  }))
}

const COLUNAS_MEU_ITEM = 'id, evento_id, local_id, inicio, fim, entrada, saida, funcao_id'

/** POST na função checkin com o token da sessão. Só o servidor grava chegada e saída. */
async function chamarFuncaoCheckin<T>(corpo: CorpoCheckin): Promise<T> {
  const { data } = await obterCliente().auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new ErroCheckin('nao_autenticado')
  let resposta: Response
  try {
    resposta = await fetch(CAMINHO_FUNCAO_CHECKIN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(corpo),
    })
  } catch {
    throw new ErroCheckin('falha_rede')
  }
  const json = (await resposta.json().catch(() => null)) as (T & { erro?: CodigoErroCheckin }) | null
  if (!resposta.ok || !json) throw new ErroCheckin(json?.erro ?? 'falha_interna')
  return json
}

/** O Supabase devolve no máximo 1000 linhas por pedido: por isso se lê em páginas, nunca cortando em silêncio. */
const TAMANHO_PAGINA = 1000
/** Quantos itens vão em cada pedido de registros (limita o tamanho do endereço do pedido). */
const ITENS_POR_PEDIDO = 100

async function paginar<T>(contexto: string, buscar: (de: number, ate: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<T[]> {
  const todas: T[] = []
  for (let de = 0; ; de += TAMANHO_PAGINA) {
    const { data, error } = await buscar(de, de + TAMANHO_PAGINA - 1)
    falhou(contexto, error)
    const pagina = (data ?? []) as T[]
    todas.push(...pagina)
    if (pagina.length < TAMANHO_PAGINA) return todas
  }
}

type LinhaPresenca = {
  id: string; evento_id: string; ministerio_id: string; vinculo_id: string; local_id: string; inicio: string; fim: string
  entrada: ItemPresenca['entrada']; saida: ItemPresenca['saida']; funcao_id?: string | null; tipo_escala_id?: string | null
}
type LinhaTotal = {
  mes: string; ministerio_id: string | null; ministerio_nome: string; tipo_evento_nome: string | null; tipo_escala_nome: string | null
  local_nome: string | null; funcao_nome: string | null; escalados: number; no_horario: number; depois_do_inicio: number
  fora_do_local: number; sem_confirmacao: number
}

/** Uma linha de totais_mensais no formato do app. */
export function paraTotal(l: LinhaTotal): TotalMensal {
  return {
    mes: l.mes.slice(0, 10), ministerioId: l.ministerio_id, ministerioNome: l.ministerio_nome, tipoEventoNome: l.tipo_evento_nome,
    tipoEscalaNome: l.tipo_escala_nome, localNome: l.local_nome, funcaoNome: l.funcao_nome, escalados: l.escalados,
    noHorario: l.no_horario, depoisDoInicio: l.depois_do_inicio, foraDoLocal: l.fora_do_local, semConfirmacao: l.sem_confirmacao,
  }
}

type LinhaRegistro = { id: string; item_id: string; tipo: 'entrada' | 'saida'; em: string; distancia_m: number | null }

/** Registros dos itens, só pela visão registros_visiveis (a tabela recusa ao cliente a leitura direta da distância). */
async function lerRegistros(itemIds: string[]): Promise<Map<string, LinhaRegistro[]>> {
  const porItem = new Map<string, LinhaRegistro[]>()
  const cliente = obterCliente()
  const grupos: string[][] = []
  for (let i = 0; i < itemIds.length; i += ITENS_POR_PEDIDO) grupos.push(itemIds.slice(i, i + ITENS_POR_PEDIDO))
  const lidos = await Promise.all(
    grupos.map((ids) =>
      paginar<LinhaRegistro>('registros_visiveis', (de, ate) =>
        cliente.from('registros_visiveis').select('id, item_id, tipo, em, distancia_m').in('item_id', ids).order('em').order('id').range(de, ate),
      ),
    ),
  )
  for (const r of lidos.flat()) porItem.set(r.item_id, [...(porItem.get(r.item_id) ?? []), r])
  return porItem
}

type LinhaEvento = { id: string; nome: string; repete_semanal: boolean; tipo_evento_id: string | null }
const paraEvento = (e: LinhaEvento): Evento => ({ id: e.id, nome: e.nome, repeteSemanal: e.repete_semanal, tipoEventoId: e.tipo_evento_id ?? null })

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
    // escopo do líder: ligados diretamente e abaixo das unidades que ele lidera (o banco decide de verdade)
    const liderados = new Map<string, string[]>()
    await Promise.all(
      lista
        .filter((l) => l.perfil === 'lider')
        .map(async (l) => {
          const { data, error } = await cliente.rpc('ministerios_que_lidero', { p_igreja: l.igreja_id })
          falhou('ministerios_que_lidero', error)
          liderados.set(l.id, ((data ?? []) as { ministerio_id: string }[]).map((m) => m.ministerio_id))
        }),
    )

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
      ministeriosLiderados: liderados.get(l.id) ?? [],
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

  async enviarAvisoTeste() {
    const { data } = await obterCliente().auth.getSession()
    const token = data.session?.access_token
    if (!token) throw new Error('Entre de novo para testar os avisos.')
    const resposta = await fetch(CAMINHO_FUNCAO_AVISO_TESTE, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })
    const corpo = (await resposta.json().catch(() => null)) as { aparelhos?: unknown; segundos?: unknown } | null
    if (resposta.status === 429) throw new ErroAvisoTeste(mensagemAguarde(typeof corpo?.segundos === 'number' ? corpo.segundos : 30))
    if (!resposta.ok || typeof corpo?.aparelhos !== 'number') throw new Error('Não foi possível enviar o aviso de teste agora.')
    return corpo.aparelhos
  },

  async salvarInscricaoPush(endpoint, chaves) {
    const { error } = await obterCliente().rpc('salvar_inscricao', { p_endpoint: endpoint, p_chaves: chaves })
    falhou('salvar_inscricao', error)
  },
  async removerInscricaoPush(endpoint) {
    const { error } = await obterCliente().rpc('remover_inscricao', { p_endpoint: endpoint })
    falhou('remover_inscricao', error)
  },

  async revogarTermo(igrejaId) {
    const { error } = await obterCliente()
      .from('aceites_termo')
      .update({ revogado_em: new Date().toISOString() })
      .eq('igreja_id', igrejaId)
      .is('revogado_em', null)
    falhou('aceites_termo', error)
  },
  async lerAceiteTermo(igrejaId) {
    const { data, error } = await obterCliente()
      .from('aceites_termo')
      .select('versao, aceito_em, revogado_em')
      .eq('igreja_id', igrejaId)
      .order('aceito_em', { ascending: false })
      .limit(1)
    falhou('aceites_termo', error)
    const ultimo = data?.[0] as { versao: string; aceito_em: string; revogado_em: string | null } | undefined
    if (!ultimo || !aceiteValido({ versao: ultimo.versao, revogadoEm: ultimo.revogado_em })) return null
    return { versao: ultimo.versao, aceitoEm: new Date(ultimo.aceito_em) }
  },

  async listarMinhasEscalas(igrejaId, vinculoId, desde) {
    const { data, error } = await obterCliente()
      .from('itens_escala')
      .select(COLUNAS_MEU_ITEM)
      .eq('igreja_id', igrejaId)
      .eq('vinculo_id', vinculoId)
      .gte('fim', desde.toISOString())
      .order('inicio')
      .limit(200)
    falhou('itens_escala', error)
    const [itens, regras, fuso] = await Promise.all([
      montarMinhas((data ?? []) as LinhaMeuItem[]),
      dadosSupabase.lerRegras(igrejaId),
      dadosSupabase.lerFuso(igrejaId),
    ])
    return { fuso, regras, itens }
  },

  async listarMeuHistorico(igrejaId, vinculoId, ate) {
    const { data, error } = await obterCliente()
      .from('itens_escala')
      .select(COLUNAS_MEU_ITEM)
      .eq('igreja_id', igrejaId)
      .eq('vinculo_id', vinculoId)
      .lt('fim', ate.toISOString())
      .order('inicio', { ascending: false })
      .limit(200)
    falhou('itens_escala', error)
    const [itens, fuso] = await Promise.all([montarMinhas((data ?? []) as LinhaMeuItem[]), dadosSupabase.lerFuso(igrejaId)])
    return { fuso, itens }
  },

  async fazerCheckin(itemId, leitura) {
    return chamarFuncaoCheckin<RespostaEntrada>({ itemId, tipo: 'entrada', lat: leitura.lat, lng: leitura.lng, precisaoM: leitura.precisaoM })
  },

  async fazerCheckout(itemId) {
    return chamarFuncaoCheckin<RespostaSaida>({ itemId, tipo: 'saida' })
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
    const { data, error } = await obterCliente().from('ministerios').select('id, nome, unidade_id').eq('igreja_id', igrejaId).order('nome')
    falhou('ministerios', error)
    return ((data ?? []) as { id: string; nome: string; unidade_id: string | null }[]).map<Ministerio>((m) => ({ id: m.id, nome: m.nome, unidadeId: m.unidade_id }))
  },

  async criarMinisterio(igrejaId, nome) {
    const { data, error } = await obterCliente()
      .from('ministerios')
      .insert({ igreja_id: igrejaId, nome: nome.trim() })
      .select('id, nome')
      .single()
    conferirMinisterio(error)
    falhou('ministerios', error)
    return { ...(data as { id: string; nome: string }), unidadeId: null }
  },

  async renomearMinisterio(id, nome) {
    const { error } = await obterCliente().from('ministerios').update({ nome: nome.trim() }).eq('id', id)
    conferirMinisterio(error)
    falhou('ministerios', error)
  },

  async definirUnidadeDoMinisterio(ministerioId, unidadeId) {
    const { data, error } = await obterCliente().from('ministerios').update({ unidade_id: unidadeId }).eq('id', ministerioId).select('id')
    falhouCadastro('ministerios', error, { restricoes: { ministerios_unidade_fk: 'A unidade escolhida não existe nesta igreja.' } })
    exigirLinha(data)
  },

  async listarEstrutura(igrejaId) {
    const cliente = obterCliente()
    const [niveis, unidades, liderancas] = await Promise.all([
      cliente.from('niveis').select('id, nome, ordem').eq('igreja_id', igrejaId).order('ordem'),
      cliente.from('unidades').select('id, nivel_id, pai_id, nome').eq('igreja_id', igrejaId).order('nome'),
      cliente.from('liderancas').select('id, unidade_id, vinculo_id').eq('igreja_id', igrejaId),
    ])
    falhou('niveis', niveis.error)
    falhou('unidades', unidades.error)
    falhou('liderancas', liderancas.error)
    return {
      niveis: (niveis.data ?? []) as Nivel[],
      unidades: ((unidades.data ?? []) as LinhaUnidade[]).map(paraUnidade),
      liderancas: ((liderancas.data ?? []) as { id: string; unidade_id: string; vinculo_id: string }[]).map<Lideranca>((l) => ({ id: l.id, unidadeId: l.unidade_id, vinculoId: l.vinculo_id })),
    }
  },

  async criarNivel(igrejaId, nivel) {
    const { data, error } = await obterCliente().from('niveis').insert({ igreja_id: igrejaId, nome: nivel.nome.trim(), ordem: nivel.ordem }).select('id, nome, ordem').single()
    falhouNivel(error)
    return data as Nivel
  },

  async atualizarNivel(id, nivel) {
    const { data, error } = await obterCliente().from('niveis').update({ nome: nivel.nome.trim(), ordem: nivel.ordem }).eq('id', id).select('id')
    falhouNivel(error)
    exigirLinha(data)
  },

  async excluirNivel(id) {
    const { data, error } = await obterCliente().from('niveis').delete().eq('id', id).select('id')
    falhouNivel(error)
    exigirLinha(data)
  },

  async criarUnidade(igrejaId, unidade) {
    const { data, error } = await obterCliente()
      .from('unidades')
      .insert({ igreja_id: igrejaId, ...colunasUnidade(unidade) })
      .select('id, nivel_id, pai_id, nome')
      .single()
    falhouCadastro('unidades', error, { repetido: MSG_UNIDADE_REPETIDA, restricoes: { unidades_nivel: 'O nível escolhido não existe nesta igreja.', unidades_pai: MSG_PAI_INEXISTENTE } })
    return paraUnidade(data as LinhaUnidade)
  },

  async atualizarUnidade(id, unidade) {
    const { data, error } = await obterCliente().from('unidades').update(colunasUnidade(unidade)).eq('id', id).select('id')
    falhouCadastro('unidades', error, { repetido: MSG_UNIDADE_REPETIDA, restricoes: { unidades_nivel: 'O nível escolhido não existe nesta igreja.', unidades_pai: MSG_PAI_INEXISTENTE } })
    exigirLinha(data)
  },

  async excluirUnidade(id) {
    const { data, error } = await obterCliente().from('unidades').delete().eq('id', id).select('id')
    falhouCadastro('unidades', error, { emUso: MSG_UNIDADE_OCUPADA })
    exigirLinha(data)
  },

  async adicionarLideranca(igrejaId, unidadeId, vinculoId) {
    const { data, error } = await obterCliente()
      .from('liderancas')
      .insert({ igreja_id: igrejaId, unidade_id: unidadeId, vinculo_id: vinculoId })
      .select('id, unidade_id, vinculo_id')
      .single()
    falhouCadastro('liderancas', error, {
      repetido: 'Esta pessoa já lidera esta unidade.',
      restricoes: { liderancas_unidade: 'A unidade não existe nesta igreja.', liderancas_vinculo: 'A pessoa não é desta igreja.' },
    })
    const l = data as { id: string; unidade_id: string; vinculo_id: string }
    return { id: l.id, unidadeId: l.unidade_id, vinculoId: l.vinculo_id }
  },

  async removerLideranca(id) {
    const { data, error } = await obterCliente().from('liderancas').delete().eq('id', id).select('id')
    falhouCadastro('liderancas', error)
    exigirLinha(data)
  },

  async listarFuncoes(igrejaId) {
    const { data, error } = await obterCliente().from('funcoes').select('id, ministerio_id, nome').eq('igreja_id', igrejaId).order('nome')
    falhou('funcoes', error)
    return ((data ?? []) as { id: string; ministerio_id: string; nome: string }[]).map<Funcao>((f) => ({ id: f.id, ministerioId: f.ministerio_id, nome: f.nome }))
  },

  async criarFuncao(igrejaId, ministerioId, nome) {
    const { data, error } = await obterCliente()
      .from('funcoes')
      .insert({ igreja_id: igrejaId, ministerio_id: ministerioId, nome: nome.trim() })
      .select('id, ministerio_id, nome')
      .single()
    falhouCadastro('funcoes', error, { repetido: MSG_FUNCAO_REPETIDA })
    const f = data as { id: string; ministerio_id: string; nome: string }
    return { id: f.id, ministerioId: f.ministerio_id, nome: f.nome }
  },

  async renomearFuncao(id, nome) {
    const { data, error } = await obterCliente().from('funcoes').update({ nome: nome.trim() }).eq('id', id).select('id')
    falhouCadastro('funcoes', error, { repetido: MSG_FUNCAO_REPETIDA })
    exigirLinha(data)
  },

  async excluirFuncao(id) {
    const { data, error } = await obterCliente().from('funcoes').delete().eq('id', id).select('id')
    falhouCadastro('funcoes', error, { emUso: MSG_FUNCAO_EM_USO })
    exigirLinha(data)
  },

  async listarTipos(igrejaId, tipo) {
    const { data, error } = await obterCliente().from(TABELA_TIPO[tipo]).select('id, nome').eq('igreja_id', igrejaId).order('nome')
    falhou(TABELA_TIPO[tipo], error)
    return (data ?? []) as Classificacao[]
  },

  async criarTipo(igrejaId, tipo, nome) {
    const { data, error } = await obterCliente().from(TABELA_TIPO[tipo]).insert({ igreja_id: igrejaId, nome: nome.trim() }).select('id, nome').single()
    falhouCadastro(TABELA_TIPO[tipo], error, { repetido: MSG_TIPO_REPETIDO })
    return data as Classificacao
  },

  async renomearTipo(tipo, id, nome) {
    const { data, error } = await obterCliente().from(TABELA_TIPO[tipo]).update({ nome: nome.trim() }).eq('id', id).select('id')
    falhouCadastro(TABELA_TIPO[tipo], error, { repetido: MSG_TIPO_REPETIDO })
    exigirLinha(data)
  },

  async excluirTipo(tipo, id) {
    const { data, error } = await obterCliente().from(TABELA_TIPO[tipo]).delete().eq('id', id).select('id')
    falhouCadastro(TABELA_TIPO[tipo], error, { emUso: MSG_TIPO_EM_USO })
    exigirLinha(data)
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
    const id = await salvarPessoaRpc(igrejaId, null, pessoa)
    return { id, nome: pessoa.nome.trim(), email: normalizarEmail(pessoa.email), perfil: pessoa.perfil, ativo: pessoa.ativo, ministerioIds: [...pessoa.ministerioIds] }
  },

  async atualizarPessoa(igrejaId, id, pessoa) {
    await salvarPessoaRpc(igrejaId, id, pessoa)
  },

  async desativarPessoa(id) {
    const { error } = await obterCliente().from('vinculos').update({ ativo: false }).eq('id', id)
    if (error?.code === '23514') throw new Error(MENSAGEM_ULTIMO_ADMIN)
    falhou('vinculos', error)
  },

  async importarPessoas(igrejaId, linhas) {
    if (linhas.length === 0) return { criadas: 0, jaCadastradas: 0, ministeriosCriados: 0 }
    // uma chamada, uma transação: cria os ministérios que faltam e as pessoas, ou não grava nada
    const { data, error } = await obterCliente().rpc('importar_pessoas', {
      p_igreja: igrejaId,
      p_pessoas: linhas.map((l) => ({ nome: l.nome.trim(), email: normalizarEmail(l.email), ministerio: l.ministerio.trim() })),
    })
    conferirEmailDoDono(error)
    falhou('importar_pessoas', error)
    const r = data as { criadas: number; ja_cadastradas: number; ministerios_criados: number }
    return { criadas: r.criadas, jaCadastradas: r.ja_cadastradas, ministeriosCriados: r.ministerios_criados }
  },

  async lerRegras(igrejaId) {
    const { data, error } = await obterCliente()
      .from('regras_igreja')
      .select('aviso_min, abre_min, tolerancia_min, fecha_min, raio_padrao_m, guarda_meses, local_exato_para, vespera_hora')
      .eq('igreja_id', igrejaId)
      .maybeSingle()
    falhou('regras_igreja', error)
    if (!data) return { ...REGRAS_PADRAO, localExatoPara: [...REGRAS_PADRAO.localExatoPara] }
    const l = data as {
      aviso_min: number; abre_min: number; tolerancia_min: number; fecha_min: number
      raio_padrao_m: number; guarda_meses: number; local_exato_para: ('admin' | 'lider')[]; vespera_hora?: number | null
    }
    const regras: Regras = {
      avisoMin: l.aviso_min, abreMin: l.abre_min, toleranciaMin: l.tolerancia_min, fechaMin: l.fecha_min,
      raioPadraoM: l.raio_padrao_m, guardaMeses: l.guarda_meses, localExatoPara: l.local_exato_para,
      vesperaHora: l.vespera_hora ?? REGRAS_PADRAO.vesperaHora,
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
          vespera_hora: r.vesperaHora,
        },
        { onConflict: 'igreja_id' },
      )
    falhou('regras_igreja', error)
  },

  async lerFuso(igrejaId) {
    const { data, error } = await obterCliente().from('igrejas').select('fuso').eq('id', igrejaId).single()
    falhou('igrejas', error)
    return (data as { fuso: string }).fuso
  },

  async listarEventos(igrejaId) {
    const { data, error } = await obterCliente().from('eventos').select('id, nome, repete_semanal, tipo_evento_id').eq('igreja_id', igrejaId).order('nome')
    falhou('eventos', error)
    return ((data ?? []) as LinhaEvento[]).map(paraEvento)
  },

  async criarEvento(igrejaId, nome, tipoEventoId = null) {
    const { data, error } = await obterCliente()
      .from('eventos')
      .insert({ igreja_id: igrejaId, nome: nome.trim(), tipo_evento_id: tipoEventoId })
      .select('id, nome, repete_semanal, tipo_evento_id')
      .single()
    falhouCadastro('eventos', error, { restricoes: { eventos_tipo_evento_fk: 'O tipo de evento escolhido não existe nesta igreja.' } })
    return paraEvento(data as LinhaEvento)
  },

  async renomearEvento(id, nome) {
    const { error } = await obterCliente().from('eventos').update({ nome: nome.trim() }).eq('id', id)
    falhou('eventos', error)
  },

  async definirTipoDoEvento(id, tipoEventoId) {
    const { data, error } = await obterCliente().from('eventos').update({ tipo_evento_id: tipoEventoId }).eq('id', id).select('id')
    falhouCadastro('eventos', error, { restricoes: { eventos_tipo_evento_fk: 'O tipo de evento escolhido não existe nesta igreja.' } })
    exigirLinha(data)
  },

  async excluirEvento(id) {
    const { error } = await obterCliente().from('eventos').delete().eq('id', id)
    conferirEscalaIniciada(error)
    falhou('eventos', error)
  },

  async listarItensEscala(igrejaId, desde) {
    const { data, error } = await obterCliente()
      .from('itens_escala')
      .select('id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada, funcao_id, tipo_escala_id')
      .eq('igreja_id', igrejaId)
      .gte('fim', desde.toISOString())
      .order('inicio')
      .limit(2000)
    falhou('itens_escala', error)
    type Linha = {
      id: string; evento_id: string; ministerio_id: string; vinculo_id: string; local_id: string; inicio: string; fim: string
      entrada: ItemEscala['entrada']; funcao_id: string | null; tipo_escala_id: string | null
    }
    return ((data ?? []) as Linha[]).map<ItemEscala>((l) => ({
      id: l.id, eventoId: l.evento_id, ministerioId: l.ministerio_id, vinculoId: l.vinculo_id, localId: l.local_id,
      inicio: new Date(l.inicio), fim: new Date(l.fim), entrada: l.entrada,
      funcaoId: l.funcao_id ?? null, tipoEscalaId: l.tipo_escala_id ?? null,
    }))
  },

  async criarItensEscala(igrejaId, itens) {
    if (itens.length === 0) return { criados: 0, jaEscalados: 0 }
    // um insert só (uma transação): o índice único pula quem já está escalado; entrada e saída ficam com o banco
    const { data, error } = await obterCliente()
      .from('itens_escala')
      .upsert(
        itens.map((i) => ({
          igreja_id: igrejaId, evento_id: i.eventoId, ministerio_id: i.ministerioId, vinculo_id: i.vinculoId,
          local_id: i.localId, inicio: i.inicio.toISOString(), fim: i.fim.toISOString(),
          funcao_id: i.funcaoId ?? null, tipo_escala_id: i.tipoEscalaId ?? null,
        })),
        { onConflict: 'vinculo_id,evento_id,local_id,inicio', ignoreDuplicates: true },
      )
      .select('id')
    falhouCadastro('itens_escala', error, {
      restricoes: {
        itens_escala_funcao_fk: 'A função escolhida não é deste ministério.',
        itens_escala_tipo_escala_fk: 'O tipo de escala escolhido não existe nesta igreja.',
      },
    })
    const criados = (data ?? []).length
    return { criados, jaEscalados: itens.length - criados }
  },

  async removerItensEscala(ids) {
    if (ids.length === 0) return
    const { error } = await obterCliente().from('itens_escala').delete().in('id', ids)
    conferirEscalaIniciada(error)
    falhou('itens_escala', error)
  },

  async listarPresenca(igrejaId, de, ate, opcoes) {
    const cliente = obterCliente()
    const ministerioIds = opcoes?.ministerioIds
    const [fuso, regras] = await Promise.all([dadosSupabase.lerFuso(igrejaId), dadosSupabase.lerRegras(igrejaId)])
    // a política itens_ler também deixa o líder ler os itens em que ele próprio está escalado: o filtro vai na consulta
    const linhas =
      ministerioIds && ministerioIds.length === 0
        ? []
        : await paginar<LinhaPresenca>('itens_escala', (inicio, fim) => {
            let q = cliente
              .from('itens_escala')
              .select('id, evento_id, ministerio_id, vinculo_id, local_id, inicio, fim, entrada, saida, funcao_id, tipo_escala_id')
              .eq('igreja_id', igrejaId)
              .gte('inicio', de.toISOString())
              .lt('inicio', ate.toISOString())
            if (ministerioIds) q = q.in('ministerio_id', ministerioIds)
            return q.order('inicio').order('id').range(inicio, fim)
          })
    const registros = opcoes?.registros ?? true ? await lerRegistros(linhas.map((l) => l.id)) : new Map<string, LinhaRegistro[]>()
    const itens = linhas.map<ItemPresenca>((l) => {
      const dele = registros.get(l.id) ?? []
      const ultimo = (tipo: 'entrada' | 'saida') => dele.filter((r) => r.tipo === tipo).at(-1) ?? null
      const entrada = ultimo('entrada')
      const saida = ultimo('saida')
      return {
        id: l.id, eventoId: l.evento_id, ministerioId: l.ministerio_id, vinculoId: l.vinculo_id, localId: l.local_id,
        inicio: new Date(l.inicio), fim: new Date(l.fim), entrada: l.entrada, saida: l.saida,
        funcaoId: l.funcao_id ?? null, tipoEscalaId: l.tipo_escala_id ?? null,
        entradaEm: entrada ? new Date(entrada.em) : null,
        saidaEm: saida ? new Date(saida.em) : null,
        // de quem ainda não chegou, a distância vem nula quando o banco não deixa este perfil vê-la
        distanciaM: entrada?.distancia_m ?? null,
      }
    })
    return { fuso, regras, itens }
  },

  async listarTotaisMensais(igrejaId, deMes, ateMes, opcoes) {
    const ministerioIds = opcoes?.ministerioIds
    if (ministerioIds && ministerioIds.length === 0) return []
    const cliente = obterCliente()
    // a política totais_mensais_ler decide o que cada perfil lê; o filtro do líder vai também na consulta
    const linhas = await paginar<LinhaTotal>('totais_mensais', (de, ate) => {
      let q = cliente
        .from('totais_mensais')
        .select('mes, ministerio_id, ministerio_nome, tipo_evento_nome, tipo_escala_nome, local_nome, funcao_nome, escalados, no_horario, depois_do_inicio, fora_do_local, sem_confirmacao')
        .eq('igreja_id', igrejaId)
        .gte('mes', deMes)
        .lte('mes', ateMes)
      if (ministerioIds) q = q.in('ministerio_id', ministerioIds)
      return q.order('mes').order('id').range(de, ate)
    })
    return linhas.map(paraTotal)
  },

  assinarItens(igrejaId, aoMudar) {
    const cliente = obterCliente()
    // Tempo real: depende da tabela estar na publicação supabase_realtime (migração 0008). Se não estiver,
    // a tela continua se atualizando pela consulta periódica.
    // Só INSERT e UPDATE: o Realtime não aplica RLS nem filtro a DELETE e mandaria a toda tela aberta o id dos
    // itens apagados em qualquer igreja. Um item apagado some na consulta periódica (até 30 segundos).
    const filtro = { schema: ESQUEMA, table: 'itens_escala', filter: `igreja_id=eq.${igrejaId}` }
    const canal = cliente
      .channel(`itens-escala-${igrejaId}`)
      .on('postgres_changes', { event: 'INSERT', ...filtro }, () => aoMudar())
      .on('postgres_changes', { event: 'UPDATE', ...filtro }, () => aoMudar())
      .subscribe()
    return () => {
      void cliente.removeChannel(canal)
    }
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
      quem: autorDoRegistro(l.usuario_id ? nomes.get(l.usuario_id) : undefined, l.acao),
      acao: l.acao,
      alvo: l.alvo ?? '',
    }))
  },

  async listarIgrejas() {
    // a política de leitura de igrejas deixa o dono ler todas; nada de pessoas aqui
    const { data, error } = await obterCliente().from('igrejas').select('id, nome, cidade, fuso, ativa').order('nome')
    falhou('igrejas', error)
    return ((data ?? []) as { id: string; nome: string; cidade: string | null; fuso: string; ativa: boolean }[]).map<IgrejaPlataforma>((i) => ({
      id: i.id, nome: i.nome, cidade: i.cidade ?? '', fuso: i.fuso, ativa: i.ativa,
    }))
  },

  async criarIgreja(nova: NovaIgreja) {
    const { data, error } = await obterCliente().rpc('criar_igreja', {
      p_nome: nova.nome.trim(),
      p_cidade: nova.cidade.trim(),
      p_fuso: nova.fuso.trim(),
      p_email_admin: normalizarEmail(nova.emailAdmin),
    })
    falhouDono('criar_igreja', error)
    return data as string
  },

  async convidarAdmin(igrejaId, email) {
    const { error } = await obterCliente().rpc('convidar_admin', { p_igreja: igrejaId, p_email: normalizarEmail(email) })
    falhouDono('convidar_admin', error)
  },

  async definirIgrejaAtiva(igrejaId, ativa) {
    const { error } = await obterCliente().rpc('definir_igreja_ativa', { p_igreja: igrejaId, p_ativa: ativa })
    falhouDono('definir_igreja_ativa', error)
  },

  async lerNumerosGerais() {
    const { data, error } = await obterCliente().rpc('numeros_gerais')
    falhouDono('numeros_gerais', error)
    return ((data ?? []) as { igreja_id: string; igreja: string; cidade: string | null; ativa: boolean; pessoas: number; escalas_30d: number; checkins_30d: number }[]).map<NumerosIgreja>((n) => ({
      igrejaId: n.igreja_id, igreja: n.igreja, cidade: n.cidade ?? '', ativa: n.ativa,
      pessoas: n.pessoas, escalas30d: n.escalas_30d, checkins30d: n.checkins_30d,
    }))
  },

  async registrarAcao(igrejaId, acao, alvo) {
    // usuario_id e em vêm do banco (auth.uid() e now())
    const { error } = await obterCliente().from('log_acoes').insert({ igreja_id: igrejaId, acao, alvo })
    falhou('log_acoes', error)
  },
}
