import { useEffect, useState } from 'react'
import { usarDados } from '../../cliente/dados'
import { usarSessao } from '../../cliente/sessao'
import { ROTULO_ENTRADA, ROTULO_SAIDA, type MinhaEscala } from '../../shared/minhasEscalas'
import { rotuloData, rotuloHora } from '../gestao/formato'

/** Escala que já terminou ainda aguardando: para quem vê o histórico, ficou sem confirmação de chegada. */
function rotuloEntrada(i: MinhaEscala): string {
  return i.entrada === 'aguardando' ? ROTULO_ENTRADA.sem_resposta : ROTULO_ENTRADA[i.entrada]
}

function rotuloSaida(i: MinhaEscala): string | null {
  if (i.entrada !== 'presente' && i.entrada !== 'atrasado') return null
  return ROTULO_SAIDA[i.saida]
}

/** A hora só acompanha a chegada confirmada; de quem não chegou ela não diz nada. */
const chegou = (i: MinhaEscala) => i.entrada === 'presente' || i.entrada === 'atrasado'

export function Historico() {
  const dados = usarDados()
  const { vinculoAtivo } = usarSessao()
  const igrejaId = vinculoAtivo?.igrejaId ?? null
  const vinculoId = vinculoAtivo?.id ?? null
  const [carga, setCarga] = useState<{ fuso: string; itens: MinhaEscala[] } | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!igrejaId || !vinculoId) return
    let cancelado = false
    dados
      .listarMeuHistorico(igrejaId, vinculoId, new Date())
      .then((c) => !cancelado && setCarga(c))
      .catch(() => !cancelado && setErro('Não foi possível carregar o seu histórico. Tente de novo.'))
    return () => {
      cancelado = true
    }
  }, [dados, igrejaId, vinculoId])

  return (
    <>
      <h2>Histórico</h2>
      {erro && <p role="alert" className="erro">{erro}</p>}
      {!carga && !erro && <p>Carregando.</p>}
      {carga && carga.itens.length === 0 && <p className="cartao">Nenhuma escala encerrada ainda.</p>}
      {carga && carga.itens.length > 0 && (
        <ul className="lista">
          {carga.itens.map((i) => {
            const saida = rotuloSaida(i)
            const hora = (d: Date) => rotuloHora(d, carga.fuso)
            return (
              <li key={i.id} className="item" data-testid="historico-item">
                <div className="item-texto">
                  <strong>{i.eventoNome}</strong>
                  <span>{i.localNome}</span>
                  {i.funcaoNome && <span>Função: {i.funcaoNome}</span>}
                  <span className="ajuda">{rotuloData(i.inicio, carga.fuso)}, {hora(i.inicio)} às {hora(i.fim)}</span>
                </div>
                <div className="item-texto">
                  <span>
                    {rotuloEntrada(i)}
                    {i.entradaEm && chegou(i) ? `, ${hora(i.entradaEm)}` : ''}
                  </span>
                  {saida && <span>{saida}{i.saidaEm && (i.saida === 'confirmada' || i.saida === 'encerrada_antes') ? `, ${hora(i.saidaEm)}` : ''}</span>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
