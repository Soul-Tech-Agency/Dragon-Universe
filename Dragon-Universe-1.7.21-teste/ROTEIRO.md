# 1.7.21: roteiro de teste no Minecraft (Sentinela)

Base: integration/1.7.21 @ d9ea94f, mais as entregas da Engrenagem, Aquarela, Bússola e Marco.
Plano aprovado em 05/12, com duas exceções:
- SSJ3 do Vegeta e do Trunks volta ao visual de antes de 32bf9a3.
- Planeta do Bills volta à árvore central, com Bills e Whis do lado de fora, sem o palácio.

Nada deste roteiro foi executado. Todos os itens estão pendentes até o teste no jogo.

## Como usar
- 📜 marca o que se confere no Content Log (Configurações → Criador → Content Log: ligado; arquivo `ContentLog*.txt`).
- 📸 marca o que precisa de print. 🎥 marca o que precisa de vídeo curto.
- 🐞 marca o que só roda com o **pacote de depuração**, sempre numa **cópia** do mundo.
- Use um **mundo novo**, salvo quando o item disser outra coisa.
- Antes de instalar:
  - remova a 1.7.20 do Minecraft (a versão muda, mas o jogo pode manter pacotes antigos em cache);
  - confira o SHA-256 do `.mcaddon` com o que o Coordenador mandar.
- No fim, mande os prints, os vídeos, os `ContentLog*.txt` e a lista de itens marcados `[x]`, `[ ]` ou `[!]` (com defeito).

## 0. Carga do pacote
- [ ] Abrir um mundo novo com o pacote normal: o jogo não mostra "Falha ao carregar pelo menos um pacote".
- [ ] 📜 Nenhuma linha `[Timing]` no log durante todo o teste (o log de tempo de viagem agora fica só no pacote de depuração).
- [ ] 🐞 Com o pacote de depuração: uma viagem gera as linhas `[Timing]` normalmente.
- [ ] 📜 Ao fim do teste, procurar `[error]` no log. Cada linha que aparecer vai para o relatório, com a hora.

## 1. Menus: textos visíveis (Engrenagem, item 1)
Faça 1a, 1b e 1c no PC com a interface no tamanho normal. As outras resoluções ficam para o 1d.

### 1a. Telas com texto
- [ ] 📸 Menu → **Estatísticas**:
  - os 5 atributos com nome e valor;
  - o botão "Informações" com texto;
  - x1, x10 e x100, os 3 com texto e só o ativo aceso;
  - "Neutro" com texto.
- [ ] 📸 **Habilidades**: cada linha tem ícone, nome e nível ou "Aprendida".
- [ ] 📸 **Missões**, **Treinamento**, **Conquistas** e **Transformações**: um print de cada, linhas com ícone e texto.
- [ ] 📸 **Seleção de raça**:
  - os blocos de raça aparecem com nome, e o nome da raça ativa aparece **uma vez só**, sem duplicar;
  - "Aleatório" e "Confirmar" têm texto.
- [ ] 📸 **Loja** e o diálogo de um NPC (ex.: Senhor Kaioh): botões com texto.
- [ ] Em cada tela acima, clicar num botão faz a ação daquele botão (ex.: x10 passa a ser o aceso).
- [ ] 📜 Nenhum `[UI][error]` no log.

### 1b. Atalho ⚡ Transformações em Habilidades (decisão 9)
- [ ] 📸 A tela de Habilidades **não** tem mais o botão ⚡ Transformações.
- [ ] A aba Transformações da barra lateral continua abrindo a tela de Transformações.
- [ ] As habilidades continuam na mesma ordem: clicar na 1ª e na última abre a habilidade certa.

### 1c. Seleção de raça: ícone e caixas de bônus (decisão 8)
- [ ] 📸 O quadrado amarelo no topo mostra o ícone da raça selecionada, não fica vazio.
- [ ] Trocar a raça na lista: o ícone muda junto.
- [ ] Uma raça com menos de 3 bônus não mostra caixas vazias, e as caixas que restam não se sobrepõem.
- [ ] Uma raça com 3 bônus mostra as 3.

### 1d. Resoluções de PC (decisão 10)
Para cada um dos 3 casos, abra **Estatísticas**, **Habilidades** e **Seleção de raça**:
- [ ] 📸 1080p com escala de interface 3.
- [ ] 📸 1080p com escala de interface 4.
- [ ] 📸 Janela de 1280×720.
- [ ] Esperado nos 3 casos: o menu cabe na tela, nada cortado nas bordas, o texto legível e os botões clicáveis.
- [ ] (Se tiver celular) 📸 uma tela no celular: o layout de celular continua igual ao da 1.7.20.

