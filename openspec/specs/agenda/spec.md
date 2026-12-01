# agenda Specification

## Purpose
Programar e acompanhar rotinas por setor e responsável. Garantir acesso restrito e histórico consistente das ocorrências do piloto.

## Requirements

### Requirement: Responsável por dia da semana
A gestão SHALL configurar os dias da semana por responsável. A mesma data pode ter vários responsáveis e gera uma única ocorrência com execução compartilhada.

#### Scenario: Distribuição semanal
- **WHEN** Ana é escalada na segunda e na quarta e Bia é escalada na quarta
- **THEN** na segunda apenas Ana tem acesso e na quarta ambas veem a mesma ocorrência, inclusive as mudanças de status e o histórico

#### Scenario: Primeira ocorrência elegível
- **WHEN** a gestão altera uma rotina
- **THEN** a escala revista entra em vigor na primeira data programada que respeita pelo menos dez minutos de antecedência, no fuso da agenda, preservando ocorrências executadas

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
