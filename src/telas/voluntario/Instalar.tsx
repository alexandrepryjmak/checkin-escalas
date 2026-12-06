import { useState } from 'react'
import { Link } from 'react-router-dom'
import { usarAvisos, usarInstalacao, type EstadoAvisos } from '../../cliente/avisos'

const CHAVE_DISPENSADO = 'avisos-cartao-dispensado'

export const TEXTO_ESTADO: Record<EstadoAvisos, string> = {
  carregando: 'Verificando os avisos neste aparelho.',
  ativo: 'Os avisos estão ativos neste aparelho.',
  inativo: 'Os avisos estão desativados neste aparelho.',
  negado: 'Os avisos estão bloqueados neste aparelho.',
  instalar_primeiro: 'Para receber avisos no iPhone, instale o app na tela inicial.',
  sem_suporte: 'Este navegador não recebe avisos.',
}

/** Passo a passo do iPhone, que só recebe aviso depois que o app é instalado na tela inicial. */
export function PassosIphone() {
  return (
    <ol className="passos-instalar" aria-label="Como instalar no iPhone">
      <li>Toque em Compartilhar.</li>
      <li>Toque em Adicionar à Tela de Início.</li>
      <li>Abra o app pelo ícone novo e ative os avisos.</li>
    </ol>
  )
}

function InstrucoesDesbloquear() {
  return (
    <div className="aviso-localizacao">
      <p><strong>Android (Chrome):</strong> toque no cadeado ao lado do endereço, depois em Permissões, e ative Notificações.</p>
      <p><strong>iPhone:</strong> abra Ajustes, Notificações, escolha o app e ative Permitir Notificações.</p>
    </div>
  )
}

/** Tela Instalar: instalar o app e ligar ou desligar os avisos. */
export function Instalar() {
  const { estado, ocupado, erro, ativar, desativar } = usarAvisos()
  const { disponivel, instalar } = usarInstalacao()
  return (
    <>
      <h2>Avisos no celular</h2>
      <section className="cartao" aria-labelledby="estado-avisos">
        <h3 id="estado-avisos">Estado dos avisos</h3>
        <p>{TEXTO_ESTADO[estado]}</p>
        {estado === 'instalar_primeiro' && <PassosIphone />}
        {estado === 'negado' && <InstrucoesDesbloquear />}
        {estado === 'inativo' && (
          <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => void ativar()}>
            Ativar avisos
          </button>
        )}
        {estado === 'ativo' && (
          <button type="button" className="botao" disabled={ocupado} onClick={() => void desativar()}>
            Desativar avisos
          </button>
        )}
        {erro && <p role="alert" className="erro">{erro}</p>}
      </section>
      {disponivel && (
        <section className="cartao" aria-labelledby="instalar-app">
          <h3 id="instalar-app">Instalar o app</h3>
          <p>Instale o app no celular para abrir direto pelo ícone.</p>
          <button type="button" className="botao botao-primario" onClick={() => void instalar()}>
            Instalar o app
          </button>
        </section>
      )}
      <p><Link to="/perfil">Voltar ao perfil</Link></p>
    </>
  )
}

/** Cartão de Início enquanto os avisos não estão ativos. Pode ser dispensado; o Perfil continua com o botão. */
export function CartaoAvisos() {
  const { estado, ocupado, erro, ativar } = usarAvisos()
  const [dispensado, setDispensado] = useState(() => {
    try {
      return localStorage.getItem(CHAVE_DISPENSADO) === '1'
    } catch {
      return false
    }
  })
  if (dispensado || estado === 'carregando' || estado === 'ativo' || estado === 'sem_suporte') return null

  function dispensar() {
    try {
      localStorage.setItem(CHAVE_DISPENSADO, '1')
    } catch {
      // sem armazenamento: some só nesta visita
    }
    setDispensado(true)
  }

  return (
    <section className="cartao" aria-labelledby="cartao-avisos" data-testid="cartao-avisos">
      <h3 id="cartao-avisos">Receba um aviso quando sua escala estiver para começar</h3>
      <p>{estado === 'negado' ? TEXTO_ESTADO.negado : 'Ative os avisos para o celular lembrar você pouco antes de a sua escala começar.'}</p>
      <div className="acoes">
        {estado === 'inativo' && (
          <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => void ativar()}>
            Ativar avisos
          </button>
        )}
        {estado !== 'inativo' && <Link className="botao botao-primario" to="/instalar">{estado === 'negado' ? 'Ver como liberar' : 'Ver como instalar'}</Link>}
        <button type="button" className="botao" onClick={dispensar}>Agora não</button>
      </div>
      {erro && <p role="alert" className="erro">{erro}</p>}
    </section>
  )
}
