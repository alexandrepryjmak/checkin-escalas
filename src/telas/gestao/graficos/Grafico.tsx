import { useId } from 'react'
import { CORES_GRAFICO, graficoVazio, tabelaDoGrafico, textoCelula, totalDaCategoria, type Grafico as DadosGrafico } from '../../../shared/relatorios'
import { percentual, rotuloPercentual } from '../../../shared/indicadores'

// Gráficos em SVG próprio, sem biblioteca. Cada um tem título, descrição para leitor de tela e a tabela
// equivalente num <details>. Cores: série principal em ciano, demais em grafite e cinzas; os textos ficam
// sempre em grafite (o ciano nunca é cor de texto sobre fundo claro). Rótulos diretos, sem depender da cor.

const LARGURA = 640
const TEXTO = '#333333'
const SUAVE = '#5C5C5C'
const GRADE = 'rgba(0,0,0,0.12)'

export function Grafico({ grafico }: { grafico: DadosGrafico }) {
  const id = useId()
  const tabela = tabelaDoGrafico(grafico)
  const vazio = graficoVazio(grafico)
  return (
    <figure className="grafico" data-testid={`grafico-${grafico.id}`}>
      <figcaption className="grafico-titulo" id={`${id}-titulo`}>{grafico.titulo}</figcaption>
      {vazio ? (
        <p className="ajuda">Sem escalas no período.</p>
      ) : grafico.tipo === 'linha' ? (
        <Linhas grafico={grafico} idTitulo={`${id}-titulo`} />
      ) : (
        <Barras grafico={grafico} idTitulo={`${id}-titulo`} />
      )}
      {!vazio && (
        <details className="grafico-tabela">
          <summary>Ver tabela</summary>
          <div className="tabela-rolagem">
            <table aria-label={`Tabela: ${grafico.titulo}`}>
              <thead>
                <tr>{tabela.colunas.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
              </thead>
              <tbody>
                {tabela.linhas.map((l, k) => (
                  <tr key={k}>{l.map((c, j) => <td key={j}>{textoCelula(c)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </figure>
  )
}

function Legenda({ series }: { series: { nome: string }[] }) {
  return (
    <ul className="grafico-legenda" aria-hidden="true">
      {series.map((s, k) => (
        <li key={s.nome}>
          <span className="grafico-amostra" style={{ background: CORES_GRAFICO[k % CORES_GRAFICO.length] }} />
          {s.nome}
        </li>
      ))}
    </ul>
  )
}

/** Barras horizontais empilhadas por situação, com o total e o percentual no horário na ponta. */
function Barras({ grafico, idTitulo }: { grafico: DadosGrafico; idTitulo: string }) {
  const alturaLinha = 30
  const rotuloL = 170
  const pontaL = 96
  const barraL = LARGURA - rotuloL - pontaL
  const totais = grafico.categorias.map((_, k) => totalDaCategoria(grafico, k))
  const maximo = Math.max(1, ...totais)
  const altura = grafico.categorias.length * alturaLinha + 8
  const descricao = grafico.categorias
    .map((c, k) => `${c}: ${totais[k]} escalados, ${rotuloPercentual(percentual(grafico.series[0].valores[k], totais[k]))} no horário`)
    .join('. ')
  return (
    <>
      <Legenda series={grafico.series} />
      <svg viewBox={`0 0 ${LARGURA} ${altura}`} role="img" aria-labelledby={idTitulo} className="grafico-svg">
        <desc>{descricao}</desc>
        {grafico.categorias.map((c, k) => {
          const y = k * alturaLinha + 4
          let x = rotuloL
          return (
            <g key={c}>
              <text x={rotuloL - 8} y={y + alturaLinha / 2} textAnchor="end" dominantBaseline="middle" fontSize="12" fill={TEXTO}>
                {c.length > 26 ? `${c.slice(0, 25)}…` : c}
              </text>
              {grafico.series.map((s, j) => {
                const w = (s.valores[k] / maximo) * barraL
                const r = <rect key={s.nome} x={x} y={y + 5} width={Math.max(0, w)} height={alturaLinha - 10} fill={CORES_GRAFICO[j % CORES_GRAFICO.length]} />
                x += w
                return r
              })}
              <text x={x + 6} y={y + alturaLinha / 2} dominantBaseline="middle" fontSize="12" fill={TEXTO} fontFamily="'IBM Plex Mono', Consolas, monospace">
                {`${totais[k]} (${rotuloPercentual(percentual(grafico.series[0].valores[k], totais[k]))})`}
              </text>
            </g>
          )
        })}
      </svg>
      <p className="ajuda grafico-nota">Na ponta de cada barra: escalados e percentual no horário.</p>
    </>
  )
}

/** Linhas da evolução, com o último valor de cada série escrito na ponta. */
function Linhas({ grafico, idTitulo }: { grafico: DadosGrafico; idTitulo: string }) {
  const altura = 240
  const margem = { esq: 40, dir: 120, topo: 14, base: 30 }
  const larguraUtil = LARGURA - margem.esq - margem.dir
  const alturaUtil = altura - margem.topo - margem.base
  const n = grafico.categorias.length
  const maximo = Math.max(1, ...grafico.series.flatMap((s) => s.valores))
  const passoY = Math.max(1, Math.ceil(maximo / 4))
  const topoEixo = passoY * 4
  const px = (k: number) => margem.esq + (n === 1 ? larguraUtil / 2 : (k * larguraUtil) / (n - 1))
  const py = (v: number) => margem.topo + alturaUtil - (v / topoEixo) * alturaUtil
  const pularRotulo = Math.max(1, Math.ceil(n / 12))
  const descricao = grafico.categorias.map((c, k) => `${c}: ${grafico.series.map((s) => `${s.nome} ${s.valores[k]}`).join(', ')}`).join('. ')
  // rótulos da ponta sem encostar um no outro
  const pontas = grafico.series.map((s, j) => ({ j, y: py(s.valores[n - 1] ?? 0), texto: `${s.nome} ${s.valores[n - 1] ?? 0}` })).sort((a, b) => a.y - b.y)
  for (let k = 1; k < pontas.length; k++) if (pontas[k].y - pontas[k - 1].y < 14) pontas[k].y = pontas[k - 1].y + 14
  return (
    <>
      <Legenda series={grafico.series} />
      <svg viewBox={`0 0 ${LARGURA} ${altura}`} role="img" aria-labelledby={idTitulo} className="grafico-svg">
        <desc>{descricao}</desc>
        {[0, 1, 2, 3, 4].map((k) => (
          <g key={k}>
            <line x1={margem.esq} x2={LARGURA - margem.dir} y1={py(k * passoY)} y2={py(k * passoY)} stroke={GRADE} />
            <text x={margem.esq - 6} y={py(k * passoY)} textAnchor="end" dominantBaseline="middle" fontSize="11" fill={SUAVE} fontFamily="'IBM Plex Mono', Consolas, monospace">
              {k * passoY}
            </text>
          </g>
        ))}
        {grafico.categorias.map((c, k) =>
          k % pularRotulo === 0 || k === n - 1 ? (
            <text key={c + k} x={px(k)} y={altura - 10} textAnchor="middle" fontSize="11" fill={SUAVE} fontFamily="'IBM Plex Mono', Consolas, monospace">
              {c}
            </text>
          ) : null,
        )}
        {grafico.series.map((s, j) => (
          <g key={s.nome}>
            <polyline
              points={s.valores.map((v, k) => `${px(k)},${py(v)}`).join(' ')}
              fill="none"
              stroke={CORES_GRAFICO[j % CORES_GRAFICO.length]}
              strokeWidth={j === 0 ? 3 : 2}
              strokeLinejoin="round"
            />
            {s.valores.map((v, k) => <circle key={k} cx={px(k)} cy={py(v)} r={j === 0 ? 3.5 : 2.5} fill={CORES_GRAFICO[j % CORES_GRAFICO.length]} />)}
          </g>
        ))}
        {pontas.map((p) => (
          <text key={p.j} x={px(n - 1) + 8} y={p.y} dominantBaseline="middle" fontSize="12" fill={TEXTO}>
            {p.texto}
          </text>
        ))}
      </svg>
    </>
  )
}
