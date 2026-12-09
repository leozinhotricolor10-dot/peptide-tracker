# Auditoria do MVP (07/11/2026)

Revisão do código inteiro + jornada completa no navegador (Chrome, 390×844, 360×640, 768 e 1280 de largura),
no build de produção servido **como no GitHub Pages**, na subpasta `/peptide-tracker/` (`npm run pages`).
Cada correção tem teste automático (`npm test`, arquivos `src/**/auditoria.test.ts`) ou passo no teste de
ponta a ponta (`npm run e2e`, arquivo `e2e/fumaca.mjs`). Onde só deu para conferir no navegador, está dito.

**Resultado:** 23 achados corrigidos (6 altos, 8 médios, 9 baixos). Rodada final completa sem achados novos.

## Achados e correções

| # | Gravidade | Achado | Correção | Coberto por |
|---|---|---|---|---|
| A01 | Alta | Pausar e depois retomar um protocolo fazia os dias da pausa aparecerem no histórico como "nenhuma feita" | Pausas terminadas ficam guardadas (`pausas`) e esses dias não geram dose | `dominio/auditoria.test.ts` A01, `dados/auditoria.test.ts` A01 |
| A02 | Alta | Mudar o horário de um protocolo "apagava" do calendário as doses já feitas nos dias anteriores | Dia passado conta qualquer dose feita daquela linha naquele dia (`resumoDoDia`) | A02 |
| A04 | Alta | Dose "1.000" era lida como 1 (mil vezes menor), sem aviso | Número ambíguo é recusado com explicação ("use vírgula para decimais…"); `1e3`, `1,2,3` etc. também | A04 + e2e passo 4 |
| A08 | Alta | Backup corrompido, editado ou malicioso entrava no banco e podia deixar o app em tela branca para sempre | Cada registro é reconstruído só com campos conhecidos e tipos conferidos (`dados/validar.ts`); ids repetidos, datas/horas inválidas, foto que não é base64 recusam o arquivo inteiro; configs perigosas (ex.: aceite) são ignoradas; limite de 300 MB | A08 + navegador (arquivo corrompido mostra erro e nada muda) |
| A10 | Alta | Na subpasta do GitHub Pages: F5 e links internos dariam 404; manifest com `start_url`/`scope` = `/`; ícone e link da notificação apontando para a raiz do site; o service worker podia focar janelas de outros sites do mesmo `github.io` | `base` do Vite (`BASE_PATH`, padrão `/peptide-tracker/`), rotas com `#` (HashRouter), manifest/escopo da subpasta, `404.html` e conversão de `/peptide-tracker/estoque` para `#/estoque`, SW só usa janelas do próprio app | e2e passos 1, 6, 7, 9 |
| A11 | Alta | Qualquer erro ao desenhar uma tela (ex.: navegador bloqueando o armazenamento) virava tela branca | Tela "Algo deu errado" com Recarregar; aviso "Algo não deu certo" para falhas ao salvar que antes eram silenciosas | e2e passo 8 (sem tela branca); armazenamento bloqueado conferido só por revisão |
| A03 | Média | Protocolo cuja data de fim passou continuava "Ativo" na lista e nos lembretes | Passa a "Concluído" ("Terminou em…"), e dá para editar a duração para continuar | A03 |
| A06 | Média | Foto: rotação da câmera ignorada em alguns aparelhos; depois de um erro, escolher a mesma foto não fazia nada; foto gigante podia travar; erro ao guardar sem aviso | Abre com orientação da câmera e cai para `<img>` se preciso; limpa o campo; limite de 40 MB; mensagens de erro separadas | A06 + navegador (arquivo que não é imagem, foto 3000×2000 vira 1280×853) |
| A07 | Média | Não dava para apagar um protocolo criado por engano | "Apagar protocolo" no menu ⋯, apaga linhas e registros dele; frascos e substâncias ficam | A07 |
| A09 | Média | Restaurar com o aparelho sem espaço dava mensagem genérica | Mensagem específica (liberar espaço ou usar backup sem fotos) | A09 |
| A14 | Média | Abrir frasco, reconstituição, medição ou blend que não existe deixava "Carregando…" para sempre | Tela "não encontrado" com voltar | e2e passo 8 + navegador |
| A15 | Média | A folha "Registrar dose" ficava aberta por cima de outra tela ao usar o voltar do celular | Fecha ao mudar de tela | navegador |
| A16 | Média | Registro de dose aceitava horário no futuro; toque duplo podia salvar duas vezes (dose, frasco, blend, substância) | Bloqueio de horário futuro e de toque duplo | navegador |
| A17 | Média | Exportar backup sem tratamento de erro (sem aviso se falhar) | Aviso com sugestão de exportar sem fotos | revisão |
| A12 | Baixa | Depois de restaurar, o app dizia "Ainda sem backup" | Conta a data do arquivo como último backup | A12 |
| A13 | Baixa | Estoque mostrava "GLOW 70 mg · 70 mg" | Não repete a quantidade quando o nome já tem | A13 |
| A18 | Baixa | Erro de importação repetia "Nenhum dado seu foi alterado." | Texto único | navegador |
| A19 | Baixa | Estoque dizia "registros em UI" também para doses em mL antes de reconstituir | Texto correto | revisão |
| A20 | Baixa | Medição com data futura e "usar até" antes da data da mistura eram aceitas | Validação com mensagem | navegador (medição) / revisão |
| A21 | Baixa | Protocolo ou medida inexistente: tela sem título nem botão voltar | Mesma tela "não encontrado" | e2e passo 8 |
| A22 | Baixa | Diferenças com o desenho: Estoque (linha "Restante", destaque de alerta, datas "28/out"), Protocolos (barra de progresso, dose à direita; contagem nas abas apertava em 360 px), Backup (linha do tamanho, quadro de aviso, "O arquivo não abre?"), Peso (unidade e selo da variação) | Ajustado | navegador (comparação lado a lado) |
| A23 | Baixa | `npm ci` com aviso de pacote depreciado (`glob@11`) e 2 vulnerabilidades moderadas na ferramenta de build | `overrides` para `glob@14.0.4` | `npm ci` sem aviso |
| A24 | Baixa | Comentários e relatórios dentro de `app/` citavam documentos internos e o nome de outro negócio do dono | Removidos; mapa de telas e teste antigo foram para `docs/` (privado) | busca no código |

## Rodada de 09/11/2026 (teste do dono no celular)

| # | Gravidade | Achado | Correção | Coberto por |
|---|---|---|---|---|
| A25 | Alta | Depois de salvar um protocolo novo, o voltar/fechar reabria os passos do cadastro; insistindo no voltar/X, a tela ficava em "Carregando…" para sempre. Causa: cada passo entrava no histórico (push) e só o último era trocado pelo detalhe; um passo aberto sem rascunho criava um cadastro novo escondido; e, quando o voltar caía em outra entrada da mesma rota, a tela reaproveitada lembrava que "tinha rascunho ao abrir" e ficava esperando sem saída | Os passos trocam de tela com `replace` (o cadastro ocupa uma entrada só); salvar/descartar marca o rascunho como fechado (`rascunho.fechar`) em vez de apagá-lo no meio da troca; todo passo sem cadastro em andamento sai para a lista (ou para o protocolo salvo), com teto de tempo; editar volta para o detalhe já aberto, sem duplicar | `telas/rascunho.test.ts` + e2e passos 7 e 8 (voltar, avançar, F5, link antigo `#/novo/dose`, X) |
| A26 | Média | "Voltar"/"Fechar" (`nav(-1)`) não fazia nada quando a tela era a primeira aberta (link direto, aba nova) | `useVoltar`: volta pelo histórico se houver tela anterior do app, senão vai para uma tela segura (Hoje, Estoque, Peso…) | `telas/rascunho.test.ts` (`temTelaAnterior`) + navegador |
| A27 | Média | "Carregando…" não tinha teto em nenhuma tela (se o armazenamento travar, gira para sempre) | Depois de 8 s vira "Está demorando mais que o normal" com Recarregar e Ir para Hoje | revisão |
| A28 | Baixa | Restaurar backup em Configurações e salvar a reconstituição empilhavam telas (voltar caía de novo no Backup ou num Estoque repetido); o 1º passo aberto no fim do primeiro acesso sem rascunho dependia de um desvio escondido | Restaurar usa `replace`; reconstituição volta para a tela anterior; o primeiro acesso abre o cadastro por `/novo?saida=/hoje` (sair sem salvar vai para Hoje) | navegador |
| A29 | Baixa | Chip "UI" da unidade tinha 43 px de largura | `min-w-11` em todos os chips | navegador (medição dos alvos no passo 2) |
| A30 | Pedido | Passo 2 sem calculadora: o dono queria informar mg do frasco e água e ver as unidades | Calculadora da seringa no passo 2 (opcional), com as mesmas contas da Reconstituição (`calcularSeringa` em `dominio/calculos.ts`): concentração, unidades exatas, marca mais próxima com a dose que ela dá de verdade, rendimento; blend só volume; UI sem conversão; erros por campo ("1.000", zero, negativo, texto). Interruptor opcional "Guardar este frasco no Estoque" (reconstituído hoje, salvo junto com o protocolo e ligado a ele) | `dominio/seringa.test.ts` + e2e passo 6 (5 mg em 2 mL = 2,5 mg/mL, 250 mcg = 10 unidades, 20 doses; 10 mg em 3 mL = 7,5 unidades → marca 8; frasco aparece no Estoque) |

Conferido nesta rodada, no build servido como no Pages (390×844): o roteiro do relato (criar → voltar → X → voltar → F5), editar (Corrigir dose → voltar → salvar → voltar), primeiro acesso, sem erro no console, sem texto em inglês, alvos do passo 2 ≥ 44 px (o interruptor de 24 px fica dentro de uma linha clicável de 44 px, como o "Ciclo com pausa").
Limitação: o voltar do celular no meio do cadastro sai do assistente (volta para a tela de antes) em vez de voltar um passo; o que foi digitado fica guardado na sessão, mas "Novo" começa do zero. As setas da tela voltam um passo.

## Rodada de 09/11/2026 (tarde): "Estou clicando em apagar e nada acontece"

Relato do dono (Android, Chrome, app instalado): no frasco Retatrutida 60 mg, "Apagar frasco" → "Apagar" e nada acontecia.

| # | Gravidade | Achado | Causa | Correção | Coberto por |
|---|---|---|---|---|---|
| A31 | Alta | Botão "Apagar" do diálogo do frasco ficava "morto": o diálogo não fechava, nada mudava, nenhum aviso | O botão esperava a gravação no banco sem nenhum retorno visual, sem teto de tempo e sem tratar erro. Quando o banco não responde na hora (reproduzido: o app aberto em outra janela/aba segurando uma gravação, caso comum com o app instalado + a aba antiga do Chrome), a tela ficava parada sem sinal; quando a gravação falhava, só aparecia um aviso genérico e o diálogo continuava igual. No laboratório (Chrome 390×844 e 360×560, toque, CPU 8× mais lenta, frasco sem dose, com dose ligada a protocolo, reconstituído, vencido, blend, aberto pela lista/F5/rolado) o apagar normal funcionou; o gatilho exato no aparelho do dono não foi provado, mas os dois modos de falha acima dão exatamente o sintoma relatado | Toda gravação tem teto de 10 s (`comTeto`/`gravando` em `dados/repo.ts`; backup 120 s, apagar tudo 60 s) e vira mensagem clara em pt-BR (`mensagemDeErro`). O botão mostra "Apagando…", não aceita toque duplo e mostra o erro logo abaixo (`ui/acao.tsx`, `BotaoAcao`/`useAcao`). Apagar frasco virou uma transação só que devolve o que mudou: as doses ficam no histórico sem apontar para o frasco (como o texto promete), a linha do protocolo também perde o vínculo, e o aviso "Frasco apagado" tem **Desfazer** (religa doses e linha). Id inexistente não dá erro ("Este frasco já tinha sido apagado"). A tela não vira "Novo frasco" depois de apagar; se o frasco some por fora, mostra "Frasco não encontrado" com Ir para Estoque | `dados/frasco.test.ts` (sem dose, com doses + protocolo, desfazer, id inexistente, falha simulada sem mexer em nada, banco mudo vira erro) + e2e passo 14 (criar frasco → ligar dose → apagar → some do Estoque, dose no histórico → Desfazer → apagar de novo, console limpo) |
| A32 | Média | Mesmo padrão (ação que grava sem retorno nem erro visível) em: apagar protocolo, encerrar, pausar, retomar, apagar registro de dose, "não fiz", apagar medição, apagar foto, Acabou/Descartar/Voltar a usar, descartar frasco vencido, arquivar/reativar/apagar substância, apagar tudo, lembrete por protocolo, canais de aviso, "Lembrar amanhã", escolher/criar substância, salvar reconstituição e salvar medição; o Desfazer do aviso falhava calado | Mesma causa | Todos usam `BotaoAcao`/`useAcao` ou `try/catch` com `mensagemDeErro`; Desfazer que falha mostra "Não deu para desfazer". O restante (onboarding) cai no aviso global, que agora diz o motivo, e nunca fica parado (teto de 10 s) | varredura em toque abaixo |
| A33 | Média | Criar substância e salvar blend: se a gravação falhasse, o botão ficava travado para sempre (a trava contra toque duplo não era liberada) | Trava (`ocupado`) sem `finally` | Libera a trava e mostra o erro | revisão + varredura |
| A34 | Baixa | Ir de um frasco direto para "Novo frasco" levava junto a substância e os números do frasco anterior | A mesma tela era reaproveitada entre as rotas | Uma tela nova por frasco (`key`) | navegador |

