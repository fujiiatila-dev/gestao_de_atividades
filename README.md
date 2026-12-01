# Agenda Operacional

Agenda independente para uma gestora programar atividades pontuais ou semanais e acompanhar sua execução por setor. O colaborador consulta as próprias tarefas e registra o que aconteceu pelo celular.

## Subir o piloto no Windows

Requisitos: Git e Docker com Compose v2 ou posterior, usando containers Linux. No checkout da Agenda, execute em PowerShell:

```powershell
Copy-Item .env.example .env
docker compose up -d --build --wait
docker compose run --rm -e DEMO_PASSWORD=Exemplo-Agenda-Local api npm run seed
```

Abra **http://127.0.0.1:4310**. A primeira inicialização cria o banco e aplica as migrações. O seed prepara contas fictícias com a senha temporária informada no comando. Troque-a ao entrar. Use `gestora@agenda.test` para gestão e `ana@agenda.test` ou `bia@agenda.test` para execução. Para encerrar preservando o banco local, execute `docker compose down`.

## Demonstrar o fluxo

1. Entre como gestora e consulte os setores e colaboradores. Cadastre a rotina **Abertura da recepção**, com instrução, horário 07:00, Ana como responsável e dois dias da semana.
2. No calendário mensal, filtre por setor e responsável. Selecione uma das datas programadas para abrir o quadro.
3. Em uma segunda sessão, entre como Ana. Abra a mesma data em largura de celular. Registre um impedimento com o motivo **Chave da recepção indisponível**.
4. Na sessão da gestora, acompanhe a atualização automática em até um minuto. Como Ana, conclua a atividade. Confira no histórico autor, horário, motivo e sequência das transições.
5. Entre como Bia e confira que a tarefa de Ana está fora da sua agenda. Os testes da API também cobrem tentativa direta por identificador e isolamento entre organizações.

## Operação

O frontend Angular 18 usa a API Node/TypeScript em `/api` na mesma origem. PostgreSQL armazena usuários, sessões, rotinas, ocorrências e histórico. A recorrência usa a data local da empresa em America/Sao_Paulo.

Consulte [deploy e restauração](DEPLOY.md), [decisões do piloto](docs/pendencias-mvp.md) e [padrão visual](DESIGN.md). O núcleo funciona com o produto de referência desligado. WhatsApp, IA e calendários corporativos ficam para uma fase posterior.
