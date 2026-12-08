import { EmailJaCadastrado, MinisterioJaExiste, type ResultadoImportacao, type EntradaLog, type Local, type Ministerio, type NovaPessoa, type NovoLocal, type Pessoa } from '../shared/gestao'
import { ErroAvisoTeste, INTERVALO_AVISO_TESTE_S, mensagemAguarde } from '../shared/avisoTesteApi'
import { chaveDuplicidade, MSG_ESCALA_COMECOU, podeAlterarItem, type Evento, type ItemEscala, type ResultadoCriacao } from '../shared/escala'
import { chaveMinisterio, MENSAGEM_ULTIMO_ADMIN, normalizarEmail, verificarUltimoAdmin } from '../shared/pessoas'
import { REGRAS_PADRAO, type Regras } from '../shared/regras'
import type { Perfil, SituacaoSaida, Vinculo } from '../shared/tipos'
import { ErroCheckin, type RespostaEntrada, type RespostaSaida } from '../shared/checkinApi'
import type { MinhaEscala } from '../shared/minhasEscalas'
import type { ItemPresenca } from '../shared/painel'
import { VERSAO_TERMO } from '../shared/termo'
import { emailAdminValido, MSG_DONO_ADMIN, MSG_EMAIL_ADMIN, MSG_IGREJA_NAO_ENCONTRADA, validarNovaIgreja, type IgrejaPlataforma, type NovaIgreja, type NumerosIgreja } from '../shared/plataforma'
import { registrarCheckin, type Banco, type EntradaCheckin } from '../servidor/checkin'
import {
  chaveNome, ministeriosLiderados, MSG_FUNCAO_EM_USO, MSG_LIDER_PERFIL, MSG_NIVEL_EM_USO, MSG_TIPO_EM_USO, MSG_UNIDADE_OCUPADA,
  validarMovimento, validarNivel,
  type Classificacao, type Funcao, type Lideranca, type Nivel, type NovaUnidade, type TipoClassificacao, type Unidade,
} from '../shared/estrutura'
import type { TotalMensal } from '../shared/indicadores'
import type { Dados } from './dados'
import { historicoInicial } from './historicoDemo'
import { MODO_DEMO, type PerfilId } from './demo'

// Pessoas e igreja inventadas. O estado mora no módulo: sobrevive à navegação dentro da página
// e volta ao início quando a página recarrega.
export const IGREJA_DEMO = { id: 'igreja-demo', nome: 'Transforme' }
export const MINISTERIO_DEMO = 'ministerio-louvor'

type PessoaDemo = { id: string; nome: string; email: string; perfil: Perfil | null }

export const PESSOAS_DEMO: Record<PerfilId, PessoaDemo> = {
  admin: { id: 'demo-ana', nome: 'Ana Souza', email: 'ana.souza@exemplo.com', perfil: 'admin' },
  lider: { id: 'demo-bruno', nome: 'Bruno Lima', email: 'bruno.lima@exemplo.com', perfil: 'lider' },
  consulta: { id: 'demo-carla', nome: 'Carla Dias', email: 'carla.dias@exemplo.com', perfil: 'consulta' },
  voluntario: { id: 'demo-diego', nome: 'Diego Rocha', email: 'diego.rocha@exemplo.com', perfil: 'voluntario' },
  dono: { id: 'demo-igor', nome: 'Igor Teles', email: 'igor.teles@exemplo.com', perfil: null },
}

let perfilAtual: PerfilId = 'admin'
/** Aceite vigente por igreja, com a hora do aceite. */
let aceitesVigentes = new Map<string, Date>()

type ItemDemo = ItemEscala & { saida: SituacaoSaida }
/** Registros de chegada e saída, com as mesmas colunas do banco (0012): nenhuma coordenada. */
type RegistroDemo = { itemId: string; tipo: 'entrada' | 'saida'; situacao: string; em: Date; distanciaM: number | null }

// ---- Configurações: estado em memória, com poucos registros inventados ----
type EstadoGestao = {
  locais: Local[]
  ministerios: Ministerio[]
  pessoas: Pessoa[]
  regras: Regras
  log: EntradaLog[]
  eventos: Evento[]
  itens: ItemDemo[]
  registros: RegistroDemo[]
  /** Igrejas da plataforma, com os e-mails dos administradores só para contar pessoas (a tela do dono nunca os mostra). */
  igrejas: (IgrejaPlataforma & { admins: Set<string> })[]
  niveis: Nivel[]
  unidades: Unidade[]
  liderancas: Lideranca[]
  funcoes: Funcao[]
  tipos: Record<TipoClassificacao, Classificacao[]>
  /** Totais mensais sem nomes, como a limpeza guarda (0016). */
  totais: TotalMensal[]
  proximo: number
}

