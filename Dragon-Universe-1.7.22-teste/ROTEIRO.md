# 1.7.22: roteiro de teste no Minecraft (Sentinela)

Base: integration/1.7.22 @ 2fa2df4 (manifests `[1,7,22]`). Entram nesta versão:
- **Engrenagem:** listas de Habilidades, Treino, Treino físico e Treino mental sem linhas vazias e com cabeçalho fixo; "Treino x1" sempre visível; barras e valores do HUD dos treinos; menus sem o HUD do addon atrás.
- **Bússola:** a % das viagens com o símbolo "%" e o texto da posição corrigido; o "começou" do Futuro uma vez só; as frases de viagem e das arenas traduzidas.
- **Aquarela:** névoa do Torneio do Poder fechando em 60 blocos; o despawn do Battle Jacket num grupo próprio; Vegeta Beast com as mechas de trás erguidas (variante 1, escolha de 08/12).
- **Marco:**
  - conciliador de névoa (tira névoa presa fora do lugar);
  - guardas: o lote abre perto do ponto do guarda, só a morte segura a volta, e há um patamar sob os pontos;
  - guardas de guarnição que não somem por distância;
  - tratamento dos guardas velhos.
  - Corporação Cápsula e Torneio voltam a achar lugar (bioma 85%, plano v3, re-sorteio perto, diagnóstico em `/scriptevent dbe:landmarks`).
- **Minecraft 26.70 (10/12):** tela do treino mental sem o "unsolvable layout" (Engrenagem); parte do jogo no arquivo do jogador igual à 1.26.70, sem o erro de Molang do mapa em loop, e braço em 1ª pessoa das raças com mapa e foto como no jogo (Aquarela).

Fica **fora** deste roteiro, sem mudança e esperando decisão do usuário: Trunks SSJ3.

## Ordem desta rodada (pacote de 11/12, depois do teste de 10/12)
1. **Seção 13, primeiro item:** jogador visível. Se falhar, pare e mande o log.
2. **Seção 14:** as correções do teste de 10/12 (listas, treinos, Red Ribbon, Cápsula e Torneio, guardas, Futuro).
3. O que ficou `[?]` no teste de 10/12 nas outras seções (o resultado está em `ROTEIRO_RESULTADO_10-12.md`).
4. **Não precisa repetir** o que passou em 10/12 (`[Y]`): viagens V1, V3 a V9, névoas F1 a F5 e N1/N2, G8, G9.

Nada desta rodada foi executado no Minecraft. Os itens estão pendentes até o teste no jogo.

## Como usar
- 📜 marca o que se confere no Content Log (Configurações → Criador: **Content Log File** e **Content Log GUI** ligados; arquivo `ContentLog*.txt`).
- 📸 marca o que precisa de print. 🎥 marca o que precisa de vídeo curto.
- 🐞 marca o que só roda com o **pacote de depuração**, sempre numa **cópia** do mundo.
- 👥 marca o que precisa de duas pessoas no mesmo mundo.
- Use um **mundo novo**, salvo quando o item disser outra coisa. Mundos antigos: sempre uma **cópia**.
- Antes de instalar:
  - remova a 1.7.21 do Minecraft (o jogo pode manter pacotes antigos em cache);
  - confira o SHA-256 do `.mcaddon` com o que o Coordenador mandar.
- **Grave a tela no PC durante o teste.** Um vídeo substitui muitos prints.
- No fim, mande:
  - os prints e os vídeos;
  - **os `ContentLog*.txt`** (no teste da 1.7.21 eles não vieram, e nenhum item 📜 pôde ser aprovado);
  - a lista de itens marcados `[x]`, `[ ]` ou `[!]` (com defeito).
- Nos prints, diga **o que é** (nome do arquivo ou legenda): raça, estilo, tela e lugar.

## 0. Carga do pacote
- [ ] Abrir um mundo novo com o pacote normal: o jogo não mostra "Falha ao carregar pelo menos um pacote".
- [ ] 📜 Ao fim do teste, procurar `[error]` no log. Cada linha que aparecer vai para o relatório, com a hora.
- [ ] 📜 Nenhuma linha `[Timing]` no pacote normal.

## 1. Menus: listas sem linhas vazias e cabeçalho fixo (Engrenagem)
Faça no PC, com a interface no tamanho normal. O celular está na seção 9.

- [ ] **M1** 📸 Abrir **Habilidades**, **Treinamento**, **Treino físico** (Treinamento → flexões) e **Treino mental** (Treinamento → mental), rolando cada lista até o fim:
  - nenhuma linha vazia ou só com "+";
  - o número de linhas é igual ao de habilidades, treinos, séries ou chefes;
  - o cabeçalho (Pontos de habilidade / Treino x… / Séries / Réplicas hoje) **fica parado no topo** enquanto a lista rola.
