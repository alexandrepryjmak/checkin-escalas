import { NOME_APP } from '../cliente/demo'
import { usarSessao } from '../cliente/sessao'

export function Entrar() {
  const { entrar, erro } = usarSessao()
  return (
    <section className="cartao centro">
      <h2>Bem-vindo ao {NOME_APP}</h2>
      <p>Entre com a conta Google que você informou à sua igreja.</p>
      <button type="button" className="botao botao-primario" onClick={() => void entrar()}>
        Entrar com Google
      </button>
      {erro && <p role="alert" className="erro">{erro}</p>}
    </section>
  )
}
