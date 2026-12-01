## Context

O calendário mensal abre o quadro diário de uma data. A API já oferece consultas por intervalo.

## Decisions

A semana usa domingo a sábado, conforme a grade mensal. No desktop, a grade agrupa tarefas pela hora de início. No celular, a lista agrupa por data. Cada tarefa mostra seu horário exato. A URL guarda a data e a visão, e a alternância preserva os filtros da sessão atual do calendário.

O painel resume ocorrências pela data programada e pelo status atual, usando a mesma API e suas regras de acesso. O tamanho da semana acompanha o expediente de cada organização. O expediente define a apresentação da grade e as tarefas fora do intervalo podem ser reveladas.