Varredura em toque (Pixel 7, 390×844, build servido como no Pages), todas de ponta a ponta com conferência no banco: Acabou + Desfazer, Descartar, Voltar a usar, apagar frasco com dose ligada a protocolo (+ Desfazer + apagar de novo; dose aparece no Histórico), sem dose, vencido, blend, Cancelar e tocar fora não apagam, apagar registro de dose + Desfazer, pausar, retomar, encerrar e apagar protocolo, salvar/apagar medição + Desfazer, adicionar/apagar foto, remover componente do blend, arquivar/reativar/apagar substância, exportar backup, apagar tudo, importar backup. 19/19 ok, nenhum alvo tocado menor que 44 px, console limpo. Modos de falha conferidos no build: banco ocupado por outra janela → "Apagando…" e, em 10 s, a mensagem "O aparelho está demorando para gravar…"; erro do banco → mensagem dentro do diálogo e o frasco continua lá.

Limitações: o gatilho exato no celular do dono não foi reproduzido (só os modos de falha que dão o mesmo sintoma); a instalação real (modo standalone) não dá para simular aqui. Se a gravação passar do teto e terminar depois, o app já avisou que demorou; a tela se corrige sozinha (o frasco some e aparece "Frasco não encontrado").

## Rodada de 09/11/2026 (noite): cor do protocolo, frasco sempre no Estoque, movimento

Pedidos do dono (celular, tela Protocolos): uma cor por protocolo; todo frasco no Estoque para acompanhar o saldo; animações leves nos cartões.

| # | Tipo | O que mudou | Coberto por |
|---|---|---|---|
| P01 | Pedido | Cada protocolo tem uma cor (paleta de 8 em `dominio/cores.ts`, todas com contraste ≥ 4,5:1 nos fundos do app e longe das cores de status). A cor aparece na borda esquerda do cartão (Protocolos, Hoje, Estoque, Histórico, detalhe) e numa bolinha ao lado do nome; o nome sempre aparece (a cor nunca é a única pista). Atribuição automática estável (primeira cor livre; com todas em uso, a menos usada). Troca na revisão do cadastro e no Editar (bolinhas de 44 px, a escolhida com ✓). Banco v2 dá cores diferentes aos protocolos que já existiam, na ordem de criação. Backup leva a cor; backup antigo (sem cor) ou com cor desconhecida importa e recebe cores automáticas distintas | `dominio/cores.test.ts`, `dados/cores-estoque.test.ts` (migração v1→v2, salvar, backup antigo e novo) + e2e passos 17 e 18 |
| P02 | Pedido | Todo frasco informado vai para o Estoque: o interruptor "Guardar este frasco no Estoque" saiu. Com os mg (e a água, se reconstituído) na calculadora do passo 2, o frasco é criado e ligado à linha do protocolo; só com os mg entra lacrado. Linha que já tem frasco usável ligado (editar) não duplica. Números inválidos na calculadora bloqueiam com mensagem (antes o frasco podia ficar de fora calado). Sem dados do frasco: aviso na revisão, selo "Sem frasco no estoque" (ícone + texto) no cartão, no detalhe e na Hoje, e o atalho "Adicione o frasco para acompanhar o estoque" abre o Novo frasco já ligado àquela linha. Cartão do protocolo mostra "Frasco: N doses restantes" (e "mais N frascos"); Estoque mostra "≈ N doses restantes" e o protocolo ligado. Protocolos antigos sem frasco: nada é inventado, só selo e atalho | `dominio/estoque.test.ts`, `dados/cores-estoque.test.ts`, `telas/rascunho.test.ts` + e2e passos 6, 15, 16, 17 |
| A35 | Média | Salvar protocolo com frasco da calculadora gravava o frasco e depois o protocolo, em duas gravações: se a segunda falhasse, sobrava um frasco solto no Estoque; o erro era genérico | Uma transação só (`salvarProtocolo(p, itens, frascosNovos)`); erro com `mensagemDeErro` | `dados/cores-estoque.test.ts` |
| A36 | Baixa | Ao registrar dose, o frasco pré-escolhido podia ser um vencido mesmo havendo outro bom; com vários frascos não havia regra clara | `escolherFrasco`: o ligado à linha (ou o último usado) se tem saldo e não venceu; senão o mais antigo não vencido (aberto antes do lacrado); vencido só se não houver outro (aí aparece o aviso de vencido) | `dominio/estoque.test.ts` |
| P03 | Pedido | Movimento leve só com CSS (`transform`/`opacity`, 120–250 ms, nada em loop, sem biblioteca): cartões entram subindo em cascata curta (até 6, 40 ms entre eles), toque encolhe 2% cartões e botões, fundo da aba escolhida desliza (Ativos/Pausados/Concluídos) e a lista reentra, folha sobe e desce, diálogo cresce e encolhe, aviso (toast) sobe, barra de progresso desliza até o valor. Com "reduzir movimento" no aparelho, tudo desliga (folha/diálogo fecham na hora) | e2e (toda a jornada com as animações ligadas) + navegador com e sem `prefers-reduced-motion` |

Conferido no build servido como no Pages (390×844, toque), com e sem "reduzir movimento": Protocolos, Hoje, detalhe com e sem frasco, Estoque, Histórico, passo 2 (calculadora), passo 4 (cor e frasco novo / sem frasco), Editar (troca de cor), folha Registrar dose, menu do protocolo. Nenhum alvo novo menor que 44 px (o único de 24 px é a caixa "Ciclo com pausa", dentro de uma linha clicável de 44 px, como antes), nenhum texto em inglês, sem rolagem lateral, console limpo, nenhuma animação ativa 700 ms depois de abrir cada tela (nada em loop); com "reduzir movimento", nenhuma animação.

Tamanho do build (gzip): CSS 5,54 → 6,27 KB; JS do app 58,45 → 61,76 KB (inclui cor, estoque e animações; as animações são só CSS + ~20 linhas de JS para a saída das folhas). React e bibliotecas sem mudança.

Limitações desta rodada:
- ~~Remover um item de uma lista não tem animação de saída~~ e ~~ações que fecham a folha por conta própria fecham na hora~~: resolvidos em M04 e M05 abaixo.
- Apagar protocolo: os frascos ligados continuam no Estoque, sem vínculo (como já era). O app não pergunta o que fazer com eles.
- Doses em UI não descontam mg (o app não converte UI); o saldo e as "doses restantes" desses frascos não mudam com elas.

## Rodada de 09/11/2026 (noite, 2): "sinto o app sem vida, sem fluidez"

Relato do dono (celular, detalhe do protocolo, logo depois de registrar uma dose): "Quando eu registro a dose poderia aparecer uma animaçãozinha né? Aparece esse card branco de dose registrada, mas sinto o app sem vida, sem fluidez".

| # | Tipo | O que mudou | Coberto por |
|---|---|---|---|
| M01 | Pedido | **Momento "dose registrada"** (~800 ms, otimista): no toque em Salvar, vibração curta (onde existe), o aviso aparece com um círculo que estala, um check que se desenha e uma onda verde que se expande uma vez; a linha nova em "Últimos registros", no Histórico e nos registros avulsos de Hoje entra deslizando com um brilho verde que esmaece; "Frasco: N doses restantes", o saldo do Estoque, o "N de M" de Hoje e o peso rolam do valor antigo ao novo (`useNumeroAnimado`, termina exatamente no valor final); em Hoje, o cartão da dose troca de estado com animação (círculo vazio → check desenhado com onda) e o cartão de destaque troca para a próxima dose com uma leve mola. A gravação começa na hora; a animação não espera nada. Se a gravação falhar, o aviso vira "Não deu para registrar a dose", a folha continua aberta com o motivo e o destaque não aparece (`comOtimismo`) | `ui/movimento.test.ts` (contagem, otimismo, destaque) + e2e passos 19, 22 |
| M02 | Pedido | **Tudo feito hoje**: quando todas as doses previstas do dia foram tomadas (pular não conta), Hoje mostra o cartão "Tudo feito hoje" com check grande, duas ondas e a próxima dose (amanhã). A celebração maior só toca quando acabou de acontecer (abrir o app com tudo feito mostra o cartão parado). Desfazer volta para a dose pendente com animação | `resumoHoje` em `ui/movimento.test.ts` + e2e passo 23 |
| M03 | Pedido | **Aviso (toast) novo, um componente para todos os avisos**: fundo escuro do tema (`sup2`) com borda, check animado (sucesso), ícone de informação ou de alerta (erro), botão Desfazer turquesa sobre fundo escuro (contraste 9,3:1; título 14,2:1; texto 9,0:1), entrada de baixo com mola, barrinha que mostra quanto falta para sumir (6 s; pausa com o dedo em cima), arrastar para o lado dispensa, saída descendo. Antes era um cartão branco que destoava do tema | `ui/movimento.test.ts` (relógio com pausa, arraste) + e2e passos 19–21 (cor, contraste, tempo, Desfazer) |
| M04 | Pedido | **Saída de folhas e diálogos em qualquer fechamento** (antes só X, tocar fora e Esc): salvar, apagar, cancelar, trocar de folha e trocar de tela também animam. Técnica: a camada sai da tela na hora e uma cópia inerte (sem toque, sem leitor de tela) faz a saída por cima por 180 ms ("fantasma"); o véu escuro esmaece separado do painel. Nada espera a animação | e2e passos 19, 21 (cópia removida, nenhuma folha sobrando) |
| M05 | Pedido | **Saída de itens de lista**: registro desfeito/apagado desliza e some (~200 ms) em "Últimos registros", Histórico e registros avulsos de Hoje (`useListaComSaida` / `mesclarSaida`) | `ui/movimento.test.ts` (lista com saída) + e2e passo 20 |
| M06 | Pedido | **Transição entre telas** com a View Transitions API: abrir uma tela entra da direita, voltar (botão do app ou do celular) entra da esquerda, troca de aba e troca no mesmo lugar só esmaecem (160 ms). A barra de baixo e o aviso ficam parados. A camada da transição não segura toque. Sem a API no navegador, a troca continua direta | `ui/movimento.test.ts` (direção) + e2e passo 24 |
| M07 | Pedido | **Barra de baixo**: um fundo só que desliza de uma aba para a outra com mola curta | e2e passo 24 |
| M08 | Pedido | **Toque**: todo botão e link tem estado de pressionado (botões grandes e chips encolhem 3%, ícones 10%, links de texto esmaecem, o resto esmaece de leve) | navegador |
| M09 | Pedido | **Carregando**: em vez do texto seco, nada nos primeiros 150 ms (carregar rápido não pisca) e depois blocos de esqueleto parados (sem brilho em loop); para leitor de tela continua "Carregando…" e o teto de 8 s continua | e2e passo 7 + revisão |
| M10 | Pedido | **Gráfico de peso**: a linha se desenha ao abrir e ao trocar o período (700 ms), os pontos aparecem logo depois. Barra de saldo do Estoque passou a usar `transform` (antes `width`) e desliza ao mudar | navegador |
| M11 | Técnica | Curvas e durações viraram tokens CSS em `:root` (`--curva-saida`, `--curva-mola`, `--curva-sair`; `--dur-toque` 120 ms … `--dur-longa` 340 ms, `--dur-festa` 800 ms). Só `transform`/`opacity` (e `stroke-dashoffset` nos checks e na linha do gráfico); nada em loop; sem blur, sem sombra animada; sem biblioteca nova. Histórico longo usa `content-visibility: auto` | revisão + e2e (nenhuma animação rodando 1,2 s depois, exceto a barrinha de tempo do aviso) |
| M12 | Técnica | "Reduzir movimento" no aparelho: tudo desliga (inclusive a transição entre telas e a cópia de saída); registrar, desfazer e trocar de tela continuam funcionando, sem nenhuma animação | e2e passo 25 |

