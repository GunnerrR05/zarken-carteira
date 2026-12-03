# Zarken Carteira — especificação aprovada (01/12/2026)

Gestão da carteira de clientes da Anna (GO/DF): **nenhum cliente esquecido**.
Registrar contatos, reativar inativos, oferecer suprimentos na hora certa e acompanhar a meta.

## Tecnologia
- Vite + React + TypeScript + PWA, publicado no GitHub Pages (repositório público, **sem dados de clientes**).
- Instalado pelo **Chrome**: ícone na área de trabalho, janela própria, funciona sem internet.
- Dados no PC (IndexedDB, armazenamento permanente).
- Backup automático na pasta do **Google Drive para computador** (ao fechar e 1x por dia) + backup/restauração manual.

## Segurança
- Login com senha e botão **Bloquear** (atalho Ctrl+L).
- 3 senhas erradas → pede o **código de recuperação** (escolhido pelo Alan) e depois uma nova senha.
- Bloqueio automático por tempo parado: opção nas Configurações, **desligada por padrão**.
- **Dados criptografados** (AES-256-GCM): clientes, contatos, vendas, importações e metas ficam
  embaralhados no computador. A chave dos dados fica trancada pela senha e pelo código de recuperação
  (PBKDF2, 310 mil iterações) e só existe na memória enquanto o app está desbloqueado.
- Sem a senha **e** sem o código, os dados não podem ser recuperados por ninguém.
- Os backups também serão criptografados. Planilhas exportadas para Excel saem abertas.

## Telas
- Do PDF: Menu, Painel do Dia, Listar Carteira, Registrar Contato, Reativação, Suprimentos, Metas e Vendas,
  Dashboard, Mensagens.
- Adaptadas do zarken-crm: Cadastrar Cliente, Buscar Cliente, Follow-ups, Agenda, Configurações.
- Menu: Importar Planilha, Backup, Restaurar, Backup na nuvem, Personalizar.

## Cliente
- Campos da `carteira_inicial_GO_DF.xlsx` + nome da pessoa de contato.
- Segmento: COMUNICAÇÃO VISUAL, SUBLIMAÇÃO, DTG, DTF, UV, OUTROS (texto opcional).
- VIP manual. **Arquivar** = some das listas, pode voltar.
- Grupo: compra de qualquer empresa do grupo mantém o grupo ativo.
- Histórico de contatos nunca é apagado.

## Regras
- **Inativo**: mais de 90 dias corridos sem compra (automático).
- **Registro de 90 dias**: só compra renova; aviso 15 dias antes; ao vencer, alerta perguntando se arquiva
  (nunca sai da carteira sozinho).
- **Registro CRM** (tela própria, abaixo de Carteira): CRM registrado à mão no sistema da empresa para
  trabalhar um cliente inativo. Empresa (inativo da carteira ou nome digitado) + data; vence em data + 90 dias
  (no dia 91 o cliente fica livre). Do dia 80 ao 90: aviso todo dia no Painel do Dia, notificação do Windows e
  janela ao abrir o app (uma vez por dia). Depois do dia 90 só marca "CRM vencido". "Registrei de novo"
  troca a data e recomeça a contagem. Independe do registro de 90 dias renovado por compra.
- **Suprimentos**: próxima oferta = última compra + ciclo − 3 dias; ciclo sugerido = média entre compras;
  ela pode trocar por 7, 14, 30, 45, 60 ou 90 dias.
- **WhatsApp**: só abre a conversa do contato.
- **Mensagens**: modelos com campos automáticos e versões alternadas.

## Relatório de vendas (.xlsx do sistema da empresa)
- Importa quando quiser (normalmente mensal). Usa só a **Planilha1** (a Planilha2 são fórmulas de resumo).
- Os relatórios reais trazem só as vendas da Anna.
- **Todos os TIPOs contam na meta**; o dashboard mostra só TINTA, PAPEL, CONSUMÍVEIS e PEÇA.
- TP MOVTO é ignorado.
- Linha repetida não soma de novo (filial + NF + item + qtd + valor + data; a coluna PEDIDO vem vazia).
- **O relatório é sempre o certo**:
  - nome que não bate → ela vincula uma vez e o sistema lembra;
  - cliente fora da carteira → alerta, ela escolhe adicionar ou vincular;
  - cliente arquivado que comprou → alerta perguntando se volta a ser ativo.
