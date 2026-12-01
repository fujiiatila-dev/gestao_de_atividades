# Ocorrências materializadas por período

A rotina define a regra em data e horário locais. O calendário e o quadro consultam o mesmo conjunto de ocorrências no PostgreSQL. Uma restrição única por rotina e data e uma transação por operação impedem que duas sessões dupliquem uma atividade.

As ocorrências guardam cópias dos campos operacionais. Assim, uma edição da rotina preserva o que já foi executado. A mudança de status verifica a versão recebida e grava a nova versão e o histórico juntos. O reagendamento guarda a exceção para que uma consulta posterior à data original respeite a decisão da gestão.

O piloto dispensa um processo de agendamento em segundo plano. Um eventual serviço de notificações precisará de controle próprio de entregas e tentativas.
