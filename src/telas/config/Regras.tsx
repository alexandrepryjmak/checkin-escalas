import { useEffect, useState } from 'react'
import { usarDados } from '../../cliente/dados'
import { registrarAcao } from '../../cliente/log'
import { validarRegras, type Regras as TipoRegras } from '../../shared/regras'
import { mensagemDeErro, usarCarga } from './usarCarga'

type Campos = { avisoMin: string; abreMin: string; toleranciaMin: string; fechaMin: string; raioPadraoM: string; vesperaHora: string }

const ROTULOS: [keyof Campos, string, string][] = [
  ['avisoMin', 'Aviso antes do início (min)', 'Quantos minutos antes do início o voluntário recebe o aviso.'],
  ['abreMin', 'A partir de quando o voluntário pode avisar a chegada (min)', 'Quantos minutos antes do início o botão Cheguei aparece.'],
  ['toleranciaMin', 'Tolerância para chegada no horário (min)', 'Até quantos minutos depois do início a chegada ainda conta como no horário.'],
  ['fechaMin', 'Até quando aceita a confirmação de chegada (min)', 'Quantos minutos depois do início o botão Cheguei deixa de aparecer.'],
  ['raioPadraoM', 'Raio padrão dos locais (metros)', 'Valor sugerido ao cadastrar um local novo.'],
  ['vesperaHora', 'Hora do lembrete da véspera (0 a 23)', 'Hora, no fuso da igreja, em que o voluntário recebe o lembrete no dia anterior à escala.'],
]

const aNumero = (t: string) => (t.trim() === '' ? NaN : Number(t))

export function Regras({ igrejaId }: { igrejaId: string }) {
  const dados = usarDados()
  const carga = usarCarga(() => dados.lerRegras(igrejaId), `regras:${igrejaId}`)
  const [campos, setCampos] = useState<Campos | null>(null)
  const [exato, setExato] = useState<('admin' | 'lider')[]>([])
  const [aviso, setAviso] = useState<string | null>(null)
  const [erroSalvar, setErroSalvar] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    const r = carga.dados
    if (!r) return
    setCampos({
      avisoMin: String(r.avisoMin), abreMin: String(r.abreMin), toleranciaMin: String(r.toleranciaMin),
      fechaMin: String(r.fechaMin), raioPadraoM: String(r.raioPadraoM), vesperaHora: String(r.vesperaHora),
    })
    setExato(r.localExatoPara)
  }, [carga.dados])

  if (!campos || !carga.dados) return carga.erro ? <p role="alert" className="erro">{carga.erro}</p> : <p>Carregando.</p>

  const novas: TipoRegras = {
    avisoMin: aNumero(campos.avisoMin), abreMin: aNumero(campos.abreMin), toleranciaMin: aNumero(campos.toleranciaMin),
    fechaMin: aNumero(campos.fechaMin), raioPadraoM: aNumero(campos.raioPadraoM),
    guardaMeses: carga.dados.guardaMeses, localExatoPara: exato, vesperaHora: aNumero(campos.vesperaHora),
  }
  const erros = validarRegras(novas)

  function alterar(campo: keyof Campos, valor: string) {
    setCampos((c) => (c ? { ...c, [campo]: valor } : c))
    setAviso(null)
  }

  function alternarExato(perfil: 'admin' | 'lider', marcado: boolean) {
    setExato((atual) => (marcado ? [...atual, perfil] : atual.filter((p) => p !== perfil)))
    setAviso(null)
  }

  async function salvar() {
    setOcupado(true)
    setErroSalvar(null)
    try {
      await dados.salvarRegras(igrejaId, novas)
      await registrarAcao('Regras de chegada alteradas', 'Regras da igreja')
      setAviso('Regras salvas.')
      carga.recarregar()
    } catch (x) {
      setErroSalvar(mensagemDeErro(x))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <>
      <h3>Regras de chegada</h3>
      <p className="aviso-juridico">
        A localização só é lida no instante em que o voluntário toca em Cheguei. Esta regra não pode ser alterada.
      </p>
      <form className="cartao formulario" onSubmit={(e) => { e.preventDefault(); if (erros.length === 0) void salvar() }} noValidate>
        {ROTULOS.map(([campo, rotulo, ajuda]) => (
          <label key={campo} className="campo">
            {rotulo}
            <input inputMode="numeric" value={campos[campo]} onChange={(e) => alterar(campo, e.target.value)} />
            <span className="ajuda">{ajuda}</span>
          </label>
        ))}
        <fieldset className="grupo">
          <legend>Quem vê a distância aproximada de quem ainda não chegou</legend>
          <label className="marcar">
            <input type="checkbox" checked={exato.includes('admin')} onChange={(e) => alternarExato('admin', e.target.checked)} />
            Administrador
          </label>
          <label className="marcar">
            <input type="checkbox" checked={exato.includes('lider')} onChange={(e) => alternarExato('lider', e.target.checked)} />
            Líder (dos próprios ministérios)
          </label>
          <p className="ajuda">Quem não está marcado vê só que a pessoa está a caminho.</p>
        </fieldset>
        {erros.length > 0 && (
          <div role="alert" className="erro">
            {erros.map((x) => <p key={x}>{x}</p>)}
          </div>
        )}
        {erroSalvar && <p role="alert" className="erro">{erroSalvar}</p>}
        {aviso && <p role="status" className="ok">{aviso}</p>}
        <div className="acoes">
          <button type="submit" className="botao botao-primario" disabled={erros.length > 0 || ocupado}>Salvar regras</button>
        </div>
      </form>
    </>
  )
}
