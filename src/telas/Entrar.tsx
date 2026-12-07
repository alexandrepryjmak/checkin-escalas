import { NOME_APP } from '../cliente/demo'
import { usarSessao } from '../cliente/sessao'

export function Entrar() {
  const { entrar, erro } = usarSessao()
  return (
    <main className="entrada">
      <div className="entrada-dentro">
        <p className="sobretitulo">Confirmação de chegada</p>
        <h2>
          <em>Bem-vindo</em> ao {NOME_APP}
        </h2>
        <p>Entre com a conta Google que você informou à sua igreja.</p>
        <button type="button" className="botao botao-primario" onClick={() => void entrar()}>
          Entrar com Google
        </button>
        {erro && <p role="alert" className="erro">{erro}</p>}
      </div>
    </main>
  )
}
