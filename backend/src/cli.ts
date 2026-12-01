import { pool, migrate, transaction, hashPassword } from './db.js';
import { z } from 'zod';
async function provision(demo: boolean) {
  if (demo && process.env.NODE_ENV === 'production')
    throw new Error('Seed de demonstração desabilitado em produção');
  const email = demo
    ? 'gestora@agenda.test'
    : z.email().parse(process.env.BOOTSTRAP_EMAIL).toLowerCase();
  const password = z
    .string()
    .min(12)
    .max(128)
    .parse(demo ? process.env.DEMO_PASSWORD : process.env.BOOTSTRAP_PASSWORD);
  const hash = await hashPassword(password);
  await transaction(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(942613)');
    if (
      (await db.query('SELECT id FROM users WHERE email=$1', [email])).rowCount
    )
      return;
    if (!demo && (await db.query('SELECT 1 FROM users LIMIT 1')).rowCount)
      throw new Error('Banco já inicializado');
    const org = (
      await db.query(
        'INSERT INTO organizations(name) VALUES($1) RETURNING id',
        [demo ? 'Empresa demonstração' : 'Empresa do piloto'],
      )
    ).rows[0].id;
    const accounts = demo
      ? [
          ['Gestora', email, 'manager'],
          ['Ana', 'ana@agenda.test', 'collaborator'],
          ['Bia', 'bia@agenda.test', 'collaborator'],
        ]
      : [['Gestora', email, 'manager']];
    for (const [name, address, role] of accounts) {
      await db.query(
        'INSERT INTO users(org,name,email,role,password_hash) VALUES($1,$2,$3,$4,$5)',
        [org, name, address, role, hash],
      );
    }
    if (demo) {
      const sector = (
        await db.query(
          "INSERT INTO sectors(org,name) VALUES($1,'Recepção') RETURNING id",
          [org],
        )
      ).rows[0].id;
      await db.query(
        `INSERT INTO routines(org,title,instruction,sector_id,assignee_id,time,start_date,weekdays)
        SELECT $1,'Abertura da recepção','Conferir a sala e preparar o balcão de atendimento.',$2,id,'07:00',
        date_trunc('month',now() AT TIME ZONE 'America/Sao_Paulo')::date,ARRAY[1,3] FROM users WHERE email='ana@agenda.test' AND org=$1`,
        [org, sector],
      );
    }
  });
}
try {
  switch (process.argv[2]) {
    case 'migrate':
      await migrate();
      break;
    case 'seed':
      await provision(true);
      break;
    case 'bootstrap':
      await provision(false);
      break;
    default:
      throw new Error('Comando inválido');
  }
} catch {
  console.error(
    'Falha na operação. Confira as migrações, o banco e as variáveis exigidas.',
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