Conferido no build servido como no Pages, Chrome 390×844 com toque e CPU 4× mais lenta, com capturas em sequência (0 a 1,4 s) do registro no detalhe do protocolo, do Desfazer e da última dose do dia em Hoje: a celebração roda e termina (nenhuma animação ativa 1,4 s depois, exceto a barrinha do aviso), a folha desce opaca com o véu esmaecendo, a linha nova aparece com o brilho, o contador do frasco rola 10 → 9 e volta 9 → 10 ao desfazer. Trocas rápidas de aba e voltar/avançar 4× seguidos terminam na tela certa, sem piscar nem travar. Hoje, Protocolos, Peso, Estoque e Histórico: nenhum alvo menor que 44 px, nenhum texto em inglês, console limpo.

Tamanho do build (gzip): CSS 6,27 → 7,49 KB; JS do app 61,77 → 65,41 KB (+3,6 KB: aviso novo, celebração, contagem, lista com saída, transição entre telas). React e bibliotecas sem mudança (sem biblioteca nova).

Limitações desta rodada:
- A transição entre telas depende da View Transitions API (Chrome/Edge/Android recentes e Safari 18+). Sem ela (Firefox, iPhone antigo), a troca é direta, como antes. Ao abrir o app por um link direto e usar o voltar do celular para uma tela nunca visitada nesta sessão, essa primeira volta pode não animar.
- Na tela de detalhe (sem barra de abas) o aviso fica perto da borda de baixo e cobre o botão "Registrar dose agora" pelos 6 s (dá para arrastar para o lado). Assim a linha nova de "Últimos registros" fica visível.
- A vibração só existe em Android; iPhone não vibra por site.
- Saída animada nas listas cobre registros de dose (Hoje, detalhe, Histórico). Frascos, medidas, fotos e substâncias apagados ainda somem na hora (a tela costuma mudar junto).
- Testado em Chrome de computador simulando celular (toque e CPU lenta); não testado em aparelho Android/iPhone real.

## Rodada de 09/11/2026 (noite, 3): Hoje como painel

Pedido do dono: "seria legal na pagina inicial [...] ter um gerencial dele, resumo da semana com proximas doses".

| # | Tipo | O que mudou | Coberto por |
|---|---|---|---|
| H01 | Pedido | **Sua semana** (seg a dom) abaixo das doses de hoje: 7 dias com pontinhos na cor dos protocolos e estado com ícone + número (previstas, feitas/previstas), hoje destacado; "X de Y doses tomadas nesta semana"; selo "Tudo feito nos últimos N dias de dose" só quando N > 1 | `dominio/painel.test.ts` (semana vazia, só semanal, pausa no meio, fim e encerrado na semana, virada de ano, horário de verão, sequência) + e2e passos 26, 27, 31 |
| H02 | Pedido | **Doses de um dia** (tocar num dia): folha com o estado de cada dose; dia passado registra pelo fluxo de dose atrasada (a folha M32 agora diz "prevista ontem às …" quando a dose é de outro dia); dia futuro só mostra | e2e passos 28, 29 |
| H03 | Pedido | **Atenção**: só aparece com algo a resolver; cada cartão é a ação (dose de ontem sem registro, frasco vencido/vencendo, frasco acabando com 2 doses ou menos e nenhum outro da substância, sem frasco, protocolo terminando em 7 dias, backup antigo) | `dominio/painel.test.ts` (dose atrasada, frasco acabando/vencido, sem frasco, terminando) + e2e passos 29, 30, 31 |
| H04 | Pedido | **Próximas doses** (5, a partir de amanhã, agrupadas por dia, com a cor) e **Peso e estoque** (último peso e diferença desde o primeiro, sem julgar; frascos em uso e o mais perto de acabar) | `dominio/painel.test.ts` + e2e passo 26 |
| H05 | Técnica | Contas puras em `dominio/painel.ts`; a tela faz uma conta só (`useMemo`) por mudança de dados ou a cada 30 s do relógio; registros indexados por dia previsto uma vez por conta. A lista "Doses de hoje" passou a usar a mesma conta (`dosesDoDia`), então os números de cima e da semana nunca divergem | revisão + e2e passo 27 |
| H06 | Baixa | O aviso "frasco passou da data" aparecia também para frasco já vazio pelos registros (junto com "sem frasco"). Agora só frasco com saldo gera aviso de data | `dominio/painel.test.ts` |

Conferido no build servido como no Pages (toque, 390×844 e 360×640): sem protocolos (painel não aparece, "Criar protocolo"), 1 protocolo semanal, 3 protocolos (diário, 2×/semana, blend) com todos os tipos de aviso, e com "reduzir movimento" (nenhuma animação na tela nem na folha do dia). Console limpo, nenhum alvo < 44 px (dia da semana com 46 px em 360), sem rolagem lateral, sem texto em inglês. Em 390×844 com 3 protocolos, a faixa da semana termina logo acima da barra de abas; em 360×640 ela fica logo abaixo da dobra.

Tamanho do build (gzip): JS do app 65,41 → 69,66 KB; CSS 7,49 → 7,59 KB. Sem biblioteca nova.

Limitações desta rodada:
- Mudar a frequência de um protocolo muda os dias passados da semana também (o app não guarda o histórico da frequência; mesma limitação do Histórico).
- Registro com horário antigo (o horário mudou depois) conta para o dia nos dias passados; hoje ele aparece à parte, como antes.
- "Ver tudo" leva a Protocolos: o app ainda não tem uma agenda das doses futuras.

## Rodada de 12/11/2026: dose em unidades da seringa

Pedido do dono: "a dose é mostrada como mg, mas tem que ser mostrada como unidades da seringa tbm, baseado no que ele diluiu (2mg - 10UI)".

| # | Tipo | O que mudou | Coberto por |
|---|---|---|---|
| U01 | Pedido | Dose em massa mostra também as unidades da seringa: "2 mg · 10 un" em Hoje (cartão grande, doses de hoje, folha do dia, próximas), Protocolos, detalhe (linha, próximas, últimos registros), folha de dose, dose atrasada, Histórico, revisão do cadastro e Estoque/Frasco ("Cada dose de 2 mg = 10 un na seringa"). Rótulo "un": "UI" já é unidade de dose no app | `dominio/unidades.test.ts` + e2e passos 34–36 |
| U02 | Técnica | Uma função pura (`dominio/unidades.ts`: `unidadesDaDose`, `doseComUnidades`, `doseDoRegistro`) usada por todas as telas, sobre as contas que já existiam (`concentracaoDoFrasco`, `volumeDaDoseMl`, `unidadesNaSeringa`). O arredondamento da seringa virou `marcaDaSeringa` e a calculadora passou a usar a mesma. A escolha do frasco da vez virou `frascoDaVez` (mesma regra do Estoque) | `dominio/unidades.test.ts`, `seringa.test.ts`, `estoque.test.ts` |
| U03 | Pedido | Histórico congelado: o registro grava `unidadesSeringa` com a diluição daquela hora. Mudar a diluição muda as próximas doses e não o histórico. Registro antigo sem o campo: calcula pelo frasco apontado; frasco apagado: só mg. Editar sem mudar dose nem frasco mantém o número gravado | `dominio/unidades.test.ts` + e2e passo 36 |
| U04 | Dados | Campo opcional, sem índice: não precisa de nova versão do banco (Dexie guarda o campo como veio). Backup: o campo vai e volta; backup antigo (sem o campo) entra normal; valor que não é número recusa o arquivo (mesma regra dos outros campos) | `dados/repo.test.ts` |
| U05 | Pedido | Casos na folha de dose: fração (exato + marca mais próxima), menos de meia unidade e mais de 100 unidades (aviso, não bloqueia), troca de frasco/diluição desde o último registro ("Frasco novo: agora são 20 unidades (antes 10)"), sem frasco/lacrado (atalho "Informe a diluição para ver as unidades"), blend em mL (mL × 100), dose em unidades ou UI (não repete) | `dominio/unidades.test.ts` + e2e passos 35–37 |
| U06 | Média | Folha de dose em 390 px: horário e dose lado a lado espremiam o campo da dose (26 px, o número sumia). Agora um embaixo do outro | e2e passo 38 (alvos ≥ 44 px na folha) |
| U07 | Média | Folha (Sheet) mais alta que a tela: os botões encolhiam (ex.: "Salvar registro" com 24 px de altura) porque os filhos da coluna rolável podiam encolher. Agora não encolhem | e2e passo 38 |

Conferido no build servido como no Pages (390×844 e 360×640): números iguais aos da calculadora (10 mg em 0,5 mL, 2 mg = 10 unidades = 0,1 mL), registrar grava 10, rediluir para 1 mL passa as próximas para 20 e o histórico fica em 10, Retatrutida com frasco lacrado e Semaglutida sem frasco mostram só mg. Sem rolagem lateral, nenhum texto com unidades cortado, nenhum alvo < 44 px na folha de dose, contraste do número grande ≥ 4,5:1, console limpo.

Fora desta rodada: o número de unidades não aparece no lembrete/notificação (privacidade, sem mudança); o resumo de estoque de Hoje ("N doses restantes") continua sem unidades.

## Rodada de 21/11/2026: tom descritivo e backup assistido

Itens 3 e 4 do plano de ação da avaliação (docs/AVALIACAO-SHARK-TANK.md).

