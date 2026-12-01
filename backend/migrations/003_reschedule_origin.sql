-- A reserva pertence ao registro que saiu da data original. Cancelamentos
-- legados sem proprietário identificável continuam preservados.
ALTER TABLE occurrences ADD COLUMN original_date date;
CREATE UNIQUE INDEX occurrence_origin ON occurrences(routine_id, original_date)
  WHERE original_date IS NOT NULL;