## 2. Treino mental: recompensa e log (Engrenagem, item 6)
- [ ] Abrir qualquer menu e depois Treino → Mental → um chefe já derrotado na campanha.
- [ ] 📸 "Recompensa da 1ª vitória" mostra ícone e texto nos dois cartões (Memória e Desafio).
- [ ] Vencer a Memória uma vez e voltar à confirmação: 📸 a recompensa da Memória mostra ✓ e fica apagada; a do Desafio continua normal.
- [ ] 📜 Nenhuma linha `Unknown property [collection_index]` (na 1.7.20 eram 1.120).

## 3. Carregamento do Futuro e das outras viagens (Bússola, item 2 e decisão 1)
### 3a. Futuro, 1ª viagem num mundo novo
- [ ] Viajar ao Futuro e ficar parado na chegada.
- [ ] 🎥 O progresso aparece **na barra de ação, no alto da tela, à esquerda** como uma porcentagem só (ex.: `Preparando o Futuro… 42% — fique parado no local de origem`, com o símbolo %), sem o nome da etapa.
- [ ] A porcentagem só sobe e chega a 100%. Não aparece `0/0` nem um 0% parado no começo.
- [ ] O chat recebe só 2 linhas: "começou" e "está pronto". Nenhuma linha com coordenadas. 📸 do chat no fim.
- [ ] Andar durante a espera: a mensagem de cancelamento aparece **uma vez**.
- [ ] 2ª viagem ao Futuro: chega direto, sem progresso.

### 3b. Outras viagens (mesma regra)
Em cada destino abaixo: progresso em % na barra de ação, e no chat só "começou" e "está pronto":
- [ ] Namek.
- [ ] Inferno.
- [ ] Um planeta do espaço (ex.: Planeta do Freeza).
- [ ] Planeta Kaioshin.
- [ ] Planeta do Bills.
- [ ] Torneio do Poder.

### 3c. Erros continuam no chat
- [ ] Se uma viagem falhar (ex.: cancelar andando), a mensagem de erro ou de cancelamento continua no chat, não só na barra de ação.

### 3d. Textos antigos (decisão 1)
- [ ] Nas 3 línguas (pt, en, es), nenhuma mensagem de progresso aparece como chave crua (ex.: `dbe.travel.…`). Isso indica que nada ainda usa os 5 textos que foram apagados.

## 4. Cabelos SSJ3: Vegeta, Trunks, Goku, Gohan e Broly (Aquarela, decisões do usuário)
Esperado: o mesmo cabelo **curto** de antes de 32bf9a3 (1.7.19), não a juba comprida da 1.7.20 nem a prancha nova.
- [ ] 📸 Vegeta SSJ3, em 3ª pessoa, de frente e de costas: cabelo curto, como na 1.7.19.
- [ ] 📸 Trunks SSJ3, de frente e de costas: cabelo curto, como na 1.7.19.
- [ ] 📸 Trunks SSJ3: os espetos aparecem em dois tons de dourado, como no Vegeta (não só a franja). Conferir também com o cabelo em tom de cinza (grayscale), se usar.
- [ ] 📸 Vegeta **Beast**: continua com o visual que tinha na 1.7.20, sem quebrar e sem cabelo sumido.
- [ ] 📸 Trunks Beast: sem mudança.
- [ ] 📸 Trunks SSJ3: a franja da testa no mesmo dourado de dois tons dos espetos (sem laranja listrado).
- [ ] 📸 Goku SSJ3, Gohan jovem SSJ3 e Gohan adulto SSJ3 (escolha de 07/12): formato da 1.7.14–1.7.16, **sem** a juba comprida, na cor dourada atual. De frente, de lado e de costas, parado e correndo.
- [ ] 📸 Broly SSJ3 (escolha de 07/12): mesmo formato de antes, agora no dourado do Goku, sem o tom pálido/creme. Diga se os espetos que abrem para os lados e para cima incomodam.
- [ ] Prévia na tela Transformações e no inventário: o mesmo cabelo da 3ª pessoa.
- [ ] 📜 Nenhum erro de geometria (`geometry.du_dmz_…`) no log.

## 5. Oozaru na prévia (Aquarela, item 3b e decisão 7)
- [ ] 📸 Estatísticas em Oozaru: o modelo aparece inteiro dentro do quadro, sem corte embaixo.
- [ ] 📸 Inventário (paperdoll) em Oozaru: o modelo inteiro, sem vazar do quadro.
- [ ] O Oozaru fica **um pouco maior** que o personagem normal na prévia, e não gigante.
- [ ] 📸 Personagem normal (sem Oozaru) nas mesmas duas telas: igual à 1.7.20, sem subir nem encolher.
- [ ] 3ª pessoa em Oozaru: tamanho igual ao da 1.7.20 (a correção vale só para as prévias).

