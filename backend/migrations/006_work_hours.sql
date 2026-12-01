ALTER TABLE organizations
  ADD COLUMN work_start time NOT NULL DEFAULT '07:00',
  ADD COLUMN work_end time NOT NULL DEFAULT '19:00',
  ADD CONSTRAINT organizations_work_hours CHECK (work_start < work_end AND work_end < '24:00');
