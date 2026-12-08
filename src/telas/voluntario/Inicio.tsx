import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { usarDados } from '../../cliente/dados'
import { ErroLocalizacao, lerLocalizacao, type MotivoLocalizacao } from '../../cliente/localizacao'
import { usarSessao } from '../../cliente/sessao'
import { usarTermo } from '../../cliente/termo'
import { ErroCheckin } from '../../shared/checkinApi'
import { estadoDaEscala, HORAS_DEPOIS_DO_FIM, type MinhaEscala, type MinhasEscalas } from '../../shared/minhasEscalas'
import { mudaDeDia, rotuloData, rotuloHora } from '../gestao/formato'
import { CartaoAvisos } from './Instalar'
import { Termo } from './Termo'

/** De quanto em quanto tempo a tela reavalia as janelas (abre, fecha) sem recarregar. */
const TIQUE_MS = 15_000

/** Mensagem por item depois de um toque que não deu certo. */
type Aviso = { tipo: 'localizacao'; motivo: MotivoLocalizacao } | { tipo: 'checkin'; codigo: ErroCheckin['codigo'] }

const MENSAGEM_CHECKIN: Record<ErroCheckin['codigo'], string> = {
  nao_autenticado: 'Sua sessão expirou. Entre de novo para registrar.',
  leitura_invalida: 'A leitura da localização veio com problema. Tente de novo.',
  item_inexistente: 'Esta escala não existe mais.',
  item_de_outra_pessoa: 'Esta escala não está no seu nome.',
  sem_termo: 'Aceite o termo para avisar sua chegada.',
  fora_da_janela: 'A confirmação de chegada não está aberta agora.',
  ja_registrado: 'Isso já tinha sido registrado.',
  sem_entrada: 'Avise sua chegada antes de avisar a saída.',
  falha_rede: 'Sem conexão. Confira a internet e tente de novo.',
  falha_interna: 'Não foi possível registrar agora. Tente de novo em instantes.',
}

function InstrucoesPermissao() {
  return (
    <div role="alert" className="aviso-localizacao">
      <p><strong>A localização está bloqueada para este site.</strong> Para confirmar sua chegada, libere a localização e toque de novo.</p>
      <p><strong>Android (Chrome):</strong> toque no cadeado ao lado do endereço, depois em Permissões, e ative Localização.</p>
      <p><strong>iPhone (Safari):</strong> abra Ajustes, Privacidade e Segurança, Serviços de Localização, e ative para o Safari. Depois, no Safari, toque em aA ao lado do endereço, Ajustes do Site, e permita Localização.</p>
    </div>
  )
}

function MensagemAviso({ aviso }: { aviso: Aviso }) {
  if (aviso.tipo === 'localizacao') {
    if (aviso.motivo === 'permissao_negada') return <InstrucoesPermissao />
    if (aviso.motivo === 'sem_suporte') return <p role="alert" className="erro">Este navegador não informa a localização. Abra o app no Chrome (Android) ou no Safari (iPhone).</p>
    return <p role="alert" className="erro">Não foi possível ler a localização. Tente de novo em um lugar aberto.</p>
  }
  return <p role="alert" className="erro">{MENSAGEM_CHECKIN[aviso.codigo]}</p>
}

type PropsCartao = {
  item: MinhaEscala
  carga: MinhasEscalas
  agora: Date
  liberado: boolean
  ocupado: boolean
  aviso: Aviso | null
  destaque: 'entrada' | 'saida' | null
  onCheckin: () => void
  onCheckout: () => void
}

