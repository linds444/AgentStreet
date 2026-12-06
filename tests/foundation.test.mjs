import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { credentialsSchema, confirmationSchema, profileSchema } from '../lib/account-input.ts';
import { readConfig } from '../lib/env.ts';
import { RateLimit } from '../lib/rate-limit.ts';

test('environment configuration is all-or-nothing and accepts only publishable credentials', () => {
  assert.equal(readConfig({}).state, 'disabled');
  assert.equal(readConfig({ SUPABASE_URL: 'https://example.supabase.co' }).state, 'invalid');
  const env = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
    APP_ORIGIN: 'http://localhost:3000',
  };
  assert.equal(readConfig(env).state, 'ready');
  assert.equal(readConfig({ ...env, APP_ORIGIN: 'http://example.org' }).state, 'invalid');
  assert.equal(readConfig({ ...env, SUPABASE_PUBLISHABLE_KEY: 'sb_secret_test' }).state, 'invalid');
  assert.equal(readConfig({ ...env, SUPABASE_URL: 'https://example.supabase.co/token' }).state, 'invalid');
});

test('credential, confirmation, and profile validation reject malformed input', () => {
  const input = { email: ' User@example.com ', password: 'a'.repeat(12), intent: 'signin' };
  assert.equal(credentialsSchema.parse(input).email, 'user@example.com');
  assert.equal(credentialsSchema.safeParse({ ...input, password: 'é'.repeat(37) }).success, false);
  assert.equal(credentialsSchema.safeParse({ ...input, intent: null }).success, false);
  assert.equal(confirmationSchema.safeParse({ token: 'a'.repeat(56), type: 'email' }).success, true);
  assert.equal(confirmationSchema.safeParse({ token: 'a'.repeat(64), type: 'recovery' }).success, false);
  assert.equal(confirmationSchema.safeParse({ token: 'a/b?c', type: 'email' }).success, false);
  assert.equal(profileSchema.safeParse('one\ntwo').success, false);
  assert.equal(profileSchema.parse('  Agent Street  '), 'Agent Street');
});

test('rate limiter isolates buckets, bounds memory and expires entries', () => {
  const limit = new RateLimit(2, 100, 2);
  assert.equal(limit.allow('a', 0), true);
  assert.equal(limit.allow('a', 1), true);
  assert.equal(limit.allow('a', 2), false);
  assert.equal(limit.allow('b', 2), true);
  assert.equal(limit.allow('c', 3), false);
  assert.equal(limit.allow('c', 100), true);
});

const owner = '11111111-1111-4111-8111-111111111111';
const member = '22222222-2222-4222-8222-222222222222';
const db = new PGlite();

before(async () => {
  // These minimal Auth objects supply the roles and JWT helpers on local PostgreSQL.
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key);
    create function auth.jwt() returns jsonb language sql stable
      as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
    create function auth.uid() returns uuid language sql stable
      as $$ select (auth.jwt()->>'sub')::uuid $$;
    insert into auth.users values ('${owner}');
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261206000026_foundation.sql', import.meta.url), 'utf8'));
  await db.exec(`
    insert into auth.users values ('${member}');
    insert into public.platform_owners (user_id) values ('${owner}');
    insert into public.system_events (event_type, severity) values ('test.start', 'info');
  `);
});

after(() => db.close());

async function asRole(role, claims, run) {
  await db.exec(`set role ${role}`);
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(claims)]);
  try {
    await run();
  } finally {
    await db.exec("reset role; reset request.jwt.claims");
  }
}

test('migration enables RLS on every application table and provisions profiles', async () => {
  const { rows } = await db.query("select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname");
  assert.deepEqual(rows.map(row => row.relname), [
    'agents', 'analytics', 'jobs', 'opportunities', 'payments', 'platform_owners', 'profiles', 'services', 'system_events', 'transactions',
  ]);
  assert.ok(rows.every(row => row.relrowsecurity));
  assert.equal((await db.query('select * from public.profiles')).rows.length, 2);
});

test('anonymous callers cannot read private or future-phase data', async () => {
  await asRole('anon', {}, async () => {
    for (const table of ['profiles', 'platform_owners', 'payments', 'transactions', 'system_events', 'agents']) {
      await assert.rejects(db.query(`select * from public.${table}`), { code: '42501' });
    }
  });
});

test('members can update only their own display name and cannot grant owner access', async () => {
  await asRole('authenticated', { sub: member, user_metadata: { role: 'owner' } }, async () => {
    assert.deepEqual((await db.query('select id from public.profiles')).rows, [{ id: member }]);
    assert.equal((await db.query('update public.profiles set display_name = $1 where id = $2', ['Test member', member])).affectedRows, 1);
    assert.equal((await db.query('update public.profiles set display_name = $1 where id = $2', ['Other user', owner])).affectedRows, 0);
    await assert.rejects(db.query('update public.profiles set created_at = now()'), { code: '42501' });
    await assert.rejects(db.query('insert into public.platform_owners (user_id) values ($1)', [member]), { code: '42501' });
    assert.equal((await db.query('select * from public.platform_owners')).rows.length, 0);
    assert.equal((await db.query('select * from public.system_events')).rows.length, 0);
  });
});

test('only current owners can read event records, including after role revocation', async () => {
  await asRole('authenticated', { sub: owner }, async () => {
    assert.equal((await db.query('select * from public.system_events')).rows.length, 1);
    await assert.rejects(db.query("insert into public.system_events (event_type, severity) values ('test.write', 'info')"), { code: '42501' });
  });
  await asRole('authenticated', { sub: owner, is_anonymous: true }, async () => {
    assert.equal((await db.query('select * from public.profiles')).rows.length, 0);
    assert.equal((await db.query('select * from public.system_events')).rows.length, 0);
  });
  await db.query('delete from public.platform_owners where user_id = $1', [owner]);
  await asRole('authenticated', { sub: owner }, async () => {
    assert.equal((await db.query('select * from public.system_events')).rows.length, 0);
  });
});
