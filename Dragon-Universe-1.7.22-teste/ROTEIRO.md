# 1.7.22: roteiro de teste no Minecraft (Sentinela), rodada seguinte ao teste de 11/12

Base: integration/1.7.22 @ 5469927 (manifests `[1,7,22]`). O resultado da rodada anterior está em `ROTEIRO_RESULTADO_11-12.md`, e o de 10/12 em `ROTEIRO_RESULTADO_10-12.md`.

Entram nesta versão:
- **Marco:** marcos do Overworld só no interior do bioma, com a busca de bioma calibrada na sessão; busca contínua e visível ("still searching"); o marco com jogador perto é conferido antes de novos sorteios; patamar dos guardas da Red Ribbon até o piso; calibração a partir de um ponto de borda antigo, para trocar esses pontos em mundos antigos; log do início e do fim da névoa do treino mental (0af5944, a8a52b6, dfb4d1b, 3a4cf76, 0c4df1f, 83a5169).
- **Aquarela:** Battle Jacket com pose de carga, bola de ki na mão e dash estável (33009a2); Vegeta SSJ3 com as mechas de trás deitadas −40° (proposta A, escolha de 12/12, a4dd716). Prévia do Beast: sem mudança (a Engrenagem não achou causa no código; precisa de print).
- **Engrenagem:** número nos cabeçalhos das listas (Pontos de habilidade, x1, 0/3; 11d9887); treino mental com a 1ª vitória da outra dificuldade liberada no mesmo dia (escolha "liberar" de 13/12, 0652c8a) e o aviso dizendo qual dificuldade está bloqueada (f26d946). Treino x1: sem mudança de código (o x10 vem da dimensão).

Fica **fora** deste roteiro, sem mudança e esperando decisão do usuário: Trunks SSJ3.

## O que saiu deste roteiro (passou em 11/12)
Não precisa repetir em detalhe:
- listas e menus (14a), treino mental (14b), concentração e flexões (14c, confirmadas em vídeo);
- viagens V1 a V9 e o 1º item da 14f;
- névoas F1 a F5 e N1/N2;
- Red Ribbon em terra, barra lateral, braço em 1ª pessoa e mapa no 26.70;
- Beast variante 1 de frente, lado e costas;
- bioma ao reabrir (antiga seção 8: "não tem esse erro").

Esses itens só voltam na **não regressão rápida** (seção 1).

## Ordem desta rodada
1. **Seção 0** (carga) e **seção 1** (não regressão rápida). Se o jogador ficar invisível, pare e mande o log.
2. **Seção 14**: os itens novos desta rodada.
3. As falhas de 11/12: estruturas (seção 6), Battle Jacket (seção 7), Vegeta (seção 8), névoa do treino (seção 4), menus (seção 2), confirmação do treino mental (seção 3), guardas (seção 5).
4. O que ficou `[?]` ou em branco: seções 9 a 13.

Nada desta rodada foi executado no Minecraft. Os itens estão pendentes até o teste no jogo.

## Como usar
- 📜 marca o que se confere no Content Log (Configurações → Criador: **Content Log File** e **Content Log GUI** ligados; arquivo `ContentLog*.txt`).
- 📸 marca o que precisa de print. 🎥 marca o que precisa de vídeo curto.
- 🐞 marca o que só roda com o **pacote de depuração**, sempre numa **cópia** do mundo.
- 👥 marca o que precisa de duas pessoas no mesmo mundo.
- Use um **mundo novo**, salvo quando o item disser outra coisa. Mundos antigos: sempre uma **cópia**.
- Antes de instalar:
  - remova a versão anterior do Minecraft (o jogo pode manter pacotes antigos em cache);
  - confira o SHA-256 do `.mcaddon` com o que o Coordenador mandar.
- **Grave a tela no PC durante o teste.** Um vídeo substitui muitos prints.
- No fim, mande:
  - os prints e os vídeos;
  - **os `ContentLog*.txt` da sessão inteira** (em 11/12 o log só chegou depois; vários itens 📜 dependem dele);
  - a lista de itens marcados `[x]`, `[ ]` ou `[!]` (com defeito).
- Nos prints, diga **o que é** (nome do arquivo ou legenda): raça, estilo, tela e lugar.

