import type { Perfil } from '../shared/tipos'

export type ItemMenu = { rotulo: string; caminho: string }

/** Quem tem perfil de gestão também pode ser escalado: abre a mesma tela de check-in do voluntário. */
export const CAMINHO_MINHAS_ESCALAS = '/minhas-escalas'
/** A área do administrador tem subtelas: a rota casa com tudo abaixo deste caminho. */
export const CAMINHO_CONFIGURACOES = '/configuracoes'
export const CAMINHO_ESCALAS = '/escalas'
const MINHAS_ESCALAS: ItemMenu = { rotulo: 'Minhas escalas', caminho: CAMINHO_MINHAS_ESCALAS }

const POR_PERFIL: Record<Perfil, ItemMenu[]> = {
  voluntario: [
    { rotulo: 'Início', caminho: '/' },
    { rotulo: 'Histórico', caminho: '/historico' },
    { rotulo: 'Perfil', caminho: '/perfil' },
  ],
  lider: [
    { rotulo: 'Painel', caminho: '/painel' },
    { rotulo: 'Escalas', caminho: CAMINHO_ESCALAS },
    { rotulo: 'Relatório', caminho: '/relatorio' },
    MINHAS_ESCALAS,
  ],
  consulta: [
    { rotulo: 'Painel', caminho: '/painel' },
    { rotulo: 'Relatório', caminho: '/relatorio' },
    MINHAS_ESCALAS,
  ],
  admin: [
    { rotulo: 'Painel', caminho: '/painel' },
    { rotulo: 'Escalas', caminho: CAMINHO_ESCALAS },
    { rotulo: 'Relatório', caminho: '/relatorio' },
    { rotulo: 'Configurações', caminho: CAMINHO_CONFIGURACOES },
    MINHAS_ESCALAS,
  ],
}

const DONO: ItemMenu[] = [
  { rotulo: 'Igrejas', caminho: '/igrejas' },
  { rotulo: 'Números', caminho: '/numeros' },
]

/** Menu do perfil da igreja ativa; o dono da plataforma soma os itens da plataforma. */
export function menuDaSessao(perfil: Perfil | null, dono: boolean): ItemMenu[] {
  return [...(perfil ? POR_PERFIL[perfil] : []), ...(dono ? DONO : [])]
}
