# Roteiro de teste da 1.7.21: área da Bússola (rascunho)

Progresso das viagens e barra lateral de técnicas. Marque cada item depois de ver no jogo; quando algo falhar, anote o
que aconteceu e, se der, mande um print.

## 1. Progresso das viagens (actionbar)

- [ ] Mundo novo, primeira viagem ao Futuro: no chat aparece só 1 linha no começo ("Primeira viagem ao Futuro…").
  No alto da tela, à esquerda (lugar da barra de ação), aparece "Preparando o Futuro… N% — fique parado no local de origem", atualizando no mesmo
  lugar, e a porcentagem só sobe (nada de "0/0" nem coordenadas).
- [ ] Ao terminar: 1 linha no chat ("O Futuro está pronto! Partindo…") e você chega em chão firme, com a cidade.
- [ ] Sair do lugar durante a espera: a mensagem de espera cancelada continua no chat.
- [ ] Segunda viagem ao Futuro: nenhuma dessas mensagens.
- [ ] Primeira viagem a Namek, ao Inferno e a um planeta do Star Navigator (área ainda não gerada): se a preparação
  demorar, aparece "Preparando o local de chegada… N%" no alto da tela, à esquerda, nunca no chat.
- [ ] Em espanhol e em inglês os textos aparecem traduzidos (nenhum "dbe.future…" na tela).

## 2. Log de tempo de viagem

- [ ] Pacote normal: viajar para um planeta e para o Kaioshin; o Content Log não tem nenhuma linha "[Timing]".
- [ ] Pacote de depuração (-debug.mcaddon): a mesma viagem escreve as linhas "[Timing]" e a sonda (/scriptevent dbe:perf
  start) funciona.

## 3. Barra lateral de técnicas (bbe8167)

- [ ] Majin com a Absorção selecionada como último slot troca para Saiyajin sem sair do mundo: o slot da Absorção some
  da barra e a seleção fica num slot que existe.
