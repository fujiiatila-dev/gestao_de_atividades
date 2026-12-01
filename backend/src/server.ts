import express from 'express';
import { ZodError } from 'zod';
import { pathToFileURL } from 'node:url';
import { Fault, pool } from './db.js';
import { auth } from './auth.js';
import { admin } from './admin.js';
import { agenda } from './agenda.js';
export const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  next();
});
app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok' });
});
app.use((req, _res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if (req.headers['sec-fetch-site'] === 'cross-site')
      throw new Fault(403, 'Origem inválida');
    if (
      req.headers.origin &&
      new URL(req.headers.origin).host !== req.get('host')
    )
      throw new Fault(403, 'Origem inválida');
    if (
      !req.is('application/json') &&
      req.headers['content-length'] &&
      req.headers['content-length'] !== '0'
    )
      throw new Fault(415, 'Use application/json');
  }
  next();
});
app.use(express.json({ limit: '32kb' }));
app.use('/api', auth, admin, agenda);
app.use((_req, res) => res.status(404).json({ error: 'Rota não encontrada' }));
app.use(((err, _req, res, _next) => {
  if (err instanceof Fault)
    return res.status(err.code).json({ error: err.message });
  if (err instanceof ZodError || err.type === 'entity.parse.failed')
    return res
      .status(400)
      .json({ error: 'Dados inválidos. Confira os campos.' });
  if (err.type === 'entity.too.large')
    return res.status(413).json({ error: 'Requisição muito grande' });
  if (err.code === '23505')
    return res
      .status(409)
      .json({ error: 'Já existe um registro com esses dados' });
  res.status(500).json({ error: 'Falha interna' });
}) as express.ErrorRequestHandler);
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  app.listen(Number(process.env.PORT ?? 3000), '0.0.0.0');
}