## 0. Carga do pacote
- [ ] Abrir um mundo novo com o pacote normal: o jogo não mostra "Falha ao carregar pelo menos um pacote".
- [ ] 📜 Ao fim do teste, procurar `[error]` no log. Cada linha que aparecer vai para o relatório, com a hora.
- [ ] 📜 Nenhuma linha `[Timing]` no pacote normal.

## 1. Não regressão rápida (passou em 11/12)
Só olhe. Se estiver certo, não precisa de print.
- [ ] 26.70: o personagem aparece com raça, cabelo e roupa em 3ª pessoa, e o braço da raça em 1ª pessoa. 📜 Sem "Right Brace", "texture.empty", "missing its default texture" nem "rightarm_visible". **Se falhar, pare e mande o log.**
- [ ] Habilidades, Treinamento, Treino físico e Treino mental: nenhuma linha vazia ou só com "+", e o clique abre a linha certa.
- [ ] Treino mental: escolha da dificuldade sem nada cortado, descrição inteira, HUD com Tempo e sem barra do chefe na contagem.
- [ ] Concentração e flexões: valores no HUD; ao terminar, nenhum número fica na tela.
- [ ] Uma viagem com espera (Futuro ou Namek) e a volta: a % aparece no alto à esquerda, e as mensagens saem traduzidas.
- [ ] Ir ao Outro Mundo e voltar: o céu do Overworld fica normal.
- [ ] Torre Red Ribbon em terra firme (mundo novo).
- [ ] Vegeta Beast com as mechas de trás erguidas.

## 2. Menus (Engrenagem)
- [ ] **M2** 📸 O multiplicador não se troca no menu: ele vem da dimensão e da gravidade.
  - No **Overworld**, abrir Treinamento: o cabeçalho mostra "Treino x1".
  - Ir ao **Planeta Vegeta** (ou ficar sob gravidade) e reabrir Treinamento: o valor muda (x10 × gravidade). 📸 dos dois, dizendo onde estava e a gravidade.
  - Voltar ao Overworld e reabrir: volta a "Treino x1".
- [ ] **H1** 📸 Habilidades com **1 habilidade aprendida** (o caso do `habilidades.png`), com **0 pontos** e com **pontos**: o cabeçalho mostra "Pontos de habilidade" **com o número** nos três casos.
- [ ] **J2** Com qualquer menu do DU aberto (Estatísticas, Habilidades, NPC, loja e Shenlong):
  - as barras e o BP do HUD do addon **não** aparecem atrás;
  - o mundo continua visível ao fundo;
  - ao fechar, o HUD volta.

  Em 11/12, a seção 1 deu N e a 14a deu Y. Se vir o HUD atrás, 📸 dizendo qual menu.
- [ ] Abra a **Loja**, os **Desejos do Shenron** e as **Habilidades de um NPC** e role até o fim: os botões aparecem todos. 📜 Nenhum "unsolvable layout".

## 3. Treino mental: confirmação depois da vitória (Engrenagem)
Item 8 do BRIEF: o usuário escolheu **liberar** (0652c8a). Vencer uma dificuldade não bloqueia a 1ª vitória da outra no mesmo dia; repetir continua limitado a 1 vez por dia por chefe e ao limite de "Repetidas hoje".

Preparação: um chefe já derrotado na campanha (Raditz serve), sem nenhuma vitória mental nele, e "Repetidas hoje" abaixo de 3.

**A vitória**
- [ ] 🎥 Vencer a **Memória** desse chefe e voltar à confirmação dele. 📸 da tela inteira:
  - os cartões mantêm os títulos MEMÓRIA e DESAFIO e os rótulos "Nível" e "1ª vitória". Em 07/12 (`treinomental-4.png`) eles sumiram, e em 11/12 deu N;
  - a recompensa da Memória mostra ✓ e fica apagada; a do Desafio continua com o ícone de pontos;
  - o cartão passa para ✓ sem pular nem mudar de altura.
- [ ] A mensagem da vitória diz que a 1ª vitória não conta como repetida, e "Repetidas hoje" não muda.

