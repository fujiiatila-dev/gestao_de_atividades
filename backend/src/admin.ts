import { Router } from 'express';
import { z } from 'zod';
import {
  pool,
  transaction,
  hashPassword,
  Fault,
  lockOrganization,
} from './db.js';
import { manager, password, userFields } from './auth.js';
export const admin = Router();
admin.use(['/users', '/sectors'], manager);
const name = z.string().trim().min(1).max(120);
const workHour = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const workHours = z.object({ start: workHour, end: workHour });
const workHoursFields = `to_char(work_start,'HH24:MI') AS "start", to_char(work_end,'HH24:MI') AS "end"`;
admin.get('/work-hours', async (req, res) => {
  const { rows } = await pool.query(
    'SELECT ' + workHoursFields + ' FROM organizations WHERE id=$1',
    [req.user.org],
  );
  res.json(rows[0]);
});
admin.put('/work-hours', manager, async (req, res) => {
  const { start, end } = workHours.parse(req.body);
  if (start >= end) throw new Fault(400, 'O fim do expediente deve ser após o início.');
  const { rows } = await pool.query(
    'UPDATE organizations SET work_start=$2, work_end=$3 WHERE id=$1 RETURNING ' + workHoursFields,
    [req.user.org, start, end],
  );
  res.json(rows[0]);
});
admin.get('/users', async (req, res) =>
  res.json(
    (
      await pool.query(
        'SELECT ' + userFields + ' FROM users WHERE org=$1 ORDER BY name,id',
        [req.user.org],
      )
    ).rows,
  ),
);
admin.post('/users', async (req, res) => {
  const user = z
    .object({
      name,
      email: z.email().max(254),
      role: z.enum(['manager', 'collaborator']),
      password,
    })
    .parse(req.body);
  const created = await transaction(async (db) => {
    await lockOrganization(db, req.user.org);
    if (
      (
        await db.query(
          'SELECT count(*)::int AS count FROM users WHERE org=$1',
          [req.user.org],
        )
      ).rows[0].count >= 10
    )
      throw new Fault(409, 'Limite de dez contas atingido');
    return (
      await db.query(
        'INSERT INTO users(org,name,email,role,password_hash) VALUES($1,$2,$3,$4,$5) RETURNING ' +
          userFields,
        [
          req.user.org,
          user.name,
          user.email.toLowerCase(),
          user.role,
          await hashPassword(user.password),
        ],
      )
    ).rows[0];
  });
  res.status(201).json(created);
});
admin.post('/users/:id/reset', async (req, res) => {
  const value = password.parse(req.body?.password);
  const id = z.uuid().parse(req.params.id);
  await transaction(async (db) => {
    const result = await db.query(
      'UPDATE users SET password_hash=$3,must_change=true WHERE id=$1 AND org=$2 RETURNING id',
      [id, req.user.org, await hashPassword(value)],
    );
    if (!result.rowCount) throw new Fault(404, 'Conta não encontrada');
    await db.query('DELETE FROM sessions WHERE user_id=$1', [id]);
  });
  res.sendStatus(204);
});
admin.get('/sectors', async (req, res) =>
  res.json(
    (
      await pool.query(
        'SELECT id,name FROM sectors WHERE org=$1 ORDER BY name',
        [req.user.org],
      )
    ).rows,
  ),
);
admin.post('/sectors', async (req, res) =>
  res
    .status(201)
    .json(
      (
        await pool.query(
          'INSERT INTO sectors(org,name) VALUES($1,$2) RETURNING id,name',
          [req.user.org, name.parse(req.body?.name)],
        )
      ).rows[0],
    ),
);
