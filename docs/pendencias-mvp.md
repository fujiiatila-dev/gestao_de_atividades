# Decisões do piloto

| Pergunta | Premissa adotada | Impacto |
| --- | --- | --- |
| Quais serviços externos participam do primeiro teste? | A agenda funciona integralmente no ambiente local. WhatsApp, IA e calendários corporativos ficam para evolução. | O piloto dispensa credenciais externas. |
| Qual destino de publicação usar? | A autorização inicial cobre entrega e commits locais. | Domínio, ambiente e autorização de publicação serão definidos antes do deploy externo. |
| Como identificar a conta? | Usar e-mail como login das contas locais. | A troca e a recuperação administrativa de senha funcionam dentro da aplicação. |
| Qual versão do Angular adotar na publicação? | O piloto usa Angular e Material 18 conforme o escopo. | Na auditoria das dependências de produção, npm indicou dez pacotes afetados (quatro de severidade alta) e sugeriu Angular 22.3.0. Trivy apontou 25 achados no lockfile do frontend, 17 altos e oito médios. A migração de versão principal exige validação de compatibilidade e decisão antes de expor o piloto. |
