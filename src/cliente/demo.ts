export type PerfilId = 'admin' | 'lider' | 'consulta' | 'voluntario' | 'dono'

export const PERFIS: { id: PerfilId; rotulo: string }[] = [
  { id: 'admin', rotulo: 'Administrador' },
  { id: 'lider', rotulo: 'Líder' },
  { id: 'consulta', rotulo: 'Consulta' },
  { id: 'voluntario', rotulo: 'Voluntário' },
  { id: 'dono', rotulo: 'Dono da plataforma' },
]

/** Modo demonstração: sem URL do Supabase configurada, ou com ?demo=1 na página. */
export function calcularModoDemo(urlSupabase: string | undefined, busca: string): boolean {
  if (!urlSupabase) return true
  return new URLSearchParams(busca).get('demo') === '1'
}

export const MODO_DEMO: boolean = calcularModoDemo(
  import.meta.env.VITE_SUPABASE_URL,
  typeof window === 'undefined' ? '' : window.location.search,
)

export const NOME_APP: string = import.meta.env.VITE_NOME_APP || 'Check-in de Escalas'
