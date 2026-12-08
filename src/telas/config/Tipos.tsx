import { useState, type FormEvent } from 'react'
import { usarDados } from '../../cliente/dados'
import { registrarAcaoSemFalhar } from '../../cliente/log'
import { chaveNome, type Classificacao, type TipoClassificacao } from '../../shared/estrutura'
import { mensagemDeErro, usarCarga } from './usarCarga'

const TEXTOS: Record<TipoClassificacao, { titulo: string; campo: string; botao: string; singular: string }> = {
  evento: { titulo: 'Tipos de evento', campo: 'Nome do tipo de evento', botao: 'Adicionar tipo de evento', singular: 'Tipo de evento' },
  escala: { titulo: 'Tipos de escala', campo: 'Nome do tipo de escala', botao: 'Adicionar tipo de escala', singular: 'Tipo de escala' },
}

/** Classificações livres para separar eventos e escalas nos relatórios. Só o administrador; tudo opcional. */
export function Tipos({ igrejaId }: { igrejaId: string }) {
  return (
    <>
      <h3>Tipos</h3>
      <p className="ajuda">
        Opcional. O tipo de evento (por exemplo, Culto de domingo) é escolhido ao criar o evento. O tipo de escala
        (por exemplo, Regular ou Reforço) é escolhido ao criar a escala.
      </p>
      <ListaTipos igrejaId={igrejaId} tipo="evento" />
      <ListaTipos igrejaId={igrejaId} tipo="escala" />
    </>
  )
}

function ListaTipos({ igrejaId, tipo }: { igrejaId: string; tipo: TipoClassificacao }) {
  const dados = usarDados()
  const t = TEXTOS[tipo]
  const lista = usarCarga(() => dados.listarTipos(igrejaId, tipo), `tipos:${tipo}:${igrejaId}`)
  const [nome, setNome] = useState('')
  const [editando, setEditando] = useState<{ id: string; nome: string } | null>(null)
  const [excluindo, setExcluindo] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const repetido = (texto: string, ignorarId?: string) =>
    (lista.dados ?? []).some((x) => x.id !== ignorarId && chaveNome(x.nome) === chaveNome(texto))

  /** Grava e devolve a linha do Registro; falha no Registro depois de gravar vira aviso, não erro da ação. */
  async function executar(acao: () => Promise<[string, string]>) {
    setOcupado(true)
    setErro(null)
    try {
      const [descricao, alvo] = await acao()
      lista.recarregar()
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
    const novo = nome.trim()
    if (novo === '') return setErro('Informe o nome do tipo.')
    if (repetido(novo)) return setErro('Já existe um tipo com este nome.')
    void executar(async () => {
      await dados.criarTipo(igrejaId, tipo, novo)
      setNome('')
      return [`${t.singular} criado`, novo]
    })
  }

  function renomear(x: Classificacao) {
    const novo = (editando?.nome ?? '').trim()
    if (novo === '') return setErro('Informe o nome do tipo.')
    if (repetido(novo, x.id)) return setErro('Já existe um tipo com este nome.')
    void executar(async () => {
      await dados.renomearTipo(tipo, x.id, novo)
      setEditando(null)
      return [`${t.singular} renomeado`, `${x.nome} para ${novo}`]
    })
  }

  function excluir(x: Classificacao) {
    setExcluindo(null)
    void executar(async () => {
      await dados.excluirTipo(tipo, x.id)
      return [`${t.singular} excluído`, x.nome]
    })
  }

  return (
    <section aria-label={t.titulo}>
      <h4>{t.titulo}</h4>
      {lista.erro && <p role="alert" className="erro">{lista.erro}</p>}
      {lista.dados?.length === 0 && <p className="ajuda">Nenhum tipo cadastrado.</p>}
      <ul className="lista">
        {lista.dados?.map((x) => (
          <li key={x.id} className="item">
            {editando?.id === x.id ? (
              <>
                <label className="campo item-texto">
                  Novo nome
                  <input value={editando.nome} onChange={(e) => setEditando({ id: x.id, nome: e.target.value })} />
                </label>
                <div className="item-acoes">
                  <button type="button" className="botao botao-primario" disabled={ocupado} onClick={() => renomear(x)}>Salvar nome</button>
                  <button type="button" className="botao" onClick={() => setEditando(null)}>Cancelar</button>
                </div>
              </>
            ) : (
              <>
                <strong className="item-texto">{x.nome}</strong>
                <div className="item-acoes">
                  <button type="button" className="botao" onClick={() => { setErro(null); setEditando({ id: x.id, nome: x.nome }) }}>Renomear {x.nome}</button>
                  {excluindo === x.id ? (
                    <>
                      <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => excluir(x)}>Confirmar exclusão</button>
                      <button type="button" className="botao" onClick={() => setExcluindo(null)}>Cancelar</button>
                    </>
                  ) : (
                    <button type="button" className="botao" onClick={() => { setErro(null); setExcluindo(x.id) }}>Excluir {x.nome}</button>
                  )}
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="cartao formulario" onSubmit={adicionar} noValidate aria-label={t.botao}>
        <label className="campo">
          {t.campo}
          <input value={nome} onChange={(e) => setNome(e.target.value)} />
        </label>
        {erro && <p role="alert" className="erro">{erro}</p>}
        <div className="acoes">
          <button type="submit" className="botao botao-primario" disabled={ocupado}>{t.botao}</button>
        </div>
      </form>
    </section>
  )
}