| # | Tipo | O que mudou | Coberto por |
|---|---|---|---|
| D01 | Risco regulatório | Toda conta de seringa descreve a equivalência em vez de mandar puxar: calculadora ("250 mcg equivalem a 10 unidades", "na seringa (0,1 mL)"), folha de dose, troca de frasco ("agora a mesma dose equivale a…"), marca mais próxima ("Na marca mais próxima, de 8 unidades, ficam…"), Estoque ("Cada dose de 2 mg equivale a 10 un"), Reconstituição, notas do cadastro e da dose atrasada. Números iguais | e2e passos 6, 35, 36 |
| D02 | Risco regulatório | Linha fixa abaixo da calculadora: "O app só converte os números que você digitou. Ele não indica dose." (a nota antiga "O app não sugere doses; use a que você definiu" saiu para não duplicar) | e2e passo 6 |
| D03 | Teste | `src/textos.test.ts` extrai os textos de tela (strings e texto de JSX, sem comentários) e falha com puxe/puxar, aplique/aplicar, injete, tome/tomar, use/usar, recomendamos, ideal, deve; exceções listadas uma a uma (ações do app sem relação com dose). Conferido contra o código antigo: acha os 8 textos que foram trocados | `textos.test.ts` |
| B01 | Pedido | "Enviar backup para mim" (Web Share API com arquivo). Chrome do Android não compartilha .json: manda o mesmo conteúdo como .txt (importar aceita .json e .txt). Sem suporte: baixa e explica onde ficou. Cancelar não é erro (aviso neutro, não conta como backup); navegador que pede novo toque: diálogo "Arquivo pronto" com Enviar; falha: mensagem + "Baixar o arquivo" | `dados/backup-assistido.test.ts` + e2e passos 40–42 |
| B02 | Pedido | Data do último backup gravada ao enviar ou baixar; tela Backup mostra "Último backup: há 12 dias (03/11)" ou "Você ainda não fez nenhum backup" | `dominio/backup-lembrete.test.ts` + e2e 40 |
| B03 | Pedido | Lembrete em Atenção (Hoje): nunca fez e há dados → 3º registro de dose ou 1 dia de uso; depois a cada 7 dias só com dado novo (resumo dos dados guardado no aparelho no momento do backup, não vai no arquivo; restaurar também grava). "Enviar backup agora" direto do cartão (arquivo > 50 MB com fotos leva à tela Backup); "Lembrar depois" = 3 dias. Substitui o aviso de 30 dias e o diálogo do primeiro backup | `backup-lembrete.test.ts`, `backup-assistido.test.ts` + e2e 39–41 |
| B04 | Pedido | Aviso de risco curto (tela Backup e primeiro lembrete); no iPhone (detecção simples por user agent) + apagamento de dados de sites sem uso e pedido para instalar quando não instalado | `backup-lembrete.test.ts` (iOS) + e2e 39, 42 |
| B05 | Pedido | `navigator.storage.persist()` ao criar protocolo novo e a cada backup (antes era no aceite do aviso); estado na tela Backup: protegido / não protegido / navegador não informa | `backup-assistido.test.ts` + e2e 42 |
| B06 | Pedido | Tamanho aproximado antes de enviar; com fotos acima de ~50 MB aparece "Enviar sem fotos (X)" | e2e 42 (tamanho) |
| B07 | Média | O diálogo de resultado do envio ficava dentro do cartão do lembrete e sumia junto com ele quando o backup dava certo; passou para o Hoje | e2e 40 |

Conferido no build servido como no Pages (390×844 e 360×640): Hoje com o lembrete, tela Backup e diálogo de erro sem rolagem lateral, sem alvo < 44 px (checkbox medido pela linha inteira), sem texto em inglês; console limpo. Fora desta rodada: senha/criptografia do arquivo de backup (próximo passo).

## Conferido sem achado

- Datas: virada de mês, horário de verão (São Paulo 2018 e Nova York 2026), horário inexistente (02:30), ciclo e progresso atravessando o verão (testes A05).
- Jornada no navegador: 1º acesso, recusa 18+ (nada gravado; `/hoje` sem aceite volta ao início), onboarding, protocolo da lista sem nome, fora da lista com nome e emoji, dias da semana, ciclo, 2 substâncias, blend com 3 componentes (soma 70 mg), dose atrasada, "outro horário", pular com motivo, desfazer, apagar + desfazer, frasco e reconstituição (2,5 mg/mL; 250 mcg = 10 unidades; 20 doses; R$ 0,85/dose), blend (10 unidades = 0,1 mL), peso/medidas/confirmação >10%, fotos e comparar, lembretes, agenda .ics (213 eventos, nenhum nome de substância), backup exportar → apagar tudo → restaurar (com fotos), F5 em 27 telas, offline, atualização do app ("Nova versão" → Atualizar), notificação negada, duas abas (a outra atualiza sozinha), tela larga (coluna de 480 px), Termos/Privacidade/Sobre abrem.
- Em 27 telas × 3 larguras (390, 360, 768): nenhum alvo de toque menor que 44 px, nenhuma rolagem lateral, nenhum texto com contraste abaixo de 4,5:1 (3:1 para texto grande), nenhum texto em inglês, nenhuma tela vazia. Status sempre com ícone + texto.
- Console: nenhum erro ou aviso do app em toda a jornada; nenhuma requisição com erro.

## Limitações conhecidas (não são bugs)

- **Aviso com o app fechado não é garantido**: sem servidor, a notificação é criada pelo aparelho e só chega com o app aberto ou aberto há pouco. A agenda do celular (.ics) avisa sempre. No iPhone, notificação só com o app instalado na Tela de Início (iOS 16.4+).
- **Texto jurídico**: as páginas abrem, mas ainda mostram "Texto provisório" e os marcadores `[NOME DO APP]`, `[NOME/EMPRESA]` e `[CONTATO]` (também no rodapé de Sobre). Não foi mexido por decisão do dono; precisa trocar pelo texto do advogado antes de divulgar.
- Mudar a **frequência** (não só o horário) de um protocolo muda quantas doses o calendário espera nos dias passados. Doses feitas nunca somem.
- O ciclo "X dias sim / Y não" conta pelo calendário desde o início, inclusive durante uma pausa manual.
- Com duas abas abertas, o aviso dentro do app aparece nas duas (a notificação do sistema é uma só).
- O relógio do aparelho manda: mudar o relógio muda o "hoje" do app.
- O arquivo de backup não é criptografado: quem tiver o arquivo vê os dados (senha no arquivo é o próximo passo). Mandar o backup por WhatsApp/e-mail deixa uma cópia nesses serviços; o app avisa para mandar só para si. Limites: arquivo até 300 MB, foto até 40 MB, até 2.000 fotos.
- Fotos HEIC dependem de o navegador conseguir abrir.
- 4 avisos de segurança "low" no `npm audit` (pacote `deepmerge`, usado só na ferramenta que gera o service worker; não vai para o app e não há correção publicada).
- Testado em Chrome de computador simulando celular; não testado em iPhone/Android reais nem a instalação real (o botão "Instalar" depende do navegador).
- O teste de ponta a ponta (`npm run e2e`) precisa do Google Chrome instalado e não roda no GitHub Actions; lá rodam `npm test` e o build.

## Rodada de 21/11/2026: paleta D "Preto real" e texto maior

Só visual; nenhum comportamento mudou. Cores centralizadas em `src/index.css` (`@theme`) e `src/dominio/cores.ts`; o gráfico de peso usa as classes dos tokens (antes tinha hex soltos). Nenhum turquesa nem hex da paleta antiga sobrou em `src/`, `index.html`, `vite.config.ts` (manifest, 404) e ícones. Texto pequeno trocado por uma escala (`text-xs` 13 caixa alta, `text-mini` 14, `text-sm` 15, `text-base` 16, `text-lg` 17, `text-xl` 21, `text-2xl` 26, `text-titulo` 36).

| Par (texto / fundo) | Contraste |
|---|---|
| Texto `#F2F2F2` / fundo `#000000` · cartão `#121212` · cartão 2 `#1C1C1C` | 18,8 · 16,7 · 15,2 |
| Secundário `#A6A6A6` / fundo · cartão · cartão 2 · selecionado `#242424` | 8,6 · 7,7 · 7,0 · 6,4 |
| Texto médio `#CCCCCC` / cartão | 11,7 |
| Acento `#FFFFFF` / cartão · selecionado | 18,7 · 15,5 |
| Texto `#0B0B0B` / acento `#FFFFFF` | 19,7 |
| Secundário sobre o acento `#3D3D3D` / `#FFFFFF` | 10,9 |
| Tomada `#5FD98E` / cartão · fundo de tomada `#0D2016` | 10,5 · 9,6 |
| Aviso `#FFC46B` / cartão · fundo de aviso `#2A1F0C` | 11,9 · 10,3 |
| Texto de aviso `#FFD99A` / fundo de aviso | 12,0 |
| Perdida `#FF8A80` / cartão · cartão 2 | 8,2 · 7,5 |
| Texto `#0B0B0B` / botão perigo `#FF8A80` · check `#5FD98E` | 8,6 · 11,1 |
| Texto de exemplo (placeholder) `#8C8C8C` / campo `#000000` · cartão | 6,2 · 5,6 |
| Cores dos protocolos / fundo · cartão · cartão 2 | mínimo 9,4 · 8,3 · 7,5 (rosa) |
| Borda de campo `#6E6E6E` / fundo · cartão (não é texto; mínimo 3:1) | 4,1 · 3,7 |

Conferido no build servido como no Pages (390×844 e 360×640): primeiro acesso (boas-vindas, aviso, instalar, lembrar), Hoje, Protocolos, detalhe, folha de dose, Estoque, Peso, Backup e Ajustes. Em todas: sem rolagem lateral, sem alvo < 44 px, nenhum texto com contraste < 4,5:1 (medido em cada texto visível contra o fundo real), nenhum texto abaixo de 14 px fora dos rótulos em caixa alta (13 px), sem texto em inglês, console limpo. Testes: `cores.test.ts` agora mede as cores dos protocolos contra `#000000`, `#121212` e `#1C1C1C`; o e2e confere a violeta nova e o fundo `#1C1C1C` do aviso.

Ícones do PWA: a mesma gota, recolorida para branco sobre preto nos mesmos arquivos e tamanhos (`pwa-192`, `pwa-512`, `pwa-maskable-512`, `apple-touch-icon`, `favicon.svg`). Quem já instalou pode continuar vendo o ícone antigo até o sistema atualizar o atalho (depende do celular).

## Rodada de 21/11/2026: primeiro acesso curto

Item 6 do plano de ação da avaliação (docs/AVALIACAO-SHARK-TANK.md), no desenho aprovado pelo dono. Caminho novo: Boas-vindas + aviso 18+ → "O quê e quanto" → "Quando" → Hoje = **3 telas e 6 toques** (2 caixas, Começar, escolher a substância, Continuar, Salvar; mais a dose digitada). Antes: 8 telas e 13 toques.

| # | Tipo | O que mudou | Coberto por |
|---|---|---|---|
| P01 | Pedido | Boas-vindas e aviso 18+ numa tela só (`BoasVindas`): mesmo texto jurídico, mesmas 2 caixas, aceite gravado com data e versão (continua "1": quem aceitou antes continua aceito). "Não aceito" vai para a saída sem gravar nada. `/aviso` antigo leva para a mesma tela | e2e 1–3 (recusa confere o IndexedDB inteiro vazio) |
| P02 | Pedido | Protocolo em 2 passos: `PassoOQue` (substância + dose + calculadora; Trocar volta à busca) e `PassoQuando` (frequência + horário; "Mais opções" com início, fim, ciclo, nome, cor e outras substâncias). Sem revisão: o botão diz "Salvar · 250 mcg, todo dia às 00:00". `/novo/dose` e `/novo/revisao` antigos levam ao passo novo | `rascunho.test.ts` + e2e 3, 6, 15, 17, 34, 37, 43 |
| P03 | Achado da avaliação | Unidade sem padrão gerava "Escolha a unidade.": agora vem marcada (a última usada com a substância; senão mg; blend sem histórico em unidades) e muda só se a pessoa tocar noutra. O número da dose continua vazio | `rascunho.test.ts` (`unidadeInicial`, rascunho só com substância e dose já salva) + e2e 44 |
| P04 | Pedido | Padrões do cadastro: horário 08:00, começa hoje, **sem fim** (antes 8 semanas escondidas), sem ciclo, nome e cor automáticos. Horário vazio é avisado; horários repetidos viram um | `rascunho.test.ts` |
| P05 | Pedido | Editar/duplicar usam as mesmas 2 telas; "Mais opções" abre sozinho quando há nome, fim, ciclo ou mais de uma substância (data de início e cor não contam: todo protocolo salvo tem) | `rascunho.test.ts` (`temOpcoesAvancadas`) + e2e 43 |
| P06 | Pedido | Pedido de avisos (`PedidoAvisos`, M04) logo depois de salvar o 1º protocolo; "Sim" pede a permissão no mesmo toque (negado ou sem suporte: agenda .ics), "Agora não" grava e não repete. Instalar e lembretes saíram do começo (`/lembrar` antigo vai para a Hoje) | `primeiro-acesso.test.ts` + e2e 4, 45 |
| P07 | Pedido | Convite para instalar (`ConviteInstalar`, N04): cartão na Hoje depois do 1º registro de dose; Android/PC com o botão do navegador (ou "Ver como"), iPhone com os 3 passos do Safari; "Agora não" não repete. Instalar e Lembretes continuam em Configurações | `primeiro-acesso.test.ts` + e2e 46 |
| P08 | Pedido | "Pular, ver o app primeiro" nas boas-vindas (aceitando) e no 1º passo: Hoje vazia com Criar protocolo | e2e 45 |
| P09 | Migração | Quem passou pelo primeiro acesso antigo tem `onboarding: true` gravado (o restaurar backup também grava): não vê o primeiro acesso, o pedido de avisos nem o convite. Sem migração a rodar: o sinal já existe no aparelho. `pedidoAvisos` e `conviteInstalar` não vão no backup | `primeiro-acesso.test.ts` + e2e 47 |
| P10 | Baixa | Diálogo mais alto que a tela (360×640) encolhia os botões (o "Sim" ficava com 24 px): os itens do diálogo não encolhem mais, o diálogo rola. Vale para todos os diálogos | e2e 44 (diálogo medido em 360×640) |

