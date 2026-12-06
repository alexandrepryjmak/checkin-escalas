import { VERSAO_TERMO } from '../../shared/termo'

/** Texto do termo. Rascunho: o conteúdo final depende de validação jurídica. */
export function TextoTermo() {
  return (
    <div className="termo-texto">
      <p className="aviso-juridico">Texto em validação jurídica</p>
      <h3>O que é coletado</h3>
      <p>
        A localização do seu celular, lida uma única vez, no momento em que você toca para fazer o check-in, e só
        durante a janela de horário da sua escala. O check-out não lê a localização. O aplicativo não acompanha você
        em nenhum outro momento.
      </p>
      <h3>O que fica guardado</h3>
      <p>
        O resultado do toque, o horário e a distância aproximada até o local. As coordenadas exatas só ficam guardadas
        se você estiver fora do raio do local.
      </p>
      <h3>Quem pode ver</h3>
      <p>
        O administrador da igreja e o líder do ministério em que você está escalado. O mapa mostrado ao líder, quando
        alguém está fora do local, carrega as imagens do serviço OpenStreetMap.
      </p>
      <h3>Por quanto tempo</h3>
      <p>Pelo prazo definido pela igreja. Se a igreja não definir outro, 12 meses.</p>
      <h3>Se você não aceitar</h3>
      <p>Nada acontece com você: recusar não gera punição de nenhum tipo. Sem o aceite, apenas o check-in pelo aplicativo fica indisponível.</p>
      <h3>Como revogar</h3>
      <p>
        A qualquer momento, na tela Perfil, no botão Revogar consentimento. O que já foi registrado dentro do prazo
        de guarda continua guardado até o fim desse prazo.
      </p>
      <p className="versao-termo">Versão do termo: {VERSAO_TERMO}</p>
    </div>
  )
}

type Props = { ocupado: boolean; erro: string | null; onAceitar: () => void }

export function Termo({ ocupado, erro, onAceitar }: Props) {
  return (
    <section className="cartao" aria-labelledby="titulo-termo">
      <h2 id="titulo-termo">Termo de consentimento</h2>
      <TextoTermo />
      {erro && <p role="alert" className="erro">{erro}</p>}
      <button type="button" className="botao botao-primario" disabled={ocupado} onClick={onAceitar}>
        Aceitar o termo
      </button>
    </section>
  )
}