function estadoInicial(): EstadoGestao {
  // histórico inventado até ontem (painel e relatórios), relativo ao relógio da página
  const historico = historicoInicial(MODO_DEMO, new Date())
  const estado: EstadoGestao = {
    locais: [
      { id: 'local-templo', nome: 'Templo principal', endereco: 'Rua Exemplo, 100', lat: -26.2433, lng: -48.6384, raioM: 100 },
      { id: 'local-ensaio', nome: 'Sala de ensaio', endereco: 'Rua Exemplo, 100, fundos', lat: -26.2434, lng: -48.6385, raioM: 60 },
    ],
    ministerios: [
      { id: MINISTERIO_DEMO, nome: 'Louvor', unidadeId: 'unidade-musica' },
      { id: 'ministerio-recepcao', nome: 'Recepção', unidadeId: 'unidade-acolhimento' },
      { id: 'ministerio-midia', nome: 'Mídia', unidadeId: 'unidade-tecnica' },
    ],
    pessoas: [
      { id: 'vinculo-demo-ana', nome: 'Ana Souza', email: 'ana.souza@exemplo.com', perfil: 'admin', ativo: true, ministerioIds: [] },
      { id: 'vinculo-demo-bruno', nome: 'Bruno Lima', email: 'bruno.lima@exemplo.com', perfil: 'lider', ativo: true, ministerioIds: [MINISTERIO_DEMO] },
      { id: 'vinculo-demo-carla', nome: 'Carla Dias', email: 'carla.dias@exemplo.com', perfil: 'consulta', ativo: true, ministerioIds: [] },
      { id: 'vinculo-demo-diego', nome: 'Diego Rocha', email: 'diego.rocha@exemplo.com', perfil: 'voluntario', ativo: true, ministerioIds: [MINISTERIO_DEMO] },
      { id: 'pessoa-elisa', nome: 'Elisa Martins', email: 'elisa.martins@exemplo.com', perfil: 'voluntario', ativo: true, ministerioIds: ['ministerio-recepcao'] },
      { id: 'pessoa-fabio', nome: 'Fábio Nunes', email: 'fabio.nunes@exemplo.com', perfil: 'voluntario', ativo: false, ministerioIds: ['ministerio-midia'] },
    ],
    regras: { ...REGRAS_PADRAO, localExatoPara: [...REGRAS_PADRAO.localExatoPara] },
    log: [],
    eventos: [],
    itens: [],
    registros: [],
    igrejas: [{ id: IGREJA_DEMO.id, nome: IGREJA_DEMO.nome, cidade: 'São Francisco do Sul', fuso: 'America/Sao_Paulo', ativa: true, admins: new Set() }],
    // estrutura de exemplo em três níveis: Campus Centro > Culto > (Música, Técnica) e Campus Centro > Acolhimento
    niveis: [
      { id: 'nivel-campus', nome: 'Campus', ordem: 1 },
      { id: 'nivel-area', nome: 'Área', ordem: 2 },
      { id: 'nivel-departamento', nome: 'Departamento', ordem: 3 },
    ],
    unidades: [
      { id: 'unidade-centro', nivelId: 'nivel-campus', paiId: null, nome: 'Campus Centro' },
      { id: 'unidade-culto', nivelId: 'nivel-area', paiId: 'unidade-centro', nome: 'Culto' },
      { id: 'unidade-acolhimento', nivelId: 'nivel-area', paiId: 'unidade-centro', nome: 'Acolhimento' },
      { id: 'unidade-musica', nivelId: 'nivel-departamento', paiId: 'unidade-culto', nome: 'Música' },
      { id: 'unidade-tecnica', nivelId: 'nivel-departamento', paiId: 'unidade-culto', nome: 'Técnica' },
    ],
    liderancas: [
      { id: 'lideranca-ana-centro', unidadeId: 'unidade-centro', vinculoId: 'vinculo-demo-ana' },
      { id: 'lideranca-bruno-musica', unidadeId: 'unidade-musica', vinculoId: 'vinculo-demo-bruno' },
    ],
    funcoes: [
      { id: 'funcao-vocal', ministerioId: MINISTERIO_DEMO, nome: 'Vocal' },
      { id: 'funcao-guitarra', ministerioId: MINISTERIO_DEMO, nome: 'Guitarra' },
      { id: 'funcao-teclado', ministerioId: MINISTERIO_DEMO, nome: 'Teclado' },
      { id: 'funcao-bateria', ministerioId: MINISTERIO_DEMO, nome: 'Bateria' },
      { id: 'funcao-porta', ministerioId: 'ministerio-recepcao', nome: 'Porta principal' },
      { id: 'funcao-acolhida', ministerioId: 'ministerio-recepcao', nome: 'Acolhida' },
      { id: 'funcao-projecao', ministerioId: 'ministerio-midia', nome: 'Projeção' },
      { id: 'funcao-som', ministerioId: 'ministerio-midia', nome: 'Som' },
      { id: 'funcao-transmissao', ministerioId: 'ministerio-midia', nome: 'Transmissão' },
    ],
    tipos: {
      evento: [
        { id: 'tipo-evento-domingo', nome: 'Culto de domingo' },
        { id: 'tipo-evento-quarta', nome: 'Culto de quarta' },
        { id: 'tipo-evento-especial', nome: 'Evento especial' },
      ],
      escala: [
        { id: 'tipo-escala-regular', nome: 'Regular' },
        { id: 'tipo-escala-reforco', nome: 'Reforço' },
        { id: 'tipo-escala-ensaio', nome: 'Ensaio' },
      ],
    },
    totais: historico.totais,
    proximo: 1,
  }
  estado.pessoas.push(...historico.pessoas)
  estado.eventos.push(...historico.eventos)
  estado.itens.push(...historico.itens)
  estado.registros.push(...historico.registros)
  return estado
}

let gestao = estadoInicial()

/** Quem acompanha mudanças nos itens (o painel): na demonstração, o aviso sai na hora, na mesma página. */
const ouvintesItens = new Set<{ igrejaId: string; aoMudar: () => void }>()
function avisarItens(): void {
  for (const o of [...ouvintesItens]) o.aoMudar()
}

function novoId(prefixo: string): string {
  return `${prefixo}-${gestao.proximo++}`
}

export function definirPerfilDemo(perfil: PerfilId): void {
  perfilAtual = perfil
}

/** Aparelhos de aviso da demonstração: endereço e a pessoa de demonstração dona dele agora. */
let inscricoesPush = new Map<string, { chaves: { p256dh: string; auth: string }; dono: PerfilId; ultimoTeste?: number }>()

/** Dono atual de cada aparelho (para os testes conferirem que o endereço passa para quem entrou por último). */
export function inscricoesPushDemo(): { endpoint: string; dono: PerfilId }[] {
  return [...inscricoesPush].map(([endpoint, i]) => ({ endpoint, dono: i.dono }))
}

export function reiniciarDemo(): void {
  perfilAtual = 'admin'
  aceitesVigentes = new Map()
  inscricoesPush = new Map()
  gestao = estadoInicial()
}

const copiaPessoa = (p: Pessoa): Pessoa => ({ ...p, ministerioIds: [...p.ministerioIds] })
const copiaRegras = (r: Regras): Regras => ({ ...r, localExatoPara: [...r.localExatoPara] })

/** Mesma recusa do gatilho do banco: a igreja não fica sem administrador ativo. */
function exigirOutroAdmin(id: string, perfil: Perfil, ativo: boolean): void {
  if (verificarUltimoAdmin(gestao.pessoas, id, { perfil, ativo })) throw new Error(MENSAGEM_ULTIMO_ADMIN)
}

/**
 * Como o gatilho vinculos_apagar_liderancas (0015): quem fica inativo ou sem perfil líder ou administrador
 * perde as lideranças de unidade, com uma linha no Registro por unidade.
 */