**Depois da 1ª vitória**
- [ ] Na mesma tela, logo depois da vitória da Memória: o **Começar do Desafio aparece**, o da Memória não, e o rodapé diz **"Memória: Você já venceu essa réplica hoje."** (em vermelho, na linha de "Repetidas hoje").
- [ ] Começar e vencer o **Desafio** no mesmo dia: a recompensa do Desafio entra (pontos, e AP no Desafio). Voltando à confirmação, os **dois** Começar somem, e o rodapé mostra só "Você já venceu essa réplica hoje." (sem o nome da dificuldade).
- [ ] Tentar repetir a Memória no mesmo dia: continua bloqueada pela mesma mensagem.
- [ ] Depois de 1 dia de jogo (ou `/time add 24000`), contado da **1ª** vitória (a da Memória, não a do Desafio): os dois Começar voltam, e vencer de novo conta em "Repetidas hoje" (1/3).
- [ ] O caminho inverso também vale (vencer o Desafio primeiro: a Memória fica liberada).
- [ ] 📸 **Rodapé com a mensagem longa, no celular e no PC.** Com "Repetidas hoje" em 3/3 e uma dificuldade já vencida antes (a recarga do chefe já passou) e a outra ainda sem vitória, abra a confirmação desse chefe. O rodapé diz "Memória: As vitórias repetidas de hoje já contaram: volte amanhã." (ou "Desafio: …", conforme a vencida). Diga se a frase aparece **inteira** ou cortada, e onde corta. Se der, repita em en ("Memory: Today's repeated victories already counted: come back tomorrow.") e com o "Tamanho da interface" maior. Informe o aparelho.

## 4. Névoa do treino mental (Marco + Engrenagem)
Em 11/12 o F6 deu N sem dizer qual parte falhou. Faça os casos separados e marque cada um.
- [ ] **F6a** 🎥 Treino mental do começo ao fim (vencer ou perder):
  - a névoa do treino aparece no início, fica **até o fim** e sai **ao terminar**;
  - se não for assim, diga em que momento ela sumiu cedo ou ficou depois.
- [ ] **F6b** 📜 Salvar e sair do mundo **no meio** do treino mental e reabrir: o céu volta ao normal em até ~2 s, sem névoa presa. Copie as linhas `[Fog]` que aparecerem.
- [ ] **F6c** Controle: depois do F6b, iniciar outro treino mental: a névoa aparece de novo e sai no fim.
- [ ] **F7** 📜 Cópia de um mundo da 1.7.21 que já tenha a névoa magenta presa (se tiver): ao abrir, o céu volta ao normal em até ~2 s. O log mostra `[Fog] … removed stale fog other_world (first look this session)`.
- [ ] **F8** 👥 Um jogador no Overworld e outro no U6: cada um vê só a própria névoa.

## 5. Guardas da Red Ribbon (Marco)
- [ ] **G1** 📸 de cima e da porta sul. 📜 `[Landmarks] red_ribbon_tower: garrison: 2/2`. Achar a Torre com `/scriptevent dbe:landmarks`, anotar as coordenadas dela e chegar **pelo norte**:
  - os 2 Battle Jackets nascem do lado de fora da **porta sul**, **um de cada lado** da porta;
  - eles ficam em pé, fora de parede e de bloco;
  - nenhum guarda no corredor nem no topo.

  Se estiverem errados, anote as coordenadas (F3 ou "Mostrar coordenadas") de cada guarda e da porta sul. Isso substitui o print que faltou em 11/12.
- [ ] **G2** Afastar-se a mais de 64 blocos sem ser alvo e voltar depois de 1 min: continuam os 2, sem duplicar.
- [ ] **G3** Matar 1 guarda: só ele fica sem voltar por 30 min de jogo, e o outro continua. Um guarda que some **sem morrer** (por exemplo, levado para longe com `/tp`) volta no check seguinte.
- [ ] **G4** Matar os 2 e ficar por perto: nenhum volta antes de 30 min. Depois de 30 min de jogo (ou `/time add 36000`), voltam os 2.
- [ ] **G5** 📜 Se o terreno da porta sul for mais alto ou mais baixo que o piso, as colunas sob os guardas sobem no máximo 3 blocos acima do piso. Água, folha ou construção do jogador ficam como estão, e o log diz por quê.
- [ ] (só com cópia) **G6** Mundo da **1.7.20** com os 3 guardas velhos:
  - nenhum some com o jogador perto;
  - afastar-se a mais de 32 blocos e voltar: o do topo sumiu (📜 `old guard dbe:battle_jacket [2] left: entry off (n: 0)`);
  - o total nunca passa de 3.