- [ ] **M2** Treinamento com o multiplicador em **x1**: o cabeçalho "Treino x1" aparece. Trocar para x10: o valor muda.
- [ ] **M3** Em cada uma das 4 listas, clicar na **1ª** e na **última** linha: abre a habilidade, a série ou o chefe certo.
- [ ] **M4** Habilidades com 0 pontos e depois com pontos: o cabeçalho mostra o valor, e o "+" só aparece nas habilidades que ainda sobem.
- [ ] **L1** 📜 Nenhum `[UI][error]` no log ao abrir as 4 telas.
- [ ] **J2** Com qualquer menu do DU aberto, as barras e o BP do HUD do addon **não** aparecem atrás. O mundo continua visível ao fundo. Ao fechar o menu, o HUD volta.

## 2. Treinos: HUD e recompensa do treino mental
- [ ] **T1** 📸 Treino mental em andamento:
  - "Tempo" mostra m:ss e desce;
  - "Chefe" é uma barra de 10 segmentos **na largura toda**, que cai com o dano, sem "!!" vermelho.
- [ ] **T2** 📸 Treino de concentração (ritmo) e Flexões (estamina): as barras ocupam a largura toda, e os valores que começam com número ("0", "12/30", "4s") aparecem.
- [ ] (1.7.21, item 2) 📸 Treino → Mental → um chefe já derrotado na campanha: a "Recompensa da 1ª vitória" mostra ícone e texto nos dois cartões (Memória e Desafio).
- [ ] (1.7.21, item 2) Vencer **uma** dificuldade e voltar à tela de confirmação. 📸 da tela inteira:
  - a recompensa vencida mostra ✓ e fica apagada; a outra continua normal;
  - os cartões **mantêm** os títulos MEMÓRIA e DESAFIO, os rótulos "Nível" e "1ª vitória" e o botão Começar da dificuldade ainda não vencida. No teste de 07/12 (`treinomental-4.png`) eles sumiram. Esta tela **não mudou** na 1.7.22: se continuar igual, marque `[!]` com o print;
  - "Réplicas hoje" sobe depois de uma vitória repetida (era 0/3 no teste anterior; diga se a vitória era a 1ª ou uma repetida).
- [ ] 📜 Nenhuma linha `Unknown property [collection_index]`.

## 3. Viagens: porcentagem e mensagens (Bússola)
### 3a. Teste direto do "%"
Retirado: a viagem de verdade (V1) já mostrou o "%" em 10/12. O `/titleraw` some em menos de 1 s porque o addon reescreve essa linha.

### 3b. Futuro, mundo novo
- [ ] **V1** 🎥 1ª viagem ao Futuro, jogo em pt:
  - no alto da tela, à esquerda (abaixo das barras de vida e ki), aparece `Preparando o Futuro… N% — fique parado no local de origem.`, com o símbolo %;
  - a % só sobe e chega a 100%;
  - a mensagem do chat diz "acompanhe a porcentagem **no alto da tela, à esquerda**".
- [ ] **V2** 📸 do chat. Andar durante a espera: aparece **1** mensagem de cancelamento. Tentar de novo: **não** aparece um novo "Primeira viagem ao Futuro…", só a %. No fim, **1** "O Futuro está pronto! Partindo…".
- [ ] 2ª viagem ao Futuro: chega direto, sem progresso.

### 3c. Outros destinos
- [ ] **V3** Namek, Inferno e um planeta do espaço, cada um na 1ª vez: se demorar, `Preparando o local de chegada… N%` com o símbolo %, nunca no chat.
- [ ] **V4** Planeta de Bills, Arena do Universo 6 (1ª e 2ª vez) e Torneio do Poder, com o jogo em pt. No chat:
  - `Partindo: Planeta de Bills...`, `Partindo: Torneio do Poder...`, `Partindo: Arena do Universo 6...`;
  - na 1ª vez do U6: `Preparando a Arena do Universo 6... um momento.`;
  - sem começou, % ou pronto nesses 3 destinos;
  - na volta: `Você voltou de viagem (<nome>).`
- [ ] **V5** Cair da arena (Bills, ToP ou U6): `Você caiu e voltou ao ponto de chegada.`
- [ ] **V6** Todas estas frases saem em pt:
  - Inferno: cair do Outro Mundo, escalar para fora, escapar;
  - Kaioshin: entrar e voltar;
  - Namek: voltar.
- [ ] **V7** Ficar no Planeta de Bills ou no Torneio do Poder **sem o convite**: a barra de ação mostra `Sem convite: segure o botão de agachar para sair`. Segurar agachar tira o jogador.
- [ ] **V8** Repetir V1, V4 e V6 com o jogo em **en** e em **es**: nenhuma chave crua (`dbe.…`) e nenhum `%%`.
- [ ] **V9** 👥 Operador: `/scriptevent dbe:bills_planet_rebuild` (repetir em até 10 s para confirmar) com outro jogador dentro do planeta. O outro jogador recebe, traduzida, a mensagem de que foi levado ao ponto de chegada. O texto de confirmação, só para o operador, continua em inglês (aceito).
- [ ] Se uma viagem falhar (por exemplo, cancelar andando), a mensagem de erro ou de cancelamento continua no chat, não só na barra de ação.

