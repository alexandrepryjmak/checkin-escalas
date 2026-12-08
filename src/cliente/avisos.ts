// Avisos no celular (Web Push) do lado do aparelho. A permissão só é pedida em ativarAvisos, que as telas
// chamam a partir de um toque; consultarEstado e renovarInscricao nunca perguntam nada.
import { useCallback, useEffect, useState } from 'react'
import { ErroAvisoTeste } from '../shared/avisoTesteApi'
import { usarDados, type Dados } from './dados'
import { MODO_DEMO } from './demo'

export type ResultadoAtivacao = 'ativo' | 'negado' | 'instalar_primeiro' | 'sem_suporte'
export type EstadoAvisos = ResultadoAtivacao | 'inativo' | 'carregando'

type PortaInscricao = Pick<Dados, 'salvarInscricaoPush' | 'removerInscricaoPush'>

/** Texto depois do toque em "Enviar aviso de teste": quantos aparelhos receberam. */
export function textoResultadoTeste(aparelhos: number): string {
  if (aparelhos <= 0) return 'Nenhum aparelho recebeu o aviso. Desative e ative os avisos de novo.'
  return aparelhos === 1 ? 'Aviso de teste enviado para 1 aparelho.' : `Aviso de teste enviado para ${aparelhos} aparelhos.`
}

/** Endereço simulado da demonstração: lá não há serviço de push de verdade. */
const ENDERECO_DEMO = 'https://push.demo.invalid/aparelho-demo'
const CHAVES_DEMO = { p256dh: 'demo-p256dh', auth: 'demo-auth' }
let inscritoNaDemo = false

export function ehIos(): boolean {
  const ua = navigator.userAgent
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
}

/** O app foi aberto pelo ícone da tela inicial (e não numa aba do navegador)? */
export function emModoApp(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches)
}

/** Android (Chrome) ou outro navegador que já está no app instalado. */
function temSuporte(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.serviceWorker && typeof Notification !== 'undefined' && 'PushManager' in globalThis
}

function chaveVapid(): string {
  return (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? ''
}

/** Chave pública VAPID (base64 url) em bytes, como o PushManager pede. */
export function chaveParaBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const bruto = atob(base64)
  const bytes = new Uint8Array(new ArrayBuffer(bruto.length))
  for (let i = 0; i < bruto.length; i++) bytes[i] = bruto.charCodeAt(i)
  return bytes
}

async function inscricaoAtual(): Promise<PushSubscription | null> {
  const registro = await navigator.serviceWorker.getRegistration()
  return registro ? registro.pushManager.getSubscription() : null
}

function chavesDe(inscricao: PushSubscription): { p256dh: string; auth: string } {
  const k = inscricao.toJSON().keys
  if (!k?.p256dh || !k.auth) throw new Error('A assinatura de aviso veio sem chaves')
  return { p256dh: k.p256dh, auth: k.auth }
}

/** Situação atual dos avisos neste aparelho. Não pede permissão. */
export async function consultarEstado(): Promise<EstadoAvisos> {
  // o Safari do iPhone só oferece push depois de instalado na tela inicial
  if (ehIos() && !emModoApp()) return 'instalar_primeiro'
  if (typeof Notification === 'undefined' || (!MODO_DEMO && !temSuporte())) return 'sem_suporte'
  if (Notification.permission === 'denied') return 'negado'
  if (Notification.permission !== 'granted') return 'inativo'
  if (MODO_DEMO) return inscritoNaDemo ? 'ativo' : 'inativo'
  return (await inscricaoAtual()) ? 'ativo' : 'inativo'
}

/**
 * Liga os avisos. Chame só a partir de um toque da pessoa. No iPhone fora do app instalado devolve
 * instalar_primeiro sem pedir permissão. Falhas inesperadas (rede, serviço de push) são lançadas.
 */
export async function ativarAvisos(dados: PortaInscricao): Promise<ResultadoAtivacao> {
  if (ehIos() && !emModoApp()) return 'instalar_primeiro'
  if (typeof Notification === 'undefined' || (!MODO_DEMO && (!temSuporte() || chaveVapid() === ''))) return 'sem_suporte'
  if (Notification.permission === 'denied') return 'negado'

  // a pergunta vem antes de qualquer outra espera, para continuar dentro do toque
  const resposta = await Notification.requestPermission()
  if (resposta !== 'granted') return 'negado'

  if (MODO_DEMO) {
    await dados.salvarInscricaoPush(ENDERECO_DEMO, CHAVES_DEMO)
    inscritoNaDemo = true
    return 'ativo'
  }
  await navigator.serviceWorker.register('/sw.js')
  const registro = await navigator.serviceWorker.ready
  const inscricao =
    (await registro.pushManager.getSubscription()) ??
    (await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(chaveVapid()) }))
  await dados.salvarInscricaoPush(inscricao.endpoint, chavesDe(inscricao))
  return 'ativo'
}

