# Operação da Agenda Operacional

## Desenvolvimento e homologação

O Compose cria rede e volume exclusivos. O frontend atende em `127.0.0.1:4310`. A API aplica as migrações antes de aceitar requisições. No Windows, copie `.env.example` para `.env` com `Copy-Item .env.example .env`. Em Linux, use `cp .env.example .env`. Execute `docker compose up -d --build --wait`, depois `docker compose ps`. O endpoint `/api/health` verifica a API pelo mesmo proxy usado pelo navegador. Use `docker compose down` para encerrar preservando o banco. O seed é explícito, conforme o README.

## Backup e ensaio de restauração

Use Node 22 e o Docker CLI na pasta do Compose. Em uma implantação com mudanças de esquema, faça o backup antes da atualização. Guarde o dump com acesso restrito e mantenha cópia cifrada fora da máquina.

```sh
node scripts/database.mjs backup agenda-piloto.dump
node scripts/database.mjs restore agenda-piloto.dump agenda_restore_ensaio
docker compose exec -T db psql -U agenda -d agenda_restore_ensaio -c "\dt"
```

A restauração exige um nome de banco novo com prefixo `agenda_restore_`, aplica o dump em uma transação e exibe as relações. Para repetir, escolha outro destino. Compare as contagens de usuários, ocorrências e histórico com a origem no instante do backup. Para recuperação real, pare a API, restaure em um banco novo, aponte `POSTGRES_DB` no ambiente para o banco recuperado e suba novamente o projeto. Nos exemplos, ajuste `-U agenda` caso tenha escolhido outro usuário.

## Publicação opcional

O workflow CI valida backend, frontend e Compose em push e pull request. Após um push aprovado na main e CI verde, o workflow de publicação consulta a variável de repositório `DEPLOY_ENABLED`. A publicação exige o valor `true`, permissões de escrita em packages e aprovação do ambiente `production` quando configurada. Imagens de API e frontend recebem a tag do SHA completo.

1. Provisione uma VPS Linux com Docker e Compose, usuário de deploy autorizado, e diretório próprio `/opt/agenda-operacional`. Configure chave SSH dedicada e confira a chave pública do host por canal confiável. Para pacotes GHCR privados, autentique a VPS com acesso apenas de leitura aos pacotes.
2. Aponte DNS de um domínio dedicado à VPS. O proxy Caddy do exemplo precisa das portas 80 e 443 disponíveis e solicita TLS automaticamente. Em VPS compartilhada, conecte o proxy HTTPS existente à porta de loopback do frontend e omita o serviço Caddy deste exemplo, adaptando o workflow antes da ativação.
3. Crie `.env` privado no diretório de implantação, com `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD` e `AGENDA_DOMAIN`. Gere senha aleatória própria em hexadecimal (32 bytes ou mais), adequada também à URI PostgreSQL. Restrinja acesso ao arquivo ao usuário de deploy.
4. Cadastre no ambiente GitHub production os segredos `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_KEY` e `DEPLOY_KNOWN_HOSTS`. Configure a variável de repositório por último. Uma nova execução bem-sucedida de CI para um push na main habilita o job. A VPS recebe os manifests desse mesmo commit, aplica migrações e verifica a saúde.
5. Provisionar a primeira gestora requer `npm run bootstrap` na API com `BOOTSTRAP_EMAIL` e `BOOTSTRAP_PASSWORD` injetados no processo. Use um gerenciador de segredos. Homologue login por HTTPS e troca de senha antes de cadastrar dados reais.

## Rollback

Identifique o último SHA validado. Recupere os manifests desse commit e defina `IMAGE_BASE` e `IMAGE_TAG` no ambiente da VPS. Se o esquema antigo for incompatível, restaure primeiro o backup pré-atualização em banco separado. Execute os comandos no diretório da implantação.

```sh
docker compose -f compose.yaml -f compose.production.yaml pull
docker compose -f compose.yaml -f compose.production.yaml up -d --no-build --wait
docker compose -f compose.yaml -f compose.production.yaml ps
```

Confira o certificado, `/api/health`, a sessão, o calendário e uma alteração de status com histórico. A validação local cobre a configuração Compose e o banco. Publicação GHCR, acesso SSH, DNS e emissão TLS pública precisam de homologação no destino.
