import type { Perfil } from '../shared/tipos'

export type ItemMenu = { rotulo: string; caminho: string }

/** Quem tem perfil de gestão também pode ser escalado: abre a mesma tela de chegada do voluntário. */
export const CAMINHO_MINHAS_ESCALAS = '/minhas-escalas'
/** A área do administrador tem subtelas: a rota casa com tudo abaixo deste caminho. */
export const CAMINHO_CONFIGURACOES = '/configuracoes'
export const CAMINHO_ESCALAS = '/escalas'
export const CAMINHO_PAINEL = '/painel'
/** Painel de indicadores e gráficos. "/painel" segue sendo Quem já chegou (links antigos e avisos). */
export const CAMINHO_INDICADORES = '/indicadores'
export const CAMINHO_RELATORIOS = '/relatorios'
export const CAMINHO_IGREJAS = '/igrejas'
export const CAMINHO_NUMEROS = '/numeros'
const MINHAS_ESCALAS: ItemMenu = { rotulo: 'Minhas escalas', caminho: CAMINHO_MINHAS_ESCALAS }

const POR_PERFIL: Record<Perfil, ItemMenu[]> = {
  voluntario: [
    { rotulo: 'Início', caminho: '/' },
    { rotulo: 'Histórico', caminho: '/historico' },
    { rotulo: 'Perfil', caminho: '/perfil' },
  ],
  lider: [
    { rotulo: 'Quem já chegou', caminho: CAMINHO_PAINEL },
    { rotulo: 'Painel', caminho: CAMINHO_INDICADORES },
    { rotulo: 'Escalas', caminho: CAMINHO_ESCALAS },
    { rotulo: 'Relatórios', caminho: CAMINHO_RELATORIOS },
    MINHAS_ESCALAS,
  ],
  consulta: [
    { rotulo: 'Quem já chegou', caminho: CAMINHO_PAINEL },
    { rotulo: 'Painel', caminho: CAMINHO_INDICADORES },
    { rotulo: 'Relatórios', caminho: CAMINHO_RELATORIOS },
    MINHAS_ESCALAS,
  ],
  admin: [
    { rotulo: 'Quem já chegou', caminho: CAMINHO_PAINEL },
    { rotulo: 'Painel', caminho: CAMINHO_INDICADORES },
    { rotulo: 'Escalas', caminho: CAMINHO_ESCALAS },
    { rotulo: 'Relatórios', caminho: CAMINHO_RELATORIOS },
    { rotulo: 'Configurações', caminho: CAMINHO_CONFIGURACOES },
    MINHAS_ESCALAS,
  ],
}

const DONO: ItemMenu[] = [
  { rotulo: 'Igrejas', caminho: CAMINHO_IGREJAS },
  { rotulo: 'Números', caminho: CAMINHO_NUMEROS },
]

/** Menu do perfil da igreja ativa; o dono da plataforma soma os itens da plataforma. */
export function menuDaSessao(perfil: Perfil | null, dono: boolean): ItemMenu[] {
  return [...(perfil ? POR_PERFIL[perfil] : []), ...(dono ? DONO : [])]
}