Conferido no build servido por `npm run pages` (Chrome automático, 390×844 e 360×640, com toque): boas-vindas, passo 1 (busca e dose com a calculadora), passo 2, pedido de avisos, Hoje com o protocolo, Hoje com o convite, editar (passo 1, passo 2 fechado, salvar com nome, reabrir com "Mais opções" aberto). Em todas: sem rolagem lateral, sem alvo < 44 px (caixas e opções medidas pela linha inteira), sem texto em inglês, console limpo.

Fora desta rodada: o seletor de horário é o do navegador (no iPhone é a roda do sistema); o convite para instalar no Android depende de o navegador oferecer a instalação (sem isso mostra "Ver como"); não testado em aparelho real.

## Rodada de 22/11/2026: temas (Preto, Índigo, Claro, Automático) — histórico; desfeita em 26/11/2026 (tema único claro)

Pedido do dono. O Preto não mudou. Como funciona: cada tema é um bloco de variáveis CSS em `src/index.css` (`[data-tema='preto'|'indigo'|'claro']`, o atributo fica no `<html>`); os componentes só usam as classes dos tokens e a cor do protocolo vem de `var(--prot-<id>)` (`CorProtocolo.css`). `src/dominio/temas.ts` tem a mesma tabela (testes e theme-color); `src/sistema/tema.ts` aplica (atributo, `meta theme-color`, `meta color-scheme`, cópia em localStorage, escuta do aparelho no Automático); `Raiz` aplica o que está no banco (escolha, backup importado, dados apagados). O `index.html` tem um script inline de poucas linhas que lê a cópia e marca o `<html>` antes da primeira pintura (com try/catch; sem armazenamento = Preto).

| # | Tipo | O que mudou | Coberto por |
|---|---|---|---|
| T01 | Pedido | Ajustes > Aparência > Tema: 4 cartões com miniatura (grupo de rádio nativo, setas do teclado, foco visível na opção, ✓ + nome na escolhida), troca na hora com transição de ~200 ms (nenhuma com reduzir movimento) | e2e "tema: Ajustes > Aparência…" + `sistema/tema.test.ts` |
| T02 | Pedido | Índigo e Claro com todos os tokens do app; o cartão "Próxima dose" usa o acento do tema com o texto sobre o acento (lilás/azul-escuro no Índigo, azul/branco no Claro) | e2e por tema (cor do cartão e do texto conferidas) |
| T03 | Pedido | Automático: aparelho escuro = Preto, claro = Claro, muda ao vivo | `dominio/temas.test.ts`, `sistema/tema.test.ts`, e2e com `emulateMedia` |
| T04 | Pedido | Sem piscar no F5: script no `index.html`; o e2e mede o 1º quadro depois do F5 (fundo e atributo já do tema) e confere que o atributo nunca passa por outro tema | e2e por tema + teste que compara as cores do script com `temas.ts` |
| T05 | Pedido | Preferência gravada no banco (`config.tema`), vai no backup; backup antigo sem tema = Preto; valor inválido descartado pela validação como as outras configurações | `dados/tema.test.ts` + e2e (exportar com tema, importar restaura, backup sem tema volta ao Preto) |
| T06 | Pedido | Cores de protocolo por tema, mesmos ids; teste de contraste de cada cor contra fundo, cartão, cartão 2 e selecionado de cada tema, e distância de matiz das cores de status do próprio tema | `dominio/cores.test.ts` |
| T07 | Ajuste de cor | Claro: amarelo dos protocolos `#7A6200` → `#746200` (ficava a 13° de matiz do âmbar de aviso `#945700`; agora 15,4°; contraste no cartão 6,0:1); borda de campo `#8291A5` → `#7B8AA0` (era 2,96:1 contra o fundo do campo, abaixo dos 3:1 para contorno; agora 3,24:1). Tokens que o desenho não tinha: texto de exemplo (`#9096AE` Índigo, `#5F6C7D` Claro), véu (Claro usa `#0F1B2A` a 55% em vez de preto a 85%) | `dominio/temas.test.ts` |
| T08 | Checagem | Horário padrão do cadastro: 08:00 (já era; o "00:00" do relatório anterior é o teste digitando 00:00 de propósito). O e2e agora confere o 08:00 e o resumo "todo dia às 08:00" antes de trocar | e2e passo 3 + `rascunho.test.ts` |

Pares de texto mais justos (todos ≥ 4,5:1): **Preto** texto de exemplo sobre selecionado 4,62; **Índigo** texto de exemplo sobre selecionado 4,80, secundário sobre o acento 6,06, rosa sobre selecionado 6,24; **Claro** texto de exemplo sobre selecionado 4,57 (no campo, onde ele aparece de fato: 4,93), secundário sobre o acento ("Próxima dose", `#D9E8FF` sobre `#0B5FCC`) 4,81, rosa sobre selecionado 4,72, aviso sobre cartão 2 5,06.

Conferido no build servido por `npm run pages` (Chrome automático, 390×844 e 360×640, com toque), em Índigo e Claro: boas-vindas, passos 1 e 2, diálogo do pedido de avisos, Hoje, folha de dose, aviso "Dose registrada", "Tudo feito hoje", Protocolos, detalhe, Estoque, Peso com gráfico, Ajustes, Backup e campos do Novo frasco (60 telas). Em todas: contraste de cada texto visível ≥ 4,5:1 contra o fundo real, sem alvo < 44 px, sem rolagem lateral, sem texto em inglês, console limpo.

Fora desta rodada: ícones e manifest seguem pretos (a tela de abertura do Android fica preta mesmo no Claro, por um instante); a página 404 do Pages segue preta; o tema não é escolhido no primeiro acesso (só em Ajustes); "Apagar todos os dados" volta ao Preto; não testado em aparelho real.

## Rodada de 26/11/2026: tema único claro e azul

Decisão do dono: ficar só com o tema branco e azul ("o mais clínico"). Saem Preto, Índigo, Automático, a escolha em Ajustes e todo o código de troca. O Claro de 22/11 vira o tema fixo, com os mesmos valores.

Como ficou: as cores estão no `@theme` de `src/index.css` (tons dos protocolos e força do véu num `:root` logo abaixo, `color-scheme: light`); `src/dominio/paleta.ts` tem a mesma tabela para os testes (antes `temas.ts`); `src/dominio/cores.ts` guarda os tons dos protocolos (agora os do Claro). Saíram `src/sistema/tema.ts`, o script inline do `index.html`, os blocos `[data-tema=...]`, a transição de troca e a seção Aparência de `ajustes.tsx`.

| # | Tipo | O que mudou | Coberto por |
|---|---|---|---|
| U01 | Pedido | Tema único: Preto, Índigo e Automático removidos; Ajustes sem a seção Aparência; sem `data-tema` no `<html>` | `dominio/paleta.test.ts` (CSS = tabela; nenhum resto de `data-tema`, `pt-tema`, `#000000`, `#A5ADFF`...) + e2e 48 |
| U02 | Pedido | Sem piscar: `index.html` pinta `#F3F6FA` no 1º quadro, `theme-color` `#F3F6FA`, `color-scheme` light; sem script | `paleta.test.ts` + e2e 52 (1º quadro depois do F5) |
| U03 | Migração | Escolha antiga sai do banco na versão 3 do Dexie (`config.tema` apagado; o resto fica) e a cópia `pt-tema` do localStorage é apagada ao abrir. Quem tinha Preto/Índigo/Automático vê o claro sem erro | `dados/tema-antigo.test.ts` (banco v2 com cada valor) + e2e 53; conferido também num perfil de navegador real com o app de 08/11 (banco v1): "Atualizar" levou ao banco v3, cores dos protocolos atribuídas, fundo claro, console limpo |
| U04 | Pedido | Backup: o campo `tema` não vai mais no arquivo (nem se tiver sobrado no banco); ao importar, `tema` com qualquer valor ou ausente é ignorado (a validação não conhece mais a chave). Escolha: não exportar em vez de gravar "claro" fixo, porque a importação já ignora chaves desconhecidas e uma versão antiga do app que receba o arquivo novo só cai no seu padrão, sem erro | `tema-antigo.test.ts` + e2e 54 |
| U05 | Pedido | Ícones: a mesma gota, branca sobre azul `#0B5FCC` (5,9:1), mesmos arquivos e tamanhos (`favicon.svg`, `pwa-192`, `pwa-512` arredondados; `pwa-maskable-512` quadrado cheio com a gota a 80%, dentro da área segura; `apple-touch-icon` 180 sem transparência). Gerados por `tools/gerar-icones.mjs` (Chrome instalado via `playwright-core`, já no projeto; nada novo instalado) | `paleta.test.ts` (favicon) + imagens conferidas |
| U06 | Pedido | Manifest `background_color`/`theme_color` `#F3F6FA` (abertura do Android clara); `apple-mobile-web-app-status-bar-style` `default` (com `black-translucent` o relógio ficaria branco sobre o fundo claro); 404 do Pages no tema claro, link azul com 44 px | `paleta.test.ts` + e2e 9 (manifest e 404 servidos) |
| U07 | Achado | Legenda das fotos de progresso herdava o texto escuro sobre o véu escuro a 80% (ilegível no claro): agora branca (`text-sobre-acento`, 17,3:1 sobre o véu cheio) | `paleta.test.ts` (par `sobre-acento`/`veu`) |
| U08 | Testes | Testes de troca de tema, Automático e preferência removidos; ficam os de contraste do claro (todos os pares de texto, contornos, 8 cores de protocolo contra fundo, cartão, cartão 2 e selecionado). O e2e mede o contraste de todo texto visível também em boas-vindas, saída do 18+, primeiro acesso (360), pedido de avisos, páginas não encontradas e sem internet | `npm test` (244) + `npm run e2e` (55 passos) |

Pares mais justos (todos ≥ 4,5:1): texto de exemplo sobre selecionado 4,57 (no campo, 4,93); secundário sobre o acento (`#D9E8FF` sobre `#0B5FCC`) 4,81; rosa sobre selecionado 4,72; aviso sobre cartão 2 5,06.

Conferido no build servido como no Pages (e2e com Chrome automático e `npm run pages` na porta 4180), 390×844 e 360×640: boas-vindas, saída do 18+, primeiro acesso (passos 1 e 2, pedido de avisos), Hoje (cartão "Próxima dose"), folha de dose, aviso com celebração, "Tudo feito hoje", Protocolos, detalhe, Estoque, Peso (vazio e com gráfico: linha `#0B5FCC`, eixo `#4D5D70`), Backup, Ajustes, páginas não encontradas, sem internet, 404. Em todas: contraste ≥ 4,5:1 em cada texto visível contra o fundo real, sem alvo < 44 px, sem rolagem lateral, sem texto em inglês, console limpo.

Fora desta rodada: quem já instalou pode continuar vendo o ícone preto até o sistema atualizar o atalho (depende do celular; reinstalar resolve); não testado em aparelho real.

## Rodada de 26/11/2026: regra de cores 60-30-10

Pedido do dono: "pode aplicar o 60-30-10". ~60% fundo neutro, ~30% superfícies neutras, ~10% acento azul, só no que pede ação ou mostra onde a pessoa está. Só visual; nenhum comportamento, texto de regra ou dado mudou.

