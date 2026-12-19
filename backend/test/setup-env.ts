import { testDatabaseUrl } from './test-database';

// Every e2e test file talks to the test database only.
process.env.DATABASE_URL = testDatabaseUrl();
process.env.JWT_SECRET ??= 'e2e-test-secret-not-for-production';