- [ ] (só com cópia) **G7** Mundo da **1.7.21** com os guardas na porta sul: continuam lá, sem duplicar, e não somem por distância.

## 6. Estruturas: Cápsula, Torneio, Casa do Yamcha e as outras (Marco)
**Critério desta rodada:** uma estrutura só passa com as quatro coisas:
- **"placed"** no `/scriptevent dbe:landmarks`;
- a estrutura construída e **inteira** no lugar (📸);
- a **seed** e as **coordenadas** anotadas;
- o **diagnóstico** (a linha do `dbe:landmarks`) copiado.

"waiting for a player nearby", "biome border", "not planned yet" ou "planned at" sozinhos **não** passam.

Use um operador com o Content Log ligado. Para ir até um ponto: `/tp @s X 200 Z` com voo ou queda lenta. A construção começa quando você chega a ~160 blocos. Espere a estrutura terminar (~1 min parado perto) antes do print.

**3 mundos novos, cada um com uma seed diferente.** Para cada seed, preencha:

| Seed | Marco | `dbe:landmarks` logo ao criar (linha inteira) | X Z | `dbe:landmarks` depois de ir lá | Placed e inteira? (📸) |
|---|---|---|---|---|---|
| | capsule_corp | | | | |
| | martial_arts_tournament | | | | |
| | yamcha_house | | | | |
| | piccolo_house | | | | |
| | red_ribbon_tower | | | | |

- [ ] **E1** Logo depois de criar cada mundo, e de novo ~2 min depois, rode `/scriptevent dbe:landmarks` e copie a linha **inteira** de cada marco. Inclua "biome N%", "rejected Nx; last: …", "nearby draws" e "next draw near X Z", quando aparecerem.
- [ ] **E2** 📸 **Corporação Cápsula** nas 3 seeds:
  - "placed" e inteira;
  - sem afundar na água nem ficar cortada por um morro;
  - os 3 engenheiros no térreo da casa de cúpula.
- [ ] **E3** 📸 **Torneio de Artes Marciais** nas 3 seeds: "placed", inteiro, com o locutor.
- [ ] **E4** 📸 **Casa do Yamcha** nas 3 seeds: "placed", inteira, em terra (deserto).
  - Se o ponto dela for na água, ou se ela ficar em "waiting"/"aguardando" mesmo com você perto (o caso de 11/12), copie a linha do `dbe:landmarks`.
  - Diga se chegou por `/tp` (como em 11/12) ou andando.
- [ ] **E5** Se um marco ainda não tem lugar, o `dbe:landmarks` diz claramente que **ainda procura** (não "no usable spot found").
  - Fique perto do último ponto por ~2 min e rode de novo: diga se mudou.
  - **Nenhum** marco pode terminar com "no usable spot found" nas 3 seeds.
- [ ] **E6** 📜 Copie as linhas `[Landmarks]` de cada marco: `planned at …`, `spot rejected (N): …`, `nearby draw …`, `placed …`. Se aparecer `spot rejected`, o ponto seguinte fica perto do rejeitado: até ~600 blocos no 1º sorteio perto, ~1200 no 2º e ~1800 no 3º (linha `no area … within N blocks of the rejected spot (near draw k/3)` entre eles). Só depois dos 3 ele sorteia em qualquer lugar.
- [ ] **E7** 📸 Cápsula e Torneio em chão irregular:
  - **rampa no lado baixo** (até 8 blocos, descendo 1 por bloco, com grama em cima), contínua, sem buraco entre trechos;
  - no lado alto, corte reto;
  - 📜 "capsule_corp: skirt done (12 strip(s))" e "martial_arts_tournament: skirt done (8 strip(s))", sem "capacity exceeded";
  - se aparecer "skirt not finished", fique perto por mais de 30 s: deve virar "skirt done".
- [ ] **E8** `/scriptevent dbe:landmarks`: anote a linha "biome searches this session: N, average X ms, max Y ms; probes: …". Diga se o jogo travou nos primeiros 2 min de cada mundo.

**Mundos antigos (só com cópia)**
- [ ] Mundo da 1.7.21 em que a Cápsula ou o Torneio mostrava "no usable spot found":
  - 📜 na 1ª carga, `[Landmarks] plan updated to v3; counters reset for: …` com esse marco na lista;
  - em ~1 min, ele tem X e Z novos; ir lá: 📸 ele é colocado;
  - fechar e reabrir: a linha `plan updated to v3` não aparece de novo.
