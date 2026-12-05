import { usarDados } from '../../cliente/dados'
import { usarCarga } from './usarCarga'

const formato = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export function Registro({ igrejaId }: { igrejaId: string }) {
  const dados = usarDados()
  const log = usarCarga(() => dados.listarLog(igrejaId), `log:${igrejaId}`)

  return (
    <>
      <h3>Registro de ações</h3>
      <p className="ajuda">O que foi alterado nas configurações, da ação mais recente para a mais antiga.</p>
      {log.erro && <p role="alert" className="erro">{log.erro}</p>}
      {log.dados?.length === 0 && <p>Nenhuma ação registrada ainda.</p>}
      {log.dados && log.dados.length > 0 && (
        <div className="tabela-rolagem">
          <table>
            <thead>
              <tr><th>Data e hora</th><th>Quem</th><th>Ação</th><th>Alvo</th></tr>
            </thead>
            <tbody>
              {log.dados.map((e) => (
                <tr key={e.id}>
                  <td>{formato.format(new Date(e.em))}</td>
                  <td>{e.quem}</td>
                  <td>{e.acao}</td>
                  <td>{e.alvo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
