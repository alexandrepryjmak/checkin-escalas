import { Navigate } from 'react-router-dom'
import { usarDados } from '../../cliente/dados'
import { usarSessao } from '../../cliente/sessao'
import { usarCarga } from '../config/usarCarga'

/** Só contagens por igreja. A guarda aqui é só da tela: quem barra de verdade é numeros_gerais() no banco. */
export function Numeros() {
  const { dono } = usarSessao()
  if (!dono) return <Navigate to="/" replace />
  return <TabelaDeNumeros />
}

function TabelaDeNumeros() {
  const dados = usarDados()
  const carga = usarCarga(() => dados.lerNumerosGerais(), 'numeros')
  const linhas = carga.dados ?? []
  const soma = (campo: 'pessoas' | 'escalas30d' | 'checkins30d') => linhas.reduce((t, l) => t + l[campo], 0)

  return (
    <>
      <h2>Números</h2>
      <p className="ajuda">Você vê apenas totais. Nomes, escalas e localização ficam visíveis só para cada igreja.</p>
      {carga.erro && <p role="alert" className="erro">{carga.erro}</p>}
      {!carga.dados && !carga.erro && <p>Carregando.</p>}
      {carga.dados && (
        <div className="tabela-rolagem">
          <table aria-label="Números por igreja">
            <thead>
              <tr><th>Igreja</th><th>Cidade</th><th>Situação</th><th>Pessoas ativas</th><th>Escalas (30 dias)</th><th>Check-ins (30 dias)</th></tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.igrejaId}>
                  <td>{l.igreja}</td>
                  <td>{l.cidade}</td>
                  <td>{l.ativa ? 'Ativa' : 'Inativa'}</td>
                  <td>{l.pessoas}</td>
                  <td>{l.escalas30d}</td>
                  <td>{l.checkins30d}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>Total</td>
                <td>{linhas.length === 1 ? '1 igreja' : `${linhas.length} igrejas`}</td>
                <td>{linhas.filter((l) => l.ativa).length} ativas</td>
                <td>{soma('pessoas')}</td>
                <td>{soma('escalas30d')}</td>
                <td>{soma('checkins30d')}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  )
}