- [ ] Mundo da 1.7.21 com a **Cápsula já colocada**: ela continua no mesmo lugar ("placed", mesmas coordenadas), **nenhuma segunda Cápsula** aparece, e não surge rampa nova em volta. O mesmo vale para o Torneio.
- [ ] Mundo antigo com o **Torneio no modo antigo** (o do mapa, de antes da 1.7.14): `martial_arts_tournament` aparece como "not used in this world", e nenhum segundo Torneio é construído. A fila do Torneio antigo continua funcionando.
- [ ] Os outros marcos já colocados (Piccolo, Yamcha, Red Ribbon, Base do Freeza, Casa do Guru) continuam "placed" e no lugar.
- [ ] ⚠️ Não abra na 1.7.21 um mundo que já passou pela 1.7.22: a versão anterior não lê o plano novo e pode construir os marcos de novo em outro lugar.

## 7. Battle Jacket: carga do ki e dash (Aquarela; diagnóstico do Arquiteto)
Em 11/12 deu N pela 3ª rodada. Use um Battle Jacket **novo**: `/summon dbe:battle_jacket` num mundo novo e, se der, também a guarnição da Red Ribbon de um mundo novo.
- [ ] 🎥 Ele **carrega o ki** (animação de carga visível antes do disparo) e solta a rajada com **centro branco e contorno vermelho**. A cor segue a decisão do Coordenador; não é uma rajada toda vermelha.
- [ ] 🎥 Perto do alvo, ele dá o **dash** com a animação estável, sem piscar entre andar e dash.
- [ ] Ficar 2 minutos perto dele, com ele ativo.
  - 📜 Nenhum `[Molang][error]` de `battle_jacket` (na 1.7.20: `variable.charging_attack` 130 mil vezes e `variable.is_dashing` 54).
  - 📜 Nenhum erro de skill ou de cor de ki ao nascer.
- [ ] Mundo antigo (se tiver cópia): os Battle Jackets que já existiam continuam sem carga e sem dash até morrerem e a guarnição trazer outros (30 min de jogo). É o esperado.

## 8. Vegeta: SSJ3, Beast e prévia (Aquarela)
Saiyajin com o cabelo do **Vegeta** no estilo DMZ.
- [ ] 📸 **Vegeta SSJ3**, 3ª pessoa, de frente, de lado, 3/4 de costas e de costas: **cabelo para trás, conforme o desenho que o usuário aprovar** (`VEGETA_SSJ3_PROPOSTAS.png`; diga qual opção foi aprovada). Só o Beast tem as mechas para cima.
- [ ] SSJ3: olhar para cima e para baixo em 3ª pessoa: as mechas não atravessam as costas, os ombros nem o rosto.
- [ ] Controle:
  - o **Vegeta Beast** continua com as mechas de trás erguidas (variante 1);
  - o **Trunks Beast** e o **Goku Beast** continuam sem mudança.
- [ ] 🎥 Vegeta Beast e Vegeta SSJ3 correndo, voando e com a aura ligada: as mechas acompanham a cabeça, sem tremer nem se soltar.
- [ ] 📸 **Prévia nas Estatísticas e no inventário**, com o Vegeta Beast **e** com o Vegeta SSJ3:
  - o mesmo cabelo da 3ª pessoa, inteiro dentro do quadro;
  - diga se o topo do cabelo é cortado.

  Pela Aquarela, a tela Transformações não tem prévia do personagem. Se você vir uma prévia nela, mande print.
- [ ] 📜 Nenhum erro de geometria (`geometry.du_dmz_vegeta_beast`, `vegeta_ssj3`) nem de render controller com a tela aberta.

## 9. Treinos com 2 jogadores
- [ ] 👥 2 jogadores treinando ao mesmo tempo (concentração ou flexões): cada um vê só os próprios valores.

## 10. Viagem ao Futuro: limite de 3 blocos (Bússola; ficou `[?]` em 11/12)
- [ ] Mundo sem o Futuro preparado: pedir a viagem e andar:
  - ~2 blocos: continua esperando;
  - ~4 blocos: **1** mensagem de cancelamento;
  - pedir de novo: a % continua de onde estava, sem "Primeira viagem…" de novo, e no fim **1** "O Futuro está pronto! Partindo…".
