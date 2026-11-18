import { loadEnvFile } from 'node:process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createConnection, RowDataPacket } from 'mysql2/promise';
import { DEFAULT_KEYBOARD_BINDINGS } from '../src/lib/contracts';

const backend = join(__dirname, '..');
loadEnvFile(join(backend, '.env'));

const host = process.env.DATABASE_HOST || '127.0.0.1';
if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
  throw new Error('A redefinição de atalhos aceita apenas o banco MySQL local.');
}
if (process.env.NODE_ENV && !['development', 'test'].includes(process.env.NODE_ENV)) {
  throw new Error('Execute a redefinição no ambiente local de desenvolvimento ou teste.');
}

interface StoredBindings extends RowDataPacket {
  id: number;
  keyboard_bindings: unknown;
}

async function resetLocalBindings() {
  const connection = await createConnection({
    host,
    port: Number(process.env.DATABASE_PORT || 3306),
    database: process.env.DATABASE_NAME || 'rubiks_cube',
    user: process.env.DATABASE_USERNAME || 'rubiks_cube',
    password: process.env.DATABASE_PASSWORD,
  });

  try {
    await connection.beginTransaction();
    const [rows] = await connection.query<StoredBindings[]>(
      'SELECT id, keyboard_bindings FROM user_settings ORDER BY id FOR UPDATE'
    );
    const backupFolder = join(backend, '.tmp');
    const backup = join(backupFolder, `keyboard-bindings-${Date.now()}.json`);
    await mkdir(backupFolder, { recursive: true });
    await writeFile(backup, JSON.stringify(rows, null, 2), { flag: 'wx' });

    await connection.execute('UPDATE user_settings SET keyboard_bindings = ?', [
      JSON.stringify(DEFAULT_KEYBOARD_BINDINGS),
    ]);
    const [updated] = await connection.query<StoredBindings[]>(
      'SELECT id, keyboard_bindings FROM user_settings ORDER BY id'
    );
    const matches =
      updated.length === rows.length &&
      updated.every(row => {
        const bindings =
          typeof row.keyboard_bindings === 'string'
            ? JSON.parse(row.keyboard_bindings)
            : row.keyboard_bindings;
        return Object.entries(DEFAULT_KEYBOARD_BINDINGS).every(
          ([key, value]) => bindings?.[key] === value
        );
      });
    if (!matches) throw new Error('Não foi possível verificar os atalhos atualizados.');

    await connection.commit();
    console.log(`Atalhos padrão atualizados em ${updated.length} configurações de perfis locais.`);
    console.log(`Backup dos atalhos anteriores: ${backup}`);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

void resetLocalBindings().catch(error => {
  console.error(error instanceof Error ? error.message : 'Falha ao atualizar os atalhos.');
  process.exitCode = 1;
});
