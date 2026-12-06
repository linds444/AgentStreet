import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test, before, after } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { baseSettlement, solanaSettlement, BASE_USDC, SOLANA_USDC, CHANNEL_PROGRAM, TOKEN_PROGRAM } from '../supabase/functions/x402-ingest/chains.ts';
import { filterSchema, filterParams } from '../lib/explorer/params.ts';
import { readdirSync } from 'node:fs';

const db = new PGlite();
const migration = readdirSync(new URL('../supabase/migrations/',import.meta.url)).find(file => file.endsWith('_explorer.sql'));
const payer = '0x' + 'a'.repeat(40);
const receiver = '0x' + 'b'.repeat(40);
const txRef = '0x' + 'c'.repeat(64);
const proxy = '0x402085c248eea27d92e8b30b2c58ed07f9e20001';
const block = new Date().toISOString();
const amount = '1500001';

before(async () => {
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls; create schema agentstreet_private;');
  await db.exec(await readFile(new URL('../supabase/migrations/'+migration,import.meta.url),'utf8'));
});
after(() => db.close());

test('Base requires an x402 settlement event and excludes ordinary and ambiguous USDC transfers', () => {
  const transfer = {address:BASE_USDC,topics:[
    '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef','0x'+payer.slice(2).padStart(64,'0'),
    '0x'+receiver.slice(2).padStart(64,'0'),
  ],data:'0x'+BigInt(amount).toString(16).padStart(64,'0'),logIndex:'0x2'};
  const event = {address:proxy,topics:['0x97088ec3606cfe8cc112180570d03fcde05f9b8e1bfef8e27784eaf5dd5691b6']};
  const receipt = { status:'0x1', to:proxy, from:payer, transactionHash:txRef, logs:[transfer,event] };
  assert.equal(baseSettlement(receipt,block)[0].amount_atomic,amount);
  const upto = '0x4020a4f3b7b90cca423b9fabcc0ce57c6c240002';
  assert.equal(baseSettlement({...receipt,to:upto,logs:[transfer,{...event,address:upto}]},block).length,1);
  assert.deepEqual(baseSettlement({...receipt,logs:[transfer]},block),[]);
  assert.deepEqual(baseSettlement({...receipt,logs:[transfer,transfer,event]},block),[]);
  assert.deepEqual(baseSettlement({...receipt,status:'0x0'},block),[]);
});

test('Solana payout derives the payer from the distribute instruction and excludes refunds', () => {
  const source = '9'.repeat(44), dest = '7'.repeat(44), refund = '6'.repeat(44), wallet = '8'.repeat(44);
  const tx = { blockTime: 123, transaction:{ signatures:['a'.repeat(88)],message:{
    accountKeys:[{pubkey:source},{pubkey:dest},{pubkey:refund}],
    instructions:[{programId:CHANNEL_PROGRAM,data:'8',accounts:['channel',wallet,'rent',source,refund,dest,'fee',SOLANA_USDC,TOKEN_PROGRAM]}],
  }}, meta:{err:null,preTokenBalances:[],postTokenBalances:[{accountIndex:1,owner:'2'.repeat(44),mint:SOLANA_USDC}],
  innerInstructions:[{index:0,instructions:[
    {programId:TOKEN_PROGRAM,parsed:{type:'transferChecked',info:{source,destination:refund,tokenAmount:{amount:'900000'}}}},
    {programId:TOKEN_PROGRAM,parsed:{type:'transferChecked',info:{source,destination:dest,tokenAmount:{amount:'100000'}}}},
  ]}]}};
  const rows = solanaSettlement(tx);
  assert.equal(rows.length,1);
  assert.equal(rows[0].payer,wallet);
  assert.equal(rows[0].amount_atomic,'100000');
  tx.transaction.message.instructions[0].data='3';
  assert.deepEqual(solanaSettlement(tx),[]);
});

test('filters preserve case-sensitive Solana identifiers and reject malformed cursor data', () => {
  const input = filterSchema.parse({q:txRef.toUpperCase(),limit:'50'});
  assert.equal(input.q,txRef);
  assert.equal(filterSchema.safeParse({q:'not-a-wallet'}).success,false);
  assert.equal(filterSchema.safeParse({limit:51}).success,false);
  assert.equal(filterSchema.safeParse({cursor:'2026-01-02T00:01:00.015+00:00~10'}).success,true);
  assert.equal(filterParams({network:'solana'}).toString(),'network=solana');
});

test('lease, deduplication, numeric aggregates, cursor pagination and anonymous access', async () => {
  const claim = async () => (await db.query("select public.x402_claim('base-permit2') as lease")).rows[0].lease;
  const finish = (lease,rows) => db.query("select public.x402_finish('base-permit2',$1,$2,'{}',now()-interval '1 hour',now(),false) as n",[lease,JSON.stringify(rows)]);
  const row = {tx_ref:txRef,event_index:0,payer,receiver,settled_at:block,amount_atomic:amount,evidence:'protocol_contract'};
  const lease = await claim();
  assert.equal(await claim(),null);
  assert.equal((await finish(lease.lease,[row,{...row,event_index:1,amount_atomic:'1500002'}])).rows[0].n,2);
  assert.equal((await finish((await claim()).lease,[row])).rows[0].n,0);
  await db.exec('set role anon');
  try {
    const report = (await db.query('select public.x402_report(24) as report')).rows[0].report;
    assert.equal(report.totals.volume_atomic,'3000003');
    assert.equal(report.totals.transactions,1);
    assert.equal(report.totals.payments,2);
    assert.equal(report.totals.median_atomic,'1500001.50');
    const items = (await db.query('select public.x402_activity(24,p_limit=>1) as items')).rows[0].items;
    const next = (await db.query('select public.x402_activity(24,p_before_time=>$1,p_before_id=>$2) as items',[items[0].settled_at,items[0].id])).rows[0].items;
    assert.equal(next.length,1);
    assert.notEqual(items[0].id,next[0].id);
    await assert.rejects(db.query("select public.x402_claim('base-permit2')"),{code:'42501'});
    await assert.rejects(db.query('delete from public.x402_settlements'),{code:'42501'});
  } finally { await db.exec('reset role'); }
});
