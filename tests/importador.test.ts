// @vitest-environment node
import { describe, it, expect } from 'vitest'
import ExcelJS from 'exceljs'
import { lerPlanilhaPessoas, modeloPlanilhaPessoas, prepararImportacao } from '../src/shared/importador'

async function planilha(linhas: unknown[][]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('Pessoas')
  for (const l of linhas) ws.addRow(l)
  const buf = await wb.xlsx.writeBuffer()
  return buf as ArrayBuffer
}

describe('lerPlanilhaPessoas', () => {
  it('aceita cabeçalhos com ou sem acento, em qualquer caixa', async () => {
    for (const cab of [
      ['Nome', 'E-mail', 'Ministério'],
      ['nome', 'email', 'ministerio'],
      ['NOME', 'E-MAIL', 'MINISTÉRIO'],
      ['Ministério', 'Email', 'Nome'],
    ]) {
      const dados = cab.map((c) => {
        const k = c.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')
        return k === 'nome' ? 'Ana Souza' : k === 'email' ? 'ana@exemplo.com' : 'Louvor'
      })
      const r = await lerPlanilhaPessoas(await planilha([cab, dados]))
      expect(r.erros).toEqual([])
      expect(r.validas).toEqual([{ nome: 'Ana Souza', email: 'ana@exemplo.com', ministerio: 'Louvor' }])
    }
  })

  it('normaliza o e-mail para minúsculas e sem espaços nas pontas', async () => {
    const r = await lerPlanilhaPessoas(await planilha([['Nome', 'E-mail', 'Ministério'], ['  Bruno Lima ', '  Bruno.Lima@Exemplo.COM ', ' Mídia ']]))
    expect(r.validas).toEqual([{ nome: 'Bruno Lima', email: 'bruno.lima@exemplo.com', ministerio: 'Mídia' }])
  })

  it('manda e-mail ausente ou inválido para erros com o número da linha da planilha', async () => {
    const r = await lerPlanilhaPessoas(
      await planilha([
        ['Nome', 'E-mail', 'Ministério'],
        ['Ana Souza', 'ana@exemplo.com', 'Louvor'],
        ['Bruno Lima', '', 'Louvor'],
        ['Carla Dias', 'carla-sem-arroba', ''],
        ['Diego Rocha', 'a b@exemplo.com', ''],
      ]),
    )
    expect(r.validas.map((v) => v.nome)).toEqual(['Ana Souza'])
    expect(r.erros).toEqual([
      { linha: 3, motivo: 'e-mail inválido' },
      { linha: 4, motivo: 'e-mail inválido' },
      { linha: 5, motivo: 'e-mail inválido' },
    ])
  })

  it('e-mail repetido na planilha: a primeira vale, as outras viram erro "repetido"', async () => {
    const r = await lerPlanilhaPessoas(
      await planilha([
        ['Nome', 'E-mail', 'Ministério'],
        ['Ana Souza', 'ana@exemplo.com', 'Louvor'],
        ['Ana S.', 'ANA@exemplo.com ', 'Mídia'],
        ['Bruno Lima', 'bruno@exemplo.com', ''],
      ]),
    )
    expect(r.validas.map((v) => v.email)).toEqual(['ana@exemplo.com', 'bruno@exemplo.com'])
    expect(r.erros).toEqual([{ linha: 3, motivo: 'repetido' }])
  })

  it('nome ausente vira erro "sem nome" e ministério vazio é permitido', async () => {
    const r = await lerPlanilhaPessoas(
      await planilha([
        ['Nome', 'E-mail', 'Ministério'],
        ['', 'sem.nome@exemplo.com', 'Louvor'],
        ['Elisa Martins', 'elisa@exemplo.com'],
      ]),
    )
    expect(r.erros).toEqual([{ linha: 2, motivo: 'sem nome' }])
    expect(r.validas).toEqual([{ nome: 'Elisa Martins', email: 'elisa@exemplo.com', ministerio: '' }])
  })

  it('pula linhas em branco e conta as linhas pela numeração da planilha', async () => {
    const r = await lerPlanilhaPessoas(
      await planilha([
        ['Nome', 'E-mail', 'Ministério'],
        [],
        ['Ana Souza', 'ana@exemplo.com', ''],
        [null, null, null],
        ['Bruno Lima', 'x', ''],
      ]),
    )
    expect(r.validas).toHaveLength(1)
    expect(r.erros).toEqual([{ linha: 5, motivo: 'e-mail inválido' }])
  })

  it('lê e-mail em célula com hiperlink', async () => {
    const buf = await planilha([['Nome', 'E-mail', 'Ministério']])
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(buf)
    const ws = wb.worksheets[0]
    ws.addRow(['Ana Souza', { text: 'ana@exemplo.com', hyperlink: 'mailto:ana@exemplo.com' }, ''])
    const r = await lerPlanilhaPessoas((await wb.xlsx.writeBuffer()) as ArrayBuffer)
    expect(r.validas).toEqual([{ nome: 'Ana Souza', email: 'ana@exemplo.com', ministerio: '' }])
  })

  it('planilha vazia ou só com cabeçalho devolve listas vazias', async () => {
    expect(await lerPlanilhaPessoas(await planilha([]))).toEqual({ validas: [], erros: [] })
    expect(await lerPlanilhaPessoas(await planilha([['Nome', 'E-mail', 'Ministério']]))).toEqual({ validas: [], erros: [] })
  })

  it('cabeçalho sem Nome ou E-mail é erro na linha 1', async () => {
    const r = await lerPlanilhaPessoas(await planilha([['Pessoa', 'Contato'], ['Ana', 'ana@exemplo.com']]))
    expect(r.validas).toEqual([])
    expect(r.erros).toEqual([{ linha: 1, motivo: 'cabeçalho sem as colunas Nome e E-mail' }])
  })

  it('arquivo que não é xlsx dá erro claro', async () => {
    await expect(lerPlanilhaPessoas(new TextEncoder().encode('isto não é uma planilha').buffer as ArrayBuffer)).rejects.toThrow(
      'Não foi possível ler a planilha. Use um arquivo .xlsx.',
    )
  })
})