function apagarLiderancasSemPerfil(p: Pessoa): void {
  if (p.ativo && (p.perfil === 'lider' || p.perfil === 'admin')) return
  for (const l of gestao.liderancas.filter((x) => x.vinculoId === p.id)) {
    const unidade = gestao.unidades.find((u) => u.id === l.unidadeId)?.nome ?? ''
    gestao.log.push({ id: novoId('log'), em: new Date().toISOString(), quem: PESSOAS_DEMO[perfilAtual].nome, acao: 'Líder de unidade removido (perfil ou pessoa desativada)', alvo: `${p.nome}, ${unidade}` })
  }
  gestao.liderancas = gestao.liderancas.filter((x) => x.vinculoId !== p.id)
}

/** Ministério de outra igreja ou inexistente é recusado, como em salvar_pessoa. */
function conferirMinisterios(ids: string[]): void {
  if (ids.some((m) => !gestao.ministerios.some((x) => x.id === m))) throw new Error('Ministério inexistente')
}

function emailEmUso(email: string, ignorarId?: string): boolean {
  return gestao.pessoas.some((p) => p.id !== ignorarId && normalizarEmail(p.email) === normalizarEmail(email))
}

const SEM_PERMISSAO = 'Sem permissão para esta ação'

/** Só o dono da plataforma; o banco também recusa (42501). */
function exigirDono(): void {
  if (perfilAtual !== 'dono') throw new Error(SEM_PERMISSAO)
}

/** Como o banco: o e-mail do dono nunca vira administrador de igreja. */
function recusarDono(email: string): void {
  if (normalizarEmail(email) === normalizarEmail(PESSOAS_DEMO.dono.email)) throw new Error(MSG_DONO_ADMIN)
}

const paraIgreja = ({ id, nome, cidade, fuso, ativa }: IgrejaPlataforma): IgrejaPlataforma => ({ id, nome, cidade, fuso, ativa })
const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR')

/**
 * Escopo do líder de demonstração, como checkin.lidero (0015): o vínculo precisa estar ativo e com perfil
 * líder agora; valem o ministério que ele lidera diretamente e os que estão abaixo das unidades que ele lidera.
 * Na demonstração, a liderança direta continua sendo só o Louvor (como na versão 1): o Bruno ligado a outro
 * ministério em Pessoas serve nele como voluntário (cenário dos testes de Quem já chegou).
 */
function ministeriosDoLiderDemo(): string[] {
  const vinculoId = `vinculo-${PESSOAS_DEMO.lider.id}`
  const pessoa = gestao.pessoas.find((p) => p.id === vinculoId)
  if (!pessoa || !pessoa.ativo || pessoa.perfil !== 'lider') return []
  return ministeriosLiderados({
    diretos: pessoa.ministerioIds.filter((m) => m === MINISTERIO_DEMO),
    unidades: gestao.liderancas.filter((l) => l.vinculoId === vinculoId).map((l) => l.unidadeId),
    todasUnidades: gestao.unidades,
    ministerios: gestao.ministerios,
  })
}

/** Ministérios que o perfil atual gerencia: todos para o administrador, os do escopo do líder para o líder. */
function ministeriosGeridos(): string[] | 'todos' {
  if (perfilAtual === 'admin') return 'todos'
  if (perfilAtual === 'lider') return ministeriosDoLiderDemo()
  return []
}

/** Leitura da estrutura e dos tipos, como as políticas de 0015: admin, líder e consulta. */
const leGestao = () => perfilAtual === 'admin' || perfilAtual === 'lider' || perfilAtual === 'consulta'

function exigirAdmin(): void {
  if (perfilAtual !== 'admin') throw new Error(SEM_PERMISSAO)
}

/** Como exigirLinha no Supabase: alterar ou excluir o que não existe (ou não se pode ver) avisa sem permissão. */
function exigirExistente(lista: { id: string }[], id: string): void {
  if (!lista.some((x) => x.id === id)) throw new Error(SEM_PERMISSAO)
}

/** Nome repetido sem diferenciar caixa nem espaços das pontas, como os índices únicos do banco. */
const nomeRepetido = (lista: { id: string; nome: string }[], nome: string, ignorarId?: string) =>
  lista.some((x) => x.id !== ignorarId && chaveNome(x.nome) === chaveNome(nome))

/** Como validar_unidade e as chaves de unidades (0015). */
function conferirUnidade(id: string | null, u: NovaUnidade): void {
  if (!gestao.niveis.some((n) => n.id === u.nivelId)) throw new Error('O nível escolhido não existe nesta igreja.')
  const erro = validarMovimento(gestao.unidades, id, u.paiId)
  if (erro) throw new Error(erro)
  const irmas = gestao.unidades.filter((x) => x.paiId === u.paiId)
  if (nomeRepetido(irmas, u.nome, id ?? undefined)) throw new Error('Já existe uma unidade com este nome no mesmo lugar da estrutura.')
}

const copiaUnidade = (u: Unidade): Unidade => ({ ...u })

function geroMinisterio(id: string): boolean {
  const g = ministeriosGeridos()
  return g === 'todos' || g.includes(id)
}

/** Vínculos das pessoas de demonstração têm id "vinculo-<id do usuário>"; as demais não têm login. */
const usuarioDoVinculo = (vinculoId: string): string | null => (vinculoId.startsWith('vinculo-') ? vinculoId.slice('vinculo-'.length) : null)

/** A mesma porta Banco do servidor, sobre o estado da demonstração: a decisão é a de registrarCheckin. */
const bancoDemo: Banco = {
  async carregarItem(itemId) {
    const i = gestao.itens.find((x) => x.id === itemId)
    const local = i && gestao.locais.find((l) => l.id === i.localId)
    if (!i || !local) return null
    const pessoa = gestao.pessoas.find((p) => p.id === i.vinculoId)
    return {
      id: i.id, igrejaId: IGREJA_DEMO.id, vinculoUsuarioId: usuarioDoVinculo(i.vinculoId), vinculoAtivo: pessoa?.ativo ?? false, igrejaAtiva: true,
      inicio: new Date(i.inicio), fim: new Date(i.fim), entrada: i.entrada, saida: i.saida, local: { lat: local.lat, lng: local.lng, raioM: local.raioM },
    }
  },
  async carregarRegras() {
    return copiaRegras(gestao.regras)
  },
  async termoVigente(_usuarioId, igrejaId, versao) {
    return versao === VERSAO_TERMO && aceitesVigentes.has(igrejaId)
  },
  async aplicarEntrada(e) {
    if (e.situacao !== 'fora_do_local' && e.distanciaM !== null) throw new Error('A distância só é guardada quando a pessoa ainda não chegou')
    const i = gestao.itens.find((x) => x.id === e.itemId)
    if (!i || (i.entrada !== 'aguardando' && i.entrada !== 'fora_do_local')) return false
    i.entrada = e.situacao
    gestao.registros.push({ itemId: i.id, tipo: 'entrada', situacao: e.situacao, em: e.em, distanciaM: e.distanciaM })
    avisarItens()
    return true
  },
  async aplicarSaida(e) {
    const i = gestao.itens.find((x) => x.id === e.itemId)
    if (!i || i.saida !== 'aguardando' || (i.entrada !== 'presente' && i.entrada !== 'atrasado')) return false
    i.saida = e.situacao
    gestao.registros.push({ itemId: i.id, tipo: 'saida', situacao: e.situacao, em: e.em, distanciaM: null })
    avisarItens()
    return true
  },
}

