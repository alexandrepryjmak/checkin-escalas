import { usarTermo } from '../../cliente/termo'
import { Termo } from './Termo'

export function Inicio() {
  const { aceito, ocupado, erro, aceitar } = usarTermo()
  const liberado = aceito === true

  return (
    <>
      <h2>Início</h2>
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
