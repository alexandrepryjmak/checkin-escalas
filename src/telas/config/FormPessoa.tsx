import { useState, type FormEvent } from 'react'
import type { Ministerio, NovaPessoa, Pessoa } from '../../shared/gestao'
import { normalizarEmail, validarPessoa } from '../../shared/pessoas'
import type { Perfil } from '../../shared/tipos'
import { PERFIS_ORDEM, PERFIS_ROTULO } from './rotulos'

type Props = {
  /** Pessoa em edição; nula quando é um cadastro novo. */
  pessoa: Pessoa | null
  ministerios: Ministerio[]
  ocupado: boolean
  /** Devolve o texto do erro (para mostrar no formulário) ou nulo quando salvou. */
  onSalvar: (dados: NovaPessoa) => Promise<string | null>
  onCancelar: () => void
}

export function FormPessoa({ pessoa, ministerios, ocupado, onSalvar, onCancelar }: Props) {
  const [nome, setNome] = useState(pessoa?.nome ?? '')
  const [email, setEmail] = useState(pessoa?.email ?? '')
  const [perfil, setPerfil] = useState<Perfil>(pessoa?.perfil ?? 'voluntario')
  const [ministerioIds, setMinisterioIds] = useState<string[]>(pessoa?.ministerioIds ?? [])
  const [ativo, setAtivo] = useState(pessoa?.ativo ?? true)
  const [erros, setErros] = useState<string[]>([])

  function alternar(id: string, marcado: boolean) {
    setMinisterioIds((atual) => (marcado ? [...atual, id] : atual.filter((m) => m !== id)))
  }

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const invalidos = validarPessoa({ nome, email })
    if (invalidos.length > 0) return setErros(invalidos)
    setErros([])
    const erro = await onSalvar({ nome: nome.trim(), email: normalizarEmail(email), perfil, ativo, ministerioIds })
    if (erro) setErros([erro])
  }

  return (
    <form className="cartao formulario" onSubmit={(e) => void enviar(e)} noValidate>
      <h3>{pessoa ? 'Editar pessoa' : 'Nova pessoa'}</h3>
      <label className="campo">
        Nome
        <input value={nome} onChange={(e) => setNome(e.target.value)} />
      </label>
      <label className="campo">
        E-mail Google
        <input type="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="campo">
        Perfil
        <select value={perfil} onChange={(e) => setPerfil(e.target.value as Perfil)}>
          {PERFIS_ORDEM.map((p) => (
            <option key={p} value={p}>{PERFIS_ROTULO[p]}</option>
          ))}
        </select>
      </label>
      <fieldset className="grupo">
        <legend>Ministérios</legend>
        {ministerios.length === 0 && <p className="ajuda">Nenhum ministério cadastrado ainda.</p>}
        {ministerios.map((m) => (
          <label key={m.id} className="marcar">
            <input type="checkbox" checked={ministerioIds.includes(m.id)} onChange={(e) => alternar(m.id, e.target.checked)} />
            {m.nome}
          </label>
        ))}
      </fieldset>
      <label className="marcar">
        <input type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
        Ativo
      </label>
      {erros.length > 0 && (
        <div role="alert" className="erro">
          {erros.map((x) => <p key={x}>{x}</p>)}
        </div>
      )}
      <div className="acoes">
        <button type="submit" className="botao botao-primario" disabled={ocupado}>Salvar pessoa</button>
        <button type="button" className="botao" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  )
}
