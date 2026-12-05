import { useEffect, useState } from 'react'
import { usarDados } from '../../cliente/dados'
import { registrarAcao } from '../../cliente/log'
import { validarRegras, type Regras as TipoRegras } from '../../shared/regras'
import { mensagemDeErro, usarCarga } from './usarCarga'

type Campos = { avisoMin: string; abreMin: string; toleranciaMin: string; fechaMin: string; raioPadraoM: string }

const ROTULOS: [keyof Campos, string, string][] = [
  ['avisoMin', 'Aviso de entrada (min)', 'Quantos minutos antes do início o voluntário recebe o aviso.'],
  ['abreMin', 'Abertura da janela (min)', 'Quantos minutos antes do início o check-in abre.'],
  ['toleranciaMin', 'Tolerância de atraso (min)', 'Até quantos minutos depois do início ainda conta como presente.'],
  ['fechaMin', 'Fechamento da janela (min)', 'Quantos minutos depois do início o check-in fecha.'],
  ['raioPadraoM', 'Raio padrão (metros)', 'Valor sugerido ao cadastrar um local novo.'],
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
      fechaMin: String(r.fechaMin), raioPadraoM: String(r.raioPadraoM),
    })
    setExato(r.localExatoPara)
  }, [carga.dados])

  if (!campos || !carga.dados) return carga.erro ? <p role="alert" className="erro">{carga.erro}</p> : <p>Carregando.</p>

  const novas: TipoRegras = {
    avisoMin: aNumero(campos.avisoMin), abreMin: aNumero(campos.abreMin), toleranciaMin: aNumero(campos.toleranciaMin),
    fechaMin: aNumero(campos.fechaMin), raioPadraoM: aNumero(campos.raioPadraoM),
    guardaMeses: carga.dados.guardaMeses, localExatoPara: exato,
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
      await registrarAcao('Regras de check-in alteradas', 'Regras da igreja')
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
      <h3>Regras de check-in</h3>
      <p className="aviso-juridico">
        A localização só é coletada no instante do toque do voluntário. Esta regra não pode ser alterada.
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
          <legend>Quem vê a localização exata</legend>
          <label className="marcar">
            <input type="checkbox" checked={exato.includes('admin')} onChange={(e) => alternarExato('admin', e.target.checked)} />
            Administrador
          </label>
          <label className="marcar">
            <input type="checkbox" checked={exato.includes('lider')} onChange={(e) => alternarExato('lider', e.target.checked)} />
            Líder (dos próprios ministérios)
          </label>
          <p className="ajuda">Quem não está marcado vê só se a pessoa estava dentro ou fora do local.</p>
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
