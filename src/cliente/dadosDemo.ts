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

export function definirPerfilDemo(perfil: PerfilId): void {
  perfilAtual = perfil
}

export function reiniciarDemo(): void {
  perfilAtual = 'admin'
  aceitesVigentes = new Set()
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
}