## 4. Névoas (Marco: conciliador; Aquarela: Torneio do Poder)
- [ ] **F1** 📸 Overworld → Outro Mundo → voltar, de dois jeitos: morrendo e renascendo, e pelo caminho normal. O céu do Overworld fica normal logo ao chegar, sem magenta.
- [ ] **F2** 📸 Overworld → Universo 6 → voltar. Depois ir ao Torneio do Poder: no ToP **não** aparece a névoa roxa do U6.
- [ ] **F3** 🎥 curto em um dos lugares. Ficar 2 min parado dentro de Namek, Inferno, Kaioshin, Planeta de Bills e ToP: a névoa de cada lugar fica o tempo todo, sem piscar nem sumir.
- [ ] **F4** Salvar e sair **dentro** do Outro Mundo, reabrir o mundo e ir ao Overworld: céu normal. Repetir saindo dentro do ToP e voltando por morte ou `/tp`.
- [ ] **F5** `/reload` dentro do Inferno: a névoa do Inferno continua. Voltar ao Overworld: ela sai.
- [ ] **F6** Treino mental: a névoa do treino fica até o fim e sai ao terminar. Fechar o mundo no meio do treino e reabrir: sem névoa presa.
- [ ] **F7** 📜 Cópia de um mundo da 1.7.21 que já tenha a névoa magenta presa: ao abrir com a 1.7.22, o céu volta ao normal em até ~2 s. O log mostra `[Fog] … removed stale fog other_world (first look this session)`.
- [ ] **F8** 👥 Um jogador no Overworld e outro no U6: cada um vê só a própria névoa.
- [ ] **N1** 📸 Arena do Torneio do Poder, de dia e de noite, com a distância de renderização em **4, 8, 16 e 32 chunks**, girando 360° e olhando o horizonte (1 print por distância):
  - nenhuma borda de chão visível;
  - o chão fica nítido até ~20 blocos;
  - os lutadores ficam visíveis a 20–40 blocos.
  Em 4 chunks, diga se aparece alguma faixa fina de borda.
- [ ] **N2** Sair da arena do ToP para o Overworld: o céu volta ao normal.

## 5. Guardas (Marco + Aquarela)
### 5a. Mundo novo
- [ ] **G1** 📸 de cima e da porta sul. 📜 `[Landmarks] red_ribbon_tower: garrison: 2/2`. Achar a Torre Red Ribbon com `/scriptevent dbe:landmarks` e chegar **pelo norte**:
  - os 2 Battle Jackets nascem do lado de fora da **porta sul**, um de cada lado;
  - eles ficam em pé, fora de parede e de bloco;
  - nenhum guarda no corredor nem no topo.
- [ ] **G2** Afastar-se a mais de 64 blocos sem ser alvo e voltar depois de 1 min: continuam os 2, sem duplicar.
- [ ] **G3** Matar 1 guarda: só ele fica sem voltar por 30 min de jogo, e o outro continua. Um guarda que some **sem morrer** (por exemplo, levado para longe com `/tp`) volta no check seguinte.
- [ ] **G4** Matar os 2 e ficar por perto: nenhum volta antes de 30 min. Depois de 30 min de jogo (ou `/time add 36000`), voltam os 2.
- [ ] **G5** 📜 Se o terreno da porta sul for mais alto ou mais baixo que o piso, as colunas sob os guardas sobem no máximo 3 blocos acima do piso. Água, folha ou construção do jogador ficam como estão, e o log diz por quê.
- [ ] **G8** Battle Jacket sem tag (`/summon dbe:battle_jacket`): afastar-se a mais de 64 blocos faz ele sumir. Deixá-lo bravo e esperar acalmar: também some.
- [ ] **G9** 📜 Casa do Yamcha e Base do Freeza: guarnição normal (`garrison: N/N`). Os Ladrão-Urso ficam em pé, sem entrar na parede.
- [ ] Atacar um guarda: ele revida, anda, usa o ataque e morre normalmente.

### 5b. Mundos antigos (sempre numa cópia)
- [ ] **G6** 📸 Cópia de mundo da **1.7.20** com os 3 guardas velhos (um deles no topo):
  - com o jogador perto, nenhum some (eles esperam);
  - afastar-se a mais de 32 blocos sem ser alvo e voltar: o do topo sumiu (📜 `old guard dbe:battle_jacket [2] left: entry off (n: 0)`);
  - os velhos fora do lugar saem do mesmo jeito, e os novos nascem na porta sul;
  - o total nunca passa de 3, e nunca há um velho e um novo no mesmo índice;
  - sair e voltar mais 2 vezes: continuam 2.