describe('modeloPlanilhaPessoas', () => {
  it('gera um xlsx com os três cabeçalhos e uma linha de exemplo que o importador aceita', async () => {
    const buf = await modeloPlanilhaPessoas()
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(buf)
    expect(wb.worksheets[0].getRow(1).values).toEqual([undefined, 'Nome', 'E-mail', 'Ministério'])
    const r = await lerPlanilhaPessoas(buf)
    expect(r.erros).toEqual([])
    expect(r.validas).toHaveLength(1)
  })
})

describe('prepararImportacao', () => {
  const pessoas = [{ id: 'p1', nome: 'Ana Souza', email: 'ana@exemplo.com', perfil: 'admin' as const, ativo: false, ministerioIds: [] }]
  const ministerios = [{ id: 'm1', nome: 'Louvor' }, { id: 'm2', nome: 'Mídia' }]

  it('pula e-mail já cadastrado (mesmo inativo) e lista só ministérios que não existem', () => {
    const r = prepararImportacao(
      [
        { nome: 'Ana Souza', email: 'ana@exemplo.com', ministerio: 'Coral' },
        { nome: 'Hugo Alves', email: 'hugo@exemplo.com', ministerio: 'Coral' },
        { nome: 'Iara Pires', email: 'iara@exemplo.com', ministerio: 'louvor' },
        { nome: 'Jonas Reis', email: 'jonas@exemplo.com', ministerio: ' MÍDIA ' },
        { nome: 'Kátia Melo', email: 'katia@exemplo.com', ministerio: 'coral' },
        { nome: 'Lia Farias', email: 'lia@exemplo.com', ministerio: '' },
      ],
      pessoas,
      ministerios,
    )
    expect(r.linhas.map((l) => l.situacao)).toEqual(['ja_cadastrado', 'novo', 'novo', 'novo', 'novo', 'novo'])
    expect(r.novas).toHaveLength(5)
    expect(r.ministeriosNovos).toEqual(['Coral'])
  })

  it('ministério de quem já está cadastrado não conta como novo', () => {
    const r = prepararImportacao([{ nome: 'Ana Souza', email: 'ana@exemplo.com', ministerio: 'Coral' }], pessoas, ministerios)
    expect(r.ministeriosNovos).toEqual([])
  })
})
