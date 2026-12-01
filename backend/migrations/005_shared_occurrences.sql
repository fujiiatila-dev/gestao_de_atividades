ALTER TABLE occurrences ADD COLUMN assignee_ids uuid[];
UPDATE occurrences SET assignee_ids = ARRAY[assignee_id];
ALTER TABLE occurrences ALTER COLUMN assignee_ids SET NOT NULL;
ALTER TABLE occurrences ADD CHECK (
  cardinality(assignee_ids) > 0 AND assignee_ids[1] = assignee_id
);
