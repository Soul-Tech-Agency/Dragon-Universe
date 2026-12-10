# Dragon Universe 1.7.22: pacote de teste

**Candidata para teste controlado. Ainda não foi testada no Minecraft e não deve ser distribuída.**

| Item | Valor |
|---|---|
| Arquivo normal | `Dragon-Universe-1.7.22.mcaddon` (21.977.922 bytes, 3272 arquivos): **use este para jogar e testar** |
| Arquivo de depuração | `Dragon-Universe-1.7.22-depuracao.mcaddon`: igual ao normal, mas com `DEBUG_PERF`, `DEBUG_DAMAGE` e o log de tempo das viagens (`DU_TRAVEL_TIMING`) ligados. Use **só** nos itens 🐞 do roteiro |
| SHA-256 | em `Dragon-Universe-1.7.22.sha256` (normal `8b3e38ea…94ae`, depuração `17920547…9368`) |
| Fonte | branch `integration/1.7.22` |
| Alvo | Minecraft Bedrock **26.70** (também deve abrir na 26.60), PC (Windows) e celular (Android) |
| Versão dos packs | BP e RP `[1,7,22]`, `min_engine_version` `[1,26,50]`, UUIDs iguais aos da 1.7.11 |

Os dois arquivos têm a mesma versão. **Instale um de cada vez**: remova um antes de instalar o outro.

## O que mudou em relação à 1.7.21 (teste de 07/12, decisões de 08/12)

**Neblinas**
- **Céu rosa no mundo normal corrigido.** A neblina do Outro Mundo ficava presa quando você saía de lá. Agora um "conferidor" tira as neblinas que não deveriam estar ativas: ao entrar no mundo, ao trocar de dimensão e a cada poucos segundos. Mundos que já estão com o céu rosa voltam ao normal sozinhos ao abrir com a 1.7.22.
- A neblina roxa do Universo 6 não fica mais por cima da arena do Torneio do Poder.
- Arena do Torneio do Poder: a neblina agora fecha em 60 blocos, para a borda do chão sumir em qualquer distância de renderização. Até 20 blocos tudo fica nítido.

**Menus**
- **Linhas vazias corrigidas** em Habilidades, Treino, Treino físico e Treino mental. O cabeçalho (pontos, multiplicador, séries, réplicas) agora fica fixo em cima, e "Multiplicador x1" aparece sempre.
- Placar dos treinos: o "Tempo" do treino mental aparece, e a barra do chefe ocupa a largura toda, sem o "!!". As barras da concentração e das flexões também foram corrigidas.
- Os menus do addon não desenham mais o HUD (vida, ki) atrás deles (decisão de 08/12). Isso deve reduzir o pisca dos controles de toque na seleção de personagem.

**Viagens**
- Futuro: a porcentagem aparece no alto da tela, à esquerda (onde ficam as mensagens do addon), agora com o símbolo "%". O "começou" não se repete quando você cancela andando e tenta de novo.
- Planeta do Bills, Torneio do Poder e Arena do Universo 6: "Partindo: …" traduzido. Também foram traduzidas outras 15 frases que estavam em inglês: Inferno, Kaioshin, Namek, saída e queda das arenas, e "Sem convite: segure o botão de agachar para sair".

**Mundo**
- **Guardas da Torre Red Ribbon:**
  - só nascem quando você chega a até 32 blocos da porta sul;
  - não somem por distância nem quando se acalmam;
  - se um sumir sem morrer, volta na próxima visita; se você matar, volta só depois de 30 min de jogo.
  - O chão na frente da porta é nivelado para eles conseguirem nascer, só acrescentando blocos, sem cortar nada.
- **Corporação Cápsula e Torneio de Artes Marciais voltam a ser gerados.** O lugar aceita uma ponta fora do bioma (85% da área), um ponto recusado é sorteado de novo perto (200 a 600 blocos), e nos mundos antigos o que tinha desistido é sorteado de novo. O que já foi construído não muda de lugar. `/scriptevent dbe:landmarks` mostra o estado de cada um.
- Mundos antigos: os guardas fora do lugar (como o do topo, da 1.7.20) saem sem drop, e só quando não há ninguém por perto.