## 6. Neblina da arena do Torneio do Poder (Aquarela + Marco, item 4 e decisão 4)
- [ ] 📸 Entrar na arena de dia e olhar o horizonte: neblina **escura azulada** esconde a borda do chão, e o céu fica quase preto, de espaço.
- [ ] 📸 A mesma coisa de noite.
- [ ] 📸 Repetir com a distância de renderização no mínimo e no máximo: a borda do chão fica escondida nos dois.
- [ ] O chão e os lutadores perto do jogador continuam nítidos, sem neblina na frente.
- [ ] Sair da arena para o Overworld: a neblina **não** fica presa, e o céu volta ao normal.
- [ ] 📜 Procurar `Default biome` e `tournament_of_power` no log e mandar o que aparecer. Só registro, não é aprovação nem reprovação.

## 7. Guardas da Torre Red Ribbon (Marco, item 5 e decisão 3)
- [ ] Mundo novo: achar a torre com `/scriptevent dbe:landmarks`, depois ir até a coordenada.
- [ ] 📜 `[Landmarks] red_ribbon_tower: garrison: 2/2`.
- [ ] 📸 **2 Battle Jackets do lado de fora da porta sul** (a de pistão, a única entrada), um de cada lado, em pé no chão livre.
- [ ] Nenhum guarda dentro de parede ou de bloco, nenhum no corredor e **nenhum no topo**.
- [ ] Atacar um: ele revida, anda, usa o ataque e morre normalmente.
- [ ] Sair do chunk e voltar: continuam 2, sem duplicar.
- [ ] Matar os 2 e ficar por perto: não voltam antes de 30 min de jogo.
- [ ] 📸 Casa do Yamcha: 📜 `yamcha_house: garrison: 2/2`, e os 2 Ladrão-Urso em pé, sem encostar ou entrar na parede (o guarda ajustado).
- [ ] 📜 Se aparecer `missing (no standing room)` em algum marco: mandar o print do lugar e a linha do log.
- [ ] **Mundo vindo da 1.7.20** com a guarnição antiga (3 Battle Jackets), numa **cópia**:
  - Abrir com a 1.7.21 e ir até a torre: os guardas velhos que ainda estiverem vivos continuam lá. Nenhum guarda novo nasce enquanto eles existirem (as tags `dbe_garrison:red_ribbon_tower:0` e `:1` dos vivos contam no lote).
  - 📸 contar os guardas: o total nunca passa de 3 velhos, e nunca há velho e novo no mesmo índice.
  - Afastar-se a mais de 64 blocos sem ser alvo deles, e voltar: os velhos somem (despawn), e então nascem os 2 novos na porta sul. 📜 `garrison: 2/2`.
  - O guarda velho do topo (índice 2) não volta: o lote passa a ter só os índices 0 e 1.
  - Sair e voltar mais 2 vezes: continuam 2, sem duplicar.

## 8. Battle Jacket: erros de Molang e dash (Aquarela, item 7 e decisão 2)
- [ ] Ficar 2 minutos perto dos guardas da torre, com eles ativos.
- [ ] 📜 Nenhum `[Molang][error]` de `battle_jacket` (na 1.7.20: `variable.charging_attack` 130 mil vezes e `variable.is_dashing` 54).
- [ ] 🎥 O guarda carrega um ataque de ki: a animação de carga aparece.
- [ ] 🎥 O guarda corre (dash): a animação fica estável, sem piscar entre andar e dash.
- [ ] O guarda anda: animação normal.
- [ ] (Comparação, se der) A queda de FPS perto da torre, que existia na 1.7.20, não acontece. Comparar no mesmo aparelho, no mesmo lugar e com o mesmo render.

## 9. Planeta do Bills: árvore central, Bills e Whis do lado de fora (Marco, exceção do usuário)
### 9a. Mundo novo
- [ ] 📸 Viajar ao Planeta do Bills: a ilha tem a **árvore central** e **não** tem o palácio.
- [ ] 📸 Bills e Whis estão do **lado de fora**, perto da árvore (no chão livre, não dentro de bloco), e o diálogo abre.
- [ ] A chegada (o arco de mangue da saída) funciona, e a viagem de volta funciona.
- [ ] Almofadas e peixes no lugar, sem duplicar.
- [ ] Sair e voltar 2 vezes: continua 1 Bills e 1 Whis.

