import { EmailJaCadastrado, type EntradaLog, type Local, type Ministerio, type NovaPessoa, type NovoLocal, type Pessoa } from '../shared/gestao'
import { normalizarEmail } from '../shared/pessoas'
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
  proximo: number
}

function estadoInicial(): EstadoGestao {
  return {
    locais: [
      { id: 'local-templo', nome: 'Templo principal', endereco: 'Rua Exemplo, 100', lat: -26.2433, lng: -48.6384, raioM: 100 },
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

function emailEmUso(email: string, ignorarId?: string): boolean {
  return gestao.pessoas.some((p) => p.id !== ignorarId && normalizarEmail(p.email) === normalizarEmail(email))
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
    const novo: Ministerio = { id: novoId('ministerio'), nome: nome.trim() }
    gestao.ministerios.push(novo)
    return { ...novo }
  },
  async renomearMinisterio(id, nome) {
    gestao.ministerios = gestao.ministerios.map((m) => (m.id === id ? { id, nome: nome.trim() } : m))
  },

  async listarPessoas() {
    return gestao.pessoas.map(copiaPessoa)
  },
  async criarPessoa(_igrejaId, pessoa: NovaPessoa) {
    if (emailEmUso(pessoa.email)) throw new EmailJaCadastrado()
    const nova: Pessoa = { id: novoId('pessoa'), ...pessoa, email: normalizarEmail(pessoa.email), ministerioIds: [...pessoa.ministerioIds] }
    gestao.pessoas.push(nova)
    return copiaPessoa(nova)
  },
  async atualizarPessoa(_igrejaId, id, pessoa) {
    if (emailEmUso(pessoa.email, id)) throw new EmailJaCadastrado()
    gestao.pessoas = gestao.pessoas.map((p) =>
      p.id === id ? { id, ...pessoa, email: normalizarEmail(pessoa.email), ministerioIds: [...pessoa.ministerioIds] } : p,
    )
  },
  async desativarPessoa(id) {
    gestao.pessoas = gestao.pessoas.map((p) => (p.id === id ? { ...p, ativo: false } : p))
  },
  async criarPessoasEmLote(_igrejaId, pessoas) {
    const emails = new Set<string>()
    for (const p of pessoas) {
      const e = normalizarEmail(p.email)
      if (emailEmUso(e) || emails.has(e)) throw new EmailJaCadastrado()
      emails.add(e)
    }
    for (const p of pessoas) {
      gestao.pessoas.push({ id: novoId('pessoa'), ...p, email: normalizarEmail(p.email), ministerioIds: [...p.ministerioIds] })
    }
    return pessoas.length
  },

  async lerRegras() {
    return copiaRegras(gestao.regras)
  },
  async salvarRegras(_igrejaId, regras) {
    gestao.regras = copiaRegras(regras)
  },

  async listarLog() {
    return gestao.log.map((e) => ({ ...e })).reverse()
  },
  async registrarAcao(_igrejaId, acao, alvo) {
    gestao.log.push({ id: novoId('log'), em: new Date().toISOString(), quem: PESSOAS_DEMO[perfilAtual].nome, acao, alvo })
  },
}