| # | Tipo | O que mudou | Coberto por |
|---|---|---|---|
| C01 | Pedido | Cartão "Próxima dose" (Hoje): de bloco azul cheio para cartão branco com a faixa de 6 px do protocolo; rótulo "PRÓXIMA DOSE" cinza ou "⚠ DOSE ATRASADA" âmbar; horário grande (26 px) à direita; nome 30 px; só o botão "Registrar dose" em azul sólido. Saíram o token `acento-escuro` (`#D9E8FF`, texto sobre o azul) e a regra de foco branco `.sobre-acento` (não há mais bloco azul) | e2e 49/50 (fundo do cartão = cartão branco, faixa na cor do protocolo, botão azul com texto branco) |
| C02 | Pedido | "Tudo feito hoje": cartão branco (antes verde-claro com borda verde). Celebração igual (verde de tomada, ~800 ms, nada com reduzir movimento) | e2e 51 (fundo branco, contraste, celebração e aviso) |
| C03 | Pedido | Status sem fundo grande: avisos da Atenção (frasco vencendo/acabando, lembrete de backup) e caixas de aviso dentro das telas (Configurações, Backup, calculadora, folha de dose, protocolo pausado) viram `caixa-aviso`: fundo do cartão, borda âmbar a 60%, ícone âmbar, título âmbar escuro (`#6B4000`, 8,9:1 no branco). "Sem frasco no estoque" e "Tudo feito nos últimos N dias" viram ícone + texto. Fundo colorido só em selo pequeno | e2e `conferir603010` em Hoje, Protocolos, detalhe, Estoque, Peso, Backup, Ajustes (390 e 360) e "Tudo feito": nenhum fundo de status/protocolo com mais de 40 px de altura e 4.000 px² |
| C04 | Pedido | Acento reservado: azul cheio só em botão/link e barra de progresso (o e2e falha se aparecer em outro elemento). Neutros: selos "Ativo", "Em uso" e "Sua", variação do peso, botão "Desfazer" do aviso (branco com borda, texto azul), ícone do aviso de informação; ícones decorativos (sino, frasco, peso, imagem, compartilhar, escudo, telas vazias) e setas de abrir em cinza `#4D5D70` | e2e `conferir603010` + contraste de todo texto |
| C05 | Pedido | Cores dos protocolos mais suaves, mesmos ids: azul `#3F4FD9`→`#6F7FC9`, rosa `#C0267A`→`#C05A86`, amarelo `#746200`→`#887D2C`, violeta `#7B3FC4`→`#9270C2`, celeste `#0B6E8C`→`#3A8CA0`, magenta `#9B2AAE`→`#AD5EA5`, prata `#596577`→`#717D8E`, lima `#4A6E00`→`#618A33`. Só em marcador (faixa, bolinha, pontinhos), nunca fundo grande nem texto | `cores.test.ts`: contraste ≥ 3:1 no fundo, cartão, cartão 2 e selecionado (menor: azul no selecionado 3,23; maior: magenta no cartão 4,27); nenhum `color:` com a cor do protocolo em `src/ui` e `src/telas`; croma ≤ 52 (acento 66); ΔE ≥ 15 entre elas (menor: azul × violeta 16,8); ΔE ≥ 20 do acento e dos status e L* pelo menos 8 acima (menor: lima × tomada ΔE 23, magenta × aviso ΔL* 8); matiz a 15°+ dos status (amarelo 53° × aviso 35°) |
| C06 | Ferramenta | `tools/medir-cores.mjs` (`npm run cores`): grava um aparelho de exemplo (3 protocolos, 12 dias de registros, dose de ontem sem registro, frasco acabando, backup de 10 dias, pesos), abre Hoje, folha de dose, Protocolos, detalhe, Estoque, Peso e "Tudo feito" em 390 × 844 com o relógio parado às 14:00 e classifica cada pixel da captura pela cor mais próxima da paleta. `--comparar antes.json` imprime antes → depois; `--capturas pasta --prefixo nome` salva as imagens | rodado no commit anterior (antes) e neste (depois) |

Proporção por tela, primeira tela (390 × 844), antes → depois (neutros = fundo + superfícies + texto neutro; a borda suavizada das letras cai na cor mais próxima, por isso o texto parece pouco):

| Tela | Fundo | Superfícies | Neutros (60+30) | Acento (10) | Status | Protocolo | Status + protocolo |
|---|---|---|---|---|---|---|---|
| Hoje (dose pendente + Atenção) | 28,8 → 29,3% | 47,6 → 58,7% | 77,8 → **89,9%** | 19,6 → **6,5%** | 1,5 → 1,5% | 1,1 → 2,1% | 2,6 → **3,6%** |
| Folha de dose | 16,0 → 16,0% | 79,1 → 78,5% | 97,2 → 96,6% | 1,1 → 1,0% | 1,2 → 1,0% | 0,5 → 1,3% | 1,7 → 2,4% |
| Protocolos | 31,2 → 31,2% | 58,8 → 59,5% | 91,8 → 92,7% | 4,4 → 4,3% | 2,5 → 1,0% | 1,3 → 2,1% | 3,8 → 3,0% |
| Detalhe | 75,2 → 75,2% | 19,3 → 19,1% | 96,5 → 96,4% | 0,8 → 0,7% | 1,9 → 1,2% | 0,8 → 1,8% | 2,7 → 3,0% |
| Estoque | 22,0 → 22,0% | 67,8 → 68,0% | 91,9 → 92,4% | 4,2 → 4,1% | 2,3 → 1,1% | 1,5 → 2,5% | 3,8 → 3,6% |
| Peso | 31,1 → 31,1% | 60,7 → 61,3% | 93,8 → 94,5% | 5,0 → 3,7% | 0,9 → 0,8% | 0,3 → 1,0% | 1,2 → 1,8% |
| Hoje ("Tudo feito hoje") | 30,8 → 30,9% | 46,5 → 60,6% | 79,0 → 93,0% | 1,9 → 1,8% | 17,9 → 3,1% | 1,3 → 2,1% | 19,1 → 5,2% |

Hoje rolando a página inteira: neutros 76,6 → 92,2%, acento 9,4 → 4,2%, status 13,2 → 1,4% (eram os blocos âmbar da Atenção). Metas da Hoje (neutros ≥ 85%, acento ≤ 10%, status + protocolo ≤ 5%) atingidas. A fatia de protocolo subiu um pouco porque os tons novos são mais claros e a borda suavizada das faixas passou a cair neles (antes caía no texto escuro); continua só em faixas e bolinhas.

Conferido no build servido por `npm run pages` (Chrome automático, 390 × 844 e 360 × 640, com toque, relógio parado): boas-vindas e 1º passo do primeiro acesso, Hoje com dose pendente e Atenção, Hoje com "Dose atrasada", Hoje com "Tudo feito hoje", folha de dose, Protocolos, detalhe, Estoque, Peso, Ajustes (22 telas, 960 textos medidos). Em todas: todo texto ≥ 4,5:1 contra o fundo real, nenhum alvo < 44 px, sem rolagem lateral, sem texto em inglês, console limpo, nenhum fundo colorido grande. Única peça azul cheia fora de botão: os tracinhos "Passo 1 de 2" do cadastro (indicador de progresso, permitido pela regra).

Fora desta rodada: ícone do app, tela de abertura e página 404 não mudaram (já eram fundo claro e gota azul); o tracinho de progresso do cadastro e a linha do gráfico de peso continuam azuis (progresso); não testado em aparelho real.

## Rodada de 28/11/2026: polimento visual "unslop"

Auditoria pelo método unslop (sinais de interface com cara de gerada por IA), decisão "slop leve, modo polimento" e direção aprovadas pelo dono ("aprovo tudo"). Só visual: paleta, regra 60-30-10, ordem das seções, funções e textos de regra iguais. Um commit por passe, na ordem do método.

| # | Passe | O que mudou | Coberto por |
|---|---|---|---|
| V01 | Espaçamento | Tudo na grade de 4 px: `gap-1.5`/`2.5`/`3.5`, `py-2.5`, `p-3.5`, `px-3.5` (~110 usos) viraram 8, 12 ou 16; botão 54 → 52 px (igual ao campo); faixa do protocolo 5/6 → 4 px; alça da folha 5 → 4 px; listas do diálogo de avisos e de outros textos sem o recuo de 20 px sem marcador | revisão + e2e (alvos ≥ 44 px) |
| V02 | Cor | Acento só em ação, seleção e progresso: saíram do azul "Passo N de 2", nome da substância escolhida, "N unidades", números dos passos de instalação, barra de tempo do aviso, ação dos cartões da Atenção, rótulo "hoje" da semana (o dia fica contornado, sem fundo); barras de saldo do Estoque em cinza escuro (âmbar quando acabando); marca de início de protocolo no gráfico em cinza (âmbar é aviso); bolinha da cor some quando o cartão já tem a faixa. Lembrete de backup com o botão secundário (o principal da tela continua o "Registrar dose") | `npm run cores` (tabela abaixo) + e2e `conferir603010` |
| V03 | Ícones | Tamanhos 12/13/14/18/22/24/30 → 16 (em linha de texto), 20 (linhas, cabeçalhos, abas) e 28 (diálogo, tela vazia); traço de 1,5 px visível em qualquer tamanho (`vector-effect: non-scaling-stroke`), check e X com 2. Caracteres ✓ ✕ ⚠ ● dentro de textos (11 usos) viraram ícones SVG; status continua ícone + texto | revisão + e2e ("Tomada às …") |
| V04 | Texto | Hoje sem saudação (só a data); selo "Lista" fora da busca de substâncias (fica "Sua"); selo "Ativo" fora dos cartões da aba Ativos; nome da substância não se repete no cartão quando é o nome do protocolo; "Sem internet" sem ponto; versão sem "(MVP)" | `textos.test.ts` + e2e (offline) |
| V05 | Tipografia | DM Sans em tudo (o título usava a fonte do sistema e mudava por aparelho); DM Mono 500 (pacote `@fontsource/dm-mono` 5.3.0, local, funciona sem internet) só nos horários; 14 tamanhos → 6 (14, 15, 17, 21, 28, 34); pesos 700/800 → 500/600 (`b` em 600); sem caixa alta espaçada (16 rótulos e os dias da semana); `tabular-nums` no corpo; nada abaixo de 14 px | e2e (contraste de todo texto, 390 e 360) |
| V06 | Layout | Atenção com um formato só de cartão; lembrete de backup com botões empilhados (não quebra mais em 2 linhas); Estoque com os 3 números num cartão só; com folha ou diálogo aberto o aviso (toast) vai para o topo e não cobre os botões | e2e (lembrete, Atenção) |
| V07 | Detalhes | Raios por tamanho: controle 12, cartão 16 (era 14), folha e diálogo 20, selo 6, abas internas 8 (aninhado); chips sem forma de pílula; 5 estilos de botão (o "neutro" ficou igual ao secundário; versões curtas de 44 px para "+ Novo", "+ Frasco", "Atualizar", "+ Registrar"); chip escolhido com contorno sem mudar de largura | revisão |
| V08 | Visuais | **Seringa desenhada** (SVG, folha Registrar dose, calculadora do passo 1, Reconstituição): escala 0–100, marca a cada 2, número a cada 20, líquido cinza-claro até a marca, êmbolo na marca e um traço azul no número; só desenha o número calculado do que a pessoa digitou; sem número válido não aparece; acima de 100 fica cheia com aviso "A conta passou da seringa de 100 unidades. Confira os números."; texto alternativo "Seringa de insulina de 100 unidades, marcada em N de 100". **Régua graduada** (risquinhos a cada 10%) sob as barras de saldo do Estoque. Telas vazias (Hoje, Protocolos, Estoque) com desenho de linha de frasco e seringa | `dominio/desenho.test.ts` (0, fração, 50, 100, acima de 100, blend em mL, sem dado, texto sem verbo de instrução, escala, régua, fração da barra) + `textos.test.ts` |
| V09 | Movimento | Uma curva só `cubic-bezier(0.22, 1, 0.36, 1)` (antes 3); a mola ficou só na celebração da dose e no "Tudo feito hoje"; toque em botão de ícone 0,9 → 0,96; o êmbolo desliza até a nova marca. Reduzir movimento desliga tudo, como antes | e2e (reduzir movimento, nada animando depois) |