- [ ] **G7** Cópia de mundo da **1.7.21** com os guardas na porta sul: continuam lá, sem duplicar, e agora não somem por distância.

## 6. Battle Jacket: Molang e dash (pendente da 1.7.21, item 8)
- [ ] Ficar 2 minutos perto dos guardas da torre, com eles ativos.
- [ ] 📜 Nenhum `[Molang][error]` de `battle_jacket` (na 1.7.20: `variable.charging_attack` 130 mil vezes e `variable.is_dashing` 54).
- [ ] 🎥 O guarda carrega um ataque de ki: a animação de carga aparece.
- [ ] 🎥 O guarda corre (dash): a animação fica estável, sem piscar entre andar e dash.
- [ ] O guarda anda com a animação normal.
- [ ] (Se der) A queda de FPS perto da torre, que existia na 1.7.20, não acontece. Comparar no mesmo aparelho, no mesmo lugar e com a mesma distância de renderização.

## 7. Planeta do Bills em mundos antigos (pendente da 1.7.21, item 9b)
Os mundos da 1.7.18 até a 1.7.20 passaram pela migração que tirou a árvore e pôs o palácio (`dbe:bills_planet_version = 2`). A 1.7.21 trouxe a migração v3, que devolve a árvore.
- [ ] Mundo da **1.7.20** (ou 1.7.18/1.7.19), que já tem o palácio, numa **cópia**:
  - 📸 antes (na 1.7.20) e depois (na 1.7.22), do mesmo ângulo;
  - a árvore volta inteira, e não sobra peça do palácio (escada, praça, terraço, lago, moldura do teto, placa);
  - Bills e Whis aparecem do lado de fora, 1 de cada, e o diálogo abre;
  - **construção do jogador:** antes de atualizar, colocar alguns blocos perto do palácio e um baú com itens em cima da praça. Depois da migração, eles continuam lá. Se a migração parar por risco, o log diz por quê, e nada fica cortado pela metade;
  - **idempotente:** sair e reabrir o mundo 2 vezes. A árvore não é refeita por cima, nada duplica, e a migração não roda de novo (📜 a linha da migração aparece só na 1ª abertura);
  - **interrompida:** sair do mundo no meio da migração (logo ao chegar no planeta) e reabrir. Ela termina sem peça duplicada nem buraco.
- [ ] Mundo da 1.7.20 em que o jogador **nunca** foi ao Planeta do Bills: a 1ª viagem já gera a árvore, sem o palácio aparecer antes.
- [ ] Mundo da **1.7.17 ou anterior** (numa cópia, se tiver um): a árvore continua inteira e o palácio **não** aparece.
- [ ] Mundo novo: a chegada (o arco de mangue da saída) funciona, e a viagem de volta funciona.
- [ ] 📜 Mandar as linhas `[Bills' planet]`, `[Landmarks]` ou de migração que aparecerem.

## 8. Bioma do espaço e do Kaioshin ao reabrir o mundo (pendente da 1.7.21, item 10)
Não há correção nesta versão. O teste serve só para descobrir a causa.
- [ ] **a)** No Planeta do Bills, salvar e sair do mundo **parado dentro dele**, e reabrir o mundo:
  - 📸 do céu e da água logo ao entrar e de novo depois de 30 s;
  - 📜 procurar `Default biome 'dbe:space' for dimension 'dbe:bills_planet' was not found` e anotar a hora.
- [ ] **b)** No Planeta Kaioshin, o mesmo passo. 📜 procurar `Default biome 'dbe:kai' … was not found`.
- [ ] **c)** Controle: com o jogador em **Namek** e depois na **arena do Torneio do Poder**, salvar, sair e reabrir.
  - 📜 anotar se aparece `Default biome` para essas dimensões;
  - 📸 do céu.
- [ ] **d)** Controle por viagem: sair do Overworld para o Planeta do Bills e para o Kaioshin. 📜 o aviso não deve aparecer.

## 9. Celular (pedidos I e J)
**Informações do aparelho** (mande junto com os prints):
- [ ] marca e modelo;
- [ ] resolução e tamanho da tela;
- [ ] Android ou iOS, e a versão;
- [ ] versão exata do Minecraft;
- [ ] "Tamanho da interface" (Configurações → Vídeo);
- [ ] layout dos controles de toque (D-pad clássico ou joystick) e se o aparelho tem notch ou barra de navegação na tela.

**Testes:**
- [ ] 📸 HUD parado, no mundo, sem menu aberto.
- [ ] 📸 Estatísticas, Habilidades e Treinamento abertos. Rolar até o fim (o mesmo do **M1**): nenhuma linha vazia, cabeçalho fixo e tudo legível.
- [ ] **J1** 🎥 de 1 a 2 min. Na **seleção de raça** e na **personalização**, tocar em várias opções seguidas:
  - os controles de toque não piscam, ou piscam menos que na 1.7.21;
  - ao fechar o menu, o joystick e os botões voltam e funcionam;
  - diga em que ação eles somem, se ainda sumirem.