- [ ] Pular ou voar para cima no lugar não cancela.
- [ ] Controle: outra viagem com espera (Namek, Planeta do Bills ou espaço): andar ~10 blocos não cancela.

## 11. Minecraft 26.70: o que ficou `[?]`
- [ ] Jogador visível em 2 raças diferentes e na fusão (Potara ou Metamoran), e depois de reabrir o mundo.
- [ ] 1ª pessoa com o mapa na principal e uma tocha na secundária: o mapa na mão direita e a tocha na esquerda. O braço esquerdo não aparece; é assim no jogo sem addon.

## 12. Planeta do Bills em mundos antigos (pendente da 1.7.21, item 9b)
- [ ] (só com cópia) Mundo da **1.7.20** (ou 1.7.18/1.7.19) que já tem o palácio:
  - 📸 antes (na 1.7.20) e depois (na 1.7.22), do mesmo ângulo;
  - a árvore volta inteira, e não sobra peça do palácio;
  - Bills e Whis aparecem do lado de fora, 1 de cada, e o diálogo abre;
  - blocos e um baú com itens colocados perto do palácio antes de atualizar continuam lá;
  - sair e reabrir 2 vezes: nada duplica, e a migração não roda de novo (📜 a linha da migração aparece só na 1ª abertura);
  - sair no meio da migração e reabrir: ela termina sem peça duplicada nem buraco.
- [ ] (só com cópia) Mundo da 1.7.20 em que o jogador **nunca** foi ao Planeta do Bills: a 1ª viagem já gera a árvore, sem o palácio.
- [ ] (só com cópia) Mundo da **1.7.17 ou anterior**: a árvore continua inteira e o palácio **não** aparece.
- [ ] Mundo **novo**: a chegada (o arco de mangue da saída) funciona, e a viagem de volta funciona.
- [ ] 📜 Mandar as linhas `[Bills' planet]`, `[Landmarks]` ou de migração que aparecerem.

## 13. Celular (pedidos I e J; não testado em 11/12)
**Informações do aparelho** (mande junto com os prints):
- [ ] marca e modelo;
- [ ] resolução e tamanho da tela;
- [ ] Android ou iOS, e a versão;
- [ ] versão exata do Minecraft;
- [ ] "Tamanho da interface" (Configurações → Vídeo);
- [ ] layout dos controles de toque (D-pad clássico ou joystick) e se o aparelho tem notch ou barra de navegação na tela.

**Testes:**
- [ ] 📸 HUD parado, no mundo, sem menu aberto.
- [ ] 📸 Estatísticas, Habilidades e Treinamento abertos. Rolar até o fim: nenhuma linha vazia, cabeçalho fixo e tudo legível.
- [ ] 📸 Treino mental, escolha da dificuldade: a descrição inteira (4 linhas) e os cartões sem corte.
- [ ] **J1** 🎥 de 1 a 2 min. Na **seleção de raça** e na **personalização**, tocar em várias opções seguidas:
  - os controles de toque não piscam, ou piscam menos que na 1.7.21;
  - ao fechar o menu, o joystick e os botões voltam e funcionam;
  - diga em que ação eles somem, se ainda sumirem.
- [ ] **J2** Com um menu do DU aberto, o HUD do addon não aparece atrás. Ao fechar, ele volta.
- [ ] **J3** FPS com o menu aberto, comparado com a 1.7.21 no mesmo aparelho e no mesmo lugar (se tiver a 1.7.21 numa cópia).
- [ ] Se der, repetir os prints com o "Tamanho da interface" em dois valores.
- [ ] Diga o que está "grande demais" no celular (pedido I): as barras do HUD no topo, os menus ou os dois.

### 13b. Técnicas no celular: opção A (escolha de 08/12)
- [ ] 📸 Layout **direcional clássico**, no mundo e sem menu, com 1, 4 e 8 técnicas equipadas:
  - as técnicas ficam numa linha acima da barra de itens, centrada;
  - não cobrem a vida, a fome, a barra de itens nem o botão de pular ou voar;
  - o direcional fica livre;
  - diga se, com poucas técnicas, a linha fica centrada ou encostada à esquerda.