function CartaoEscala({ item, carga, agora, liberado, ocupado, aviso, destaque, onCheckin, onCheckout }: PropsCartao) {
  const { fuso, regras } = carga
  const estado = estadoDaEscala(item, regras, agora)
  const hora = (d: Date | null) => (d ? rotuloHora(d, fuso) : '')
  const botaoRef = useRef<HTMLButtonElement>(null)
  const temBotaoDestacavel = destaque !== null

  // link do aviso: rola até o item e destaca o botão; a pessoa ainda precisa tocar
  useEffect(() => {
    if (!temBotaoDestacavel) return
    const cartao = document.getElementById(`escala-${item.id}`)
    cartao?.scrollIntoView?.({ block: 'center' })
    botaoRef.current?.focus()
  }, [temBotaoDestacavel, item.id])

  const podeEntrar = estado.tipo === 'aberta' || (estado.tipo === 'fora_do_local' && estado.janelaAberta)
  const podeSair = estado.tipo === 'presente' && item.saida === 'aguardando'

  return (
    <li className="cartao minha-escala" id={`escala-${item.id}`} data-testid="minha-escala" data-item-id={item.id}>
      <p className="minha-escala-evento"><strong>{item.eventoNome}</strong></p>
      <p>{item.localNome}</p>
      {item.funcaoNome && <p data-testid="minha-funcao">Função: {item.funcaoNome}</p>}
      <p className="ajuda">
        {rotuloData(item.inicio, fuso)}, {hora(item.inicio)} às {hora(item.fim)}
        {mudaDeDia(item.inicio, item.fim, fuso) ? ' (dia seguinte)' : ''}
      </p>

      <div className="minha-escala-estado" aria-live="polite">
        {estado.tipo === 'antes' && <p>Você poderá avisar sua chegada a partir das {hora(estado.abre)}.</p>}
        {estado.tipo === 'sem_resposta' && <p className="info">Sem confirmação de chegada</p>}
        {estado.tipo === 'fora_do_local' && estado.janelaAberta && (
          <p className="info">Parece que você ainda não está no local. Toque em Cheguei quando chegar.</p>
        )}
        {estado.tipo === 'fora_do_local' && !estado.janelaAberta && <p className="info">Sem confirmação de chegada</p>}
        {estado.tipo === 'presente' && (
          <p className="ok">
            Chegada confirmada{item.entradaEm ? ` às ${hora(item.entradaEm)}` : ''}
            {estado.atrasado ? ', depois do início' : ''}. Sua equipe já sabe que você está aqui.
          </p>
        )}
        {estado.tipo === 'presente' && (item.saida === 'confirmada' || item.saida === 'encerrada_antes') && (
          <p className="ok">Saída confirmada{item.saidaEm ? ` às ${hora(item.saidaEm)}` : ''}</p>
        )}
        {estado.tipo === 'presente' && item.saida === 'nao_confirmada' && <p className="info">Saída sem confirmação</p>}
      </div>

      {podeEntrar && (
        <button
          ref={destaque === 'entrada' ? botaoRef : undefined}
          type="button"
          className="botao botao-primario botao-checkin"
          data-destaque={destaque === 'entrada' ? 'true' : undefined}
          disabled={!liberado || ocupado}
          onClick={onCheckin}
        >
          {ocupado ? 'Lendo a localização' : 'Cheguei'}
        </button>
      )}
      {/* o termo trata da localização; a saída não lê localização e fica disponível mesmo depois de revogar */}
      {podeSair && (
        <button
          ref={destaque === 'saida' ? botaoRef : undefined}
          type="button"
          className="botao botao-checkout"
          data-destaque={destaque === 'saida' ? 'true' : undefined}
          disabled={ocupado}
          onClick={onCheckout}
        >
          Estou saindo
        </button>
      )}
      {aviso && <MensagemAviso aviso={aviso} />}
    </li>
  )
}

