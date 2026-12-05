import type { Perfil } from '../../shared/tipos'

export const PERFIS_ROTULO: Record<Perfil, string> = {
  admin: 'Administrador',
  lider: 'Líder',
  consulta: 'Consulta',
  voluntario: 'Voluntário',
}

export const PERFIS_ORDEM: Perfil[] = ['admin', 'lider', 'consulta', 'voluntario']
