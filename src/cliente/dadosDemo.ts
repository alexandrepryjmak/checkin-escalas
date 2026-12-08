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
import type { Dados } from './dados'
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
  proximo: number
}

function estadoInicial(): EstadoGestao {
  return {
    locais: [
      { id: 'local-templo', nome: 'Templo principal', endereco: 'Rua Exemplo, 100', lat: -26.2433, lng: -48.6384, raioM: 100 },
      { id: 'local-ensaio', nome: 'Sala de ensaio', endereco: 'Rua Exemplo, 100, fundos', lat: -26.2434, lng: -48.6385, raioM: 60 },
    ],
    ministerios: [
      { id: MINISTERIO_DEMO, nome: 'Louvor' },
      { id: 'ministerio-recepcao', nome: 'Recepção' },
      { id: 'ministerio-midia', nome: 'Mídia' },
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
    proximo: 1,
  }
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

/** Ministérios que o perfil atual gerencia: todos para o administrador, só o do líder para o líder. */
function ministeriosGeridos(): string[] | 'todos' {
  if (perfilAtual === 'admin') return 'todos'
  if (perfilAtual === 'lider') return [MINISTERIO_DEMO]
  return []
}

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
    const novo: Ministerio = { id: novoId('ministerio'), nome: nome.trim() }
    gestao.ministerios.push(novo)
    return { ...novo }
  },
  async renomearMinisterio(id, nome) {
    if (gestao.ministerios.some((m) => m.id !== id && chaveMinisterio(m.nome) === chaveMinisterio(nome))) throw new MinisterioJaExiste()
    gestao.ministerios = gestao.ministerios.map((m) => (m.id === id ? { id, nome: nome.trim() } : m))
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
  },
  async desativarPessoa(id) {
    const atual = gestao.pessoas.find((p) => p.id === id)
    if (atual) exigirOutroAdmin(id, atual.perfil, false)
    gestao.pessoas = gestao.pessoas.map((p) => (p.id === id ? { ...p, ativo: false } : p))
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
  async criarEvento(_igrejaId, nome) {
    if (perfilAtual !== 'admin' && perfilAtual !== 'lider') throw new Error(SEM_PERMISSAO)
    const novo: Evento = { id: novoId('evento'), nome: nome.trim(), repeteSemanal: false }
    gestao.eventos.push(novo)
    return { ...novo }
  },
  async renomearEvento(id, nome) {
    if (perfilAtual !== 'admin') throw new Error(SEM_PERMISSAO)
    gestao.eventos = gestao.eventos.map((e) => (e.id === id ? { ...e, nome: nome.trim() } : e))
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
      gestao.itens.push({ id: novoId('item'), ...i, inicio: new Date(i.inicio), fim: new Date(i.fim), entrada: 'aguardando', saida: 'aguardando' })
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
