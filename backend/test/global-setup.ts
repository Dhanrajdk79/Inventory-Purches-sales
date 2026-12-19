import { execSync } from 'node:child_process';
import { testDatabaseUrl } from './test-database';

// Before the e2e run: bring the TEST database up to the latest migration.
// Nothing is deleted -- each run uses unique names, so runs never collide.
export default function globalSetup() {
  execSync('npx prisma migrate deploy', {
    stdio: 'pipe',
    env: { ...process.env, DATABASE_URL: testDatabaseUrl() },
  });
}
