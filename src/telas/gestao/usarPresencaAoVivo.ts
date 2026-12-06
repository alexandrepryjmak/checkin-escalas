import { useEffect, useState } from 'react'
import { usarDados } from '../../cliente/dados'
import type { PresencaPeriodo } from '../../shared/painel'
import { mensagemDeErro } from '../config/usarCarga'

/** De quanto em quanto tempo a tela consulta de novo, caso o tempo real não esteja disponível. */
export const CONSULTA_MS = 30_000

/** Relógio da tela: muda a cada `ms`, para as janelas que fecham aparecerem sem recarregar. */
export function usarAgora(ms = 15_000): Date {
  const [agora, setAgora] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), ms)
    return () => clearInterval(id)
  }, [ms])
  return agora
}

/**
 * Presença de um intervalo, sempre fresca: assina as mudanças dos itens (tempo real) e, além disso, consulta de
 * novo a cada 30 segundos enquanto a página está visível. Cancela tudo ao sair. Pedidos não se atropelam:
 * se chega aviso durante uma consulta, faz mais uma logo depois.
 */
export function usarPresencaAoVivo(igrejaId: string, intervalo: { de: Date; ate: Date } | null, ministerioIds: string[] | null = null) {
  const dados = usarDados()
  const [presenca, setPresenca] = useState<PresencaPeriodo | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [atualizadoEm, setAtualizadoEm] = useState<Date | null>(null)
  const de = intervalo?.de.getTime()
  const ate = intervalo?.ate.getTime()
  const ministerios = ministerioIds ? ministerioIds.join(',') : null

  useEffect(() => {
    setPresenca(null)
    if (de === undefined || ate === undefined) return
    let ativo = true
    let emVoo = false
    let pendente = false

    async function carregar() {
      if (emVoo) {
        pendente = true
        return
      }
      emVoo = true
      try {
        const r = await dados.listarPresenca(igrejaId, new Date(de!), new Date(ate!), ministerios === null ? undefined : { registros: true, ministerioIds: ministerios === '' ? [] : ministerios.split(',') })
        if (!ativo) return
        setPresenca(r)
        setErro(null)
        setAtualizadoEm(new Date())
      } catch (e) {
        if (ativo) setErro(mensagemDeErro(e))
      } finally {
        emVoo = false
        if (pendente && ativo) {
          pendente = false
          void carregar()
        }
      }
    }
    const seVisivel = () => {
      if (document.visibilityState === 'visible') void carregar()
    }

    void carregar()
    const cancelar = dados.assinarItens(igrejaId, () => void carregar())
    const tique = setInterval(seVisivel, CONSULTA_MS)
    document.addEventListener('visibilitychange', seVisivel)
    return () => {
      ativo = false
      cancelar()
      clearInterval(tique)
      document.removeEventListener('visibilitychange', seVisivel)
    }
  }, [dados, igrejaId, de, ate, ministerios])

  return { presenca, erro, atualizadoEm }
}