/** Desliga os avisos neste aparelho: apaga do banco e cancela a assinatura. */
export async function desativarAvisos(dados: PortaInscricao): Promise<void> {
  if (MODO_DEMO) {
    await dados.removerInscricaoPush(ENDERECO_DEMO)
    inscritoNaDemo = false
    return
  }
  const inscricao = await inscricaoAtual()
  if (!inscricao) return
  try {
    await dados.removerInscricaoPush(inscricao.endpoint)
  } finally {
    await inscricao.unsubscribe()
  }
}

/**
 * Aparelho já assinado: grava de novo no nome de quem está logado agora (o aparelho é de quem entrou
 * por último). Não pergunta nada; falhas são ignoradas porque a próxima abertura tenta de novo.
 */
export async function renovarInscricao(dados: PortaInscricao): Promise<void> {
  try {
    if (MODO_DEMO || (await consultarEstado()) !== 'ativo') return
    const inscricao = await inscricaoAtual()
    if (inscricao) await dados.salvarInscricaoPush(inscricao.endpoint, chavesDe(inscricao))
  } catch {
    // sem rede agora: tenta na próxima abertura
  }
}

/** Registra o service worker em produção (casca do app e avisos). Não pede nenhuma permissão. */
export function registrarServiceWorker(): void {
  if (!import.meta.env.PROD || MODO_DEMO || typeof navigator === 'undefined' || !navigator.serviceWorker) return
  addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined))
}

/** Estado e ações dos avisos para as telas. */
export function usarAvisos() {
  const dados = usarDados()
  const [estado, setEstado] = useState<EstadoAvisos>('carregando')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [resultadoTeste, setResultadoTeste] = useState<string | null>(null)

  const atualizar = useCallback(async () => {
    try {
      setEstado(await consultarEstado())
    } catch {
      setEstado('sem_suporte')
    }
  }, [])

  useEffect(() => {
    void atualizar()
    void renovarInscricao(dados)
  }, [atualizar, dados])

  const ativar = useCallback(async () => {
    setOcupado(true)
    setErro(null)
    try {
      setEstado(await ativarAvisos(dados))
    } catch {
      setErro('Não foi possível ativar os avisos agora. Tente de novo em instantes.')
      await atualizar()
    } finally {
      setOcupado(false)
    }
  }, [dados, atualizar])

  const desativar = useCallback(async () => {
    setOcupado(true)
    setErro(null)
    try {
      await desativarAvisos(dados)
    } catch {
      setErro('Não foi possível desativar os avisos agora. Tente de novo em instantes.')
    } finally {
      await atualizar()
      setOcupado(false)
    }
  }, [dados, atualizar])

  const testar = useCallback(async () => {
    setOcupado(true)
    setErro(null)
    setResultadoTeste(null)
    try {
      setResultadoTeste(textoResultadoTeste(await dados.enviarAvisoTeste()))
    } catch (e) {
      setErro(e instanceof ErroAvisoTeste ? e.message : 'Não foi possível enviar o aviso de teste agora. Tente de novo em instantes.')
    } finally {
      setOcupado(false)
    }
  }, [dados])

  return { estado, ocupado, erro, resultadoTeste, ativar, desativar, testar }
}

// ---- Instalação no Android (Chrome) ----
type EventoInstalacao = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
let eventoInstalacao: EventoInstalacao | null = null

// O Chrome dispara beforeinstallprompt uma vez, cedo: guardamos para a tela Instalar usar no toque da pessoa.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    eventoInstalacao = e as EventoInstalacao
    window.dispatchEvent(new Event('instalacao-disponivel'))
  })
  window.addEventListener('appinstalled', () => {
    eventoInstalacao = null
    window.dispatchEvent(new Event('instalacao-disponivel'))
  })
}

/** O navegador oferece instalar o app agora (Android)? */
export function usarInstalacao() {
  const [disponivel, setDisponivel] = useState(eventoInstalacao !== null)
  useEffect(() => {
    const atualizar = () => setDisponivel(eventoInstalacao !== null)
    window.addEventListener('instalacao-disponivel', atualizar)
    atualizar()
    return () => window.removeEventListener('instalacao-disponivel', atualizar)
  }, [])
  const instalar = useCallback(async () => {
    const e = eventoInstalacao
    if (!e) return
    await e.prompt()
    await e.userChoice
    eventoInstalacao = null
    setDisponivel(false)
  }, [])
  return { disponivel, instalar }
}
