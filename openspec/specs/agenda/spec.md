# agenda Specification

## Purpose
Programar e acompanhar rotinas por setor e responsável. Garantir acesso restrito e histórico consistente das ocorrências do piloto.

## Requirements

### Requirement: Responsável por dia da semana
A gestão SHALL poder configurar um responsável padrão e uma substituição para cada dia ativo da rotina semanal.

#### Scenario: Distribuição semanal
- **WHEN** a gestão usa Ana como responsável padrão e seleciona Bia para quarta-feira
- **THEN** a mesma rotina gera ocorrências de quarta-feira para Bia e as demais para Ana, com cada pessoa acessando somente suas próprias ocorrências

### Requirement: Agenda isolada e consistente
A API SHALL restringir dados pela organização da sessão e ocorrências do colaborador ao seu responsável nominal.

#### Scenario: Consulta simultânea
- **WHEN** duas sessões consultam o mesmo mês de uma rotina semanal
- **THEN** existe no máximo uma ocorrência por rotina e data local

#### Scenario: Execução impedida
- **WHEN** o responsável informa o motivo do impedimento e depois conclui a ocorrência
- **THEN** a gestão consulta ambas as transições com autor e horário

#### Scenario: Acesso por identificador
- **WHEN** um colaborador tenta consultar ou alterar a ocorrência de outra pessoa
- **THEN** a API recusa o acesso

#### Scenario: Atualização concorrente
- **WHEN** duas requisições alteram a mesma versão
- **THEN** apenas uma transição é gravada e a outra sessão pode consultar o estado atual
