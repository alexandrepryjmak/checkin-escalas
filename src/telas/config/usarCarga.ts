import { useCallback, useEffect, useState } from 'react'

export function mensagemDeErro(e: unknown): string {
  return e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.'
}

/** Carrega dados da porta ao abrir a tela; recarregar() busca de novo depois de uma alteração. */
export function usarCarga<T>(carregar: () => Promise<T>, chave: string) {
  const [dados, setDados] = useState<T | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [versao, setVersao] = useState(0)
  useEffect(() => {
    let cancelado = false
    carregar()
      .then((d) => {
        if (cancelado) return
        setDados(d)
        setErro(null)
      })
      .catch((e: unknown) => !cancelado && setErro(mensagemDeErro(e)))
    return () => {
      cancelado = true
    }
    // carregar muda a cada render; a chave identifica a igreja e a tela
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, versao])
  const recarregar = useCallback(() => setVersao((v) => v + 1), [])
  return { dados, erro, recarregar }
}