### 9b. Mundos antigos (preservar construções)
Os mundos da 1.7.18 até a 1.7.20 passaram pela migração que tirou a árvore e pôs o palácio (`dbe:bills_planet_version = 2`).
- [ ] Mundo da **1.7.20** (ou 1.7.18/1.7.19), que já tem o palácio, numa **cópia**. Esperado: a migração v3 tira o palácio e devolve a árvore.
  - 📸 antes (na 1.7.20) e depois (na 1.7.21), do mesmo ângulo.
  - A árvore volta inteira, e não sobra peça do palácio (escada, praça, terraço, lago, moldura do teto, placa).
  - Bills e Whis aparecem do lado de fora, 1 de cada.
  - **Construção do jogador:** antes de atualizar, colocar alguns blocos seus perto do palácio e um baú com itens em cima da praça. Depois da migração, eles continuam lá. Se a migração parar por risco, o log diz por quê, e nada fica cortado pela metade.
  - **Idempotente:** sair e reabrir o mundo 2 vezes. A árvore não é refeita por cima, nada duplica, e a migração não roda de novo (📜 a linha de migração aparece só na 1ª abertura).
  - **Interrompida:** sair do mundo no meio da migração (logo ao chegar no planeta) e reabrir. Ela termina sem peça duplicada nem buraco.
- [ ] Mundo da 1.7.20 em que o jogador **nunca** foi ao Planeta do Bills: a 1ª viagem já gera a árvore direto, sem o palácio aparecer antes.
- [ ] Mundo da **1.7.17 ou anterior**, que nunca recebeu o palácio (numa cópia, se tiver um): a árvore continua inteira e o palácio **não** aparece.
- [ ] 📜 Mandar as linhas `[Bills]`, `[Landmarks]` ou de migração que aparecerem.

## 10. Bioma do espaço e do Kaioshin ao reabrir o mundo (Marco, teste de diagnóstico)
Não há correção nesta versão. O teste serve só para descobrir a causa. Os passos são os que eu propus; ajustar com os itens a, b e c do Marco se a redação dele for diferente.
- [ ] **a)** No Planeta do Bills: salvar e sair do mundo **parado dentro dele**, e reabrir o mundo.
  - 📸 do céu e da água logo ao entrar e de novo depois de 30 s.
  - 📜 procurar `Default biome 'dbe:space' for dimension 'dbe:bills_planet' was not found` e anotar a hora.
- [ ] **b)** No Planeta Kaioshin: o mesmo passo.
  - 📜 procurar `Default biome 'dbe:kai' … was not found`.
- [ ] **c)** Controle: com o jogador em **Namek** e depois na **arena do Torneio do Poder**, salvar, sair e reabrir.
  - 📜 anotar se aparece `Default biome` para essas dimensões.
  - 📸 do céu.
- [ ] **d)** Controle por viagem: sair do Overworld para o Planeta do Bills e para o Kaioshin.
  - 📜 o aviso não deve aparecer, como já foi visto na 1.7.20.
- [ ] Hipóteses ainda em aberto, a confirmar:
  - a ordem de carga do jogo ao abrir o mundo já dentro da dimensão;
  - o `format_version` 1.26.4 dos arquivos `space.biome.json` e `kaioshin.biome.json` (o vanilla da 26.60 usa 1.26.0).
  - Se a, b ou c reproduzirem o aviso, o Marco prepara um pacote de depuração com o format 1.26.0 e repetimos **a** e **b**. Esse pacote é só de teste, numa cópia do mundo.

## 11. Já aprovados que entram na 1.7.21 (do teste da 1.7.20)
- [ ] Barra lateral (bbe8167):
  - Majin com a Absorção selecionada no último slot troca para Saiyajin sem sair do mundo: o slot some, e a seleção fica num slot válido.
  - A troca de slot (swing no slot 6) circula só pelas técnicas que existem.
  - Sem nenhuma técnica: a barra fica vazia, sem índice.
- [ ] Os itens da 1.7.20 que ainda não foram testados seguem no roteiro da 1.7.20 (Parte 2: troca de raça e limpeza da Absorção).

## Pendências e limitações
- Nenhum item foi executado no Minecraft. Revisão só de código e de log.
- Itens 7 e 9b (mundos vindos da 1.7.20): o esperado segue as regras do Coordenador de 06/12 (guardas velhos somem por despawn antes dos novos; palácio volta a árvore pela migração v3, segura e idempotente).
- Item 10: diagnóstico. A correção do bioma fica fora da 1.7.21 e precisa da aprovação do usuário.
- Itens 3b e 9a dependem das entregas da Bússola e do Marco que ainda estão em andamento. Se a lista de destinos mudar, eu atualizo.