Cores (`npm run cores`, primeira tela em 390 × 844, antes → depois). O acento caiu ou ficou igual em todas as telas:

| Tela | Neutros (60+30) | Acento (10) | Status + protocolo |
|---|---|---|---|
| Hoje | 89,5 → 90,6% | 7,2 → 6,4% | 3,3 → 3,0% |
| Folha de dose | 96,7 → 97,0% | 1,0 → 0,5% | 2,3 → 2,5% |
| Protocolos | 92,7 → 93,2% | 4,3 → 4,3% | 3,0 → 2,5% |
| Detalhe | 96,4 → 96,4% | 0,7 → 0,6% | 3,0 → 3,0% |
| Estoque | 92,4 → 93,2% | 4,1 → 3,4% | 3,6 → 3,4% |
| Peso | 94,5 → 94,6% | 3,7 → 3,7% | 1,8 → 1,8% |
| Hoje (tudo feito) | 92,2 → 93,2% | 2,8 → 2,0% | 5,0 → 4,9% |

Página inteira (rolando): Hoje acento 4,4 → 2,9%; Hoje "tudo feito" 2,6 → 1,2%; Estoque 3,1 → 2,3%.

Conferido no build servido por `npm run pages` (Chrome automático, toque, 390 × 844 e 360 × 640, relógio parado): boas-vindas, Hoje com dados e vazia, folha de dose, Protocolos (com dados e vazio), detalhe, Reconstituição, Estoque (com dados e vazio), Peso (com gráfico e vazio), Configurações, Backup e o passo 1 da edição. 36 conferências: todo texto ≥ 4,5:1, nenhum alvo < 44 px, sem rolagem lateral, nenhum texto em inglês, console limpo, menor texto 14 px.

Tamanho do build (gzip): JS do app 74,1 → 74,7 KB; CSS 7,8 → 8,1 KB; fontes 55,2 → 70,1 KB (+15,0 KB da DM Mono 500 latina, só no primeiro carregamento, depois fica no cache offline). React e bibliotecas sem mudança.

Limitações desta rodada:
- A DM Mono desenha o zero cortado por uma barra (como em relógio digital); por isso ficou só nos horários. Doses, saldo, peso e dinheiro continuam na DM Sans com números de largura fixa.
- A seringa é sempre a de 100 unidades (1 mL), a mesma usada nas contas do app; outros tamanhos de seringa não são desenhados.
- Não testado em aparelho real (Chrome de computador simulando celular).

## Marca do app: frasco sólido

O símbolo do app deixou de ser a gota e passou a ser o frasco do logo escolhido pelo dono ("3C · Sólido": frasco cheio com a janela vazada). Frasco branco sobre o azul do acento (`#0B5FCC`), ocupando cerca de 62% do lado; no ícone maskable e no apple-touch ele fica menor (80% e 90% desse tamanho), dentro da zona segura de antes.

| Onde | Mudança | Conferido por |
|---|---|---|
| `tools/gerar-icones.mjs` | desenho da gota trocado pelo frasco; gera de novo favicon, 192, 512, maskable 512 e apple-touch 180 | `node tools/gerar-icones.mjs` + olhar o PNG 192 |
| `public/favicon.svg` e PNGs | regerados | `dominio/paleta.test.ts` (favicon branco sobre o acento) |
| Tela de abertura (splash) | usa os ícones do manifesto, então já mostra o frasco; não há desenho próprio | build |
| Cabeçalho, `index.html`, página 404 | não tinham a gota (só o favicon e o texto "Pep Tracker"); nada a trocar | busca no código |

Não mudaram: os desenhos de frasco e seringa das telas vazias e a seringa da calculadora (são ilustração, não marca).

