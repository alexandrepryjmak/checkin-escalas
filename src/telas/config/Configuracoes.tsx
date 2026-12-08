import { useEffect } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { usarDados } from '../../cliente/dados'
import { definirContextoLog } from '../../cliente/log'
import { usarSessao } from '../../cliente/sessao'
import { CAMINHO_CONFIGURACOES } from '../menus'
import { Estrutura } from './Estrutura'
import { Guarda } from './Guarda'
import { Locais } from './Locais'
import { Ministerios } from './Ministerios'
import { Pessoas } from './Pessoas'
import { Regras } from './Regras'
import { Tipos } from './Tipos'
import { Registro } from './Registro'

const SECOES = [
  { rotulo: 'Locais', caminho: 'locais' },
  { rotulo: 'Ministérios', caminho: 'ministerios' },
  { rotulo: 'Estrutura', caminho: 'estrutura' },
  { rotulo: 'Tipos', caminho: 'tipos' },
  { rotulo: 'Pessoas', caminho: 'pessoas' },
  { rotulo: 'Regras de chegada', caminho: 'regras' },
  { rotulo: 'Guarda de dados', caminho: 'guarda' },
  { rotulo: 'Registro', caminho: 'registro' },
]

/** Área do administrador. A guarda aqui é só da tela: quem barra de verdade é a segurança por linha do banco. */
export function Configuracoes() {
  const dados = usarDados()
  const { vinculoAtivo } = usarSessao()
  const ehAdmin = vinculoAtivo?.perfil === 'admin'
  const igrejaId = ehAdmin ? vinculoAtivo.igrejaId : null

  useEffect(() => {
    definirContextoLog(dados, igrejaId)
    return () => definirContextoLog(dados, null)
  }, [dados, igrejaId])

  if (!igrejaId) return <Navigate to="/" replace />

  return (
    <>
      <h2>Configurações</h2>
      <nav aria-label="Configurações" className="subnav">
        {SECOES.map((s) => (
          <NavLink key={s.caminho} to={`${CAMINHO_CONFIGURACOES}/${s.caminho}`}>
            {s.rotulo}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<Navigate to={`${CAMINHO_CONFIGURACOES}/locais`} replace />} />
        <Route path="locais" element={<Locais igrejaId={igrejaId} />} />
        <Route path="ministerios" element={<Ministerios igrejaId={igrejaId} />} />
        <Route path="estrutura" element={<Estrutura igrejaId={igrejaId} />} />
        <Route path="tipos" element={<Tipos igrejaId={igrejaId} />} />
        <Route path="pessoas" element={<Pessoas igrejaId={igrejaId} />} />
        <Route path="regras" element={<Regras igrejaId={igrejaId} />} />
        <Route path="guarda" element={<Guarda igrejaId={igrejaId} />} />
        <Route path="registro" element={<Registro igrejaId={igrejaId} />} />
        <Route path="*" element={<Navigate to={`${CAMINHO_CONFIGURACOES}/locais`} replace />} />
      </Routes>
    </>
  )
}