async function tocar(e: Omit<EntradaCheckin, 'usuarioId' | 'agora'>, banco: Banco = bancoDemo, usuarioId: string = PESSOAS_DEMO[perfilAtual].id) {
  const r = await registrarCheckin(banco, { ...e, usuarioId, agora: new Date() })
  if (r.status !== 200) throw new ErroCheckin('erro' in r.corpo && r.corpo.erro !== 'metodo_nao_permitido' ? r.corpo.erro : 'falha_interna')
  return r.corpo
}

function paraMinha(i: ItemDemo): MinhaEscala {
  const ultimo = (tipo: 'entrada' | 'saida') => {
    const rs = gestao.registros.filter((r) => r.itemId === i.id && r.tipo === tipo)
    return rs.length > 0 ? new Date(rs[rs.length - 1].em) : null
  }
  return {
    id: i.id,
    eventoNome: gestao.eventos.find((e) => e.id === i.eventoId)?.nome ?? '',
    localNome: gestao.locais.find((l) => l.id === i.localId)?.nome ?? '',
    funcaoNome: i.funcaoId ? gestao.funcoes.find((f) => f.id === i.funcaoId)?.nome ?? null : null,
    inicio: new Date(i.inicio), fim: new Date(i.fim), entrada: i.entrada, saida: i.saida,
    entradaEm: ultimo('entrada'), saidaEm: ultimo('saida'),
  }
}

/**
 * Como a visão registros_visiveis (0012): a distância de quem ainda não chegou só aparece para o administrador
 * e para o líder do ministério do item, quando o perfil está em regras.localExatoPara; consulta nunca vê.
 */
function veDistancia(i: ItemDemo): boolean {
  if (!gestao.regras.localExatoPara.includes(perfilAtual as 'admin' | 'lider')) return false
  return perfilAtual === 'admin' || (perfilAtual === 'lider' && geroMinisterio(i.ministerioId))
}

/** Itens que o perfil atual pode ler: igreja toda para administrador e consulta, só os ministérios do líder. */
function itensLegiveis(): ItemDemo[] {
  if (perfilAtual === 'admin' || perfilAtual === 'consulta') return gestao.itens
  // como a política itens_ler: o líder também lê os itens em que ele mesmo está escalado
  if (perfilAtual === 'lider') return gestao.itens.filter((i) => geroMinisterio(i.ministerioId) || i.vinculoId === `vinculo-${PESSOAS_DEMO.lider.id}`)
  return []
}

function paraPresenca(i: ItemDemo, comRegistros: boolean): ItemPresenca {
  const base: ItemPresenca = { ...i, inicio: new Date(i.inicio), fim: new Date(i.fim), entradaEm: null, saidaEm: null, distanciaM: null }
  if (!comRegistros) return base
  const ultimo = (tipo: 'entrada' | 'saida') => gestao.registros.filter((r) => r.itemId === i.id && r.tipo === tipo).at(-1) ?? null
  const entrada = ultimo('entrada')
  const saida = ultimo('saida')
  return {
    ...base,
    entradaEm: entrada ? new Date(entrada.em) : null,
    saidaEm: saida ? new Date(saida.em) : null,
    // como distancia_visivel (0012): só de fora_do_local e só para quem a regra deixa ver
    distanciaM: entrada && entrada.situacao === 'fora_do_local' && veDistancia(i) ? entrada.distanciaM : null,
  }
}

/** Registros guardados na demonstração (para os testes conferirem que nenhum guarda coordenadas). */
export function registrosDemo(): RegistroDemo[] {
  return gestao.registros.map((r) => ({ ...r }))
}