- [ ] 📸 O mesmo com o layout **joystick**.
- [ ] 🎥 Carregar um ataque de ki, nos 2 layouts: a barra de carga aparece logo acima da linha de técnicas, sem cobrir o direcional nem os ícones.
- [ ] Trocar de item na barra de itens: o nome do item que o jogo mostra não fica por baixo da linha (ou diga quanto cobre).
- [ ] Trocar de técnica: a selecionada fica destacada na linha, com o ícone e o tempo de recarga.
- [ ] Repetir o primeiro item com o "Tamanho da interface" no menor e no maior valor que o aparelho deixar.
- [ ] 📸 PC com mouse e teclado: técnicas na coluna à direita e barra de carga no mesmo lugar e tamanho da 1.7.21.
- [ ] PC com controle, se tiver: igual ao item anterior.

## 14. Itens novos desta rodada
Os itens de cada commit estão nas seções indicadas abaixo.

### 14a. Marco (0af5944, a8a52b6, dfb4d1b, 3a4cf76, 0c4df1f, 83a5169)
Content Log ligado. Os itens de estrutura valem para as **3 seeds** da seção 6 (preencha a tabela de lá) e só passam com "placed" e a estrutura inteira.

**Busca de bioma calibrada e interior do bioma**
- [ ] 📜 Nos primeiros minutos de cada mundo novo: 3 linhas `[Landmarks] biome search calibration k/3 (…): asked again … => farthest N, probe tolerance now T`. Copie as 3. Se alguma disser `not usable`, ou `the seed search cannot tell inside from outside here`, copie inteira.
- [ ] `/scriptevent dbe:landmarks`: a 1ª linha termina com `calibration 3/3, probe tolerance T`, **sem** o aviso vermelho `seed search not usable here`. O chat mostra `pct` no lugar de `%` (ex.: `biome 92 pct of the probes`).
- [ ] 📜 Nenhuma linha `using the biome border` para piccolo_house, red_ribbon_tower, capsule_corp, martial_arts_tournament e yamcha_house. Cada `planned at …` vem com `biome N pct of the probes`.
- [ ] 📸 **Casa do Yamcha** nas 3 seeds: no meio do deserto, sem água em volta e fora da areia da praia.

**Busca contínua ("still searching")**
- [ ] Se um marco ainda não tem lugar, `dbe:landmarks` mostra `still searching: no area with 85 pct in its biomes found in N draw(s), next in S s` (ou `fully inside its biomes` para os outros marcos). **Nunca** `no usable spot found`. 📜 A linha `still searching, … (draw N); next draw in S s` aparece com esperas crescentes (30, 60, 120 s… até 8 min).
- [ ] Espere até ~5 min nesse mundo e rode `dbe:landmarks` de novo: o marco passa a `planned at …` (anote quantos sorteios levou). Diga se o jogo engasga a cada novo sorteio.

**Conferência com o jogador perto**
- [ ] Vá até um marco planejado e ainda não construído (de preferência a Cápsula): 📜 `player near, checking the ground at X … Z …` logo ao chegar a ~160 blocos.
- [ ] Rode `dbe:landmarks` enquanto espera: `checking the ground now (N s)`, depois `building now (k/n pieces)`, depois `placed`. Ele **não** fica em `waiting for a player nearby` com você parado lá (o caso da Cápsula de 11/12).
- [ ] 📜 Se a carga das chunks falhar: `could not place … (area not loaded, tried again later; not counted)`. Nunca `attempt undefined`.

**Mundo antigo com ponto de borda** (cópia do mundo de 11/12, em que a Cápsula estava em `X 4206 Z 209 (biome border)`)
- [ ] 📜 Logo ao abrir: `<marco>: old biome-border spot and no calibration yet this session; calibrating from it` e uma linha `biome search calibration 1/3 …`.
- [ ] 📜 Depois da calibração: `capsule_corp: biome-border spot 4206, 209 dropped before any check; drawing one with 85% in its biomes` (o log usa `%`). As rejeições anteriores continuam no `dbe:landmarks` (`rejected Nx`).
- [ ] Em alguns minutos, a Cápsula tem X e Z novos, sem `(biome border)`. Vá até lá: 📸 `placed` e inteira.
- [ ] Controle: marcos já colocados (`placed`) continuam no lugar; nada é sorteado de novo para eles.

