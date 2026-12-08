import { useState, type FormEvent } from 'react'
import { usarDados } from '../../cliente/dados'
import { registrarAcao, registrarAcaoSemFalhar } from '../../cliente/log'
import { chaveMinisterio } from '../../shared/pessoas'
import type { Ministerio } from '../../shared/gestao'
import { chaveNome, type Funcao } from '../../shared/estrutura'
import { mensagemDeErro, usarCarga } from './usarCarga'

export function Ministerios({ igrejaId }: { igrejaId: string }) {
  const dados = usarDados()
  const lista = usarCarga(() => dados.listarMinisterios(igrejaId), `ministerios:${igrejaId}`)
  const funcoes = usarCarga(() => dados.listarFuncoes(igrejaId), `funcoes:${igrejaId}`)
  const [nome, setNome] = useState('')
  const [editando, setEditando] = useState<{ id: string; nome: string } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  function repetido(texto: string, ignorarId?: string): boolean {
    return (lista.dados ?? []).some((m) => m.id !== ignorarId && chaveMinisterio(m.nome) === chaveMinisterio(texto))
  }

  async function executar(acao: () => Promise<void>) {
    setOcupado(true)
    setErro(null)
    try {
      await acao()
      lista.recarregar()
    } catch (x) {
      setErro(mensagemDeErro(x))
    } finally {
      setOcupado(false)
    }
  }

  function adicionar(e: FormEvent) {
    e.preventDefault()
    const novo = nome.trim()
    if (novo === '') return setErro('Informe o nome do ministério.')
    if (repetido(novo)) return setErro('Já existe um ministério com este nome.')
    void executar(async () => {
      await dados.criarMinisterio(igrejaId, novo)
      await registrarAcao('Ministério criado', novo)
      setNome('')
    })
  }

  function renomear(m: Ministerio) {
    const novo = (editando?.nome ?? '').trim()
    if (novo === '') return setErro('Informe o nome do ministério.')
    if (repetido(novo, m.id)) return setErro('Já existe um ministério com este nome.')
    void executar(async () => {
      await dados.renomearMinisterio(m.id, novo)
      await registrarAcao('Ministério renomeado', `${m.nome} para ${novo}`)
      setEditando(null)
    })
  }

  return (
    <>
      <h3>Ministérios</h3>
      {lista.erro && <p role="alert" className="erro">{lista.erro}</p>}
      <ul className="lista">
        {lista.dados?.map((m) => (
          <li key={m.id} className="item">
            {editando?.id === m.id ? (
              <>
                <label className="campo item-texto">
                  Novo nome
                  <input value={editando.nome} onChange={(e) => setEditando({ id: m.id, nome: e.target.value })} />
                </label>
                <div className="item-acoes">
                  <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => renomear(m)}>Salvar nome</button>
                  <button type="button" className="botao" onClick={() => setEditando(null)}>Cancelar</button>
                </div>
              </>
            ) : (
              <>
                <strong className="item-texto">{m.nome}</strong>
                <div className="item-acoes">
                  <button type="button" className="botao" onClick={() => { setErro(null); setEditando({ id: m.id, nome: m.nome }) }}>Renomear</button>
                </div>
              </>
            )}
            <FuncoesDoMinisterio
              igrejaId={igrejaId}
              ministerio={m}
              funcoes={(funcoes.dados ?? []).filter((f) => f.ministerioId === m.id)}
              aoMudar={funcoes.recarregar}
            />
          </li>
        ))}
      </ul>
      <form className="cartao formulario" onSubmit={adicionar} noValidate>
        <label className="campo">
          Nome do ministério
          <input value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        {erro && <p role="alert" className="erro">{erro}</p>}
        <div className="acoes">
          <button type="submit" className="botao botao-primario" disabled={ocupado}>Adicionar ministério</button>
        </div>
      </form>
    </>
  )
}

