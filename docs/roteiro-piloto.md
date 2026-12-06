# Roteiro do piloto em celulares reais

Este roteiro confere, em aparelhos de verdade, o que os testes automáticos não cobrem: instalação, avisos com o app fechado, localização real e as telas dos líderes. Imprima ou copie para uma planilha. Nas colunas Android e iPhone, marque OK, FALHOU ou NÃO SE APLICA. Escreva em Observações o que viu de diferente.

Antes de começar, o app precisa estar publicado conforme `docs/publicacao.md`, até o passo 11.

## Preparação

Reserve cerca de 90 minutos, com duas pessoas no local e uma terceira na tela do líder. Quem prepara usa a conta do administrador.

1. Um local de teste com raio de 100 metros. Em Configurações, Locais, crie o "Local de teste 1" e marque o ponto no mapa no lugar exato onde as pessoas vão ficar. O ideal é conferir o ponto de dentro do local, com o celular na mão.
2. Um segundo local, "Local de teste 2", a mais de 300 metros do primeiro. Ele serve para o passo da escala em dois locais e para ficar fora do raio.
3. Um ministério, "Teste do piloto", em Configurações, Ministérios.
4. Três pessoas de teste, em Configurações, Pessoas, cada uma com uma conta Google diferente e com o e-mail igual ao da conta. Pessoa 1 e Pessoa 2 como voluntárias do ministério. Pessoa 3 como líder do ministério. O Android entra como Pessoa 1 e o iPhone como Pessoa 2. A Pessoa 3 usa um computador ou um terceiro celular.
5. Uma escala em Escalas, evento "Teste do piloto", Local de teste 1, hoje, começando 15 minutos depois de agora e terminando 30 minutos depois do início. Marque as Pessoas 1 e 2. Uma escala que já começou não pode mais ser alterada nem apagada, então confira os horários antes de criar.
6. Uma segunda escala no mesmo evento e no mesmo horário, no Local de teste 2, só com a Pessoa 1.
7. Com as regras padrão, o aviso de entrada chega 10 minutos antes do início, o voluntário pode avisar a chegada a partir de 30 minutos antes e até 60 minutos depois do início, e a tolerância para chegada no horário é de 15 minutos depois do início. Confira em Configurações, Regras de chegada.
8. Antes do teste, no SQL Editor: `select count(*) from checkin.inscricoes_push;`. Anote o número, ele será usado no passo 23.

Nos passos abaixo, "Android" é a Pessoa 1 e "iPhone" é a Pessoa 2, salvo quando o passo disser outra coisa. Se sobrar tempo, repita trocando os papéis.

## Passos

### Instalação e avisos

| Passo | O que fazer | Resultado esperado | Android | iPhone | Observações |
| --- | --- | --- | --- | --- | --- |
| 1 | Abra o site e entre com a conta Google. Android no Chrome, iPhone no Safari | Aparece a tela Início com a escala de teste | | | |
| 2 | Leia e aceite o termo de consentimento | O termo some, o aviso "Aceite o termo para avisar sua chegada" desaparece e o Perfil diz que você aceitou | | | |
| 3 | Instale o app. Android: menu do Chrome, Instalar app ou Adicionar à tela inicial. iPhone (iOS 16.4 ou mais novo): Compartilhar, Adicionar à Tela de Início | O ícone aparece na tela inicial e abre o app em tela cheia, sem a barra do navegador | | | |
| 4 | Abra pelo ícone. No iPhone, só pelo ícone novo. Em Perfil, toque em Ativar avisos e permita | O Perfil mostra que os avisos estão ativos | | | |
| 5 | Feche o app e bloqueie a tela. Espere cerca de 10 minutos antes do início da escala | O celular mostra o aviso "Sua escala começa em 10 minutos" com o app fechado e a tela bloqueada. Anote a hora em que chegou | | | |
| 6 | Toque no aviso | O app abre na escala certa, com o botão Cheguei em destaque. Nada é registrado sem você tocar no botão | | | |

### Chegada

| Passo | O que fazer | Resultado esperado | Android | iPhone | Observações |
| --- | --- | --- | --- | --- | --- |
| 7 | Só no iPhone: nos ajustes do aparelho, bloqueie a localização para o navegador ou o app. Toque em Cheguei. Depois libere a localização | Aparece o aviso de localização bloqueada, com as instruções para Android (Chrome) e iPhone (Safari). Nenhuma chegada é registrada. Depois de liberar, o botão volta a funcionar | | | |
| 8 | Só no iPhone: de longe, a mais de 300 metros do local, toque em Cheguei | Aparece "Parece que você ainda não está no local. Toque em Cheguei quando chegar.", em cinza, sem tom de erro. O botão continua ativo. Em Quem já chegou, a pessoa aparece como a caminho, com "a cerca de ... do local" | | | |
| 9 | Só no Android: chegue ao Local de teste 1 antes do início. Toque duas vezes seguidas e rápido em Cheguei | O cartão mostra "Chegada confirmada às HH:MM. Sua equipe já sabe que você está aqui." uma vez só. Em Histórico ou em Participação existe uma única chegada, não duas | | | |
| 10 | Só no iPhone: vá ao Local de teste 1 e espere passar 15 minutos do início. Toque em Cheguei | Aparece "Chegada confirmada às HH:MM, depois do início". É o novo toque ao chegar, e a situação passa de a caminho para chegou depois do início | | | |
| 11 | Só no Android: no mesmo celular, veja as duas escalas do dia. A segunda é do Local de teste 2. Toque em Cheguei nela, ainda no Local de teste 1 | Aparecem dois cartões independentes. A escala do Local de teste 1 segue com a chegada confirmada. A do Local de teste 2 mostra que você ainda não está no local | | | |