export const dadosDemo: Dados = {
  async carregarSessao() {
    const pessoa = PESSOAS_DEMO[perfilAtual]
    if (!pessoa.perfil) return { vinculos: [], dono: true }
    // igreja desativada não dá acesso a ninguém, como no banco
    if (!gestao.igrejas.find((i) => i.id === IGREJA_DEMO.id)?.ativa) return { vinculos: [], dono: false }
    const vinculo: Vinculo = {
      id: `vinculo-${pessoa.id}`,
      igrejaId: IGREJA_DEMO.id,
      igrejaNome: IGREJA_DEMO.nome,
      nome: pessoa.nome,
      email: pessoa.email,
      perfil: pessoa.perfil,
      ministerioIds: pessoa.perfil === 'voluntario' || pessoa.perfil === 'lider' ? [MINISTERIO_DEMO] : [],
      ministeriosLiderados: pessoa.perfil === 'lider' ? ministeriosDoLiderDemo() : [],
    }
    return { vinculos: [vinculo], dono: false }
  },
  async termoAceito(igrejaId) {
    return aceitesVigentes.has(igrejaId)
  },
  async aceitarTermo(igrejaId) {
    aceitesVigentes.set(igrejaId, new Date())
  },
  async revogarTermo(igrejaId) {
    aceitesVigentes.delete(igrejaId)
  },
  async salvarInscricaoPush(endpoint, chaves) {
    inscricoesPush.set(endpoint, { chaves: { ...chaves }, dono: perfilAtual })
  },
  async removerInscricaoPush(endpoint) {
    if (inscricoesPush.get(endpoint)?.dono === perfilAtual) inscricoesPush.delete(endpoint)
  },
  async enviarAvisoTeste() {
    // demonstração: não há serviço de push; conta os aparelhos de quem está no perfil atual e respeita o
    // mesmo intervalo do servidor (a marca fica nos aparelhos; sem aparelho, liberado)
    const meus = [...inscricoesPush.values()].filter((i) => i.dono === perfilAtual)
    const ultimo = Math.max(...meus.map((i) => i.ultimoTeste ?? -Infinity))
    const agora = Date.now()
    if (Number.isFinite(ultimo) && agora < ultimo + INTERVALO_AVISO_TESTE_S * 1000) {
      throw new ErroAvisoTeste(mensagemAguarde(Math.ceil((ultimo + INTERVALO_AVISO_TESTE_S * 1000 - agora) / 1000)))
    }
    for (const i of meus) i.ultimoTeste = agora
    return meus.length
  },
  async lerAceiteTermo(igrejaId) {
    const em = aceitesVigentes.get(igrejaId)
    return em ? { versao: VERSAO_TERMO, aceitoEm: new Date(em) } : null
  },

  async listarMinhasEscalas(_igrejaId, vinculoId, desde) {
    const itens = gestao.itens
      .filter((i) => i.vinculoId === vinculoId && i.fim.getTime() >= desde.getTime())
      .sort((a, b) => a.inicio.getTime() - b.inicio.getTime())
      .map(paraMinha)
    return { fuso: 'America/Sao_Paulo', regras: copiaRegras(gestao.regras), itens }
  },
  async listarMeuHistorico(_igrejaId, vinculoId, ate) {
    const itens = gestao.itens
      .filter((i) => i.vinculoId === vinculoId && i.fim.getTime() < ate.getTime())
      .sort((a, b) => b.inicio.getTime() - a.inicio.getTime())
      .map(paraMinha)
    return { fuso: 'America/Sao_Paulo', itens }
  },
  async fazerCheckin(itemId, leitura) {
    return (await tocar({ itemId, tipo: 'entrada', lat: leitura.lat, lng: leitura.lng, precisaoM: leitura.precisaoM })) as RespostaEntrada
  },
  async fazerCheckout(itemId) {
    return (await tocar({ itemId, tipo: 'saida' })) as RespostaSaida
  },
  async listarLocais() {
    return gestao.locais.map((l) => ({ ...l }))
  },
  async criarLocal(_igrejaId, local: NovoLocal) {
    const novo: Local = { id: novoId('local'), ...local }
    gestao.locais.push(novo)
    return { ...novo }
  },
  async atualizarLocal(id, local) {
    gestao.locais = gestao.locais.map((l) => (l.id === id ? { id, ...local } : l))
  },
  async excluirLocal(id) {
    gestao.locais = gestao.locais.filter((l) => l.id !== id)
  },

  async listarMinisterios() {
    return gestao.ministerios.map((m) => ({ ...m }))
  },
  async criarMinisterio(_igrejaId, nome) {
    if (gestao.ministerios.some((m) => chaveMinisterio(m.nome) === chaveMinisterio(nome))) throw new MinisterioJaExiste()
    const novo: Ministerio = { id: novoId('ministerio'), nome: nome.trim(), unidadeId: null }
    gestao.ministerios.push(novo)
    return { ...novo }
  },
  async renomearMinisterio(id, nome) {
    if (gestao.ministerios.some((m) => m.id !== id && chaveMinisterio(m.nome) === chaveMinisterio(nome))) throw new MinisterioJaExiste()
    gestao.ministerios = gestao.ministerios.map((m) => (m.id === id ? { ...m, nome: nome.trim() } : m))
  },

  async definirUnidadeDoMinisterio(ministerioId, unidadeId) {
    exigirAdmin()
    if (unidadeId !== null && !gestao.unidades.some((u) => u.id === unidadeId)) throw new Error('A unidade escolhida não existe nesta igreja.')
    if (!gestao.ministerios.some((m) => m.id === ministerioId)) throw new Error(SEM_PERMISSAO)
    gestao.ministerios = gestao.ministerios.map((m) => (m.id === ministerioId ? { ...m, unidadeId } : m))
  },

  async listarEstrutura() {
    if (!leGestao()) return { niveis: [], unidades: [], liderancas: [] }
    return {
      niveis: [...gestao.niveis].sort((a, b) => a.ordem - b.ordem).map((n) => ({ ...n })),
      unidades: [...gestao.unidades].sort(porNome).map(copiaUnidade),
      liderancas: gestao.liderancas.map((l) => ({ ...l })),
    }
  },
  async criarNivel(_igrejaId, nivel) {
    exigirAdmin()
    const erros = validarNivel(gestao.niveis, null, nivel)
    if (erros.length > 0) throw new Error(erros[0])
    const novo: Nivel = { id: novoId('nivel'), nome: nivel.nome.trim(), ordem: nivel.ordem }
    gestao.niveis.push(novo)
    return { ...novo }
  },
  async atualizarNivel(id, nivel) {
    exigirAdmin()
    const erros = validarNivel(gestao.niveis, id, nivel)
    if (erros.length > 0) throw new Error(erros[0])
    gestao.niveis = gestao.niveis.map((n) => (n.id === id ? { id, nome: nivel.nome.trim(), ordem: nivel.ordem } : n))
  },
  async excluirNivel(id) {
    exigirAdmin()
    exigirExistente(gestao.niveis, id)
    if (gestao.unidades.some((u) => u.nivelId === id)) throw new Error(MSG_NIVEL_EM_USO)
    gestao.niveis = gestao.niveis.filter((n) => n.id !== id)
  },
  async criarUnidade(_igrejaId, unidade) {
    exigirAdmin()
    conferirUnidade(null, unidade)
    const nova: Unidade = { id: novoId('unidade'), nivelId: unidade.nivelId, paiId: unidade.paiId, nome: unidade.nome.trim() }
    gestao.unidades.push(nova)
    return copiaUnidade(nova)
  },
  async atualizarUnidade(id, unidade) {
    exigirAdmin()
    if (!gestao.unidades.some((u) => u.id === id)) throw new Error(SEM_PERMISSAO)
    conferirUnidade(id, unidade)
    gestao.unidades = gestao.unidades.map((u) => (u.id === id ? { id, nivelId: unidade.nivelId, paiId: unidade.paiId, nome: unidade.nome.trim() } : u))
  },
  async excluirUnidade(id) {
    exigirAdmin()
    exigirExistente(gestao.unidades, id)
    if (gestao.unidades.some((u) => u.paiId === id) || gestao.ministerios.some((m) => m.unidadeId === id)) throw new Error(MSG_UNIDADE_OCUPADA)
    gestao.unidades = gestao.unidades.filter((u) => u.id !== id)
    gestao.liderancas = gestao.liderancas.filter((l) => l.unidadeId !== id)
  },
  async adicionarLideranca(_igrejaId, unidadeId, vinculoId) {
    exigirAdmin()
    const pessoa = gestao.pessoas.find((p) => p.id === vinculoId)
    if (!pessoa || !gestao.unidades.some((u) => u.id === unidadeId)) throw new Error(SEM_PERMISSAO)
    if (!pessoa.ativo || (pessoa.perfil !== 'lider' && pessoa.perfil !== 'admin')) throw new Error(MSG_LIDER_PERFIL)
    if (gestao.liderancas.some((l) => l.unidadeId === unidadeId && l.vinculoId === vinculoId)) throw new Error('Esta pessoa já lidera esta unidade.')
    const nova: Lideranca = { id: novoId('lideranca'), unidadeId, vinculoId }
    gestao.liderancas.push(nova)
    return { ...nova }
  },
  async removerLideranca(id) {
    exigirAdmin()
    exigirExistente(gestao.liderancas, id)
    gestao.liderancas = gestao.liderancas.filter((l) => l.id !== id)
  },

  async listarFuncoes() {
    // como funcoes_ler: gestão lê todas; voluntário só a dos próprios itens
    const minhas = new Set(gestao.itens.filter((i) => i.vinculoId === `vinculo-${PESSOAS_DEMO[perfilAtual].id}`).map((i) => i.funcaoId))
    return [...gestao.funcoes]
      .filter((f) => leGestao() || minhas.has(f.id))
      .sort(porNome)
      .map((f) => ({ ...f }))
  },
  async criarFuncao(_igrejaId, ministerioId, nome) {
    if (!geroMinisterio(ministerioId) || !gestao.ministerios.some((m) => m.id === ministerioId)) throw new Error(SEM_PERMISSAO)
    if (nomeRepetido(gestao.funcoes.filter((f) => f.ministerioId === ministerioId), nome)) throw new Error('Este ministério já tem uma função com este nome.')
    const nova: Funcao = { id: novoId('funcao'), ministerioId, nome: nome.trim() }
    gestao.funcoes.push(nova)
    return { ...nova }
  },
  async renomearFuncao(id, nome) {
    const atual = gestao.funcoes.find((f) => f.id === id)
    if (!atual || !geroMinisterio(atual.ministerioId)) throw new Error(SEM_PERMISSAO)
    if (nomeRepetido(gestao.funcoes.filter((f) => f.ministerioId === atual.ministerioId), nome, id)) throw new Error('Este ministério já tem uma função com este nome.')
    gestao.funcoes = gestao.funcoes.map((f) => (f.id === id ? { ...f, nome: nome.trim() } : f))
  },
  async excluirFuncao(id) {
    const atual = gestao.funcoes.find((f) => f.id === id)
    if (!atual || !geroMinisterio(atual.ministerioId)) throw new Error(SEM_PERMISSAO)
    if (gestao.itens.some((i) => i.funcaoId === id)) throw new Error(MSG_FUNCAO_EM_USO)
    gestao.funcoes = gestao.funcoes.filter((f) => f.id !== id)
  },

  async listarTipos(_igrejaId, tipo) {
    if (!leGestao()) return []
    return [...gestao.tipos[tipo]].sort(porNome).map((t) => ({ ...t }))
  },
  async criarTipo(_igrejaId, tipo, nome) {
    exigirAdmin()
    if (nomeRepetido(gestao.tipos[tipo], nome)) throw new Error('Já existe um tipo com este nome.')
    const novo: Classificacao = { id: novoId(`tipo-${tipo}`), nome: nome.trim() }
    gestao.tipos[tipo].push(novo)
    return { ...novo }
  },
  async renomearTipo(tipo, id, nome) {
    exigirAdmin()
    exigirExistente(gestao.tipos[tipo], id)
    if (nomeRepetido(gestao.tipos[tipo], nome, id)) throw new Error('Já existe um tipo com este nome.')
    gestao.tipos[tipo] = gestao.tipos[tipo].map((t) => (t.id === id ? { id, nome: nome.trim() } : t))
  },
  async excluirTipo(tipo, id) {
    exigirAdmin()
    exigirExistente(gestao.tipos[tipo], id)
    const emUso = tipo === 'evento' ? gestao.eventos.some((e) => e.tipoEventoId === id) : gestao.itens.some((i) => i.tipoEscalaId === id)
    if (emUso) throw new Error(MSG_TIPO_EM_USO)
    gestao.tipos[tipo] = gestao.tipos[tipo].filter((t) => t.id !== id)
  },

  async listarPessoas() {
    return gestao.pessoas.map(copiaPessoa)
  },
  async criarPessoa(_igrejaId, pessoa: NovaPessoa) {
    if (emailEmUso(pessoa.email)) throw new EmailJaCadastrado()
    conferirMinisterios(pessoa.ministerioIds)
    const nova: Pessoa = { id: novoId('pessoa'), ...pessoa, email: normalizarEmail(pessoa.email), ministerioIds: [...pessoa.ministerioIds] }
    gestao.pessoas.push(nova)
    return copiaPessoa(nova)
  },
  async atualizarPessoa(_igrejaId, id, pessoa) {
    if (emailEmUso(pessoa.email, id)) throw new EmailJaCadastrado()
    conferirMinisterios(pessoa.ministerioIds)
    exigirOutroAdmin(id, pessoa.perfil, pessoa.ativo)
    gestao.pessoas = gestao.pessoas.map((p) =>
      p.id === id ? { id, ...pessoa, email: normalizarEmail(pessoa.email), ministerioIds: [...pessoa.ministerioIds] } : p,
    )
    const atualizada = gestao.pessoas.find((p) => p.id === id)
    if (atualizada) apagarLiderancasSemPerfil(atualizada)
  },
  async desativarPessoa(id) {
    const atual = gestao.pessoas.find((p) => p.id === id)
    if (atual) exigirOutroAdmin(id, atual.perfil, false)
    gestao.pessoas = gestao.pessoas.map((p) => (p.id === id ? { ...p, ativo: false } : p))
    const desativada = gestao.pessoas.find((p) => p.id === id)
    if (desativada) apagarLiderancasSemPerfil(desativada)
  },
  async importarPessoas(_igrejaId, linhas): Promise<ResultadoImportacao> {
    // espelha a função importar_pessoas do banco: tudo ou nada, ministérios só para quem entra
    const emails = new Set(gestao.pessoas.map((p) => normalizarEmail(p.email)))
    const ministerios = gestao.ministerios.map((m) => ({ ...m }))
    const pessoas: Pessoa[] = []
    let proximo = gestao.proximo
    let jaCadastradas = 0
    let ministeriosCriados = 0
    for (const l of linhas) {
      const email = normalizarEmail(l.email)
      if (emails.has(email)) {
        jaCadastradas++
        continue
      }
      emails.add(email)
      const ids: string[] = []
      if (l.ministerio.trim() !== '') {
        let m = ministerios.find((x) => chaveMinisterio(x.nome) === chaveMinisterio(l.ministerio))
        if (!m) {
          m = { id: `ministerio-${proximo++}`, nome: l.ministerio.trim() }
          ministerios.push(m)
          ministeriosCriados++
        }
        ids.push(m.id)
      }
      pessoas.push({ id: `pessoa-${proximo++}`, nome: l.nome.trim(), email, perfil: 'voluntario', ativo: true, ministerioIds: ids })
    }
    gestao.proximo = proximo
    gestao.ministerios = ministerios
    gestao.pessoas.push(...pessoas)
    return { criadas: pessoas.length, jaCadastradas, ministeriosCriados }
  },

  async lerRegras() {
    return copiaRegras(gestao.regras)
  },
  async salvarRegras(_igrejaId, regras) {
    gestao.regras = copiaRegras(regras)
  },

  async lerFuso() {
    return 'America/Sao_Paulo'
  },
  async listarEventos() {
    if (perfilAtual === 'voluntario' || perfilAtual === 'dono') return []
    return gestao.eventos.map((e) => ({ ...e }))
  },
  async criarEvento(_igrejaId, nome, tipoEventoId = null) {
    if (perfilAtual !== 'admin' && perfilAtual !== 'lider') throw new Error(SEM_PERMISSAO)
    if (tipoEventoId !== null && !gestao.tipos.evento.some((t) => t.id === tipoEventoId)) throw new Error('O tipo de evento escolhido não existe nesta igreja.')
    const novo: Evento = { id: novoId('evento'), nome: nome.trim(), repeteSemanal: false, tipoEventoId }
    gestao.eventos.push(novo)
    return { ...novo }
  },
  async renomearEvento(id, nome) {
    if (perfilAtual !== 'admin') throw new Error(SEM_PERMISSAO)
    gestao.eventos = gestao.eventos.map((e) => (e.id === id ? { ...e, nome: nome.trim() } : e))
  },
  async definirTipoDoEvento(id, tipoEventoId) {
    if (perfilAtual !== 'admin') throw new Error(SEM_PERMISSAO)
    if (!gestao.eventos.some((e) => e.id === id)) throw new Error(SEM_PERMISSAO)
    if (tipoEventoId !== null && !gestao.tipos.evento.some((t) => t.id === tipoEventoId)) throw new Error('O tipo de evento escolhido não existe nesta igreja.')
    gestao.eventos = gestao.eventos.map((e) => (e.id === id ? { ...e, tipoEventoId } : e))
  },
  async excluirEvento(id) {
    if (perfilAtual !== 'admin') throw new Error(SEM_PERMISSAO)
    // como o gatilho do banco: item que já começou ou já passou (carregado ou não) impede
    if (gestao.itens.some((i) => i.eventoId === id && !podeAlterarItem(i, gestao.regras, new Date()))) throw new Error(MSG_ESCALA_COMECOU)
    gestao.eventos = gestao.eventos.filter((e) => e.id !== id)
    gestao.itens = gestao.itens.filter((i) => i.eventoId !== id)
    avisarItens()
  },
  async listarItensEscala(_igrejaId, desde) {
    return gestao.itens
      .filter((i) => i.fim.getTime() >= desde.getTime() && geroMinisterio(i.ministerioId))
      .sort((a, b) => a.inicio.getTime() - b.inicio.getTime())
      .map((i) => ({ ...i }))
  },
  async criarItensEscala(_igrejaId, itens): Promise<ResultadoCriacao> {
    // espelha o banco: tudo ou nada nas permissões, e duplicidade (inclusive dentro do lote) é pulada
    for (const i of itens) {
      if (!geroMinisterio(i.ministerioId)) throw new Error(SEM_PERMISSAO)
      const pessoa = gestao.pessoas.find((p) => p.id === i.vinculoId)
      if (!pessoa || !pessoa.ministerioIds.includes(i.ministerioId)) throw new Error(SEM_PERMISSAO)
      if (!gestao.eventos.some((e) => e.id === i.eventoId) || !gestao.locais.some((l) => l.id === i.localId)) throw new Error('Evento ou local inexistente')
      // como as chaves de 0015: a função é do mesmo ministério do item e o tipo de escala existe
      if (i.funcaoId && !gestao.funcoes.some((f) => f.id === i.funcaoId && f.ministerioId === i.ministerioId)) throw new Error('A função escolhida não é deste ministério.')
      if (i.tipoEscalaId && !gestao.tipos.escala.some((t) => t.id === i.tipoEscalaId)) throw new Error('O tipo de escala escolhido não existe nesta igreja.')
    }
    const vistos = new Set(gestao.itens.map(chaveDuplicidade))
    let criados = 0
    let jaEscalados = 0
    for (const i of itens) {
      const chave = chaveDuplicidade(i)
      if (vistos.has(chave)) {
        jaEscalados++
        continue
      }
      vistos.add(chave)
      gestao.itens.push({
        id: novoId('item'), ...i, funcaoId: i.funcaoId ?? null, tipoEscalaId: i.tipoEscalaId ?? null,
        inicio: new Date(i.inicio), fim: new Date(i.fim), entrada: 'aguardando', saida: 'aguardando',
      })
      criados++
    }
    if (criados > 0) avisarItens()
    return { criados, jaEscalados }
  },
  async removerItensEscala(ids) {
    const alvo = gestao.itens.filter((i) => ids.includes(i.id))
    if (alvo.some((i) => !geroMinisterio(i.ministerioId))) throw new Error(SEM_PERMISSAO)
    if (alvo.some((i) => !podeAlterarItem(i, gestao.regras, new Date()))) throw new Error(MSG_ESCALA_COMECOU)
    gestao.itens = gestao.itens.filter((i) => !ids.includes(i.id))
    avisarItens()
  },

  async listarPresenca(_igrejaId, de, ate, opcoes) {
    const comRegistros = opcoes?.registros ?? true
    const ministerioIds = opcoes?.ministerioIds
    const itens = itensLegiveis()
      .filter((i) => !ministerioIds || ministerioIds.includes(i.ministerioId))
      .filter((i) => i.inicio.getTime() >= de.getTime() && i.inicio.getTime() < ate.getTime())
      .sort((a, b) => a.inicio.getTime() - b.inicio.getTime())
      .map((i) => paraPresenca(i, comRegistros))
    return { fuso: 'America/Sao_Paulo', regras: copiaRegras(gestao.regras), itens }
  },
  async listarTotaisMensais(_igrejaId, deMes, ateMes, opcoes) {
    // como a política totais_mensais_ler: admin e consulta leem tudo; líder, o escopo; os demais, nada
    let totais: TotalMensal[]
    if (perfilAtual === 'admin' || perfilAtual === 'consulta') totais = gestao.totais
    else if (perfilAtual === 'lider') totais = gestao.totais.filter((t) => t.ministerioId !== null && geroMinisterio(t.ministerioId))
    else totais = []
    const ids = opcoes?.ministerioIds
    return totais
      .filter((t) => t.mes >= deMes && t.mes <= ateMes)
      .filter((t) => !ids || (t.ministerioId !== null && ids.includes(t.ministerioId)))
      .map((t) => ({ ...t }))
  },
  assinarItens(igrejaId, aoMudar) {
    const ouvinte = { igrejaId, aoMudar }
    ouvintesItens.add(ouvinte)
    return () => {
      ouvintesItens.delete(ouvinte)
    }
  },

  async listarIgrejas() {
    exigirDono()
    return [...gestao.igrejas].sort(porNome).map(paraIgreja)
  },
  async criarIgreja(nova: NovaIgreja) {
    exigirDono()
    const erros = validarNovaIgreja(nova)
    if (erros.length > 0) throw new Error(erros[0])
    recusarDono(nova.emailAdmin)
    const id = novoId('igreja')
    gestao.igrejas.push({ id, nome: nova.nome.trim(), cidade: nova.cidade.trim(), fuso: nova.fuso.trim(), ativa: true, admins: new Set([normalizarEmail(nova.emailAdmin)]) })
    return id
  },
  async convidarAdmin(igrejaId, email) {
    exigirDono()
    if (!emailAdminValido(email)) throw new Error(MSG_EMAIL_ADMIN)
    recusarDono(email)
    const igreja = gestao.igrejas.find((i) => i.id === igrejaId)
    if (!igreja) throw new Error(MSG_IGREJA_NAO_ENCONTRADA)
    igreja.admins.add(normalizarEmail(email))
  },
  async definirIgrejaAtiva(igrejaId, ativa) {
    exigirDono()
    const igreja = gestao.igrejas.find((i) => i.id === igrejaId)
    if (!igreja) throw new Error(MSG_IGREJA_NAO_ENCONTRADA)
    igreja.ativa = ativa
  },
  async lerNumerosGerais(): Promise<NumerosIgreja[]> {
    exigirDono()
    const desde = Date.now() - 30 * 24 * 60 * 60 * 1000
    const agora = Date.now()
    return [...gestao.igrejas].sort(porNome).map((i) => {
      // só a igreja da demonstração tem dados de verdade; as criadas começam só com o administrador
      const propria = i.id === IGREJA_DEMO.id
      const itens = propria ? gestao.itens.filter((x) => x.inicio.getTime() >= desde && x.inicio.getTime() <= agora) : []
      const entradas = propria ? gestao.registros.filter((r) => r.tipo === 'entrada' && r.em.getTime() >= desde && r.em.getTime() <= agora) : []
      return {
        igrejaId: i.id, igreja: i.nome, cidade: i.cidade, ativa: i.ativa,
        pessoas: propria ? gestao.pessoas.filter((p) => p.ativo).length : i.admins.size,
        escalas30d: itens.length, checkins30d: entradas.length,
      }
    })
  },

  async listarLog() {
    return gestao.log.map((e) => ({ ...e })).reverse()
  },
  async registrarAcao(_igrejaId, acao, alvo) {
    gestao.log.push({ id: novoId('log'), em: new Date().toISOString(), quem: PESSOAS_DEMO[perfilAtual].nome, acao, alvo })
  },
}

