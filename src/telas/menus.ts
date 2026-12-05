import type { Perfil } from '../shared/tipos'

export type ItemMenu = { rotulo: string; caminho: string }

const POR_PERFIL: Record<Perfil, ItemMenu[]> = {
  voluntario: [
    { rotulo: 'Início', caminho: '/' },
    { rotulo: 'Histórico', caminho: '/historico' },
    { rotulo: 'Perfil', caminho: '/perfil' },
  ],
  lider: [
    { rotulo: 'Painel', caminho: '/painel' },
    { rotulo: 'Escalas', caminho: '/escalas' },
    { rotulo: 'Relatório', caminho: '/relatorio' },
  ],
  consulta: [
    { rotulo: 'Painel', caminho: '/painel' },
    { rotulo: 'Relatório', caminho: '/relatorio' },
  ],
  admin: [
    { rotulo: 'Painel', caminho: '/painel' },
    { rotulo: 'Escalas', caminho: '/escalas' },
    { rotulo: 'Relatório', caminho: '/relatorio' },
    { rotulo: 'Configurações', caminho: '/configuracoes' },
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
