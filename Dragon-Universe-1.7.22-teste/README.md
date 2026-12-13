# Dragon Universe 1.7.22: pacote de teste

**Candidata para teste controlado. Ainda não foi testada no Minecraft e não deve ser distribuída.**

| Item | Valor |
|---|---|
| Arquivo normal | `Dragon-Universe-1.7.22.mcaddon` (21.990.603 bytes, 3274 arquivos): **use este para jogar e testar** |
| Arquivo de depuração | `Dragon-Universe-1.7.22-depuracao.mcaddon`: igual ao normal, mas com `DEBUG_PERF`, `DEBUG_DAMAGE`, o log de tempo das viagens (`DU_TRAVEL_TIMING`) e o log das sondas de bioma das estruturas (`DEBUG_PROBES`) ligados. Use **só** nos itens 🐞 do roteiro |
| SHA-256 | em `Dragon-Universe-1.7.22.sha256` (normal `a828a59a…f9db`, depuração `010bd36e…2d62d`) |
| Fonte | branch `integration/1.7.22` |
| Alvo | Minecraft Bedrock **26.70** (também deve abrir na 26.60), PC (Windows) e celular (Android) |
| Versão dos packs | BP e RP `[1,7,22]`, `min_engine_version` `[1,26,50]`, UUIDs iguais aos da 1.7.11 |

Os dois arquivos têm a mesma versão. **Instale um de cada vez**: remova um antes de instalar o outro.

## O que mudou depois do teste de 11/12 (pacote de 13/12)
O pacote anterior (`39184c1d…`, de 11/12) não deve mais ser usado.

**Estruturas**
- **Cápsula, Torneio e Casa do Yamcha não caem mais na água nem na borda do bioma.** Na 26.70, a busca de bioma respondia com uma precisão diferente, e o addon recusava todas as respostas e escolhia o lugar às cegas. Agora ele mede essa precisão em cada sessão e só aceita lugar dentro do bioma. Os limites continuam os mesmos: 85% no bioma e no máximo 10% de água.
- Sem lugar por perto, a busca continua tentando, com intervalos cada vez maiores (até 8 min). O `/scriptevent dbe:landmarks` mostra "still searching" ou "building now" em vez de ficar parado em "waiting".
- A estrutura com você perto é conferida primeiro: a Cápsula não fica mais esperando com você lá.
- Mundos antigos: os lugares ruins na borda do bioma, ainda não construídos, são trocados por um lugar dentro do bioma. O que já foi construído não muda.
- **Guardas da Red Ribbon:** o chão em frente à porta sul sobe até o piso da torre, só acrescentando blocos, para os 2 guardas nascerem.

**Battle Jacket**
- Pose de carga do ki com o braço erguido e a bola de ki na mão. A rajada é centro branco com contorno vermelho, como a dos outros inimigos.
- O dash não pisca mais a cada golpe.

**Visual e menus**
- **Vegeta SSJ3:** mechas de trás deitadas para trás (proposta A, escolha de 12/12). O Beast não mudou.
- "Pontos de habilidade" volta a mostrar o número, e "Treino x1" e os contadores "0/3" aparecem já com 0.
- **Treino mental:** depois de vencer um chefe numa dificuldade, a 1ª vitória da outra fica disponível no mesmo dia (escolha "liberar" de 13/12). Repetir continua limitado. O aviso diz qual dificuldade está bloqueada e por quê.
- Névoa do treino mental: sem defeito achado no código; o log agora mostra quando ela entra e sai.

**Pontos de atenção desta rodada**
- Num mundo onde uma estrutura não tem lugar possível, a busca continua para sempre, a cada até 8 min. Diga se o jogo engasga.
- A frase longa do aviso do treino mental pode aparecer cortada no rodapé (o roteiro pede um print).
- Prévia do Beast nas Estatísticas: sem mudança, porque não foi achada causa no código. Se falhar, mande o print.

## O que mudou depois do teste de 10/12 (pacote de 11/12)
O pacote anterior (`683345b0…`, testado em 10/12) deixava o personagem invisível. Não use mais ele.

**Menus e treinos**
- Listas de Habilidades, Treinamento, Treino físico e Treino mental sem linhas vazias: a linha agora aparece pela mesma regra da lista de Missões, que funcionava. O cabeçalho (pontos, Treino xN, séries, réplicas) saiu de dentro das linhas.
- HUD do addon não aparece mais atrás dos menus (o mundo continua visível).
- Placar da Concentração com valores de novo (pontos, prêmio, chances, combo, tempo), e o Tempo do treino mental aparece. Antes os três treinos usavam o mesmo campo, e o mental mostrava os números das flexões.
- O HUD não acumula mais atualizações com o tempo de jogo (deixava o jogo mais pesado depois de treinar).
- Flexão volta a funcionar: o treino travava o agachar.
- Treino mental: "1ª vitória" não fica mais por cima da recompensa; a descrição explica o nível da Memória (o da missão) e do Desafio (o seu × 1,1); o contador virou "Repetidas hoje" (a 1ª vitória de cada dificuldade não conta); a barra do chefe só aparece quando a réplica nasce; as partículas não geram mais erro e têm o tamanho de cada chefe.

**Mundo**
- Torre Red Ribbon não nasce mais no oceano.
- Cápsula, Torneio e as outras estruturas deixam de cair na borda do bioma na 26.70.
- **Base para chão irregular** (aprovada em 10/12 pelo desenho): a Cápsula aceita até 14 blocos de desnível e o Torneio até 10, com rampa no lado baixo. Só em estruturas novas.
- Guardas Battle Jacket carregam ki vermelho e dão dash (só os que nascerem a partir desta versão).
- Espera da viagem ao Futuro cancela com ~3 blocos (escolha de 10/12). As outras viagens continuam com 32.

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
- Num mundo novo, o 1º ou 2º minuto pode ficar mais pesado enquanto as estruturas procuram lugar. O `/scriptevent dbe:landmarks` mostra o tempo das buscas: anote no roteiro.
- No mundo do teste de 10/12, a Torre Red Ribbon que nasceu no oceano continua lá (estrutura colocada não muda).
- Battle Jackets que já existiam continuam sem ki e sem dash até a guarnição trazer outros.
- No celular, o joystick some durante a série de flexões (o andar fica travado). Volta ao terminar.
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
