import { useEffect, useState } from 'react'
import { usarDados } from '../../cliente/dados'
import { usarSessao } from '../../cliente/sessao'
import { usarTermo } from '../../cliente/termo'
import { Link } from 'react-router-dom'
import { usarAvisos } from '../../cliente/avisos'
import { TEXTO_ESTADO } from './Instalar'
import { TextoTermo } from './Termo'

type EstadoPermissao = 'granted' | 'denied' | 'prompt' | null

const ROTULO_PERMISSAO: Record<'granted' | 'denied' | 'prompt', string> = {
  granted: 'Permitida para este site.',
  denied: 'Bloqueada para este site. Libere nas configurações do navegador para confirmar sua chegada.',
  prompt: 'O navegador vai perguntar na primeira vez que você tocar em Cheguei.',
}

/** Estado da permissão de localização, quando o navegador informa (Permissions API). Não lê a localização. */
function usarPermissaoLocalizacao(): EstadoPermissao {
  const [estado, setEstado] = useState<EstadoPermissao>(null)
  useEffect(() => {
    let cancelado = false
    let status: PermissionStatus | null = null
    const atualizar = () => !cancelado && status && setEstado(status.state)
    try {
      void navigator.permissions
        ?.query({ name: 'geolocation' })
        .then((s) => {
          status = s
          atualizar()
          s.onchange = atualizar
        })
        .catch(() => undefined)
    } catch {
      // navegador sem Permissions API: a linha não aparece
    }
    return () => {
      cancelado = true
      if (status) status.onchange = null
    }
  }, [])
  return estado
}

export function Perfil() {
  const dados = usarDados()
  const { usuario, vinculoAtivo, sair } = usarSessao()
  const { aceito, ocupado, erro, aceitar, revogar } = usarTermo()
  const permissao = usarPermissaoLocalizacao()
  const avisos = usarAvisos()
  const [aceite, setAceite] = useState<{ versao: string; aceitoEm: Date } | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const igrejaId = vinculoAtivo?.igrejaId ?? null

  useEffect(() => {
    setAceite(null)
    if (!igrejaId || aceito !== true) return
    let cancelado = false
    dados
      .lerAceiteTermo(igrejaId)
      .then((a) => !cancelado && setAceite(a))
      .catch(() => undefined)
    return () => {
      cancelado = true
    }
  }, [dados, igrejaId, aceito])

  async function confirmarRevogacao() {
    await revogar()
    setConfirmando(false)
  }

  return (
    <>
      <h2>Perfil</h2>
      <section className="cartao">
        <p><strong>{vinculoAtivo?.nome}</strong></p>
        <p>{usuario?.email}</p>
        <p>{vinculoAtivo?.igrejaNome}</p>
      </section>
      {permissao && (
        <section className="cartao" aria-labelledby="permissao-localizacao">
          <h3 id="permissao-localizacao">Localização do celular</h3>
          <p>{ROTULO_PERMISSAO[permissao]}</p>
        </section>
      )}
      <section className="cartao" aria-labelledby="avisos-celular">
        <h3 id="avisos-celular">Avisos no celular</h3>
        <p>{TEXTO_ESTADO[avisos.estado]}</p>
        {avisos.estado === 'inativo' && (
          <button type="button" className="botao botao-primario" disabled={avisos.ocupado} onClick={() => void avisos.ativar()}>
            Ativar avisos
          </button>
        )}
        {avisos.estado === 'ativo' && (
          <button type="button" className="botao" disabled={avisos.ocupado} onClick={() => void avisos.desativar()}>
            Desativar avisos
          </button>
        )}
        {avisos.erro && <p role="alert" className="erro">{avisos.erro}</p>}
        <p><Link to="/instalar">Instalar o app e ajustar os avisos</Link></p>
      </section>
      <section className="cartao" aria-labelledby="consentimento">
        <h3 id="consentimento">Consentimento de localização</h3>
        {aceito === null && <p>Carregando.</p>}
        {aceito === true && (
          <>
            <p>Você aceitou o termo. Já pode avisar sua chegada.</p>
            {aceite && (
              <p className="ajuda">
                Versão do termo aceita: {aceite.versao}. Aceito em {aceite.aceitoEm.toLocaleDateString('pt-BR')}.
              </p>
            )}
            {!confirmando && (
              <button type="button" className="botao" disabled={ocupado} onClick={() => setConfirmando(true)}>
                Revogar consentimento
              </button>
            )}
            {confirmando && (
              <div className="acoes" role="group" aria-label="Confirmar revogação do consentimento">
                <p>Depois de revogar, você não consegue avisar sua chegada pelo aplicativo até aceitar o termo de novo.</p>
                <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => void confirmarRevogacao()}>
                  Confirmar revogação
                </button>
                <button type="button" className="botao" disabled={ocupado} onClick={() => setConfirmando(false)}>
                  Cancelar
                </button>
              </div>
            )}
          </>
        )}
        {aceito === false && (
          <>
            <p>Você ainda não aceitou o termo, ou o revogou. Aceite o termo para avisar sua chegada.</p>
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
