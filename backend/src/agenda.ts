import { Router } from 'express';
import { z } from 'zod';
import {
  pool,
  transaction,
  Fault,
  lockOrganization,
  type Client,
} from './db.js';
import { manager, type Account } from './auth.js';
const day = z.iso
  .date()
  .min(10)
  .max(10)
  .refine((v) => v >= '1900-01-01' && v <= '2200-12-31');
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const routine = z.object({
  title: z.string().trim().min(1).max(180),
  instruction: z.string().trim().min(1).max(4000),
  sectorId: z.uuid(),
  assigneeId: z.uuid(),
  time: clock,
  startDate: day,
  weekdays: z
    .array(z.number().int().min(0).max(6))
    .max(7)
    .transform((v) => [...new Set(v)].sort()),
  weekdayAssignees: z.record(
    z.string().regex(/^[0-6]$/),
    z.union([z.uuid(), z.array(z.uuid()).min(1).max(10)]),
  ).default({}),
}).refine(
  (r) => Object.keys(r.weekdayAssignees).every((key) => r.weekdays.includes(Number(key))),
  'Escolha responsáveis apenas para dias programados',
);
const fields = `id,title,instruction,sector_id AS "sectorId",assignee_id AS "assigneeId",to_char(time,'HH24:MI') AS time,start_date::text AS "startDate",weekdays,weekday_assignees AS "weekdayAssignees",active`;
const today = "(now() AT TIME ZONE 'America/Sao_Paulo')::date";
const localDeadline = "((statement_timestamp() + interval '10 minutes') AT TIME ZONE 'America/Sao_Paulo')";
const snapshot = `SELECT o.id,o.routine_id AS "routineId",o.date::text AS date,o.title,o.instruction,
 o.sector_id AS "sectorId",s.name AS "sectorName",o.assignee_id AS "assigneeId",o.assignee_ids AS "assigneeIds",
 (SELECT string_agg(u.name, ', ' ORDER BY u.name, u.id) FROM users u WHERE u.org=o.org AND u.id=ANY(o.assignee_ids)) AS "assigneeName",
 to_char(o.time,'HH24:MI') AS time,o.status,o.reason,o.version FROM occurrences o
 JOIN sectors s ON s.id=o.sector_id`;
