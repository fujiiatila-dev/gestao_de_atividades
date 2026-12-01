---
name: agenda-interface
description: Aplicar as convenções do calendário, quadro diário e formulários da Agenda Operacional.
---

Leia DESIGN.md antes de alterar uma tela. Use os tokens de superfície, ação, foco e status do frontend. Considere que overlays do CDK são montados fora do componente e precisam herdar os estilos do tema.

Ao alterar um controle de execução, preserve rótulo textual, acionamento por teclado e por toque, foco do diálogo e leitura do motivo de impedimento. Teste o calendário e o quadro com largura de 390 px. Confira a jornada descrita no README e o teste em tests/e2e.