- [ ] **J2** Com um menu do DU aberto, o HUD do addon não aparece atrás. Ao fechar, ele volta.
- [ ] **J3** FPS com o menu aberto, comparado com a 1.7.21 no mesmo aparelho e no mesmo lugar (se tiver a 1.7.21 numa cópia).
- [ ] Se der, repetir os prints com o "Tamanho da interface" em dois valores.
- [ ] Diga o que está "grande demais" no celular (pedido I): as barras do HUD no topo, os menus ou os dois.

### 9b. Técnicas no celular: opção A (escolha de 08/12)
- [ ] 📸 Celular com o layout **direcional clássico**, no mundo e sem menu, com 1, 4 e 8 técnicas equipadas:
  - as técnicas ficam numa linha acima da barra de itens, centrada;
  - não cobrem a vida, a fome, a barra de itens nem o botão de pular ou voar;
  - o direcional fica livre.
  Diga se, com poucas técnicas, a linha fica centrada ou encostada à esquerda.
- [ ] 📸 O mesmo com o layout **joystick**.
- [ ] 🎥 Carregar um ataque de ki, nos 2 layouts: a barra de carga aparece logo acima da linha de técnicas, sem cobrir o direcional nem os ícones.
- [ ] Trocar de item na barra de itens: o nome do item que o jogo mostra não fica por baixo da linha (ou diga quanto cobre).
- [ ] Trocar de técnica: a selecionada fica destacada na linha, com o ícone e o tempo de recarga.
- [ ] Repetir o primeiro item com o "Tamanho da interface" no menor e no maior valor que o aparelho deixar.
- [ ] 📸 PC com mouse e teclado: técnicas na coluna à direita e barra de carga no mesmo lugar e tamanho da 1.7.21.
- [ ] PC com controle, se tiver: igual ao item anterior.

## 10. Barra lateral (pendente da 1.7.21, item 11; bbe8167)
- [ ] Majin com a Absorção selecionada no último slot troca para Saiyajin sem sair do mundo: o slot some, e a seleção fica num slot válido.
- [ ] A troca de slot (swing no slot 6) circula só pelas técnicas que existem.
- [ ] Sem nenhuma técnica: a barra fica vazia, sem índice.

## 11. Vegeta Beast: variante 1 (Aquarela, escolha de 08/12)
Saiyajin com o cabelo do **Vegeta** no estilo DMZ, transformado em **Beast**. Esperado: as mechas de trás **sobem** (erguidas, como na variante 1 do artefato) em vez de cair, a nuca fica livre e o Beast **não** tem mais o mesmo formato do SSJ3. A cor prateada não muda.
- [ ] 📸 3ª pessoa, de frente, de lado e de costas, parado: as mechas de trás erguidas, nenhuma solta no ar, separada da cabeça ou atravessando o rosto. Compare com a variante 1 escolhida.
- [ ] 🎥 Correndo, voando e com a aura ligada: as mechas acompanham a cabeça, sem tremer nem se soltar.
- [ ] Olhar para cima e para baixo em 3ª pessoa: as mechas não entram no corpo nem nos ombros.
- [ ] 📸 Prévia na tela **Transformações**, nas **Estatísticas** e no **inventário**: o mesmo cabelo da 3ª pessoa, inteiro dentro do quadro.
- [ ] Com capacete ou armadura de cabeça, se usar: diga se as mechas atravessam o capacete.
- [ ] Controle: o **Vegeta SSJ3** continua igual à 1.7.21 (cabelo curto). O **Trunks Beast** e o **Goku Beast** continuam sem mudança.
- [ ] 📜 Nenhum erro de geometria (`geometry.du_dmz_vegeta_beast`) no log.

## 12. Cápsula e Torneio voltam a ser gerados (Marco, 5cb9e88)
Relato de 08/12: a Corporação Cápsula e o Torneio de Artes Marciais não apareciam. Agora o lugar deles aceita uma ponta fora do bioma (85% da área), um marco que tinha desistido é sorteado de novo uma vez, e um ponto rejeitado é sorteado de novo **perto** (200 a 600 blocos), não do outro lado do mapa. Use um operador com o Content Log ligado. Para ir até um ponto: `/tp @s X 200 Z` com voo ou queda lenta. A construção começa quando você chega a ~160 blocos.