export function Inicio() {
  const dados = usarDados()
  const { aceito, ocupado: ocupadoTermo, erro: erroTermo, erroLeitura, tentarDeNovo, aceitar } = usarTermo()
  const { vinculoAtivo } = usarSessao()
  const gestor = vinculoAtivo?.perfil !== 'voluntario'
  const liberado = aceito === true
  const igrejaId = vinculoAtivo?.igrejaId ?? null
  const vinculoId = vinculoAtivo?.id ?? null

  const [busca] = useSearchParams()
  const itemDestacado = busca.get('item')
  const acao = busca.get('acao')
  const acaoDestacada = acao === 'entrada' || acao === 'saida' ? acao : null

  const [agora, setAgora] = useState(() => new Date())
  const [carga, setCarga] = useState<MinhasEscalas | null>(null)
  const [erroCarga, setErroCarga] = useState<string | null>(null)
  const [ocupadoItem, setOcupadoItem] = useState<string | null>(null)
  const [avisos, setAvisos] = useState<Record<string, Aviso | undefined>>({})

  useEffect(() => {
    const id = window.setInterval(() => setAgora(new Date()), TIQUE_MS)
    return () => window.clearInterval(id)
  }, [])

  const recarregar = useCallback(async () => {
    if (!igrejaId || !vinculoId) return
    try {
      const desde = new Date(Date.now() - HORAS_DEPOIS_DO_FIM * 3600_000)
      setCarga(await dados.listarMinhasEscalas(igrejaId, vinculoId, desde))
      setErroCarga(null)
    } catch {
      setErroCarga('Não foi possível carregar as suas escalas. Tente de novo.')
    }
    setAgora(new Date())
  }, [dados, igrejaId, vinculoId])

  useEffect(() => {
    setCarga(null)
    void recarregar()
  }, [recarregar])

  const avisar = (itemId: string, aviso: Aviso | undefined) => setAvisos((a) => ({ ...a, [itemId]: aviso }))

  // um toque, uma leitura: a localização só é lida aqui, no clique do botão
  async function checkin(itemId: string) {
    setOcupadoItem(itemId)
    avisar(itemId, undefined)
    try {
      const leitura = await lerLocalizacao()
      await dados.fazerCheckin(itemId, leitura)
    } catch (e) {
      if (e instanceof ErroLocalizacao) avisar(itemId, { tipo: 'localizacao', motivo: e.motivo })
      else avisar(itemId, { tipo: 'checkin', codigo: e instanceof ErroCheckin ? e.codigo : 'falha_interna' })
    } finally {
      setOcupadoItem(null)
    }
    await recarregar()
  }

  // a saída não usa localização
  async function checkout(itemId: string) {
    setOcupadoItem(itemId)
    avisar(itemId, undefined)
    try {
      await dados.fazerCheckout(itemId)
    } catch (e) {
      avisar(itemId, { tipo: 'checkin', codigo: e instanceof ErroCheckin ? e.codigo : 'falha_interna' })
    } finally {
      setOcupadoItem(null)
    }
    await recarregar()
  }

  return (
    <>
      <h2>{gestor ? 'Minhas escalas' : 'Início'}</h2>
      {gestor && (
        <p>
          <Link to="/historico">Histórico</Link> · <Link to="/perfil">Perfil</Link>
        </p>
      )}
      <CartaoAvisos />
      {aceito === false && <p className="ajuda">Aceite o termo para avisar sua chegada</p>}
      {erroLeitura && (
        <div role="alert" className="cartao" data-testid="erro-termo">
          <p>{erroLeitura} Confira a internet e toque em Tentar de novo.</p>
          <button type="button" className="botao" onClick={tentarDeNovo}>Tentar de novo</button>
        </div>
      )}
      {erroCarga && <p role="alert" className="erro">{erroCarga}</p>}
      {!carga && !erroCarga && <p>Carregando.</p>}
      {carga && carga.itens.length === 0 && <p className="cartao">Você não tem escalas próximas.</p>}
      {carga && carga.itens.length > 0 && (
        <ul className="lista-escalas">
          {carga.itens.map((item) => (
            <CartaoEscala
              key={item.id}
              item={item}
              carga={carga}
              agora={agora}
              liberado={liberado}
              ocupado={ocupadoItem === item.id}
              aviso={avisos[item.id] ?? null}
              destaque={item.id === itemDestacado ? acaoDestacada : null}
              onCheckin={() => void checkin(item.id)}
              onCheckout={() => void checkout(item.id)}
            />
          ))}
        </ul>
      )}
      {aceito === false && <Termo ocupado={ocupadoTermo} erro={erroTermo} onAceitar={() => void aceitar()} />}
    </>
  )
}
