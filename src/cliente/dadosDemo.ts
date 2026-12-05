import { EmailJaCadastrado, MinisterioJaExiste, type ResultadoImportacao, type EntradaLog, type Local, type Ministerio, type NovaPessoa, type NovoLocal, type Pessoa } from '../shared/gestao'
import { chaveDuplicidade, MSG_ESCALA_COMECOU, podeAlterarItem, type Evento, type ItemEscala, type ResultadoCriacao } from '../shared/escala'
import { chaveMinisterio, MENSAGEM_ULTIMO_ADMIN, normalizarEmail, verificarUltimoAdmin } from '../shared/pessoas'
import { REGRAS_PADRAO, type Regras } from '../shared/regras'
import type { Perfil, Vinculo } from '../shared/tipos'
import type { Dados } from './dados'
import type { PerfilId } from './demo'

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
let aceitesVigentes = new Set<string>()

// ---- Configurações: estado em memória, com poucos registros inventados ----
type EstadoGestao = {
  locais: Local[]
  ministerios: Ministerio[]
  pessoas: Pessoa[]
  regras: Regras
  log: EntradaLog[]
  eventos: Evento[]
  itens: ItemEscala[]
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
    proximo: 1,
  }
}

let gestao = estadoInicial()

function novoId(prefixo: string): string {
  return `${prefixo}-${gestao.proximo++}`
}

export function definirPerfilDemo(perfil: PerfilId): void {
  perfilAtual = perfil
}

export function reiniciarDemo(): void {
  perfilAtual = 'admin'
  aceitesVigentes = new Set()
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

export const dadosDemo: Dados = {
  async carregarSessao() {
    const pessoa = PESSOAS_DEMO[perfilAtual]
    if (!pessoa.perfil) return { vinculos: [], dono: true }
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
    aceitesVigentes.add(igrejaId)
  },
  async revogarTermo(igrejaId) {
    aceitesVigentes.delete(igrejaId)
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
      gestao.itens.push({ id: novoId('item'), ...i, inicio: new Date(i.inicio), fim: new Date(i.fim), entrada: 'aguardando' })
      criados++
    }
    return { criados, jaEscalados }
  },
  async removerItensEscala(ids) {
    const alvo = gestao.itens.filter((i) => ids.includes(i.id))
    if (alvo.some((i) => !geroMinisterio(i.ministerioId))) throw new Error(SEM_PERMISSAO)
    if (alvo.some((i) => !podeAlterarItem(i, gestao.regras, new Date()))) throw new Error(MSG_ESCALA_COMECOU)
    gestao.itens = gestao.itens.filter((i) => !ids.includes(i.id))
  },

  async listarLog() {
    return gestao.log.map((e) => ({ ...e })).reverse()
  },
  async registrarAcao(_igrejaId, acao, alvo) {
    gestao.log.push({ id: novoId('log'), em: new Date().toISOString(), quem: PESSOAS_DEMO[perfilAtual].nome, acao, alvo })
  },
}
