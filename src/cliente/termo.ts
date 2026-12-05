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

  useEffect(() => {
    setAceito(null)
    if (!igrejaId) return
    let cancelado = false
    dados
      .termoAceito(igrejaId)
      .then((a) => !cancelado && setAceito(a))
      .catch(() => !cancelado && setErro('Não foi possível ler o seu aceite. Tente de novo.'))
    return () => {
      cancelado = true
    }
  }, [dados, igrejaId])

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
    aceitar: () => mudar((id) => dados.aceitarTermo(id), true),
    revogar: () => mudar((id) => dados.revogarTermo(id), false),
  }
}
