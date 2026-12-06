export type Regras = {
  avisoMin: number
  abreMin: number
  toleranciaMin: number
  fechaMin: number
  raioPadraoM: number
  guardaMeses: number
  localExatoPara: ('admin' | 'lider')[]
}

export const REGRAS_PADRAO: Regras = {
  avisoMin: 10,
  abreMin: 30,
  toleranciaMin: 15,
  fechaMin: 60,
  raioPadraoM: 100,
  guardaMeses: 12,
  localExatoPara: ['admin', 'lider'],
}

/** Teto de sanidade (24 h) para aviso, abertura e fechamento: o notificador e o banco contam com isso. */
export const MAX_MINUTOS_JANELA = 1440

const inteiroNaoNegativo = (n: number) => Number.isInteger(n) && n >= 0

/** Lista de erros em português; vazia quando as regras são válidas. */
export function validarRegras(r: Regras): string[] {
  const erros: string[] = []
  const minutos: [string, number][] = [
    ['O aviso de entrada', r.avisoMin],
    ['A abertura da janela', r.abreMin],
    ['A tolerância de atraso', r.toleranciaMin],
    ['O fechamento da janela', r.fechaMin],
  ]
  for (const [nome, valor] of minutos) {
    if (!inteiroNaoNegativo(valor)) erros.push(`${nome} deve ser um número inteiro de minutos, zero ou maior.`)
  }
  for (const [nome, valor] of [['O aviso de entrada', r.avisoMin], ['A abertura da janela', r.abreMin], ['O fechamento da janela', r.fechaMin]] as [string, number][]) {
    if (inteiroNaoNegativo(valor) && valor > MAX_MINUTOS_JANELA) erros.push(`${nome} não pode passar de ${MAX_MINUTOS_JANELA} minutos (24 horas).`)
  }
  if (r.abreMin < r.avisoMin) erros.push('O aviso não pode sair antes da abertura da janela.')
  if (r.fechaMin <= r.toleranciaMin) erros.push('O fechamento da janela deve ser depois da tolerância de atraso.')
  if (!Number.isFinite(r.raioPadraoM) || r.raioPadraoM < 20 || r.raioPadraoM > 5000) {
    erros.push('O raio padrão deve estar entre 20 e 5000 metros.')
  }
  if (!Number.isInteger(r.guardaMeses) || r.guardaMeses < 1 || r.guardaMeses > 60) {
    erros.push('A guarda dos registros deve estar entre 1 e 60 meses.')
  }
  if (!Array.isArray(r.localExatoPara) || r.localExatoPara.some((p) => p !== 'admin' && p !== 'lider')) {
    erros.push('O local exato só pode ser visto por administrador e líder.')
  }
  return erros
}
