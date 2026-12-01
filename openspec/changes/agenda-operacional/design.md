## Context

Piloto de uma organização e até dez pessoas. Horários locais em America/Sao_Paulo.

## Decisions

Usar sessões revogáveis no servidor e cookie HTTP-only. Materializar o período consultado sob restrição única. Gravar transição e histórico na mesma transação, detectando escrita obsoleta pela versão. Isolar as imagens e o volume do banco por projeto Compose.
