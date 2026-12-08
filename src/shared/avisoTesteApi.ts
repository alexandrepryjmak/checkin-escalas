// Contrato da função aviso-teste (netlify/functions/aviso-teste.ts) com o app.

export const CAMINHO_FUNCAO_AVISO_TESTE = '/.netlify/functions/aviso-teste'

/** Intervalo mínimo entre dois avisos de teste da mesma pessoa (o banco confere em checkin.marcar_aviso_teste). */
export const INTERVALO_AVISO_TESTE_S = 30

/** Falha do aviso de teste com mensagem já pronta para a tela. */
export class ErroAvisoTeste extends Error {
  constructor(mensagem: string) {
    super(mensagem)
    this.name = 'ErroAvisoTeste'
  }
}

export function mensagemAguarde(segundos: number): string {
  return `Aguarde ${segundos} ${segundos === 1 ? 'segundo' : 'segundos'} para enviar outro aviso de teste.`
}
