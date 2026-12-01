## ADDED Requirements

### Requirement: Calendário por mês e semana

A agenda SHALL oferecer visão semanal e mensal com os mesmos filtros e acesso ao quadro diário.

#### Scenario: Alternar para a semana

- **WHEN** a pessoa alterna de Mês para Semana
- **THEN** a agenda mostra a semana da data exibida, preservando os filtros

#### Scenario: Consultar a semana no celular

- **WHEN** a pessoa abre a semana em uma tela estreita
- **THEN** as tarefas aparecem agrupadas por dia em ordem de horário e podem abrir o quadro da data correspondente

#### Scenario: Focar no calendário

- **WHEN** a pessoa abre o calendário
- **THEN** os controles de período, visão e filtros ficam na barra lateral do calendário, com um botão para voltar ao menu principal
- **AND** em telas estreitas a barra abre sob demanda e o calendário ocupa a largura disponível

#### Scenario: Voltar ao menu

- **WHEN** a pessoa seleciona Voltar na barra do calendário
- **THEN** apenas o conteúdo da barra dá lugar ao menu principal, preservando a grade, o período e os filtros

### Requirement: Acompanhamento das tarefas em Pessoas

A gestão SHALL iniciar em Pessoas e acompanhar a evolução das tarefas por período, com filtro de usuário. Colaboradores SHALL acessar somente as próprias ocorrências no painel. Uma ocorrência compartilhada aparece na contagem de cada responsável.

#### Scenario: Entrada por perfil

- **WHEN** uma pessoa entra sem um endereço de tela explícito
- **THEN** a gestão vê Pessoas e o colaborador vê o painel das próprias tarefas

### Requirement: Expediente da agenda

A gestão SHALL configurar a faixa de expediente da organização. A visualização semanal SHALL abrir nessa faixa e permitir expandir a exibição quando houver tarefas fora dela.

#### Scenario: Redimensionar a semana

- **WHEN** a gestão salva um novo horário de expediente
- **THEN** a grade semanal usa o novo intervalo e permite revelar tarefas marcadas fora dele