**Mundos novos: 3 mundos, cada um com uma seed diferente** (anote as seeds)
- [ ] Logo depois de criar, rode `/scriptevent dbe:landmarks`. `capsule_corp` e `martial_arts_tournament` aparecem com **X e Z** e "waiting for a player nearby", mais "(biome N% of the probes)" com N ≥ 85. Se aparecer "not planned yet", espere ~1 min e repita.
- [ ] 📜 No log, uma linha `[Landmarks] capsule_corp: planned at X … Z … (biome N% of the probes)` e outra igual para `martial_arts_tournament`. Copie as duas.
- [ ] Vá até a Cápsula: 📸 ela fica pronta e inteira, sem afundar na água nem ficar cortada por um morro. Os 3 engenheiros estão no térreo da casa de cúpula. Depois, `dbe:landmarks` mostra "placed".
- [ ] Vá até o Torneio: 📸 ele fica pronto, com o locutor. Depois, `dbe:landmarks` mostra "placed".
- [ ] 📜 Se aparecer `spot rejected (N): …; drawing again`, a linha seguinte deve ser `planned at … near the rejected spot` e o novo ponto deve ficar a **no máximo ~600 blocos** do anterior. Anote quantas rejeições houve até "placed".
- [ ] Resultado por mundo: para cada seed, se a Cápsula e o Torneio foram colocados e quantas rejeições cada um teve. **Nenhum** dos 3 mundos pode terminar com "no usable spot found".

**Mundo antigo onde a Cápsula ou o Torneio desistiu** (cópia de um mundo da 1.7.21 em que `dbe:landmarks` mostrava "no usable spot found")
- [ ] 📜 Na 1ª carga na 1.7.22, o log mostra `[Landmarks] plan updated to v3; counters reset for: …` com o marco que tinha desistido na lista.
- [ ] Em ~1 min, `dbe:landmarks` mostra esse marco com X e Z novos (não mais "no usable spot found"). Vá até lá: 📸 ele é colocado.
- [ ] Feche e reabra o mundo: a linha `plan updated to v3` **não** aparece de novo.

**Controles em mundos antigos**
- [ ] Mundo da 1.7.21 com a **Cápsula já colocada**: ela continua no mesmo lugar, e `dbe:landmarks` mostra "placed" com as mesmas coordenadas. **Nenhuma segunda Cápsula** aparece no mundo.
- [ ] Mundo antigo com o **Torneio no modo antigo** (o do mapa, de antes da 1.7.14): `dbe:landmarks` mostra `martial_arts_tournament` como "not used in this world", e nenhum segundo Torneio é construído. A fila do Torneio antigo continua funcionando.
- [ ] Os outros marcos já colocados (Casa do Piccolo, Casa do Yamcha, Red Ribbon, Base do Freeza, Casa do Guru) continuam "placed" e no lugar.
- [ ] ⚠️ Não abra na 1.7.21 um mundo que já passou pela 1.7.22: a versão anterior não lê o plano novo e pode construir os marcos de novo em outro lugar (Cápsula e Torneio duplicados).

## 13. Minecraft 26.70: treino mental, mapa e braço em 1ª pessoa
Content Log ligado. Faça no 26.70 (PC e celular, se der).

**Jogador visível (Aquarela, c187d31): faça PRIMEIRO, antes de tudo**
- [ ] Entre num mundo no 26.70 com o Content Log ligado e escolha uma raça. 📸 3ª pessoa (F5): o personagem aparece com a raça, o cabelo e a roupa (nada invisível, nada de Steve). 📸 1ª pessoa: o braço da raça aparece com a mão vazia. 📜 O log **não** pode ter "Unable to find matching closing section symbol" / Right Brace, "texture.empty", "missing its default texture" nem "rightarm_visible". **Se qualquer um aparecer, pare e mande o log: o resto do roteiro não vale.**
- [ ] Repita em 2 raças diferentes e na fusão (Potara ou Metamoran), e depois de reabrir o mundo.
- [ ] 📸 Prévia nas telas (inventário, Estatísticas, Transformações): personagem visível, igual à 3ª pessoa.

**Treino mental (Engrenagem, 3675b56)**
- [ ] Abra o treino mental: 📜 nenhuma linha "unsolvable layout rule set for controls: todo, pad, done, pad" no log.
- [ ] 📸 Cartão de cada dificuldade: a recompensa com o ícone de pontos, o espaço e o texto na mesma linha, sem cortar nem sobrepor. Com a 1ª vitória já feita: ✓ verde e texto esmaecido.
- [ ] Ganhe uma partida (vitória e confirmação): o cartão passa para ✓ sem pular nem mudar de altura.
- [ ] Abra a **Loja**, os **Desejos do Shenron** e as **Habilidades de um NPC** e role até o fim: 📜 nenhum "unsolvable layout"; os botões aparecem todos.