const version = z.number().int().positive();
async function materialize(
  db: Client,
  org: string,
  from: string,
  to: string,
  id: string | null = null,
) {
  await db.query(
    `INSERT INTO occurrences(org,routine_id,date,title,instruction,sector_id,assignee_id,assignee_ids,time)
    SELECT r.org,r.id,d::date,r.title,r.instruction,r.sector_id,crew.ids[1],crew.ids,r.time FROM routines r
    CROSS JOIN LATERAL generate_series(greatest($2::date,r.start_date,r.effective_from)::timestamp,
    (CASE WHEN cardinality(r.weekdays)=0 THEN least($3::date,r.start_date) ELSE $3::date END)::timestamp,interval '1 day') d
    CROSS JOIN LATERAL (SELECT r.weekday_assignees->(extract(dow FROM d)::int::text) AS value) assignment
    CROSS JOIN LATERAL (SELECT CASE jsonb_typeof(assignment.value)
      WHEN 'array' THEN ARRAY(SELECT DISTINCT member::uuid FROM jsonb_array_elements_text(assignment.value) member ORDER BY member::uuid)
      WHEN 'string' THEN ARRAY[(assignment.value #>> '{}')::uuid]
      ELSE ARRAY[r.assignee_id] END AS ids) crew
    WHERE r.org=$1 AND r.active AND ($4::uuid IS NULL OR r.id=$4) AND
    (cardinality(r.weekdays)=0 OR extract(dow FROM d)::int=ANY(r.weekdays))
    AND NOT EXISTS (SELECT 1 FROM occurrences reserved
      WHERE reserved.routine_id=r.id AND reserved.original_date=d::date)
    ON CONFLICT(routine_id,date) DO UPDATE SET title=excluded.title,instruction=excluded.instruction,
    sector_id=excluded.sector_id,assignee_id=excluded.assignee_id,assignee_ids=excluded.assignee_ids,
    time=excluded.time,cancelled=false,version=occurrences.version+1
    WHERE occurrences.cancelled AND NOT occurrences.overridden AND NOT occurrences.executed`,
    [org, from, to, id],
  );
}
async function visible(
  db: Client,
  user: Account,
  id: string,
  includeCancelled = false,
) {
  const row = (
    await db.query(
      snapshot +
        ` WHERE o.id=$1 AND o.org=$2 AND ($3 OR $4::uuid=ANY(o.assignee_ids))
   AND ($5 OR NOT o.cancelled)`,
      [id, user.org, user.role === 'manager', user.id, includeCancelled],
    )
  ).rows[0];
  if (!row) throw new Fault(404, 'Ocorrência não encontrada');
  return row;
}
async function checkReferences(
  db: Client,
  org: string,
  sector: string,
  users: string[],
) {
  const uniqueUsers = [...new Set(users.map((user) => user.toLowerCase()))];
  const valid = await db.query(
    'SELECT u.id FROM sectors s,users u WHERE s.org=$1 AND s.id=$2 AND u.org=$1 AND u.id=ANY($3::uuid[])',
    [org, sector, uniqueUsers],
  );
  if (valid.rowCount !== uniqueUsers.length) throw new Fault(400, 'Setor ou responsável inválido');
}
export const agenda = Router();
agenda.use('/routines', manager);
agenda.get('/routines', async (req, res) =>
  res.json(
    (
      await pool.query(
        'SELECT ' + fields + ' FROM routines WHERE org=$1 ORDER BY title,id',
        [req.user.org],
      )
    ).rows,
  ),
);
agenda.post('/routines', async (req, res) => {
  const r = routine.parse(req.body);
  const result = await transaction(async (db) => {
    await lockOrganization(db, req.user.org);
    await checkReferences(db, req.user.org, r.sectorId, [r.assigneeId, ...Object.values(r.weekdayAssignees).flat()]);
    return (
      await db.query(
        `INSERT INTO routines(org,title,instruction,sector_id,assignee_id,time,start_date,weekdays,weekday_assignees,effective_from)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,
      ${localDeadline}::date + CASE WHEN $6::time < ${localDeadline}::time THEN 1 ELSE 0 END) RETURNING ` + fields,
        [
          req.user.org,
          r.title,
          r.instruction,
          r.sectorId,
          r.assigneeId,
          r.time,
          r.startDate,
          r.weekdays,
          r.weekdayAssignees,
        ],
      )
    ).rows[0];
  });
  res.status(201).json(result);
});
async function archivePending(db: Client, org: string, id: string, newTime?: string) {
  await lockOrganization(db, org);
  const result = await db.query(
    `SELECT start_date::text AS start,
      (CASE WHEN $3::time IS NULL THEN ${today}+1
        ELSE deadline::date + CASE WHEN $3::time < deadline::time OR (
          time < deadline::time AND deadline::date >= greatest(start_date,effective_from) AND
          (extract(dow FROM deadline)::int=ANY(weekdays)
            OR (cardinality(weekdays)=0 AND start_date=deadline::date))
        ) THEN 1 ELSE 0 END
      END)::text AS cutoff
      FROM routines CROSS JOIN (SELECT ${localDeadline} AS deadline) clock
      WHERE org=$1 AND id=$2 AND active`,
    [org, id, newTime ?? null],
  );
  if (!result.rowCount) throw new Fault(404, 'Rotina ativa não encontrada');
  const { start, cutoff } = result.rows[0];
  const lastProtected = (await db.query('SELECT ($1::date-1)::text AS date', [cutoff])).rows[0].date;
  await materialize(db, org, start, lastProtected, id);
  await db.query(
    `UPDATE occurrences SET cancelled=true,version=version+1 WHERE org=$1 AND routine_id=$2 AND date>=$3
    AND NOT executed AND NOT overridden AND NOT cancelled`,
    [org, id, cutoff],
  );
  return cutoff as string;
}
agenda.put('/routines/:id', async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  const r = routine.parse(req.body);
  const result = await transaction(async (db) => {
    const cutoff = await archivePending(db, req.user.org, id, r.time);
    await checkReferences(db, req.user.org, r.sectorId, [r.assigneeId, ...Object.values(r.weekdayAssignees).flat()]);
    return (
      await db.query(
        `UPDATE routines SET title=$3,instruction=$4,sector_id=$5,assignee_id=$6,time=$7,start_date=$8,weekdays=$9,weekday_assignees=$10,effective_from=$11
      WHERE org=$1 AND id=$2 RETURNING ` + fields,
        [
          req.user.org,
          id,
          r.title,
          r.instruction,
          r.sectorId,
          r.assigneeId,
          r.time,
          r.startDate,
          r.weekdays,
          r.weekdayAssignees,
          cutoff,
        ],
      )
    ).rows[0];
  });
  res.json(result);
});
agenda.delete('/routines/:id', async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  await transaction(async (db) => {
    await archivePending(db, req.user.org, id);
    await db.query(
      `UPDATE occurrences SET cancelled=true,version=version+1 WHERE routine_id=$1 AND date>${today} AND NOT executed AND NOT cancelled`,
      [id],
    );
    await db.query('UPDATE routines SET active=false WHERE id=$1', [id]);
  });
  res.sendStatus(204);
});
agenda.get('/occurrences', async (req, res) => {
  const q = z
    .object({
      from: day,
      to: day,
      sectorId: z.uuid().optional(),
      assigneeId: z.uuid().optional(),
    })
    .parse(req.query);
  if (q.from > q.to || Date.parse(q.to) - Date.parse(q.from) > 366 * 86400000)
    throw new Fault(400, 'Intervalo inválido');
  const result = await transaction(async (db) => {
    await lockOrganization(db, req.user.org);
    await materialize(db, req.user.org, q.from, q.to);
    return (
      await db.query(
        snapshot +
          ` WHERE o.org=$1 AND NOT o.cancelled AND o.date BETWEEN $2 AND $3
      AND ($4::uuid IS NULL OR o.sector_id=$4) AND ($5::uuid IS NULL OR $5=ANY(o.assignee_ids)) ORDER BY o.date,o.time,o.title,o.id`,
        [
          req.user.org,
          q.from,
          q.to,
          q.sectorId ?? null,
          req.user.role === 'manager' ? (q.assigneeId ?? null) : req.user.id,
        ],
      )
    ).rows;
  });
  res.json(result);
});
agenda.get('/occurrences/:id/history', async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  const result = await transaction(async (db) => {
    await lockOrganization(db, req.user.org);
    await visible(db, req.user, id, true);
    return (
      await db.query(
        `SELECT h.from_status AS "fromStatus",h.to_status AS "toStatus",h.reason,h.created_at AS "createdAt",u.name AS "authorName"
      FROM history h JOIN users u ON u.id=h.author_id WHERE h.org=$1 AND h.occurrence_id=$2 ORDER BY h.id`,
        [req.user.org, id],
      )
    ).rows;
  });
  res.json(result);
});
agenda.patch('/occurrences/:id/status', async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  const b = z
    .object({
      status: z.enum(['pending', 'blocked', 'done']),
      reason: z.string().trim().max(2000).nullish(),
      version,
    })
    .parse(req.body);
  if (b.status === 'blocked' && !b.reason)
    throw new Fault(400, 'Informe o motivo do impedimento');
  const result = await transaction(async (db) => {
    await lockOrganization(db, req.user.org);
    const row = await visible(db, req.user, id);
    if (b.version !== row.version)
      throw new Fault(409, 'A ocorrência mudou. Atualize o quadro.');
    if (b.status === row.status) return row;
    const reason = b.status === 'blocked' ? b.reason : null;
    await db.query(
      'UPDATE occurrences SET status=$2,reason=$3,version=version+1,executed=true WHERE id=$1',
      [id, b.status, reason],
    );
    await db.query(
      'INSERT INTO history(org,occurrence_id,from_status,to_status,author_id,reason) VALUES($1,$2,$3,$4,$5,$6)',
      [req.user.org, id, row.status, b.status, req.user.id, reason],
    );
    return visible(db, req.user, id);
  });
  res.json(result);
});
agenda
  .route('/occurrences/:id')
  .all(manager)
  .all(async (req, res) => {
    const id = z.uuid().parse(req.params.id);
    if (!['DELETE', 'PATCH'].includes(req.method))
      throw new Fault(405, 'Método inválido');
    const b = z
      .object({ version, date: day.optional(), time: clock.optional() })
      .parse(req.body);
    const result = await transaction(async (db) => {
      await lockOrganization(db, req.user.org);
      const row = await visible(db, req.user, id);
      if (row.version !== b.version)
        throw new Fault(409, 'A ocorrência mudou. Atualize o quadro.');
      const current = (await db.query('SELECT ' + today + '::text AS date'))
        .rows[0].date;
      const executed = (
        await db.query('SELECT executed FROM occurrences WHERE id=$1', [id])
      ).rows[0].executed;
      if (executed || row.date <= current || (b.date && b.date <= current))
        throw new Fault(409, 'Escolha uma ocorrência futura sem execução');
      if (req.method === 'DELETE') {
        await db.query(
          'UPDATE occurrences SET cancelled=true,overridden=true,version=version+1 WHERE id=$1',
          [id],
        );
        return null;
      }
      if (b.date && b.date !== row.date) {
        await materialize(db, req.user.org, b.date, b.date, row.routineId);
        const reserved = await db.query(
          'SELECT 1 FROM occurrences WHERE routine_id=$1 AND original_date=$2 AND id<>$3',
          [row.routineId, b.date, id],
        );
        if (reserved.rowCount)
          throw new Fault(409, 'A data original está reservada para outra ocorrência');
        await db.query(
          `UPDATE occurrences SET original_date=CASE WHEN original_date=$2 THEN NULL
            ELSE coalesce(original_date,date) END, date=$2 WHERE id=$1`,
          [id, b.date],
        );
      }
      await db.query(
        'UPDATE occurrences SET time=$2,overridden=true,version=version+1 WHERE id=$1',
        [id, b.time ?? row.time],
      );
      return visible(db, req.user, id);
    });
    if (result) res.json(result);
    else res.sendStatus(204);
  });
