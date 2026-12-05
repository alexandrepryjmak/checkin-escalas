import { useState } from 'react'
import { usarDados } from '../../cliente/dados'
import { registrarAcao } from '../../cliente/log'
import { EmailJaCadastrado, type NovaPessoa, type Pessoa } from '../../shared/gestao'
import { verificarUltimoAdmin } from '../../shared/pessoas'
import { FormPessoa } from './FormPessoa'
import { ImportarPessoas } from './ImportarPessoas'
import { PERFIS_ROTULO } from './rotulos'
import { mensagemDeErro, usarCarga } from './usarCarga'

export function Pessoas({ igrejaId }: { igrejaId: string }) {
  const dados = usarDados()
  const pessoas = usarCarga(() => dados.listarPessoas(igrejaId), `pessoas:${igrejaId}`)
  const ministerios = usarCarga(() => dados.listarMinisterios(igrejaId), `ministerios:${igrejaId}`)
  // false = formulário fechado; null = cadastro novo; Pessoa = edição
  const [formulario, setFormulario] = useState<Pessoa | null | false>(false)
  const [confirmando, setConfirmando] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const lista = pessoas.dados ?? []
  const nomeMinisterio = new Map((ministerios.dados ?? []).map((m, i) => [m.id, { nome: m.nome, ordem: i }]))

  function abrir(p: Pessoa | null) {
    setErro(null)
    setAviso(null)
    setConfirmando(null)
    setFormulario(p)
  }

  async function salvar(novos: NovaPessoa): Promise<string | null> {
    const editando = formulario || null
    if (editando) {
      const bloqueio = verificarUltimoAdmin(lista, editando.id, { perfil: novos.perfil, ativo: novos.ativo })
      if (bloqueio) return bloqueio
    }
    setOcupado(true)
    try {
      if (editando) {
        await dados.atualizarPessoa(igrejaId, editando.id, novos)
        await registrarAcao('Pessoa alterada', novos.nome)
      } else {
        await dados.criarPessoa(igrejaId, novos)
        await registrarAcao('Pessoa cadastrada', novos.nome)
      }
      setFormulario(false)
      setAviso(editando ? 'Pessoa atualizada.' : 'Pessoa cadastrada.')
      pessoas.recarregar()
      return null
    } catch (x) {
      return x instanceof EmailJaCadastrado ? x.message : mensagemDeErro(x)
    } finally {
      setOcupado(false)
    }
  }

  async function desativar(p: Pessoa) {
    const bloqueio = verificarUltimoAdmin(lista, p.id, { perfil: p.perfil, ativo: false })
    if (bloqueio) {
      setConfirmando(null)
      return setErro(bloqueio)
    }
    setOcupado(true)
    setErro(null)
    try {
      await dados.desativarPessoa(p.id)
      await registrarAcao('Pessoa desativada', p.nome)
      setConfirmando(null)
      setAviso('Pessoa desativada. O histórico dela foi mantido.')
      pessoas.recarregar()
    } catch (x) {
      setErro(mensagemDeErro(x))
    } finally {
      setOcupado(false)
    }
  }

  function aoImportar(mensagem: string) {
    setAviso(mensagem)
    pessoas.recarregar()
    ministerios.recarregar()
  }

  return (
    <>
      <h3>Pessoas</h3>
      <p className="ajuda">A pessoa entra com a conta Google do e-mail cadastrado aqui. Desativar mantém o histórico.</p>
      {(pessoas.erro || ministerios.erro) && <p role="alert" className="erro">{pessoas.erro ?? ministerios.erro}</p>}
      {erro && <p role="alert" className="erro">{erro}</p>}
      {aviso && <p role="status" className="ok">{aviso}</p>}

      {formulario === false && (
        <div className="acoes">
          <button type="button" className="botao botao-primario" onClick={() => abrir(null)}>Nova pessoa</button>
        </div>
      )}
      {formulario !== false && (
        <FormPessoa
          key={formulario?.id ?? 'nova'}
          pessoa={formulario}
          ministerios={ministerios.dados ?? []}
          ocupado={ocupado}
          onSalvar={salvar}
          onCancelar={() => setFormulario(false)}
        />
      )}

      <div className="tabela-rolagem">
        <table>
          <thead>
            <tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Ministérios</th><th>Situação</th><th>Ações</th></tr>
          </thead>
          <tbody>
            {lista.map((p) => (
              <tr key={p.id} className={p.ativo ? undefined : 'inativa'}>
                <td>{p.nome}</td>
                <td>{p.email}</td>
                <td>{PERFIS_ROTULO[p.perfil]}</td>
                <td>
                  {p.ministerioIds
                    .map((id) => nomeMinisterio.get(id))
                    .filter((m): m is { nome: string; ordem: number } => m !== undefined)
                    .sort((a, b) => a.ordem - b.ordem)
                    .map((m) => m.nome)
                    .join(', ') || 'nenhum'}
                </td>
                <td>{p.ativo ? 'Ativa' : 'Inativa'}</td>
                <td>
                  <div className="item-acoes">
                    <button type="button" className="botao" onClick={() => abrir(p)}>Editar</button>
                    {p.ativo && confirmando !== p.id && (
                      <button type="button" className="botao" onClick={() => { setErro(null); setConfirmando(p.id) }}>Desativar</button>
                    )}
                    {p.ativo && confirmando === p.id && (
                      <>
                        <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => void desativar(p)}>Confirmar desativação</button>
                        <button type="button" className="botao" onClick={() => setConfirmando(null)}>Cancelar</button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ImportarPessoas
        igrejaId={igrejaId} pessoas={lista} ministerios={ministerios.dados ?? []} onImportado={aoImportar}
        onFalha={() => { pessoas.recarregar(); ministerios.recarregar() }}
      />
    </>
  )
}