### Quem já chegou e Participação

| Passo | O que fazer | Resultado esperado | Android | iPhone | Observações |
| --- | --- | --- | --- | --- | --- |
| 12 | A Pessoa 3, líder, deixa Quem já chegou aberto enquanto os outros fazem os passos 8 a 11 | Os contadores e as linhas mudam sozinhos. Sem recarregar a página, a mudança aparece em até 30 segundos, e em geral na hora | | | |
| 13 | A Pessoa 3 olha a linha de quem está a caminho | Mostra "a caminho" e "a cerca de N m do local" (ou "a cerca de N,N km do local"). Não há mapa, link nem botão na linha. Quem chegou tem marcador verde; os demais, cinza; nada em vermelho | | | |
| 14 | O administrador muda a Pessoa 3 para o perfil Consulta. Ela recarrega a página e abre Quem já chegou | Ela vê todos os ministérios da igreja; quem está a caminho aparece só como "a caminho", sem a distância. Depois, volte a Pessoa 3 para Líder | | | |
| 15 | O administrador abre Participação, escolhe a data de hoje e toca em Exportar em Excel | O arquivo `participacao-<de>-a-<ate>.xlsx` baixa e abre sem erro, com as planilhas Resumo (Escalas, Chegadas, Depois do início, Sem confirmação, sem percentual) e Detalhe. Os números batem com a tela e o arquivo não traz coordenadas nem distância | | | |

### Saída e consentimento

| Passo | O que fazer | Resultado esperado | Android | iPhone | Observações |
| --- | --- | --- | --- | --- | --- |
| 16 | Só no iPhone: feche o app, bloqueie a tela e espere o horário de fim da escala | Chega o aviso "Sua escala terminou". Anote a hora | | | |
| 17 | Só no iPhone: toque no aviso e depois em Estou saindo | O app abre com o botão Estou saindo em destaque. Após tocar, aparece "Saída confirmada às HH:MM" | | | |
| 18 | Só no Android: em Perfil, toque em Revogar consentimento e confirme | O Perfil diz que você ainda não aceitou ou revogou o termo | | | |
| 19 | Só no Android: depois de revogar, vá a Início. Veja a escala do Local de teste 2 | O botão Cheguei está bloqueado e aparece "Aceite o termo para avisar sua chegada". Nenhuma nova chegada pode ser avisada | | | |
| 20 | Só no Android: ainda com o consentimento revogado e antes do fim da escala do Local de teste 1, toque em Estou saindo | A saída é aceita e aparece "Saída confirmada às HH:MM". Estou saindo funciona depois da revogação, porque não lê a localização | | | |
| 21 | Só no Android: em Perfil, aceite o termo de novo | O botão Cheguei volta a ser liberado | | | |

### Saída do aplicativo e conferência no banco

| Passo | O que fazer | Resultado esperado | Android | iPhone | Observações |
| --- | --- | --- | --- | --- | --- |
| 22 | Em cada celular, toque em Sair | Volta à tela de entrada. Antes de sair, o app desligou os avisos deste aparelho | | | |
| 23 | No SQL Editor, rode `select count(*) from checkin.inscricoes_push;` | O número volta a ser o anotado na Preparação, passo 8. Durante o teste ele era 2 a mais, por causa dos dois celulares com avisos ativos | | | |
| 24 | O administrador cria uma nova escala para a Pessoa 1, começando em 15 minutos. Os dois celulares seguem com o app fechado e sem entrar | Nenhum dos dois celulares recebe aviso | | | |
| 25 | No SQL Editor, rode `select tipo, situacao, distancia_m from checkin.registros order by em desc limit 10;` | A tabela não tem colunas de coordenadas (a consulta com `lat` daria erro). Só a linha `fora_do_local`, se existir, traz a distância, em múltiplos de 100. As linhas de chegada (`presente`, `atrasado`) e de saída trazem a distância nula | | | |

## O que anotar

Para cada celular:

- Modelo do aparelho e versão do sistema (Android ou iOS).
- Navegador usado e se o app foi instalado na tela inicial.
- Para cada aviso (entrada e saída): a hora marcada para o aviso, a hora em que ele chegou ao celular e a diferença em minutos. Anote também se a tela estava bloqueada.
- Se o toque no aviso abriu a escala certa.
- Quanto tempo o app levou para confirmar a chegada depois do toque, de forma aproximada.
- Mensagens de erro, com a hora e uma foto da tela.
- Qualquer coisa que o texto do roteiro dizia e o app fez diferente.

Para o administrador, depois do piloto:

- A duração das execuções da função `enviar-avisos` (Netlify, Logs, Functions) e o consumo de créditos do mês.
- O resultado dos itens do passo 12 do guia `docs/publicacao.md`.

Junte tudo e leve ao Claude para registrar o resultado e as pendências em `claude/checkin-escalas-estado.md`, no projeto.
