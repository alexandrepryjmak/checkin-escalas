import { usarSessao } from '../../cliente/sessao'
import { usarTermo } from '../../cliente/termo'
import { TextoTermo } from './Termo'

export function Perfil() {
  const { usuario, vinculoAtivo, sair } = usarSessao()
  const { aceito, ocupado, erro, aceitar, revogar } = usarTermo()

  return (
    <>
      <h2>Perfil</h2>
      <section className="cartao">
        <p><strong>{vinculoAtivo?.nome}</strong></p>
        <p>{usuario?.email}</p>
        <p>{vinculoAtivo?.igrejaNome}</p>
      </section>
      <section className="cartao" aria-labelledby="consentimento">
        <h3 id="consentimento">Consentimento de localização</h3>
        {aceito === null && <p>Carregando.</p>}
        {aceito === true && (
          <>
            <p>Você aceitou o termo. O check-in está liberado.</p>
            <button type="button" className="botao" disabled={ocupado} onClick={() => void revogar()}>
              Revogar consentimento
            </button>
          </>
        )}
        {aceito === false && (
          <>
            <p>Você ainda não aceitou o termo, ou o revogou. O check-in está indisponível.</p>
            <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => void aceitar()}>
              Aceitar o termo
            </button>
          </>
        )}
        {erro && <p role="alert" className="erro">{erro}</p>}
        <details>
          <summary>Ler o termo</summary>
          <TextoTermo />
        </details>
      </section>
      <button type="button" className="botao" onClick={() => void sair()}>Sair</button>
    </>
  )
}
