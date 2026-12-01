import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { randomUUID } from 'node:crypto';

const [action, file, target] = process.argv.slice(2);
if (!['backup','restore'].includes(action) || !file || (action === 'restore' && !/^agenda_restore_[a-z0-9_]{1,40}$/.test(target ?? ''))) {
  throw Error('Uso: node scripts/database.mjs backup arquivo.dump | restore arquivo.dump agenda_restore_nome');
}
function db(command, args = [], stream = ['ignore','inherit','inherit']) {
  return spawn('docker', ['compose','exec','-T','db','sh','-ec',command,'sh',...args], {stdio:stream});
}
function completed(child) {
  return new Promise((resolve,reject) => {
    child.once('error',reject);
    child.once('exit',code=>code===0 ? resolve() : reject(Error('Comando do banco falhou ('+code+')')));
  });
}
if (action === 'backup') {
  if (existsSync(file)) throw Error('Escolha um destino novo para o backup.');
  const temporary = file+'.'+randomUUID()+'.part';
  const dump = db('exec pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"',[],['ignore','pipe','inherit']);
  try {
    await Promise.all([completed(dump),pipeline(dump.stdout,createWriteStream(temporary,{flags:'wx',mode:0o600}))]);
    await rename(temporary,file);
  } finally { await rm(temporary,{force:true}); }
} else {
  if (!existsSync(file)) throw Error('Backup ausente.');
  await completed(db('exec createdb -U "$POSTGRES_USER" "$1"',[target]));
  const restore=db('exec pg_restore --exit-on-error --single-transaction --no-owner -U "$POSTGRES_USER" -d "$1"',[target],['pipe','inherit','inherit']);
  await Promise.all([completed(restore),pipeline(createReadStream(file),restore.stdin)]);
  await completed(db('exec psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -c "\\dt"',[target]));
}
