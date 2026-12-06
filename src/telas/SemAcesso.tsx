import { usarSessao } from '../cliente/sessao'

export function SemAcesso() {
  const { usuario, sair } = usarSessao()
  return (
    <section className="cartao centro">
      <h2>Seu e-mail ainda não foi cadastrado</h2>
      <p>
        Você entrou como <strong>{usuario?.email}</strong>. Peça ao administrador da sua igreja para cadastrar esse
        e-mail e depois entre de novo. O acesso é só com conta Google.
      </p>
      <button type="button" className="botao" onClick={() => void sair()}>Sair</button>
    </section>
  )
}