**Mapa, foto e braço em 1ª pessoa (Aquarela, 53a940e + da97be5)**
- [ ] 📜 Entrar no mundo e andar 1 min sem nada na mão: nenhum erro de Molang com first_person_map, two_handed_map, mainhand_map_or_photo ou offhand_map_or_photo (antes era em loop).
- [ ] 1ª pessoa, mapa só na mão principal (secundária vazia): o mapa aparece segurado com as duas mãos, e olhar para baixo aproxima o mapa.
- [ ] Mapa só na secundária: o mapa aparece na mão esquerda, e a mão direita vazia continua visível.
- [ ] Mapa na principal e uma tocha na secundária: o mapa na mão direita e a tocha na esquerda (o braço esquerdo não aparece; é assim no jogo sem addon).
- [ ] Bater com o mapa na mão: o braço não some nem dá salto.
- [ ] Lança: segurar o uso até o fim e atacar, em 1ª e 3ª pessoa. O braço e a lança se movem, nada congela, sem erro no log.
- [ ] Arco (puxar), besta (carregar e segurar carregada) e vara de pescar (lançar), em 1ª e 3ª pessoa: braços e item na posição normal.
- [ ] Mão vazia e mão vazia soltando ki (ki blast/Kamehameha) em 1ª pessoa: o braço aparece como na 1.7.21.
- [ ] 📸 As 8 raças (Saiyajin, Terráqueo, Namekuseijin, Majin, Freeza, Bio-Androide, Demônio, Glind) e a fusão, em 1ª pessoa com a mão vazia e com mapa: braço com a pele/roupa certa.
- [ ] Controle: em 3ª pessoa, raças, cabelos, transformações e montaria continuam iguais à 1.7.21.

## 14. Correções do teste de 10/12
Content Log ligado. Mundo **novo** quando o item não disser outra coisa.

### 14a. Listas e menus (Engrenagem)
- [ ] **M1** 📸 Habilidades, Treinamento, Treino físico (flexões) e Treino mental, rolando até o fim: **nenhuma** linha só com o fundo ou só com o "+". O cabeçalho no topo mostra Pontos de habilidade N / Treino xN (também x1) / Séries hoje n/máx / Réplicas hoje n/máx.
- [ ] Clicar na 1ª e na última linha de cada lista: abre a habilidade, o treino, a série ou o chefe certo.
- [ ] Habilidades com um personagem novo sem habilidade: 1 linha com o aviso "Você ainda não aprendeu…". Com habilidades: o "+" só nas que ainda sobem.
- [ ] **J2** Com qualquer menu do DU aberto (inclusive NPC, loja e Shenlong), o HUD do addon (barras e HUD de treino) **não** aparece atrás, e o **mundo continua visível** ao fundo (não preto). Ao fechar, o HUD volta.
- [ ] 📜 Nenhum "unsolvable layout" nem erro de UI ao abrir essas telas.

### 14b. Treino mental (Engrenagem + Bússola + Aquarela)
- [ ] 📸 **Escolha da dificuldade**, nos dois casos: com o Começar à vista **e** com a réplica já vencida hoje (os dois Começar vazios). Título MEMÓRIA/DESAFIO, "Nível", "1ª vitória" e a recompensa visíveis, sem nada cortado nem por cima.
- [ ] Recompensa da 1ª vitória já ganha: ✓ verde e texto apagado; ainda não ganha: ícone de pontos dourado.
- [ ] 📸 A descrição aparece **inteira** (até 4 linhas), incluindo "Memória: o chefe no nível que tinha na missão. Desafio: o chefe no seu nível × 1,1 (cresce com você)", no PC e no celular. Os cartões não cortam.
- [ ] O rótulo agora é **"Repetidas hoje"**. Vencer pela 1ª vez numa dificuldade: a mensagem diz que não conta e o contador fica 0/3. Vencer de novo um chefe já vencido antes (em outro dia): 1/3.
- [ ] 📸 HUD do treino: o **Tempo** aparece já na contagem e desce; o Modo mostra "Memória" ou "Desafio" limpo, sem letras por cima; **nenhuma** barra do chefe na contagem, e ela aparece cheia quando a réplica nasce.
- [ ] Fazer as flexões **antes** e depois o mental: nenhum valor das flexões (0/20, 0/3) no HUD do mental.
- [ ] Partículas: com um chefe grande (Yakon, Dabura ou Botamo) e um normal (Raditz): a aura e o anel de entrada e saída do tamanho de cada chefe. 📜 Nenhum "unknown variable 'variable.radius'/'variable.height'".

### 14c. Concentração e flexões (Engrenagem + Bússola)
- [ ] 📸 **Concentração:** o painel mostra Pontos, Prêmio n/máx, Chances n/máx, Combo xN e Tempo em segundos. O Tempo desce 1 por segundo sem pular; acertar um orbe muda pontos/combo/prêmio em até ~1,5 s.
- [ ] Terminar a Concentração e começar de novo: nenhum número da vez anterior aparece.
- [ ] **Flexões:** série de 20 agachando. Cada descer e subir conta. Durante a série, andar, pular e montar não funcionam (no celular o joystick some enquanto durar a série; é esperado). Ao terminar ou cancelar, tudo volta. O HUD mostra repetições, séries e AFK ("–" longe do limite).
- [ ] Sair do mundo no meio das flexões e voltar: você anda normal.
- [ ] Depois de fazer os três treinos, jogar 10 min: vida, ki e zeni respondem sem atraso, e o HUD de treino não mostra número nenhum.
- [ ] 👥 Se der: 2 jogadores treinando ao mesmo tempo, cada um vê só os próprios valores.

