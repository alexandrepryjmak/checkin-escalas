import { describe, it, expect } from 'vitest'
import { gerarRepeticoes, instanteNoFuso, montarPeriodo, partesLocais, podeAlterarItem, validarEscala } from '../src/shared/escala'
import { REGRAS_PADRAO } from '../src/shared/regras'

const SP = 'America/Sao_Paulo'
const NY = 'America/New_York'

function horaLocal(d: Date, fuso: string): string {
  const p = partesLocais(d, fuso)
  return `${p.data} ${p.hora}`
}

describe('instanteNoFuso', () => {
  it('converte 19h de São Paulo em 22h UTC', () => {
    expect(instanteNoFuso('2026-12-06', '19:00', SP).toISOString()).toBe('2026-12-06T22:00:00.000Z')
  })
  it('respeita o horário de verão de Nova York', () => {
    expect(instanteNoFuso('2026-03-01', '19:00', NY).toISOString()).toBe('2026-03-02T00:00:00.000Z')
    expect(instanteNoFuso('2026-03-15', '19:00', NY).toISOString()).toBe('2026-03-15T23:00:00.000Z')
  })
})

describe('instanteNoFuso, mudança de horário', () => {
  it('hora que não existe (lacuna) vira o primeiro instante depois dela', () => {
    expect(instanteNoFuso('2026-03-08', '02:30', NY).toISOString()).toBe('2026-03-08T07:00:00.000Z')
    expect(instanteNoFuso('2026-03-08', '03:00', NY).toISOString()).toBe('2026-03-08T07:00:00.000Z')
  })
  it('hora repetida vale a primeira ocorrência', () => {
    expect(instanteNoFuso('2026-11-01', '01:30', NY).toISOString()).toBe('2026-11-01T05:30:00.000Z')
    expect(instanteNoFuso('2026-11-01', '02:30', NY).toISOString()).toBe('2026-11-01T07:30:00.000Z')
  })
})

describe('gerarRepeticoes', () => {
  const base = { inicio: instanteNoFuso('2026-12-06', '19:00', SP), fim: instanteNoFuso('2026-12-06', '21:00', SP) }

  it('4 semanas a partir de domingo 19h geram 4 datas às 19h locais', () => {
    const r = gerarRepeticoes(base, SP, 4)
    expect(r).toHaveLength(4)
    expect(r[0]).toEqual(base)
    expect(r.map((x) => horaLocal(x.inicio, SP))).toEqual(['2026-12-06 19:00', '2026-12-13 19:00', '2026-12-20 19:00', '2026-12-27 19:00'])
    expect(r.map((x) => horaLocal(x.fim, SP))).toEqual(['2026-12-06 21:00', '2026-12-13 21:00', '2026-12-20 21:00', '2026-12-27 21:00'])
  })

  it('mantém 19h locais ao atravessar a mudança de horário de Nova York (08/03/2026)', () => {
    const ny = { inicio: instanteNoFuso('2026-03-01', '19:00', NY), fim: instanteNoFuso('2026-03-01', '21:00', NY) }
    const r = gerarRepeticoes(ny, NY, 4)
    expect(r.map((x) => horaLocal(x.inicio, NY))).toEqual(['2026-03-01 19:00', '2026-03-08 19:00', '2026-03-15 19:00', '2026-03-22 19:00'])
    expect(r[1].inicio.toISOString()).toBe('2026-03-08T23:00:00.000Z')
    expect(r[2].inicio.toISOString()).toBe('2026-03-15T23:00:00.000Z')
  })

  it('semanas 0 devolve lista vazia', () => {
    expect(gerarRepeticoes(base, SP, 0)).toEqual([])
  })

  it('ocorrência que passa da meia-noite mantém a duração em todas as repetições', () => {
    const noite = { inicio: instanteNoFuso('2026-12-06', '22:00', SP), fim: instanteNoFuso('2026-12-07', '01:00', SP) }
    const r = gerarRepeticoes(noite, SP, 3)
    for (const x of r) expect(x.fim.getTime() - x.inicio.getTime()).toBe(3 * 3600_000)
    expect(horaLocal(r[2].fim, SP)).toBe('2026-12-21 01:00')
  })
})

describe('montarPeriodo', () => {
  it('fim antes do início na mesma data só vira dia seguinte quando marcado', () => {
    const sem = montarPeriodo('2026-12-06', '22:00', '01:00', SP, false)
    expect(sem.fim.getTime()).toBeLessThan(sem.inicio.getTime())
    const com = montarPeriodo('2026-12-06', '22:00', '01:00', SP, true)
    expect(com.fim.getTime() - com.inicio.getTime()).toBe(3 * 3600_000)
  })
})

describe('validarEscala', () => {
  const agora = new Date('2026-12-01T12:00:00Z')
  const inicio = new Date('2026-12-06T22:00:00Z')
  const ok = { inicio, fim: new Date('2026-12-07T00:00:00Z'), agora, pessoas: 2, semanas: 1 }

  it('aceita uma escala correta', () => {
    expect(validarEscala(ok)).toEqual([])
  })
  it('recusa fim que não é depois do início', () => {
    expect(validarEscala({ ...ok, fim: inicio })).toContain('O fim precisa ser depois do início')
    expect(validarEscala({ ...ok, fim: new Date('2026-12-06T20:00:00Z') })).toContain('O fim precisa ser depois do início')
  })
  it('recusa duração acima de 24 horas', () => {
    expect(validarEscala({ ...ok, fim: new Date('2026-12-07T22:00:01Z') })).toContain('A escala não pode passar de 24 horas')
    expect(validarEscala({ ...ok, fim: new Date('2026-12-07T22:00:00Z') })).toEqual([])
  })
  it('recusa início no passado', () => {
    expect(validarEscala({ ...ok, inicio: new Date('2026-11-30T10:00:00Z'), fim: new Date('2026-11-30T12:00:00Z') })).toContain('O início precisa estar no futuro')
  })
  it('recusa sem pessoas', () => {
    expect(validarEscala({ ...ok, pessoas: 0 })).toContain('Escolha pelo menos uma pessoa')
  })
  it('recusa semanas fora de 1 a 12', () => {
    for (const s of [0, 13, 1.5, -1]) expect(validarEscala({ ...ok, semanas: s })).toContain('Repetir por 1 a 12 semanas')
    expect(validarEscala({ ...ok, semanas: 12 })).toEqual([])
  })
})

describe('podeAlterarItem', () => {
  const inicio = new Date('2026-12-06T22:00:00Z') // janela abre 30 min antes (REGRAS_PADRAO.abreMin conferido abaixo)
  const abre = new Date(inicio.getTime() - REGRAS_PADRAO.abreMin * 60_000)
  it('só enquanto aguardando e antes de a janela abrir', () => {
    expect(podeAlterarItem({ entrada: 'aguardando', inicio }, REGRAS_PADRAO, new Date(abre.getTime() - 1))).toBe(true)
    expect(podeAlterarItem({ entrada: 'aguardando', inicio }, REGRAS_PADRAO, abre)).toBe(false)
    expect(podeAlterarItem({ entrada: 'presente', inicio }, REGRAS_PADRAO, new Date(abre.getTime() - 1000))).toBe(false)
  })
})
