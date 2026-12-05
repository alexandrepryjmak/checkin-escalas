import { Link } from 'react-router-dom'
import { usarSessao } from '../../cliente/sessao'
import { usarTermo } from '../../cliente/termo'
import { Termo } from './Termo'

export function Inicio() {
  const { aceito, ocupado, erro, aceitar } = usarTermo()
  const { vinculoAtivo } = usarSessao()
  const gestor = vinculoAtivo?.perfil !== 'voluntario'
  const liberado = aceito === true

  return (
    <>
      <h2>{gestor ? 'Minhas escalas' : 'Início'}</h2>
      {gestor && (
        <p>
          <Link to="/historico">Histórico</Link> · <Link to="/perfil">Perfil</Link>
        </p>
      )}
      <section className="cartao">
        <button type="button" className="botao botao-primario" disabled={!liberado}>
          Fazer check-in
        </button>
        {aceito === false && <p className="ajuda">Aceite o termo para liberar o check-in</p>}
      </section>
      {aceito === false && <Termo ocupado={ocupado} erro={erro} onAceitar={() => void aceitar()} />}
    </>
  )
}
