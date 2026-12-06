import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { usarDados } from '../../cliente/dados'
import { usarSessao } from '../../cliente/sessao'
import { emailAdminValido, FUSO_PADRAO, FUSOS_BRASIL, MSG_EMAIL_ADMIN, validarNovaIgreja, type IgrejaPlataforma } from '../../shared/plataforma'
import { mensagemDeErro, usarCarga } from '../config/usarCarga'

const OUTRO = 'outro'

/** Tela do dono da plataforma. A guarda aqui é só da tela: quem barra de verdade são as funções do banco. */
export function Igrejas() {
  const { dono } = usarSessao()
  if (!dono) return <Navigate to="/" replace />
  return <ListaDeIgrejas />
}

function ListaDeIgrejas() {
  const dados = usarDados()
  const lista = usarCarga(() => dados.listarIgrejas(), 'igrejas')
  const [nome, setNome] = useState('')
  const [cidade, setCidade] = useState('')
  const [fusoEscolhido, setFusoEscolhido] = useState(FUSO_PADRAO)
  const [fusoDigitado, setFusoDigitado] = useState('')
  const [emailAdmin, setEmailAdmin] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  // ação aberta em uma igreja: pedir confirmação para desativar, ou o e-mail de um novo administrador
  const [confirmando, setConfirmando] = useState<string | null>(null)
  const [convidando, setConvidando] = useState<string | null>(null)
  const [emailNovo, setEmailNovo] = useState('')
  const [erroLinha, setErroLinha] = useState<{ id: string; mensagem: string } | null>(null)

  async function criar(e: FormEvent) {
    e.preventDefault()
    setAviso(null)
    const fuso = fusoEscolhido === OUTRO ? fusoDigitado.trim() : fusoEscolhido
    const erros = validarNovaIgreja({ nome, cidade, fuso, emailAdmin })
    if (erros.length > 0) return setErro(erros[0])
    setOcupado(true)
    setErro(null)
    try {
      await dados.criarIgreja({ nome, cidade, fuso, emailAdmin })
      setNome('')
      setCidade('')
      setEmailAdmin('')
      setFusoEscolhido(FUSO_PADRAO)
      setFusoDigitado('')
      setAviso('Igreja criada. A pessoa administradora entra com o e-mail informado.')
      lista.recarregar()
    } catch (x) {
      setErro(mensagemDeErro(x))
    } finally {
      setOcupado(false)
    }
  }

  async function executarNaLinha(igreja: IgrejaPlataforma, acao: () => Promise<void>, sucesso: string) {
    setOcupado(true)
    setErroLinha(null)
    setAviso(null)
    try {
      await acao()
      setConfirmando(null)
      setConvidando(null)
      setEmailNovo('')
      setAviso(sucesso)
      lista.recarregar()
    } catch (x) {
      setErroLinha({ id: igreja.id, mensagem: mensagemDeErro(x) })
    } finally {
      setOcupado(false)
    }
  }

  function adicionarAdmin(igreja: IgrejaPlataforma) {
    if (!emailAdminValido(emailNovo)) return setErroLinha({ id: igreja.id, mensagem: MSG_EMAIL_ADMIN })
    void executarNaLinha(igreja, () => dados.convidarAdmin(igreja.id, emailNovo), `Administrador adicionado à igreja ${igreja.nome}.`)
  }

  return (
    <>
      <h2>Igrejas</h2>
      <p className="ajuda">
        Você cria e ativa as igrejas. As pessoas, as escalas e a localização ficam visíveis só para cada igreja.
      </p>
      <p className="ajuda">Cada administrador que você adiciona fica registrado no Registro da igreja.</p>
      {lista.erro && <p role="alert" className="erro">{lista.erro}</p>}
      {aviso && <p role="status" className="ok">{aviso}</p>}
      <ul className="lista">
        {lista.dados?.map((g) => (
          <li key={g.id} className="item">
            <div className="item-texto">
              <strong>{g.nome}</strong>
              <span className="ajuda">{g.cidade ? `${g.cidade}, ` : ''}{g.fuso}</span>
              <span className="ajuda">{g.ativa ? 'Ativa' : 'Inativa'}</span>
              {confirmando === g.id && (
                <p>As pessoas desta igreja perdem o acesso até a reativação.</p>
              )}
              {convidando === g.id && (
                <label className="campo">
                  E-mail do novo administrador
                  <input type="email" value={emailNovo} onChange={(e) => setEmailNovo(e.target.value)} />
                </label>
              )}
              {erroLinha?.id === g.id && <p role="alert" className="erro">{erroLinha.mensagem}</p>}
            </div>
            <div className="item-acoes">
              {convidando === g.id ? (
                <>
                  <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => adicionarAdmin(g)}>Adicionar</button>
                  <button type="button" className="botao" onClick={() => { setConvidando(null); setErroLinha(null) }}>Cancelar</button>
                </>
              ) : confirmando === g.id ? (
                <>
                  <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => void executarNaLinha(g, () => dados.definirIgrejaAtiva(g.id, false), `Igreja ${g.nome} desativada.`)}>Confirmar desativação</button>
                  <button type="button" className="botao" onClick={() => setConfirmando(null)}>Cancelar</button>
                </>
              ) : (
                <>
                  <button type="button" className="botao" onClick={() => { setErroLinha(null); setAviso(null); setConfirmando(null); setEmailNovo(''); setConvidando(g.id) }}>Adicionar administrador</button>
                  {g.ativa ? (
                    <button type="button" className="botao" onClick={() => { setErroLinha(null); setAviso(null); setConvidando(null); setConfirmando(g.id) }}>Desativar</button>
                  ) : (
                    <button type="button" className="botao" disabled={ocupado} onClick={() => void executarNaLinha(g, () => dados.definirIgrejaAtiva(g.id, true), `Igreja ${g.nome} reativada.`)}>Reativar</button>
                  )}
                </>
              )}
            </div>
          </li>
        ))}
      </ul>

      <form className="cartao formulario" onSubmit={(e) => void criar(e)} noValidate>
        <h3>Nova igreja</h3>
        <label className="campo">
          Nome da igreja
          <input value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <label className="campo">
          Cidade
          <input value={cidade} onChange={(e) => setCidade(e.target.value)} />
        </label>
        <label className="campo">
          Fuso horário
          <select aria-label="Fuso horário" value={fusoEscolhido} onChange={(e) => setFusoEscolhido(e.target.value)}>
            {FUSOS_BRASIL.map((f) => (
              <option key={f.id} value={f.id}>{f.id} ({f.rotulo})</option>
            ))}
            <option value={OUTRO}>Outro (digitar)</option>
          </select>
        </label>
        {fusoEscolhido === OUTRO && (
          <label className="campo">
            Nome do fuso horário
            <input value={fusoDigitado} onChange={(e) => setFusoDigitado(e.target.value)} placeholder="Exemplo: Europe/Lisbon" />
          </label>
        )}
        <label className="campo">
          E-mail do administrador
          <input type="email" value={emailAdmin} onChange={(e) => setEmailAdmin(e.target.value)} />
        </label>
        <p className="ajuda">A pessoa vira administradora da igreja ao entrar com este e-mail. Você não vê o e-mail depois de criar.</p>
        {erro && <p role="alert" className="erro">{erro}</p>}
        <div className="acoes">
          <button type="submit" className="botao botao-primario" disabled={ocupado}>Criar igreja</button>
        </div>
      </form>
    </>
  )
}
