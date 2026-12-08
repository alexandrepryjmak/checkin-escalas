import { useState } from 'react'
import { Link } from 'react-router-dom'
import { usarAvisos, usarInstalacao, type EstadoAvisos } from '../../cliente/avisos'
import { usarSessao } from '../../cliente/sessao'

// chave nova na versão 2: quem dispensou o cartão antigo ainda vê o cartão novo (estado claro e aviso de teste)
const CHAVE_DISPENSADO = 'avisos-cartao-v2-dispensado'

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

export function InstrucoesDesbloquear() {
  return (
    <div className="aviso-localizacao">
      <p><strong>Android (Chrome):</strong> toque no cadeado ao lado do endereço, depois em Permissões, e ative Notificações.</p>
      <p><strong>iPhone:</strong> abra Ajustes, Notificações, escolha o app e ative Permitir Notificações.</p>
    </div>
  )
}

/** Tela Instalar: instalar o app e ligar ou desligar os avisos. */
export function Instalar() {
  const { estado, ocupado, erro, resultadoTeste, ativar, desativar, testar } = usarAvisos()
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
          <div className="acoes">
            <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => void testar()}>
              Enviar aviso de teste
            </button>
            <button type="button" className="botao" disabled={ocupado} onClick={() => void desativar()}>
              Desativar avisos
            </button>
          </div>
        )}
        {resultadoTeste && <p role="status" className="ok">{resultadoTeste}</p>}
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

/** Rótulo curto do estado no cartão. */
const ROTULO_CARTAO: Partial<Record<EstadoAvisos, string>> = {
  ativo: 'Avisos ativos neste aparelho',
  inativo: 'Avisos desligados',
  negado: 'Bloqueados',
  instalar_primeiro: 'Instale o app para receber avisos',
}

/**
 * Cartão de avisos em Início (voluntário e Minhas escalas) e em Quem já chegou (gestão). Mostra um estado claro:
 * ativos (com aviso de teste), desligados (com o botão) ou bloqueados (com o passo a passo). No iPhone fora do
 * app instalado, primeiro o passo de instalar. Pode ser dispensado; o Perfil continua com tudo.
 */
export function CartaoAvisos() {
  const { estado, ocupado, erro, resultadoTeste, ativar, testar } = usarAvisos()
  const { vinculoAtivo } = usarSessao()
  const recebeResumo = vinculoAtivo?.perfil === 'admin' || vinculoAtivo?.perfil === 'lider'
  const [dispensado, setDispensado] = useState(() => {
    try {
      return localStorage.getItem(CHAVE_DISPENSADO) === '1'
    } catch {
      return false
    }
  })
  if (dispensado || estado === 'carregando' || estado === 'sem_suporte') return null

  function dispensar() {
    try {
      localStorage.setItem(CHAVE_DISPENSADO, '1')
    } catch {
      // sem armazenamento: some só nesta visita
    }
    setDispensado(true)
  }

  return (
    <section className="cartao" aria-labelledby="cartao-avisos" data-testid="cartao-avisos" data-estado={estado}>
      <h3 id="cartao-avisos">Avisos no celular</h3>
      <p><strong>{ROTULO_CARTAO[estado]}</strong></p>
      <p>
        {recebeResumo
          ? 'O celular lembra você das suas escalas e traz o resumo de quem já chegou no início de cada escala.'
          : 'O celular lembra você da escala na véspera e pouco antes de começar, para você avisar a chegada.'}
      </p>
      {estado === 'instalar_primeiro' && <PassosIphone />}
      {estado === 'negado' && <InstrucoesDesbloquear />}
      <div className="acoes">
        {estado === 'inativo' && (
          <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => void ativar()}>
            Ativar avisos
          </button>
        )}
        {estado === 'ativo' && (
          <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => void testar()}>
            Enviar aviso de teste
          </button>
        )}
        <button type="button" className="botao" onClick={dispensar}>{estado === 'ativo' ? 'Ocultar' : 'Agora não'}</button>
      </div>
      {resultadoTeste && <p role="status" className="ok">{resultadoTeste}</p>}
      {erro && <p role="alert" className="erro">{erro}</p>}
    </section>
  )
}
