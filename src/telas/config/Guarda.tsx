import { useEffect, useState } from 'react'
import { usarDados } from '../../cliente/dados'
import { registrarAcao } from '../../cliente/log'
import { REGRAS_PADRAO, validarRegras } from '../../shared/regras'
import { mensagemDeErro, usarCarga } from './usarCarga'

export function Guarda({ igrejaId }: { igrejaId: string }) {
  const dados = usarDados()
  const carga = usarCarga(() => dados.lerRegras(igrejaId), `regras:${igrejaId}`)
  const [meses, setMeses] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [erroSalvar, setErroSalvar] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    if (carga.dados) setMeses(String(carga.dados.guardaMeses))
  }, [carga.dados])

  if (meses === null || !carga.dados) return carga.erro ? <p role="alert" className="erro">{carga.erro}</p> : <p>Carregando.</p>
  const regrasAtuais = carga.dados

  const valor = meses.trim() === '' ? NaN : Number(meses)
  // só a guarda é validada aqui; as demais regras têm a própria tela
  const erros = validarRegras({ ...REGRAS_PADRAO, guardaMeses: valor })

  async function salvar() {
    setOcupado(true)
    setErroSalvar(null)
    try {
      await dados.salvarRegras(igrejaId, { ...regrasAtuais, guardaMeses: valor })
      await registrarAcao('Guarda de dados alterada', `${valor} ${valor === 1 ? 'mês' : 'meses'}`)
      setAviso('Guarda salva.')
      carga.recarregar()
    } catch (x) {
      setErroSalvar(mensagemDeErro(x))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <>
      <h3>Guarda de dados</h3>
      <p>
        Os registros de chegada e saída mais antigos que o período escolhido são apagados automaticamente, uma vez por dia.
        Depois de apagados, não há como recuperar. Escolha de 1 a 60 meses.
      </p>
      <form className="cartao formulario" onSubmit={(e) => { e.preventDefault(); if (erros.length === 0) void salvar() }} noValidate>
        <label className="campo">
          Guardar registros por (meses)
          <input inputMode="numeric" value={meses} onChange={(e) => { setMeses(e.target.value); setAviso(null) }} />
        </label>
        {erros.length > 0 && (
          <div role="alert" className="erro">
            {erros.map((x) => <p key={x}>{x}</p>)}
          </div>
        )}
        {erroSalvar && <p role="alert" className="erro">{erroSalvar}</p>}
        {aviso && <p role="status" className="ok">{aviso}</p>}
        <div className="acoes">
          <button type="submit" className="botao botao-primario" disabled={erros.length > 0 || ocupado}>Salvar guarda</button>
        </div>
      </form>
    </>
  )
}
