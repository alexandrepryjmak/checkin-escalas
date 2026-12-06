import { useCallback, useEffect, useState } from 'react'
import { usarDados } from './dados'
import { usarSessao } from './sessao'

/** Estado do aceite do termo na igreja ativa. aceito é nulo enquanto carrega. */
export function usarTermo() {
  const dados = usarDados()
  const { vinculoAtivo } = usarSessao()
  const igrejaId = vinculoAtivo?.igrejaId ?? null
  const [aceito, setAceito] = useState<boolean | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  /** Falha ao ler o aceite: aceito fica nulo, e a tela precisa explicar e oferecer nova tentativa. */
  const [erroLeitura, setErroLeitura] = useState<string | null>(null)
  const [tentativa, setTentativa] = useState(0)

  useEffect(() => {
    // outra igreja (ou nova tentativa): começa limpo
    setAceito(null)
    setErro(null)
    setErroLeitura(null)
    if (!igrejaId) return
    let cancelado = false
    dados
      .termoAceito(igrejaId)
      .then((a) => !cancelado && setAceito(a))
      .catch(() => !cancelado && setErroLeitura('Não foi possível conferir o seu aceite do termo.'))
    return () => {
      cancelado = true
    }
  }, [dados, igrejaId, tentativa])

  const mudar = useCallback(
    async (acao: (id: string) => Promise<void>, novo: boolean) => {
      if (!igrejaId) return
      setOcupado(true)
      setErro(null)
      try {
        await acao(igrejaId)
        setAceito(novo)
      } catch {
        setErro('Não foi possível salvar. Tente de novo.')
      } finally {
        setOcupado(false)
      }
    },
    [igrejaId],
  )

  return {
    aceito,
    ocupado,
    erro,
    erroLeitura,
    tentarDeNovo: () => setTentativa((n) => n + 1),
    aceitar: () => mudar((id) => dados.aceitarTermo(id), true),
    revogar: () => mudar((id) => dados.revogarTermo(id), false),
  }
}