**Minecraft 26.70** (o teste de 10/12 parou nos erros da atualização)
- O erro de Molang que repetia sem parar na tela (`first_person_map`, `two_handed_map`) foi corrigido: a parte do jogo no arquivo do jogador do addon agora é igual à da 26.70.
- O braço em 1ª pessoa de todas as raças e da fusão segura o mapa e a foto como no jogo sem addon.
- O "unsolvable layout rule" da tela do treino mental foi corrigido, sem mudar o visual.
- **Personagem invisível corrigido** (pacote `683345b0…` de 10/12, que não deve mais ser usado): um trecho copiado da 26.70 estava no formato errado para o nosso arquivo do jogador, e o jogo recusava o arquivo inteiro. Agora há uma verificação automática para isso.
- Teste na seção 13 do roteiro, **começando pelo primeiro item (jogador visível)**.

**Celular**
- Técnicas no celular (opção A, escolha de 08/12): numa linha acima da barra de itens, com a barra de carga logo acima. No PC nada muda.

**Visual**
- Vegeta Beast com visual próprio (variante 1, escolha de 08/12): o mesmo cabelo prata de antes, mas com as mechas de trás levantadas, para não ficar igual ao SSJ3.

## Riscos aceitos e pontos de atenção
- Continuam os da 1.7.21.
- O "%" depende de como o jogo trata o símbolo. Se aparecer "%%" ou nenhum símbolo, avise: a troca é simples. O roteiro tem um teste com comando para isso.
- Joystick na seleção de personagem: ele pode parar de piscar ou só piscar menos. Se sobrar, a solução seria transformar a seleção num formulário único, e isso eu te mostro antes de fazer.
- No celular, com um menu aberto, o jogo pode ficar um pouco mais pesado do que na 1.7.21. Vale comparar.
- Arena do Torneio do Poder: além de 60 blocos, nada aparece (é o preço de esconder a borda).
- Um guarda que persegue alguém para longe pode sumir quando você estiver a uns 33 blocos. Ele volta no lugar na visita seguinte.
- Battle Jacket criado por comando antes desta versão não some mais por distância.

## Ainda não resolvido / a confirmar no teste
- **Resto do HUD no celular (pedido I):** espera o print do seu celular.
- **Bioma do espaço e do Kaioshin ao reabrir o mundo dentro da dimensão:** continua em diagnóstico (roteiro).
- **Cápsula 991, locutor do Torneio, engenheiros da Corporação Cápsula:** como na 1.7.21.

## Como testar sem arriscar mundos
1. **Faça backup externo** dos mundos importantes. Não teste no mundo principal.
2. **Mundo salvo: teste sempre numa cópia.** **Não abra numa versão anterior um mundo que já passou pela 1.7.22**: ela não lê o plano novo dos marcos e pode construir a Cápsula, o Torneio e as outras estruturas de novo em outro lugar.
3. Ligue o Content Log em Configurações → Criador: **Content Log File** e **Content Log GUI**. **Mande os arquivos `ContentLog*.txt` no fim**: no teste de 07/12 eles não vieram, e muitos itens só dá para confirmar com eles.
4. Remova o pacote 1.7.21 e instale o **normal** da 1.7.22.
5. Crie um **mundo novo** com os dois packs (BP e RP) e o experimento **Beta APIs** ligado. Para os itens de neblina presa, guardas e Planeta do Bills, use também uma **cópia** de um mundo da 1.7.20 ou da 1.7.21 (de preferência a do céu rosa).
6. Siga o `ROTEIRO.md`, inclusive a seção do celular. No fim, mande os prints, os vídeos e os arquivos `ContentLog*.txt`.
7. Para os itens 🐞, troque pelo pacote **de depuração** numa cópia do mundo.