Abertura: toda vez que o app abre, aparece o lockup (frasco do logo em #0B5FCC + "Pep Tracker" em DM Sans, 32 px) sobre o fundo claro. O frasco entra pela direita (desliza 186 px: largura do nome "Pep Tracker" + o espaço, para o nome aparecer no rastro dele) e esvazia ao mesmo tempo (a janela desce até o desenho do logo, com o menisco), e o nome é revelado no rastro dele, da direita para a esquerda. As três animações têm 100 ms de espera, 700 ms e a curva única da V09; depois ~400 ms parado e fade de 250 ms (~1,45 s). Só HTML e CSS no `index.html` (`#abertura`, fora do `#root`, `aria-hidden`): o app carrega por baixo, a tela se esconde sozinha no fim (`visibility: hidden` e `pointer-events: none`, sem JS que possa falhar) e com "reduzir movimento" nem aparece. Fonte: o `index.html` pré-carrega o mesmo arquivo local da DM Sans do app (o Vite troca o caminho pelo do build, sem baixar nada de fora, funciona offline) com `font-display: block`, então o nome não troca de fonte no meio. Conferido por e2e (nome presente, cabe em 360 px, some em até 3 s, não bloqueia toque, reduzir movimento não mostra) e `npm run cores` (usa reduzir movimento, a Hoje não muda).

Marca fixa no topo (`Marca` em `src/app.tsx`): barra de 52 px mais a área segura do aparelho, `sticky` no fluxo (por isso não cobre a primeira linha nem âncoras), com o frasco do logo no azul de acento (22 px; era escuro, o dono escolheu azul) e "Pep" (600) + "Tracker" (400, cor secundária) em 17 px, no mesmo recuo (20 px) das telas. Fundo igual ao do app; ao rolar ganha só uma linha fina embaixo (`linha`), sem sombra nem blur. Aparece só nas quatro telas com abas (Hoje, Protocolos, Peso, Estoque); telas internas (com "voltar"), boas-vindas, folhas e diálogos ficam sem ela, para não somar uma segunda linha de cabeçalho. É decorativa (frasco `aria-hidden`; o nome é só texto, sem link nem botão). Fica abaixo das abas, dos avisos (toast) e das folhas; o aviso "Sem internet" (também `sticky`) passa por cima dela. Conferido por e2e (contraste, alvos, rolagem lateral) e `npm run cores`.

## Rodada de 07/12/2026: aceite obrigatório e Termos/Privacidade completos

O dono notou que dava para entrar sem marcar as caixas do aceite. Aceite agora ligado à **versão dos termos** (`VERSAO_AVISO = '2'`, vigência 07/12/2026, em `src/telas/inicio.tsx`); a guarda única (`aceiteValido` em `Raiz` e `Inicio`, `src/app.tsx`) só libera o app com o aceite da versão atual.

| # | Tipo | Caminho de pular achado → como fechou | Coberto por |
|---|---|---|---|
| C01 | Alta | "Pular, ver o app primeiro" nas boas-vindas (aceitava e ia para a Hoje) → removido. O "Pular" do 1º passo do cadastro continua: só aparece depois do aceite e pula o cadastro, não o aceite | e2e 2 (nenhum botão "Pular" nas boas-vindas), e2e "restaurar só depois das 3 caixas" |
| C02 | Alta | `/restaurar` era rota pública: dava para restaurar dados antes de aceitar → saiu das rotas públicas. O "Já uso: restaurar backup" das boas-vindas virou botão que só habilita com as 3 caixas e grava o aceite antes de abrir o restaurar. O backup nunca traz o aceite (`CONFIG_LOCAL`, já existia) | e2e 2 (`#/restaurar` sem aceite volta às boas-vindas; botão inativo), e2e "restaurar só depois das 3 caixas", `auditoria.test.ts` (aceite do arquivo ignorado) |
| C03 | Alta | A guarda só checava "existe aceite", de qualquer versão → checa a versão. Quem aceitou a versão 1 volta às boas-vindas em qualquer endereço; ao aceitar a 2, vai direto para a Hoje (não cai no cadastro) | e2e "usuário antigo (aceite da versão 1)" |
| C04 | Conferido | Endereço direto (`#/hoje`, abas, `#/ajustes/backup`, `#/novo`, `#/sobre`, `#/instalar`, raiz), toque na notificação (`src/sw.ts` abre `#/hoje`), "Ir para Hoje" da tela de erro e links de `.ics` (o arquivo não tem link para o app): todos passam pela mesma guarda → boas-vindas | e2e 2 (12 endereços) |
| C05 | Conferido | Agendador de avisos e pedido de avisos só ligam com o aceite válido | código (`ok` em `Raiz`) |
| C06 | Pedido | Terceira caixa "Li e aceito os Termos de uso e a Política de Privacidade" (aceite expresso dos termos, padrão de clickwrap), com os links para Termos e Privacidade logo abaixo; "Começar" e "restaurar" só com as 3 caixas. Termos, Privacidade e "Não aceito" abrem sem aceite. Links ficam fora da caixa porque dentro dela teriam alvo < 44 px | e2e 2 e 3; primeiro acesso agora tem 7 toques (era 6) |
| C07 | Pedido | Termos de uso e Política de Privacidade reescritos (13 e 12 seções), com versão e data de vigência no topo, aviso de texto provisório até a revisão do advogado e marcadores [NOME DO RESPONSÁVEL] e [E-MAIL DE CONTATO] (também no "Sobre"). Conferido no código: sem analytics, sem `fetch`, fontes locais, notificação local sem servidor de push | `textos.test.ts` (nenhum verbo prescritivo) + e2e 2 (as duas telas abrem antes do aceite, com versão e marcadores) |

Pendente para o advogado: limitação de responsabilidade frente ao CDC (arts. 25 e 51), foro, base legal/papel de controlador na LGPD com dados só no aparelho, a frase sobre os registros técnicos do GitHub Pages e a terceira caixa como aceite válido.

## Rodada de 07/12/2026: e2e instável por horário e fuso

Não era data, dose do dia nem fuso: as três falhas (passo 36 no fuso padrão; passo 48 e passo 2 em `Asia/Tokyo`) eram o mesmo **teste frágil**. O teste digitava um endereço (`page.goto('#/...')`) no meio da animação de troca de tela, logo depois de um redirecionamento (guarda do aceite, `<Navigate replace>`) ou do "voltar" de uma tela salva. Nesse instante o react-router (View Transitions) aplica a tela antiga por cima da nova: endereço novo, tela velha, e o passo espera até estourar o tempo. Reproduzido isolado (goto `#/hoje` e `#/restaurar` sem aceite, em laço): travou em todas as 5 rodadas sem espera e em nenhuma das 230 navegações com espera; a captura do passo 36 mostrava o Estoque com o endereço do protocolo. Depender do fuso era só acaso de tempo de máquina.

Correção (só no teste): `esperaTrocaDeTela` em `e2e/fumaca.mjs` faz `goto`, `goBack` e `goForward` esperarem a troca em andamento terminar (`document.activeViewTransition` vazio) antes de navegar. Nenhum passo nem asserção mudou; o passo 2 continua provando que a caixa 18+ segue marcada depois de ir aos Termos e voltar. Limite conhecido: uma pessoa que aperte "voltar" do celular nos ~0,3 s da animação logo depois de um redirecionamento pode cair no mesmo caso do react-router (raro; não corrigido no app). E2e passa no fuso padrão, `Asia/Tokyo`, `America/Noronha` e `Pacific/Kiritimati`. Continua valendo: entre 00:00 e 00:30 do fuso do teste a dose das 00:00 ainda não está atrasada (use `E2E_FUSO`).

## Rodada de 07/12/2026: Exportar protocolo (relatório)

Botão **Exportar** (secundário, fundo branco) no fim do Detalhe do protocolo abre `#/protocolos/:id/relatorio`: uma folha no visual do app (claro, azul `#0B5FCC` só no frasco do cabeçalho, DM Sans; DM Mono só no horário) com nome e cor do protocolo, situação, período (início até o fim ou até hoje), ciclo, substâncias (dose informada com unidades, frequência, estoque), aderência, doses registradas (data, hora, dose, unidades da seringa), frascos usados (reconstituição, concentração, saldo, lote, validade) e peso/medidas do período. O relatório só descreve o que a pessoa registrou: nenhum texto avalia, sugere ou recomenda dose (coberto por `textos.test.ts`, que lê o arquivo novo). Rodapé em toda página impressa: "Registro pessoal informado pelo usuário. Não é recomendação médica." e a data e hora de geração.

| Parte | Onde | Coberto por |
|---|---|---|
| Montagem dos dados (função pura) | `src/dominio/relatorio.ts` | `relatorio.test.ts`: aderência com feitas, puladas e perdidas; horário que ainda não chegou não conta; dose com e sem unidades; período sem fim, com fim vencido e com fim futuro; peso só do período; frascos e estoque |
| Tela e impressão | `src/telas/relatorio.tsx`, bloco `@media print` no fim de `src/index.css` | e2e passo 37 (título, linha de dose com "2 mg" e "10 un", rodapé, contraste, alvos, rolagem lateral, 60-30-10, `window.print` chamado, botão e cabeçalho fora da impressão) |
| Marca | `src/ui/lockup.tsx` (o mesmo frasco e nome do cabeçalho fixo, que agora usa o componente) | e2e (cabeçalho fixo segue igual) |
| Trava do aceite | a rota fica dentro de `Raiz` como todas as outras | e2e passo 2 (`#/protocolos/x/relatorio` sem aceite volta às boas-vindas) |

Impressão: sem abas, cabeçalho fixo, faixas, avisos nem animação (só o `<main>` sai no papel); margem de 14 mm; cabeçalho das tabelas repete em toda página; linhas de tabela e de lista não se partem; o rodapé é o `<tfoot>` de uma tabela só de layout (`role="presentation"`), a única forma que repetiu no pé de cada página no Chrome (com `position: fixed` e margem negativa ele saiu só uma vez e por cima do conteúdo). Conferido com `page.pdf` A4 (3 páginas com 36 doses e 6 medições): cabeçalho da tabela e rodapé em todas as páginas. Não testado no Safari do iPhone nem no Chrome do Android (só Chrome de computador).

Cores (`npm run cores`, primeira tela do Detalhe): neutros 96,5%, acento **0,6% → 0,6%** (o botão novo não tem azul); página inteira do Detalhe 4,6%. O botão do relatório e a tela dele são secundários; o único azul da tela do relatório é o frasco do cabeçalho e o foco.

Sem "Compartilhar": o `navigator.share` só aceita arquivo pronto, e um HTML solto perderia o estilo (CSS e fonte ficam no app) ou exigiria juntar tudo num arquivo só; o texto puro perderia as tabelas. O celular já oferece compartilhar o PDF depois de "Salvar em PDF" (ver abaixo), sem código novo e sem nada sair do aparelho sem a pessoa escolher.

Como a pessoa salva em PDF: toca em "Salvar em PDF / Imprimir". Android (Chrome): destino "Salvar como PDF", depois "Salvar" (e daí compartilhar). iPhone (Safari): na tela de impressão, afastar os dedos sobre a prévia (ou o botão de compartilhar) para virar PDF e "Salvar em Arquivos". Computador: destino "Salvar como PDF". O nome do arquivo vem do título (nome do protocolo).

Também corrigido: `tools/medir-cores.mjs` gravava o aceite da versão 1 dos termos e, desde a versão 2, ficava preso nas boas-vindas (`npm run cores` não passava); agora grava a versão 2.

## Rodada de 08/12/2026: Exportar completo (relatório único, peso, escalas, locais, antes e depois)

Um relatório só, montado pelo que a pessoa registrou no período (`montarRelatorio` em `src/dominio/relatorio.ts`). Ele nunca decide para que serve um peptídeo: sem faixa "ideal", sem nota, sem classificação de saúde (o IMC sai só como número) e nunca recomenda dose. Seguiu o desenho aprovado (`Exportar-completo`, `Relatorio-D`, `Antes-depois`).

| Parte | O que ficou | Onde | Coberto por |
|---|---|---|---|
| Dados | Banco **versão 4**: tabela `notas` (nota 0–10 de cada escala, uma por dia). Campos opcionais novos: `Protocolo.acompanhar`, `Protocolo.escalas`; config `pessoa` (nome, nascimento, altura, sexo) e `metaPesoKg`. O local da dose já existia (`Aplicacao.local`). Backup **formato 2** exporta e importa tudo isso; formato 1 (sem esses campos) continua importando; app antigo recusa o formato 2 ("versão mais nova") em vez de perder dados calado | `dados/db.ts`, `repo.ts`, `validar.ts`, `backup.ts` | `dados/escalas-backup.test.ts`: banco v3 → v4 sem perder nada; nota única por dia; apagar protocolo apaga as notas; ida e volta do backup com todos os campos novos; backup antigo importa; nota inválida recusa, meta/pessoa inválidas são ignoradas |
| 1. Parte fixa | Cabeçalho com logo e "Gerado em"; dados da pessoa só se preenchidos (Configurações → "Seus dados (relatório)", `#/ajustes/pessoa`); protocolo (período, frequência, frasco, concentração, situação, ciclo, dose registrada por fase); cards (doses feitas de previstas, frascos usados e saldo do atual); aderência com uma casa por dose prevista (tracejada em vermelho sem registro, cinza se pulada) e, em protocolo diário, grade de quadrados (coluna = semana); anotações das doses; rodapé com o aviso em toda página e "Página X de Y" | `telas/relatorio.tsx`, `ui/graficos-relatorio.tsx`, `index.css` (`@media print`) | `relatorio.test.ts` (casas, grade diária, anotações, idade); e2e "exportar SEM peso" |
| 2. Peso e medidas | Só com peso registrado no período **e** "Peso e medidas" ligado: tabela de evolução (peso, cintura, quadril, braço, coxa, IMC se houver altura) com início, fim, diferença com seta (verde ↓ caiu, vermelha ↑ subiu) e mini tendência; gráfico do peso com a meta tracejada em verde (o mesmo `Grafico` da aba Peso, que ganhou a linha da meta); peso por semana × dose (barras, faixa da dose no topo, linha na troca, média de cada fase tracejada, caixas com a média por semana, legenda "Compara só os seus registros; não mostra causa."). **Meta de peso** nova na aba Peso: "Definir meta de peso", a pessoa digita o valor (o app não sugere), card "Meta X kg · faltam Y kg" com barra | `dominio/relatorio.ts` (`secaoPeso`, `fasesDeDose`, `semanasDePeso`, `mediasPorFase`, `progressoMeta`), `telas/corpo.tsx` | `relatorio.test.ts` (seção com e sem peso, peso fora do período, "peso" desligado, IMC só com altura; fases; variação semanal e média por fase; meta para perder e ganhar); e2e "exportar COM peso" |
| 3. Escalas pessoais | Detalhe do protocolo → "Acompanhar" (`#/protocolos/:id/acompanhar`): "O que você quer acompanhar?" (liga/desliga Peso e medidas, Fotos), "Minhas escalas" com "+ Criar escala" (nome livre; a pessoa escolhe se 10 é melhor ou pior) e um card "Como está hoje? · escala" com 0 a 10. No relatório: cards "Pele ↑ 4 → 7" (verdes quando vão para o lado melhor), gráfico das escalas × faixa de dose e tabela com início, fim, diferença e média por dose. O padrão dos botões fica em `acompanharPadrao` (`dominio/acompanhar.ts`), uma função só para outra tarefa trocar pelas tags do peptídeo; hoje é **ligado**, que é o que o app já fazia (desligado tiraria o peso dos relatórios que já tinham) | `telas/acompanhar.tsx`, `dominio/acompanhar.ts` | `relatorio.test.ts` (só escalas com nota; lado "melhor"; médias por fase); e2e (cria escala, marca 7, relatório mostra a seção) |
| 4. Locais de aplicação | Mapa de frente e de costas com os polígonos do react-body-highlighter **2.0.5** (MIT; versão conferida com `npm view`), só os dados copiados para `dominio/musculos.ts` com a licença no comentário e crédito em Sobre → "Créditos" e embaixo do mapa. Músculos de cada local em intensidades do azul pela contagem; barras por local e "menos → mais". esq./dir. é o lado da pessoa: de frente, o lado esquerdo dela fica à direita de quem olha | `dominio/locais.ts`, `ui/graficos-relatorio.tsx` | `relatorio.test.ts` (contagem com região e lado; pulada e sem local não contam; lado do polígono nas duas vistas; só os músculos do lado certo são pintados) |
| 5. Antes e depois | Na tela de exportar: "Relatório do protocolo" (caixa) e "Gerar antes e depois" (liga/desliga; só com "Fotos" ligado e 2+ fotos). O app sugere a primeira foto do período como Antes e a última como Depois; "Trocar antes / Trocar depois" e tocar numa foto troca. Página própria com "N dias", o período, as duas fotos grandes com data e peso, e cards de diferença (peso, cintura, quadril, meta), cada um só se houver dado (sem peso se "Peso e medidas" estiver desligado). Botão final "Gerar PDF · N páginas" | `telas/relatorio.tsx`, `dominio/relatorio.ts` (`antesDepois`) | `relatorio.test.ts` (último registro até a data de cada foto, diferença só com as duas pontas); e2e (antes e depois = uma página a mais; só ele = 1 página) |

**Páginas.** "Página X de Y" vem da margem da página (`@page { @bottom-right { content: counter(page) ... counter(pages) } }`), que funciona no Chrome e no Edge (computador e Android). O Safari do iPhone não desenha margens de página: lá sai só o aviso em toda página (o `<tfoot>` de cada folha), sem o número. O "N páginas" do botão é **estimado** antes de imprimir: uma cópia escondida do documento na largura do papel (A4, margens 12/14/16 mm, impresso a 80%) é medida e as quebras são simuladas (`contarPaginas`, blocos não se partem). O e2e confere que o número do botão é igual ao número de páginas do PDF do Chrome nos três casos (sem peso; com peso; com antes e depois; só antes e depois). Em outro navegador ou com outro tamanho de papel o número pode diferir.

Saiu do relatório (o desenho aprovado não tem): a tabela "Doses registradas" linha a linha e a lista de frascos. Ficaram resumidas em "Dose registrada" (fases), nas casas de aderência, nas anotações e no card de frascos.

Limitações: as fases de dose usam a 1ª linha do protocolo (em protocolo com várias substâncias, as outras aparecem só na lista e na aderência); não dá para renomear nem apagar uma escala (só criar); o card "Como está hoje?" fica na tela Acompanhar (não na Hoje); o mapa não tem glúteo como local (as opções de local da dose não mudaram).

Cores (`npm run cores`, primeira tela 390 × 844, antes → depois): Hoje 6,4 → 6,4%; Folha de dose 0,5 → 0,5%; Protocolos 4,3 → 4,3%; Detalhe 0,6 → 0,6%; Estoque 3,4 → 3,4%; Peso 3,8 → 3,8% (acento). O relatório não usa fundo azul fora de botão (casas, barras e mapa são SVG; o e2e confere 60-30-10, contraste, alvos de 44 px e rolagem lateral na tela de exportar, com e sem peso, e na tela Acompanhar).

Conferido: `npm ci && npm test && npm run build` sem erro nem aviso; `npm run e2e` (58 passos, 2 novos: exportar sem peso e com peso + escala + antes e depois, cada um comparando o "N páginas" do botão com as páginas do PDF do Chrome). Não testado no Safari do iPhone nem no Chrome do Android.

## Tags internas do catálogo (grupo e tags por peptídeo)
Cada item de `SUGESTOES` ganhou `grupo` (7 do índice do guia) e `tags?` (pele, cabelo, sono, gh), invisíveis: nenhuma tela mostra. Só decidem o padrão de "O que você quer acompanhar?" (`acompanharPadrao`): peso e medidas se for "Perda de peso" ou gh; fotos se pele ou cabelo; nome fora do catálogo liga os dois. O padrão é gravado no protocolo ao CRIAR (`protocolo-novo.tsx`); editar não mexe. Protocolos que já existem, sem escolha salva, continuam com os dois ligados (`acompanharDe`), então nenhum relatório perde peso nem fotos. Teste: `sugestoes.test.ts`.

