# Dragon Universe 1.7.21: pacote de teste

**Candidata para teste controlado. Ainda não foi testada no Minecraft e não deve ser distribuída.**

| Item | Valor |
|---|---|
| Arquivo normal | `Dragon-Universe-1.7.21.mcaddon` (21.968.785 bytes, 3271 arquivos): **use este para jogar e testar** |
| Arquivo de depuração | `Dragon-Universe-1.7.21-depuracao.mcaddon`: igual ao normal, mas com `DEBUG_PERF`, `DEBUG_DAMAGE` e o log de tempo das viagens (`DU_TRAVEL_TIMING`) ligados. Use **só** nos itens 🐞 do roteiro |
| SHA-256 | em `Dragon-Universe-1.7.21.sha256` (normal `269a08e3…4181`, depuração `88f81659…de88`) |
| Fonte | branch `integration/1.7.21` |
| Alvo | Minecraft Bedrock 26.60, PC (Windows) e Android |
| Versão dos packs | BP e RP `[1,7,21]`, `min_engine_version` `[1,26,50]`, UUIDs iguais aos da 1.7.11 |

Os dois arquivos têm a mesma versão. **Instale um de cada vez**: remova um antes de instalar o outro.

## O que mudou em relação à 1.7.20 (teste de 04/12)

**Menus**
- **Textos invisíveis corrigidos** em Estatísticas, Habilidades, Transformações, Missões, Treinamento, Conquistas e na seleção de raça. A causa era uma forma de regra de mostrar/esconder texto ("não dentro de não") que o Minecraft lê errado; ela entrou na 1.7.20. Uma checagem automática nova barra essa forma.
- O nome da raça não sai mais duplicado; x1/x10/x100, Informações, Aleatório e ✓ voltam a ter texto.
- Habilidades e Treino não mostram mais caixas vazias.
- Erro `Unknown property [collection_index]` do treino mental corrigido (1.120 linhas no log da 1.7.20).
- Habilidades sem o atalho ⚡ Transformações (a aba lateral já faz isso).
- Seleção de raça: ícone e nome da raça no cabeçalho; caixas de bônus vazias escondidas.
- Menus se ajustam a telas menores (1080p com escala 3 e 4, janela 1280×720).

**Viagens**
- Carregamento do Futuro: porcentagem no alto da tela, à esquerda (lugar da barra de ação), sempre no mesmo lugar; no chat só "começou" e "pronto". O mesmo nas primeiras viagens a Namek, Inferno e planetas. O texto das missões não apaga a porcentagem.
- O log de tempo das viagens saiu do pacote normal. O empacotador agora se recusa a gerar o pacote normal com qualquer opção de depuração ligada.

**Visual**
- SSJ3 do Vegeta e do Trunks **de volta ao cabelo curto e dourado de antes** (como na 1.7.17), diferente do Goku e do Gohan (decisão de 05/12). O Trunks ganhou nos espetos e na franja o mesmo sombreado de dois tons de dourado do Vegeta (pedidos de 06/12).
- SSJ3 do Goku e dos dois Gohan de volta ao formato da 1.7.14–1.7.16, com o dourado atual. Broly SSJ3 com o mesmo formato, agora no mesmo dourado, sem o tom pálido (escolha de 07/12).
- Oozaru e Golden Oozaru inteiros dentro da prévia do inventário e das Estatísticas, um pouco maiores que o personagem normal.
- Arena do Torneio do Poder com neblina azul-escura em distância fixa: a borda do chão some e o céu fica quase preto.

**Mundo**
- Torre Red Ribbon: **2 guardas do lado de fora da porta**, um de cada lado; nenhum dentro da parede nem no topo. O espaço para nascer agora é conferido pelo tamanho real de cada mob. Casa do Yamcha: guarda que encostava na fornalha foi movido.
- **Planeta do Bills de volta à árvore central, sem o palácio**, com Bills e Whis do lado de fora, na grama sob a árvore (decisão de 05/12). Mundos de teste que já tinham o palácio voltam para a árvore sozinhos; blocos postos por você ficam.
- Battle Jacket sem os 130 mil erros de Molang por sessão (360 por segundo perto da torre); o dash ficou estável.

**Já aprovado antes**
- Ícone velho na barra lateral depois de trocar de raça não sobra mais.

## Riscos aceitos e pontos de atenção
- Continuam os da 1.7.20: terreno de planetas e do Kaioshin mais lento, base do Freeza em até ~18 s, 1ª viagem ao Futuro com espera de alguns minutos, ida e volta pelo Star Navigator em menos de 10 s chega a pé.
- Neblina da arena: com distância de renderização abaixo de ~9 chunks o chão pode acabar antes de a neblina cobrir tudo (discreto, porque o céu é da mesma cor).
- Oozaru na prévia: a altura foi calculada pelos seus prints e pode precisar de ajuste fino.
- Guardas da Red Ribbon ficam sobre o terreno natural: em chão muito irregular podem não nascer (o log mostra `missing (no standing room)`; mande print).
- Mundo vindo da 1.7.20: os Battle Jackets antigos ficam até sumirem sozinhos (longe de você); só então nascem os 2 novos. O do topo não volta.
- Planeta do Bills: num pedaço pequeno da ilha, um corte quase total da árvore feito pelo jogador numa versão antiga faz a árvore voltar ali. Pode sobrar um pouco de água escorrendo do lago do palácio; ela seca sozinha.
- Telas 1280×720: nomes de raça longos ("Frost Demon") podem cortar a ponta.
- Arquivos do palácio do Bills continuam no projeto, sem uso (não foram apagados).

## Ainda não resolvido / a confirmar no teste
- **Bioma do espaço/Kaioshin ao reabrir o mundo dentro da dimensão:** o log da 1.7.20 mostrou que, nesse caso, o jogo usa o bioma de oceano. A causa ainda não foi confirmada; a seção 10 do roteiro tem o teste. A correção vem depois, com sua aprovação.
- **Cápsula 991, locutor do Torneio, engenheiros da Corporação Cápsula:** continuam como na 1.7.20 (não foram alcançados no teste).

## Como testar sem arriscar mundos
1. **Faça backup externo** dos mundos importantes. Não teste no mundo principal.
2. **Mundo salvo: teste sempre numa cópia.** **Não abra numa versão anterior um mundo que já passou pela 1.7.21.**
3. Ligue o Content Log em Configurações → Criador: **Content Log File** e **Content Log GUI**.
4. Remova o pacote 1.7.20 e instale o **normal** da 1.7.21.
5. Crie um **mundo novo** com os dois packs (BP e RP) e o experimento **Beta APIs** ligado. Para os itens de guardas e do Planeta do Bills, use também uma **cópia** de um mundo da 1.7.20.
6. Siga o `ROTEIRO.md`. No fim, mande os prints, os vídeos e os arquivos `ContentLog*.txt`.
7. Para os itens 🐞, troque pelo pacote **de depuração** numa cópia do mundo.
