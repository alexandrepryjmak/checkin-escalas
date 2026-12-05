import { useState, type FormEvent } from 'react'
import { usarDados } from '../../cliente/dados'
import { registrarAcao } from '../../cliente/log'
import { chaveMinisterio } from '../../shared/pessoas'
import type { Ministerio } from '../../shared/gestao'
import { mensagemDeErro, usarCarga } from './usarCarga'

export function Ministerios({ igrejaId }: { igrejaId: string }) {
  const dados = usarDados()
  const lista = usarCarga(() => dados.listarMinisterios(igrejaId), `ministerios:${igrejaId}`)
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