### 14d. Estruturas (Marco)
- [ ] 📜 Mundo novo (2 seeds diferentes): em ~2 min, `[Landmarks] <marco>: planned at X … Z … (biome N% of the probes)` para piccolo_house, red_ribbon_tower, martial_arts_tournament, capsule_corp e yamcha_house. N ≥ 85 na Cápsula e no Torneio. Anote quantos ainda dizem "using the biome border" (o esperado é nenhum ou quase nenhum).
- [ ] `/scriptevent dbe:landmarks`: anote a linha "biome searches this session: N, average X ms, max Y ms; probes: …". Diga se o jogo travou nesses 2 primeiros minutos.
- [ ] 📸 **Torre Red Ribbon em terra firme**, sem água em cima do piso nem algas em volta. 📜 "garrison: 2/2", sem "no standing room".
- [ ] 📸 Cápsula e Torneio inteiros, em planície. Em chão irregular: **rampa no lado baixo** (até 8 blocos, descendo 1 por bloco, com grama em cima), contínua, sem buraco entre trechos; no lado alto, corte reto. 📜 "capsule_corp: skirt done (12 strip(s))" e "martial_arts_tournament: skirt done (8 strip(s))", sem "capacity exceeded". Se aparecer "skirt not finished", fique perto por mais de 30 s: deve virar "skirt done".
- [ ] Água, árvores e baús perto da borda ficam intactos.
- [ ] Piccolo e Yamcha colocados em terra.
- [ ] 📜 Se aparecer "area not loaded in time (n/3), drawing another one", anote (não conta como recusa).
- [ ] **Cópia do mundo de 10/12:** a Torre Red Ribbon que nasceu no oceano **continua lá** (estrutura colocada não muda) e os guardas dela continuam sem lugar. Cápsula e Torneio ainda não colocados passam a ser colocados em terra. Yamcha e Base do Freeza seguem com a guarnição.
- [ ] Mundo da 1.7.21 com a Cápsula ou o Torneio já colocados: nada muda em volta deles (nenhuma rampa nova).

### 14e. Guardas Battle Jacket (Aquarela)
- [ ] 🎥 Com um Battle Jacket **novo** (`/summon dbe:battle_jacket` ou a guarnição de um mundo novo): ele carrega o ki (animação de carga) e solta a rajada **vermelha**; perto do alvo, dá o dash com a animação estável.
- [ ] Mundo antigo: os Battle Jackets que já existiam continuam sem carga e sem dash até morrerem e a guarnição trazer outros (30 min de jogo). É o esperado.
- [ ] 📜 Nenhum erro de skill ou de cor de ki ao nascer um Battle Jacket.

### 14f. Viagem ao Futuro (Bússola, escolha de 10/12)
- [ ] Mundo sem o Futuro preparado: pedir a viagem e ficar parado. "Primeira viagem ao Futuro…" uma vez e a % sobe até viajar.
- [ ] Outro mundo: pedir a viagem e andar ~2 blocos: continua esperando. Andar ~4 blocos: **1** mensagem de cancelamento. Pedir de novo: a % continua de onde estava, sem "Primeira viagem…" de novo, e no fim **1** "O Futuro está pronto! Partindo…".
- [ ] Pular ou voar para cima no lugar não cancela. Um golpe forte ou correnteza que te tire mais de 3 blocos cancela (é o esperado).
- [ ] Controle: outra viagem com espera (Namek, Planeta do Bills ou espaço): andar ~10 blocos não cancela.

## Pendências e limitações
- Nenhum item foi executado no Minecraft. Só revisão de código e testes automáticos.
- Item 3a: retirado; o "%" já apareceu certo na viagem de verdade em 10/12.
- 14b: o título e o "Nível" que sumiam na escolha da dificuldade têm uma correção ainda em hipótese (camada do cartão); só o jogo confirma.
- 14d: no mundo de 10/12, a Torre submersa não é recolocada. Para vê-la em terra, use um mundo novo.
- Item 2: a tela de confirmação do treino mental depois da vitória (`treinomental-4.png`) não mudou nesta versão. Ela está no roteiro para confirmar o defeito com o log.
- Item 4 (N1): em 4 chunks, pode sobrar uma faixa fina de borda. Se aparecer, o fim da névoa desce para ~50 blocos.
- Item 8: só diagnóstico. A correção do bioma depende da aprovação do usuário.
- Fora deste roteiro (sem mudança, esperando decisão): Trunks SSJ3.
