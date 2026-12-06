import { useState, type ChangeEvent } from 'react'
import { usarDados } from '../../cliente/dados'
import { registrarAcao } from '../../cliente/log'
import type { Ministerio, Pessoa } from '../../shared/gestao'
import { lerPlanilhaPessoas, modeloPlanilhaPessoas, prepararImportacao, type ResultadoPlanilha } from '../../shared/importador'
import { mensagemDeErro } from './usarCarga'

type Props = {
  igrejaId: string
  pessoas: Pessoa[]
  ministerios: Ministerio[]
  /** Chamado depois de gravar, para a lista recarregar. */
  onImportado: (mensagem: string) => void
  /** Chamado quando a importação falha: a tela recarrega pessoas e ministérios antes de uma nova tentativa. */
  onFalha: () => void
}

async function baixarModelo() {
  const bytes = await modeloPlanilhaPessoas()
  const url = URL.createObjectURL(
    new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = 'modelo-pessoas.xlsx'
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export function ImportarPessoas({ igrejaId, pessoas, ministerios, onImportado, onFalha }: Props) {
  const dados = usarDados()
  const [lida, setLida] = useState<ResultadoPlanilha | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [campo, setCampo] = useState(0)

  async function escolher(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0]
    if (!arquivo) return
    setErro(null)
    setLida(null)
    try {
      setLida(await lerPlanilhaPessoas(await arquivo.arrayBuffer()))
    } catch (x) {
      setErro(mensagemDeErro(x))
    }
    setCampo((c) => c + 1) // limpa o campo para permitir escolher o mesmo arquivo de novo
  }

  const previa = lida ? prepararImportacao(lida.validas, pessoas, ministerios) : null

  async function confirmar() {
    if (!previa) return
    setOcupado(true)
    setErro(null)
    try {
      // uma chamada só: o banco cria os ministérios que faltam e as pessoas juntos, ou não grava nada
      const r = await dados.importarPessoas(igrejaId, previa.novas)
      for (const nome of previa.ministeriosNovos) await registrarAcao('Ministério criado', nome)
      await registrarAcao('Pessoas importadas', `${r.criadas} ${r.criadas === 1 ? 'pessoa' : 'pessoas'}`)
      setLida(null)
      onImportado(`${r.criadas} ${r.criadas === 1 ? 'pessoa importada' : 'pessoas importadas'}.`)
    } catch (x) {
      setErro(mensagemDeErro(x))
      // a lista na tela pode estar velha: recarrega antes de deixar tentar de novo
      onFalha()
    } finally {
      setOcupado(false)
    }
  }

  return (
    <section className="cartao" aria-labelledby="titulo-importar">
      <h3 id="titulo-importar">Importar por planilha</h3>
      <p className="ajuda">
        Envie um arquivo .xlsx com as colunas Nome, E-mail e Ministério na primeira linha. As pessoas entram como voluntários.
      </p>
      <div className="acoes">
        <label className="campo">
          Planilha .xlsx
          <input key={campo} type="file" accept=".xlsx" onChange={(e) => void escolher(e)} />
        </label>
        <button type="button" className="botao" onClick={() => void baixarModelo()}>Baixar modelo</button>
      </div>
      {erro && <p role="alert" className="erro">{erro}</p>}

      {lida && previa && (
        <section aria-label="Prévia da importação" className="previa">
          <h3>Linhas válidas ({lida.validas.length})</h3>
          {lida.validas.length > 0 && (
            <div className="tabela-rolagem">
              <table>
                <thead>
                  <tr><th>Nome</th><th>E-mail</th><th>Ministério</th><th>Situação</th></tr>
                </thead>
                <tbody>
                  {previa.linhas.map((l) => (
                    <tr key={l.email}>
                      <td>{l.nome}</td>
                      <td>{l.email}</td>
                      <td>{l.ministerio || 'sem ministério'}</td>
                      <td>{l.situacao === 'novo' ? 'novo' : 'já cadastrado'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h3>Linhas com erro ({lida.erros.length})</h3>
          {lida.erros.length > 0 && (
            <ul className="erro">
              {lida.erros.map((x) => <li key={`${x.linha}-${x.motivo}`}>Linha {x.linha}: {x.motivo}</li>)}
            </ul>
          )}
          {previa.ministeriosNovos.length > 0 && (
            <p>Serão criados os ministérios: {previa.ministeriosNovos.join(', ')}</p>
          )}
          <p className="ajuda">E-mails já cadastrados e linhas com erro não serão importados.</p>
          <div className="acoes">
            <button
              type="button"
              className="botao botao-primario"
              disabled={ocupado || previa.novas.length === 0}
              onClick={() => void confirmar()}
            >
              Importar {previa.novas.length} {previa.novas.length === 1 ? 'pessoa' : 'pessoas'}
            </button>
            <button type="button" className="botao" onClick={() => setLida(null)}>Cancelar importação</button>
          </div>
        </section>
      )}
    </section>
  )
}