/**
 * Só na demonstração: o "celular" de cada voluntário, para os testes (e quem demonstra) avisarem a chegada
 * e a saída de uma pessoa sem trocar de perfil. Passa pelas mesmas regras do servidor (registrarCheckin).
 */
function aparelhoDe(nome: string): { banco: Banco; itemId: string; usuarioId: string } {
  const pessoa = gestao.pessoas.find((p) => p.nome === nome)
  const item = pessoa && gestao.itens.filter((i) => i.vinculoId === pessoa.id).sort((a, b) => a.inicio.getTime() - b.inicio.getTime())[0]
  if (!item) throw new Error(`Sem escala para ${nome}`)
  const usuarioId = `aparelho-${item.vinculoId}`
  const banco: Banco = {
    ...bancoDemo,
    carregarItem: async (id) => {
      const carregado = await bancoDemo.carregarItem(id)
      return carregado && { ...carregado, vinculoUsuarioId: usuarioId }
    },
    termoVigente: async () => true,
  }
  return { banco, itemId: item.id, usuarioId }
}

// o gancho de testes só existe em desenvolvimento ou com &e2e=1 na página; a demonstração em si segue disponível
const GANCHO_DE_TESTE = import.meta.env.DEV || (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('e2e') === '1')
if (MODO_DEMO && GANCHO_DE_TESTE && typeof window !== 'undefined') {
  ;(window as unknown as { __demo: unknown }).__demo = {
    async checkin(nome: string, lat: number, lng: number) {
      const a = aparelhoDe(nome)
      await tocar({ itemId: a.itemId, tipo: 'entrada', lat, lng, precisaoM: 10 }, a.banco, a.usuarioId)
    },
    async checkout(nome: string) {
      const a = aparelhoDe(nome)
      await tocar({ itemId: a.itemId, tipo: 'saida' }, a.banco, a.usuarioId)
    },
  }
}
