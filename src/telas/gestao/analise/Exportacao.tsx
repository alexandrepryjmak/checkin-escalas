import { useState } from 'react'
import { mensagemDeErro } from '../../config/usarCarga'
import { baixar, montarArquivo, nomeDoArquivo, type Formato, type Pacote } from '../exportar/pacote'

const BOTOES: { formato: Formato; rotulo: string }[] = [
  { formato: 'pdf', rotulo: 'Baixar PDF' },
  { formato: 'xlsx', rotulo: 'Baixar Excel' },
  { formato: 'pptx', rotulo: 'Baixar PowerPoint' },
]

/** Os três botões de exportação. As bibliotecas (exceljs, jspdf, pptxgenjs) só baixam no clique. */
export function Exportacao({ pacote, desabilitado }: { pacote: () => Pacote | null; desabilitado?: boolean }) {
  const [gerando, setGerando] = useState<Formato | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function exportar(formato: Formato) {
    const p = pacote()
    if (!p) return
    setGerando(formato)
    setErro(null)
    try {
      baixar(await montarArquivo(formato, p), nomeDoArquivo(p.igreja, p.periodo.de, p.periodo.ate, formato))
    } catch (e) {
      setErro(mensagemDeErro(e))
    } finally {
      setGerando(null)
    }
  }

  return (
    <div className="exportacao">
      <div className="acoes" role="group" aria-label="Exportar">
        {BOTOES.map((b) => (
          <button key={b.formato} type="button" className="botao" disabled={desabilitado || gerando !== null} onClick={() => void exportar(b.formato)}>
            {gerando === b.formato ? 'Gerando o arquivo' : b.rotulo}
          </button>
        ))}
      </div>
      {gerando && <p className="ajuda" role="status">Gerando o arquivo.</p>}
      {erro && <p role="alert" className="erro">{erro}</p>}
    </div>
  )
}
