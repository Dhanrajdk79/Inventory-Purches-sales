import 'dotenv/config';

// End-to-end tests run against their own database, never the one in
// DATABASE_URL. Set TEST_DATABASE_URL, or it defaults to the same server
// with "_test" added to the database name.
export function testDatabaseUrl(): string {
  const main = process.env.DATABASE_URL;
  const explicit = process.env.TEST_DATABASE_URL;

  if (!explicit && !main) {
    throw new Error('Set TEST_DATABASE_URL (or DATABASE_URL) for e2e tests');
  }

  const url = explicit ?? deriveTestUrl(main!);
  if (main && sameDatabase(url, main)) {
    throw new Error(
      'TEST_DATABASE_URL points at the main database; e2e tests wipe it. Use a separate database.',
    );
  }
  return url;
}

function deriveTestUrl(main: string): string {
  const parsed = new URL(main);
  const name = parsed.pathname.replace(/^\//, '');
  parsed.pathname = `/${name}_test`;
  return parsed.toString();
}

function sameDatabase(a: string, b: string): boolean {
  const pa = new URL(a);
  const pb = new URL(b);
  return pa.host === pb.host && pa.pathname === pb.pathname;
}