/** Funções de um ministério (Vocal, Guitarra...): escolhidas para cada pessoa ao montar a escala. */
function FuncoesDoMinisterio({ igrejaId, ministerio, funcoes, aoMudar }: { igrejaId: string; ministerio: Ministerio; funcoes: Funcao[]; aoMudar: () => void }) {
  const dados = usarDados()
  const [nome, setNome] = useState('')
  const [editando, setEditando] = useState<{ id: string; nome: string } | null>(null)
  const [excluindo, setExcluindo] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const repetida = (texto: string, ignorarId?: string) => funcoes.some((f) => f.id !== ignorarId && chaveNome(f.nome) === chaveNome(texto))

  /** Grava e devolve a linha do Registro; falha no Registro depois de gravar vira aviso, não erro da ação. */
  async function executar(acao: () => Promise<[string, string]>) {
    setOcupado(true)
    setErro(null)
    try {
      const [descricao, alvo] = await acao()
      aoMudar()
      const aviso = await registrarAcaoSemFalhar(descricao, alvo)
      if (aviso) setErro(aviso)
    } catch (x) {
      setErro(mensagemDeErro(x))
    } finally {
      setOcupado(false)
    }
  }

  function adicionar(e: FormEvent) {
    e.preventDefault()
    const nova = nome.trim()
    if (nova === '') return setErro('Informe o nome da função.')
    if (repetida(nova)) return setErro('Este ministério já tem uma função com este nome.')
    void executar(async () => {
      await dados.criarFuncao(igrejaId, ministerio.id, nova)
      setNome('')
      return ['Função criada', `${nova}, ${ministerio.nome}`]
    })
  }

  function renomear(f: Funcao) {
    const novo = (editando?.nome ?? '').trim()
    if (novo === '') return setErro('Informe o nome da função.')
    if (repetida(novo, f.id)) return setErro('Este ministério já tem uma função com este nome.')
    void executar(async () => {
      await dados.renomearFuncao(f.id, novo)
      setEditando(null)
      return ['Função renomeada', `${f.nome} para ${novo}, ${ministerio.nome}`]
    })
  }

  function excluir(f: Funcao) {
    setExcluindo(null)
    void executar(async () => {
      await dados.excluirFuncao(f.id)
      return ['Função excluída', `${f.nome}, ${ministerio.nome}`]
    })
  }

  return (
    <div className="item-detalhe" role="group" aria-label={`Funções de ${ministerio.nome}`}>
      <p className="ajuda">{funcoes.length === 0 ? 'Sem funções.' : `Funções: ${funcoes.map((f) => f.nome).join(', ')}.`}</p>
      {funcoes.length > 0 && (
        <ul className="lista">
          {funcoes.map((f) => (
            <li key={f.id} className="item">
              {editando?.id === f.id ? (
                <>
                  <label className="campo item-texto">
                    Novo nome da função
                    <input value={editando.nome} onChange={(e) => setEditando({ id: f.id, nome: e.target.value })} />
                  </label>
                  <div className="item-acoes">
                    <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => renomear(f)}>Salvar função</button>
                    <button type="button" className="botao" onClick={() => setEditando(null)}>Cancelar</button>
                  </div>
                </>
              ) : (
                <>
                  <span className="item-texto">{f.nome}</span>
                  <div className="item-acoes">
                    <button type="button" className="botao" onClick={() => { setErro(null); setEditando({ id: f.id, nome: f.nome }) }}>Renomear função {f.nome}</button>
                    {excluindo === f.id ? (
                      <>
                        <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => excluir(f)}>Confirmar exclusão</button>
                        <button type="button" className="botao" onClick={() => setExcluindo(null)}>Cancelar</button>
                      </>
                    ) : (
                      <button type="button" className="botao" onClick={() => { setErro(null); setExcluindo(f.id) }}>Excluir função {f.nome}</button>
                    )}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="acoes" onSubmit={adicionar} noValidate>
        <label className="campo">
          Nova função de {ministerio.nome}
          <input value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        <button type="submit" className="botao" disabled={ocupado}>Adicionar função a {ministerio.nome}</button>
      </form>
      {erro && <p role="alert" className="erro">{erro}</p>}
    </div>
  )
}
