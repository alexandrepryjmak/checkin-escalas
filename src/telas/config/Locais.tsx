import { useState, type FormEvent } from 'react'
import { usarDados } from '../../cliente/dados'
import { registrarAcao } from '../../cliente/log'
import type { Local } from '../../shared/gestao'
import { MapaPonto } from './MapaPonto'
import { mensagemDeErro, usarCarga } from './usarCarga'

type Rascunho = { id: string | null; nome: string; endereco: string; lat: string; lng: string; raio: string | null }
const VAZIO: Rascunho = { id: null, nome: '', endereco: '', lat: '', lng: '', raio: null }

function numero(texto: string): number {
  return texto.trim() === '' ? NaN : Number(texto.trim().replace(',', '.'))
}

export function Locais({ igrejaId }: { igrejaId: string }) {
  const dados = usarDados()
  const locais = usarCarga(() => dados.listarLocais(igrejaId), `locais:${igrejaId}`)
  const regras = usarCarga(() => dados.lerRegras(igrejaId), `regras:${igrejaId}`)
  const [r, setR] = useState<Rascunho>(VAZIO)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [confirmando, setConfirmando] = useState<string | null>(null)

  const raioTexto = r.raio ?? String(regras.dados?.raioPadraoM ?? 100)
  const lat = numero(r.lat)
  const lng = numero(r.lng)
  const raio = numero(raioTexto)
  const pontoValido = Number.isFinite(lat) && Number.isFinite(lng)

  function editar(l: Local) {
    setR({ id: l.id, nome: l.nome, endereco: l.endereco, lat: String(l.lat), lng: String(l.lng), raio: String(l.raioM) })
    setErro(null)
    setAviso(null)
  }

  function limpar() {
    setR(VAZIO)
    setErro(null)
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setAviso(null)
    if (r.nome.trim() === '') return setErro('Informe o nome do local.')
    if (!pontoValido) return setErro('Escolha o ponto no mapa ou digite a latitude e a longitude.')
    if (lat < -90 || lat > 90) return setErro('A latitude deve estar entre -90 e 90.')
    if (lng < -180 || lng > 180) return setErro('A longitude deve estar entre -180 e 180.')
    if (!Number.isInteger(raio) || raio < 20 || raio > 5000) return setErro('O raio deve ser um número inteiro de 20 a 5000 metros.')
    setOcupado(true)
    setErro(null)
    try {
      const novo = { nome: r.nome.trim(), endereco: r.endereco.trim(), lat, lng, raioM: raio }
      if (r.id) {
        await dados.atualizarLocal(r.id, novo)
        await registrarAcao('Local alterado', novo.nome)
      } else {
        await dados.criarLocal(igrejaId, novo)
        await registrarAcao('Local criado', novo.nome)
      }
      setAviso(r.id ? 'Local atualizado.' : 'Local criado.')
      setR(VAZIO)
      locais.recarregar()
    } catch (x) {
      setErro(mensagemDeErro(x))
    } finally {
      setOcupado(false)
    }
  }

  async function excluir(l: Local) {
    setOcupado(true)
    setErro(null)
    setAviso(null)
    try {
      await dados.excluirLocal(l.id)
      await registrarAcao('Local excluído', l.nome)
      setConfirmando(null)
      if (r.id === l.id) setR(VAZIO)
      locais.recarregar()
    } catch (x) {
      setConfirmando(null)
      setErro(mensagemDeErro(x))
    } finally {
      setOcupado(false)
    }
  }

  return (
    <>
      <h3>Locais</h3>
      <p className="ajuda">A chegada do voluntário só é confirmada perto de um local cadastrado, dentro do raio.</p>
      {locais.erro && <p role="alert" className="erro">{locais.erro}</p>}
      {locais.dados?.length === 0 && <p>Nenhum local cadastrado ainda.</p>}
      <ul className="lista">
        {locais.dados?.map((l) => (
          <li key={l.id} className="item">
            <div className="item-texto">
              <strong>{l.nome}</strong>
              <span className="ajuda">{l.endereco ? `${l.endereco}, ` : ''}raio de {l.raioM} m</span>
            </div>
            <div className="item-acoes">
              <button type="button" className="botao" onClick={() => editar(l)}>Editar</button>
              {confirmando === l.id ? (
                <>
                  <button type="button" className="botao botao-perigo" disabled={ocupado} onClick={() => void excluir(l)}>Confirmar exclusão</button>
                  <button type="button" className="botao" onClick={() => setConfirmando(null)}>Cancelar</button>
                </>
              ) : (
                <button type="button" className="botao" onClick={() => setConfirmando(l.id)}>Excluir</button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <form className="cartao formulario" onSubmit={(e) => void salvar(e)} noValidate>
        <h3>{r.id ? 'Editar local' : 'Novo local'}</h3>
        <label className="campo">
          Nome do local
          <input value={r.nome} onChange={(e) => setR({ ...r, nome: e.target.value })} />
        </label>
        <label className="campo">
          Endereço
          <input value={r.endereco} onChange={(e) => setR({ ...r, endereco: e.target.value })} />
        </label>
        <p className="ajuda">Toque no mapa para marcar o ponto do local, ou digite a latitude e a longitude.</p>
        <MapaPonto
          lat={pontoValido ? lat : null}
          lng={pontoValido ? lng : null}
          raioM={Number.isFinite(raio) ? raio : null}
          rotulo="Mapa do local"
          onEscolher={(la, ln) => setR((atual) => ({ ...atual, lat: la.toFixed(6), lng: ln.toFixed(6) }))}
        />
        <div className="grade">
          <label className="campo">
            Latitude
            <input inputMode="decimal" value={r.lat} onChange={(e) => setR({ ...r, lat: e.target.value })} />
          </label>
          <label className="campo">
            Longitude
            <input inputMode="decimal" value={r.lng} onChange={(e) => setR({ ...r, lng: e.target.value })} />
          </label>
          <label className="campo">
            Raio em metros
            <input inputMode="numeric" value={raioTexto} onChange={(e) => setR({ ...r, raio: e.target.value })} />
          </label>
        </div>
        {erro && <p role="alert" className="erro">{erro}</p>}
        {aviso && <p role="status" className="ok">{aviso}</p>}
        <div className="acoes">
          <button type="submit" className="botao botao-primario" disabled={ocupado}>Salvar local</button>
          {r.id && <button type="button" className="botao" onClick={limpar}>Cancelar edição</button>}
        </div>
      </form>
    </>
  )
}
