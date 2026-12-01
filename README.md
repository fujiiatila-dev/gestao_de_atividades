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

1. Entre como gestora e cadastre a rotina **Abertura da recepção** com instrução e horário. Em **Semanal**, selecione Ana e marque segunda e quarta. Selecione Bia e marque quarta. Na quarta, as duas compartilham a mesma ocorrência e o mesmo status.
   Mudanças entram em vigor na primeira ocorrência elegível. Se ainda faltarem pelo menos dez minutos para o horário da tarefa, a edição pode valer no mesmo dia.
2. No calendário mensal, filtre por setor e responsável. Selecione uma das datas programadas para abrir o quadro.
3. Em uma segunda sessão, entre como Ana. Abra a mesma data em largura de celular. Registre um impedimento com o motivo **Chave da recepção indisponível**.
4. Na sessão da gestora, acompanhe a atualização automática em até um minuto. Como Ana, conclua a atividade. Confira no histórico autor, horário, motivo e sequência das transições.
5. Entre como Bia e confira que a tarefa de Ana está fora da sua agenda. Os testes da API também cobrem tentativa direta por identificador e isolamento entre organizações.

## Repetir as verificações

O workflow em [.github/workflows/ci.yml](.github/workflows/ci.yml) registra a sequência completa para Node 22 e PostgreSQL 16. Para rodar o frontend no checkout:

```powershell
npm ci --prefix frontend
npm run lint --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
```

Para testar a API com PostgreSQL local acessível pelo host, configure `DATABASE_URL` no processo. O teste cria um schema temporário dedicado.

```powershell
npm ci --prefix backend
npm run lint --prefix backend
npm run build --prefix backend
npm test --prefix backend
```

Para a jornada de navegador, use um Compose de demonstração com o seed recém-aplicado e as contas fictícias ainda com a senha temporária. O teste cria uma rotina, executa as transições em largura de 390 px, verifica o histórico e restaura as senhas temporárias.

```powershell
cd tests/e2e
npm ci
npx playwright install chromium
$env:DEMO_PASSWORD = 'Exemplo-Agenda-Local'
npm test
cd ../..
```

No Windows com Microsoft Edge instalado, defina `$env:BROWSER_CHANNEL = 'msedge'` para usar esse navegador. A variável `AGENDA_URL` permite testar outra porta local.

## Operação

O frontend Angular 18 usa a API Node/TypeScript em `/api` na mesma origem. PostgreSQL armazena usuários, sessões, rotinas, ocorrências e histórico. A recorrência usa a data local da empresa em America/Sao_Paulo.

Consulte [deploy e restauração](DEPLOY.md), [decisões do piloto](docs/pendencias-mvp.md) e [padrão visual](DESIGN.md). O núcleo funciona com o produto de referência desligado. WhatsApp, IA e calendários corporativos ficam para uma fase posterior.