**Guardas da Red Ribbon com patamar até o piso (G1)**
- [ ] 📸 Mundo novo: os 2 Battle Jackets do lado de fora da porta sul, um de cada lado, em pé sobre um patamar de grama na altura do piso da torre. 📜 `red_ribbon_tower: guard pad done, N block(s)` e depois `garrison: 2/2`.
- [ ] Se o chão em volta da porta sul for bem mais baixo que o piso (4 a 8 blocos), o patamar sobe até o piso (colunas de terra com grama em cima), sem cortar nada do terreno.
- [ ] Se o chão for mais de 3 blocos **acima** do piso: nada é cortado, e o log diz `ground more than 3 above the floor (y …) at …, never cut`.
- [ ] 📜 Se faltar guarda: a linha `garrison: n/2 …, N missing (no standing room: [i] <bloco> at y … under x,z (guard floor y …, accepted a..b))`. Copie inteira.
- [ ] Cópia de mundo em que a torre já tinha o patamar antigo (1.7.22 de 11/12): ao chegar perto, `guard pad done` aparece **uma** vez (o patamar é refeito até o piso), e não volta depois de reabrir o mundo.

**Névoa do treino mental: linhas do log (F6, seção 4)**
- [ ] 📜 F6a: ao começar o treino, `[Fog] <nome>: mental training running, dbe_mental kept until it ends`. Ao terminar, `[Fog] <nome>: mental training ended, its fog was already gone` (o esperado). Se vier `… dbe_mental was still on the stack: removed now`, anote a hora: a saída do treino não tirou a névoa, e o conciliador tirou.
- [ ] 📜 F6b: salvar e sair no meio do treino e reabrir: `[Fog] <nome>: core player not loaded yet, dbe_mental kept for now` e, em seguida, `core player loaded, no training running: dbe_mental removed`. O céu fica normal em até ~2 s depois disso.
- [ ] Mande as linhas `[Fog]` da sessão inteira junto com o resultado do F6.

### 14b. Aquarela (33009a2, a4dd716)
- Battle Jacket (carga do ki, bola na mão, dash estável): itens na **seção 7**.
- Vegeta SSJ3, proposta A: itens na **seção 8**, comparando com `VEGETA_SSJ3_APLICADO.png`.
- Prévia do Beast: sem mudança. Se falhar de novo, mande 📸 da prévia nas Estatísticas e no inventário com o Vegeta Beast e com o Vegeta base, e diga o que está errado (cabelo cortado, cabelo de outra forma ou personagem sumido). A tela Transformações não tem prévia.

### 14c. Engrenagem (11d9887, 0652c8a, f26d946)
- Número nos cabeçalhos (Pontos de habilidade, Treino x1, Séries/Repetidas 0/3): itens na **seção 2** (H1, M2).
- Treino mental, "liberar" e o aviso com o nome da dificuldade: itens na **seção 3**.

## Pendências e limitações
- Nenhum item foi executado no Minecraft. Só revisão de código e testes automáticos.
- Os vídeos de 11/12 foram vistos quadro a quadro: flexão, concentração e menus funcionam, e o HUD não aparece atrás dos menus (J2 ok). O tp para o Yamcha mostrou o ponto no mar (corrigido em 14a). M2 foi reescrito em 13/12: o multiplicador vem da dimensão e da gravidade, não de uma troca no menu (Engrenagem, sem mudança de código).
- Seção 6: só passa "placed" com a estrutura inteira no print. Um marco em "biome border" ou "waiting" é anotado com a linha completa do `dbe:landmarks`, para o Marco diagnosticar.
- Seção 8: o critério do SSJ3 depende do desenho que o usuário aprovar em `VEGETA_SSJ3_PROPOSTAS.png`. Antes da aprovação, o item fica pendente.
- Seção 8 (prévia): segundo o diagnóstico da Aquarela, a tela Transformações não tem prévia do personagem. O item cobre só Estatísticas e inventário até o Coordenador decidir.
- Seção 7: a cor da rajada segue a decisão do Coordenador (centro branco com contorno vermelho).
- Bioma ao reabrir (antiga seção 8): o usuário não reproduziu o erro em 11/12, e o item saiu do roteiro.
- Fora deste roteiro (sem mudança, esperando decisão): Trunks SSJ3.
