import { Router, type RequestHandler } from 'express';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import {
  pool,
  transaction,
  digest,
  Fault,
  verifyPassword,
  hashPassword,
} from './db.js';
export type Account = {
  id: string;
  org: string;
  email: string;
  name: string;
  role: 'manager' | 'collaborator';
  mustChangePassword: boolean;
};
declare global {
  namespace Express {
    interface Request {
      user: Account;
    }
  }
}
export const userFields =
  'id,name,email,role,must_change AS "mustChangePassword"';
export const password = z
  .string()
  .min(12, 'A senha precisa ter 12 caracteres')
  .max(128);
export const manager: RequestHandler = (req, _res, next) =>
  req.user.role === 'manager'
    ? next()
    : next(new Fault(403, 'Acesso restrito à gestão'));
const cookie = {
  httpOnly: true,
  sameSite: 'strict' as const,
  secure:
    process.env.NODE_ENV === 'production' ||
    process.env.COOKIE_SECURE === 'true',
  path: '/',
};
function token(header = '') {
  return (
    /(?:^|;\s*)agenda_session=([a-f0-9]{64})(?:;|$)/.exec(header)?.[1] ?? ''
  );
}
const publicUser = ({ org, ...user }: Account) => user;
const dummyHash = await hashPassword(randomBytes(32).toString('hex'));
const attempts = new Map<string, { count: number; expires: number }>();
const cleanup = setInterval(() => {
  for (const [key, entry] of attempts)
    if (entry.expires <= Date.now()) attempts.delete(key);
}, 60000);
cleanup.unref();
export const auth = Router();
auth.post('/auth/login', async (req, res) => {
  const body = z
    .object({ email: z.email().max(254), password: z.string().max(128) })
    .parse(req.body);
  const key = req.ip ?? 'local';
  let entry = attempts.get(key);
  if (!entry || entry.expires <= Date.now()) {
    entry = { count: 0, expires: Date.now() + 60000 };
    attempts.set(key, entry);
  }
  if (++entry.count > 50)
    throw new Fault(429, 'Muitas tentativas. Aguarde um minuto.');
  const result = await transaction(async (db) => {
    const account = (
      await db.query(
        'SELECT ' +
          userFields +
          ',password_hash FROM users WHERE email=$1 FOR SHARE',
        [body.email.toLowerCase()],
      )
    ).rows[0];
    const correct = await verifyPassword(
      body.password,
      account?.password_hash ?? dummyHash,
    );
    if (!account || !correct) throw new Fault(401, 'E-mail ou senha inválidos');
    const value = randomBytes(32).toString('hex');
    await db.query(
      "INSERT INTO sessions VALUES($1,$2,now()+interval '12 hours')",
      [digest(value), account.id],
    );
    await db.query(
      'DELETE FROM sessions WHERE expires_at<=now() OR digest=$1',
      [digest(token(req.headers.cookie))],
    );
    const { password_hash, ...user } = account;
    return { user, value };
  });
  res
    .cookie('agenda_session', result.value, { ...cookie, maxAge: 43200000 })
    .json(result.user);
});
auth.use(async (req, _res, next) => {
  const { rows } = await pool.query(
    `SELECT u.id,u.org,u.name,u.email,u.role,u.must_change AS "mustChangePassword"
    FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.digest=$1 AND s.expires_at>now()`,
    [digest(token(req.headers.cookie))],
  );
  if (!rows[0]) throw new Fault(401, 'Entre para continuar');
  req.user = rows[0];
  next();
});
auth.get('/auth/session', (req, res) => res.json(publicUser(req.user)));
auth.post('/auth/logout', async (req, res) => {
  await pool.query('DELETE FROM sessions WHERE digest=$1', [
    digest(token(req.headers.cookie)),
  ]);
  res.clearCookie('agenda_session', cookie).sendStatus(204);
});
auth.post('/auth/password', async (req, res) => {
  const body = z
    .object({ currentPassword: z.string().max(128), newPassword: password })
    .parse(req.body);
  if (body.currentPassword === body.newPassword)
    throw new Fault(400, 'Escolha uma senha diferente');
  await transaction(async (db) => {
    const user = (
      await db.query('SELECT password_hash FROM users WHERE id=$1 FOR UPDATE', [
        req.user.id,
      ])
    ).rows[0];
    if (!(await verifyPassword(body.currentPassword, user.password_hash)))
      throw new Fault(403, 'Senha atual incorreta');
    await db.query(
      'UPDATE users SET password_hash=$2,must_change=false WHERE id=$1',
      [req.user.id, await hashPassword(body.newPassword)],
    );
    await db.query('DELETE FROM sessions WHERE user_id=$1 AND digest<>$2', [
      req.user.id,
      digest(token(req.headers.cookie)),
    ]);
  });
  res.json({ ...publicUser(req.user), mustChangePassword: false });
});
auth.use((req, _res, next) =>
  req.user.mustChangePassword
    ? next(new Fault(403, 'Troque a senha temporária'))
    : next(),
);