- **Registrar Compra** manual (data, valor, categoria): reativa o cliente na hora e conta na meta de forma
  provisória; quando o relatório trouxer a compra, o sistema pergunta se substitui.

## Meta
- Ciclo do **dia 24 ao dia 23**, com o nome do mês em que termina (24/11–23/12 = Dezembro).
- Preciso vender por dia = falta ÷ dias corridos restantes (contando hoje).

## Ordem de construção
1. Base, login, menu, banco, importar carteira.
2. Listar Carteira, Cadastrar/Buscar, Registrar Contato, Painel do Dia.
3. Importar relatório, Metas e Vendas, Registrar Compra.
4. Reativação, Suprimentos, Follow-ups.
5. Dashboard, Mensagens, Agenda.
6. Backup no Google Drive, Personalizar, Configurações, publicação no GitHub Pages.

## Detalhes definidos na construção (podem ser ajustados)
- **Tipos de contato**: WhatsApp, Ligação, Visita, E-mail. **Resultados**: Sem resposta, Retornar depois,
  Interessado, Pediu orçamento, Comprou, Sem interesse.
- **Sem contato há 30+ dias**: conta a partir do último contato (ou do cadastro, se nunca houve contato).
- **Reativação**: status Não iniciado → Em contato (a cada tentativa) → Reativado ou Perdido.
  Uma compra de cliente inativo (manual ou do relatório) marca **Reativado** sozinha.
  "Perdido" pede o motivo da parada (opcional) e pode ser desfeito.
- **Suprimentos**: com uma compra só, o ciclo fica em 30 dias até haver mais compras.
  Depois de registrar uma oferta, o cliente volta para a lista 7 dias depois (aguardando resposta).
  "O que costuma comprar" = os 2 itens mais comprados no último ano.
- **Follow-ups**: abas Atrasados, Hoje, Próximos e Sem data marcada; "Reagendar" só muda a data.
- **Mensagem de reativação**: texto padrão editável, com {saudacao}, {nome}, {empresa}, {equipamento}.
- **Dashboard**: período padrão = últimos 6 meses; agrupa por mês ou semana; tinta em litros e papel em
  metros (medida do relatório), consumíveis e peças em unidades. Cores validadas para daltonismo.
- **Mensagens**: o modelo de Suprimentos usa o texto do PDF; os outros textos padrão foram escritos por mim e
  são editáveis. Ordem da escolha automática: Pós-venda (7 a 14 dias após a compra, uma vez) → Suprimentos
  (ativo com oferta vencendo) → Reativação (inativo que já comprou) / Atualizar cadastro (inativo sem compra)
  → campanhas vigentes do público do cliente → Campanha do mês. Campo vazio (ex.: equipamento) fica visível
  com aviso antes de copiar. Cada cópia fica registrada em "Ver quem já recebeu" e avança a versão.
- **Agenda**: lembrete sem lembrete / na hora / 15 min / 1 h / 1 dia antes; compromisso sem hora avisa no dia
  anterior às 08:00. O lembrete só aparece com o app aberto (também como notificação do Windows, se ela
  permitir).
- **Planilha da carteira = formato da carteira_inicial_GO_DF.xlsx**: o *Exportar Excel* da Carteira gera
  exatamente esse formato (aba CLIENTES, mesmas 19 colunas, mesma ordem, datas como datas), para editar no
  Excel (inclusive linhas novas) e importar de novo. A importação também aceita planilhas exportadas antes
  dessa mudança. Só mudam os campos que vêm preenchidos; célula vazia não apaga. Cliente novo (planilha ou
  cadastro à mão) começa o registro de 90 dias no dia da entrada.
