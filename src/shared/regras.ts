export type Regras = {
  avisoMin: number
  abreMin: number
  toleranciaMin: number
  fechaMin: number
  raioPadraoM: number
  guardaMeses: number
  /** Quem vê a distância aproximada de quem ainda não chegou (coluna local_exato_para, nome mantido da 0001). */
  localExatoPara: ('admin' | 'lider')[]
  /** Hora local (0 a 23) do lembrete da véspera, no fuso da igreja. */
  vesperaHora: number
}

export const REGRAS_PADRAO: Regras = {
  avisoMin: 10,
  abreMin: 30,
  toleranciaMin: 15,
  fechaMin: 60,
  raioPadraoM: 100,
  guardaMeses: 12,
  localExatoPara: ['admin', 'lider'],
  vesperaHora: 18,
}

/** Teto de sanidade (24 h) para aviso, abertura e fechamento: o notificador e o banco contam com isso. */
export const MAX_MINUTOS_JANELA = 1440

const inteiroNaoNegativo = (n: number) => Number.isInteger(n) && n >= 0

/** Lista de erros em português; vazia quando as regras são válidas. */
export function validarRegras(r: Regras): string[] {
  const erros: string[] = []
  const minutos: [string, number][] = [
    ['O aviso antes do início', r.avisoMin],
    ['O início do aviso de chegada', r.abreMin],
    ['A tolerância para chegada no horário', r.toleranciaMin],
    ['O fim da confirmação de chegada', r.fechaMin],
  ]
  for (const [nome, valor] of minutos) {
    if (!inteiroNaoNegativo(valor)) erros.push(`${nome} deve ser um número inteiro de minutos, zero ou maior.`)
  }
  for (const [nome, valor] of [['O aviso antes do início', r.avisoMin], ['O início do aviso de chegada', r.abreMin], ['O fim da confirmação de chegada', r.fechaMin]] as [string, number][]) {
    if (inteiroNaoNegativo(valor) && valor > MAX_MINUTOS_JANELA) erros.push(`${nome} não pode passar de ${MAX_MINUTOS_JANELA} minutos (24 horas).`)
  }
  if (r.abreMin < r.avisoMin) erros.push('O aviso não pode sair antes de o voluntário poder avisar a chegada.')
  if (r.fechaMin <= r.toleranciaMin) erros.push('O fim da confirmação de chegada deve ser depois da tolerância para chegada no horário.')
  if (!Number.isFinite(r.raioPadraoM) || r.raioPadraoM < 20 || r.raioPadraoM > 5000) {
    erros.push('O raio padrão deve estar entre 20 e 5000 metros.')
  }
  if (!Number.isInteger(r.guardaMeses) || r.guardaMeses < 1 || r.guardaMeses > 60) {
    erros.push('A guarda dos registros deve estar entre 1 e 60 meses.')
  }
  if (!Array.isArray(r.localExatoPara) || r.localExatoPara.some((p) => p !== 'admin' && p !== 'lider')) {
    erros.push('A distância aproximada só pode ser vista por administrador e líder.')
  }
  if (!Number.isInteger(r.vesperaHora) || r.vesperaHora < 0 || r.vesperaHora > 23) {
    erros.push('A hora do lembrete da véspera deve ser um número inteiro de 0 a 23.')
  }
  return erros
}