- **Atualizar Planilha** (menu, abaixo de Importar Planilha): para listas de clientes da gerente, no formato da
  carteira inicial. Só acrescenta clientes novos; quem já existe (mesmo CNPJ/CPF, ou mesmo nome sem documento)
  é pulado sem mudar nada; arquivados também são pulados e aparecem como "estava arquivado"; linhas repetidas
  no arquivo entram uma vez só. Resumo com os adicionados e os pulados. Novos começam o registro no dia.
- **Carteira**: clicar no título da coluna ordena (crescente → decrescente → ordem padrão por urgência).
- **Data de Cadastro**: coluna na Carteira (ao lado do Próximo Contato, ordenável). Cadastro à mão = dia atual.
  Importar/Atualizar Planilha leem a coluna "Data de Cadastro" (aceita dd/mm/aaaa, com ou sem hora); sem ela,
  cliente novo fica com o dia da importação. O Exportar Excel leva essa coluna no fim (depois das 19 da inicial).
- **Situações**: Ativo e Inativo (pelas compras, 90 dias), **Prospect** (lead que ainda não comprou; vira Ativo
  sozinho na primeira compra, sem contar como "reativado") e **Suspenso** (CNPJ cancelado / não trabalha mais;
  fica arquivado só para consulta). Cadastro novo começa como Prospect (dá para escolher Cliente). Carteira:
  filtro com as 4 situações, botão Suspender / Tirar suspensão. Editar permite Suspenso. Na planilha, a coluna
  Situação aceita PROSPECT e SUSPENSO (este suspende e arquiva).
- **Relatório de vendas, colunas**: EXPEDIDA = quantidade de unidades do item na linha; UNIT LIQUIDO = valor de
  cada unidade; TOTAL LIQUIDO = valor total da linha (é o que soma na meta). Uma nota fiscal pode ter várias linhas.
- **Dashboard → Produtos vendidos**: todos os tipos do relatório. "Ver por": Segmento (coluna LINHA), Modelo (tintas
  com todas as cores juntas: 4 primeiros caracteres do SKU, ex. T46C) e Produto (pelo SKU; sem SKU ou "TODOS", pelo
  nome do item). Colunas: Unidades (EXPEDIDA), Litros (tinta) / Metros (papel) (MED.TOT) e Valor (TOTAL LIQUIDO).
  Filtros: período, UF, cliente, categoria, segmento e busca por produto; ordena pelo título; Exportar Excel.
  Cartões de Tinta e Papel mostram também as unidades. O app guarda o SKU das vendas; vendas importadas antes
  ganham o SKU quando o relatório é importado de novo.
- **VIP**: continua SIM/NÃO, marcado à mão (as faixas VIP10/20/30/40 das tabelas da EPCENTER não entram).
- **Exportar PDF** (Dashboard e Metas e Vendas): arquivo baixado direto, com logo e data. Dashboard: cartões,
  gráfico, tabela por período, participação, ranking e Produtos vendidos no nível/filtros da tela. Metas e Vendas:
  meta, vendido, falta, por dia, % e situação, vendas por tipo, 10 clientes que mais compraram no mês, relatórios
  importados e histórico de metas.
- **Excluir relatório** (Metas e Vendas): tira as vendas do relatório, recalcula a última compra dos clientes e
  refaz os "nomes sem cliente" daquele relatório; o registro de 90 dias renovado não volta atrás.
- **Compra registrada à mão × relatório**: a compra à mão conta na meta de forma provisória. Ao importar um
  relatório, toda compra à mão com data dentro do período do relatório sai da meta sozinha (o relatório já traz a
  venda), e o resumo da importação lista quais foram trocadas. Compras à mão fora do período continuam contando.
  (Substitui a antiga aba "Compras à mão no relatório".)
- **Produtos vendidos** usa só as linhas dos relatórios (compra à mão não tem produto/segmento). "Sem Segmento"
  ali = linhas do relatório com LINHA vazia ou "#N/A".
- **Compras à mão** (Metas e Vendas): lista todas as compras registradas à mão que contam na meta, com Apagar
  (uma ou todas), para valor digitado errado. Ao apagar, a última compra do cliente é recalculada.
