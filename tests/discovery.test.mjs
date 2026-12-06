import assert from 'node:assert/strict';
import { after,before,test } from 'node:test';
import { readFile,readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { publicUrl, plain, shape, bazaarListing, mcpListing, openApiListings } from '../supabase/functions/discovery-sync/metadata.ts';
import { retrieve } from '../supabase/functions/discovery-sync/sources.ts';
import { filtersSchema, normalizeParams } from '../lib/discovery/params.ts';

const db=new PGlite();
const owner='0d0e7736-9757-4c40-9402-fcb80748e585';
const submitter='0d0e7736-9757-4c40-9402-fcb80748e586';
const stranger='0d0e7736-9757-4c40-9402-fcb80748e587';

before(async ()=>{
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; grant usage on schema auth to authenticated;
    create table auth.users(id uuid primary key);
    create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
  `);
  const base=new URL('../supabase/migrations/',import.meta.url);
  const files=await readdir(base);
  for(const file of files.filter(name=>name.endsWith('_foundation.sql')||name.endsWith('_discovery.sql')).sort()) {
    await db.exec(await readFile(new URL(file,base),'utf8'));
  }
  await db.query('insert into auth.users values($1),($2),($3)',[owner,submitter,stranger]);
  await db.query('insert into public.platform_owners(user_id) values($1)',[owner]);
});
after(()=>db.close());

async function asUser(id,run) {
  await db.exec('set role authenticated');
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id})]);
  try { return await run(); } finally { await db.exec('reset role;reset request.jwt.claims'); }
}

test('published URLs strip credential-bearing and private forms, and shapes exclude secret values',()=>{
  for(const value of [
    'http://example.com','https://127.0.0.1','https://[::1]/a','https://10.0.1.7/a','https://test.internal/a',
    'https://good.example.com@localhost/a','https://api.example.com:444/a','https://api.example.com/a?key=value',
    'https://api.example.com/{secret}','https://api.example.com/api/sk_test_'+'x'.repeat(36),
  ]) assert.equal(publicUrl(value),null,value);
  assert.equal(publicUrl('https://API.Example.com/test'),'https://api.example.com/test');
  assert.match(plain('Bearer sk_test_'+'a'.repeat(40),160),/redacted/);
  const normalized=shape({type:'object',properties:{name:{type:'string',default:'hidden',example:'hidden'},key:{type:'string',enum:['hidden']}},required:['name']});
  assert.deepEqual(normalized,{type:'object',fields:{name:{type:'string'},key:{type:'string'}},required:['name']});
});

test('retrieval is pinned, fail-closed on redirects, MIME types and decoded size',async()=>{
  const fetcher=async(url,options)=>{
    assert.equal(url.origin,'https://api.cdp.coinbase.com');
    assert.equal(url.pathname,'/platform/v2/x402/discovery/resources');
    assert.equal(options.redirect,'error');
    assert.ok(options.signal);
    return new Response(null,{status:302,headers:{Location:'http://169.254.169.254/'}});
  };
  await assert.rejects(()=>retrieve('bazaar',{offset:'0'},undefined,fetcher),/HTTP 302/);
  await assert.rejects(()=>retrieve('bazaar',{},undefined,async()=>new Response('<html/>',{headers:{'content-type':'text/html'}})),/content type/);
  await assert.rejects(()=>retrieve('bazaar',{},undefined,async()=>new Response('x'.repeat(750001),{headers:{'content-type':'application/json'}})),/size limit/);
});

const resource=(changes={})=>({
  resource:'https://api.example.com/query',type:'http',serviceName:'Research query',
  description:'Search public research',lastUpdated:'2025-10-03T00:00:00Z',
  extensions:{bazaar:{info:{input:{method:'POST'}}}},
  accepts:[{scheme:'exact',network:'base',amount:'0001000',asset:'0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913'}],
  ...changes,
});

test('normalizers detect exact quote units, suppress invented verification and inspect local OpenAPI references',async()=>{
  const listing=await bazaarListing(resource());
  assert.equal(listing.protocol,'x402');
  assert.equal(listing.verification,'unverified');
  assert.deepEqual(listing.pricing.map(({amount,unit})=>[amount,unit]),[['1000','USDC']]);
  assert.equal(listing.category,'Research & search');
  const mcp=await mcpListing({server:{name:'org.example/testing',description:'Developer tools',
    packages:[{runtimeArguments:['sk_test_ignored']}],remotes:[{url:'https://tools.example.com/mcp'}]},
    _meta:{'io.modelcontextprotocol.registry/official':{status:'active',isLatest:true}}});
  assert.equal(mcp.verification,'namespace_verified');
  assert.equal(mcp.endpoint,'https://tools.example.com/mcp');
  assert.equal(JSON.stringify(mcp).includes('runtimeArguments'),false);
  const [openapi]=await openApiListings({openapi:'3.1.0',servers:[{url:'https://api.example.com'}],
    components:{schemas:{Input:{type:'object',properties:{query:{type:'string',example:'private'}}}}},
    paths:{'/query':{post:{summary:'Research',requestBody:{content:{'application/json':{schema:{$ref:'#/components/schemas/Input'}}}}}}}});
  assert.equal(openapi.slug,listing.slug);
  assert.equal(openapi.input_schema.fields.query.type,'string');
  assert.equal(JSON.stringify(openapi).includes('private'),false);
  assert.equal(filtersSchema.safeParse(normalizeParams({protocol:'',price:'',limit:'10'})).success,true);
});

test('deduplication updates provenance and records actual metadata changes',async()=>{
  const row=await bazaarListing(resource());
  async function sync(source,rows) {
    const acquired=(await db.query('select public.discovery_claim($1) as lease',[source])).rows[0].lease;
    assert.ok(acquired);
    assert.equal((await db.query('select public.discovery_claim($1) as lease',[source])).rows[0].lease,null);
    await db.query("select public.discovery_finish($1,$2,$3,'{}',false)",[source,acquired.lease,JSON.stringify(rows)]);
  }
  await sync('bazaar',[row,row]);
  await sync('apis-guru',[{...row,record_id:'same-operation',source_rank:15}]);
  await sync('bazaar',[await bazaarListing(resource({description:'Search updated public research'}))]);
  assert.equal((await db.query('select count(*) as n from public.discovery_listings')).rows[0].n,1);
  assert.equal((await db.query('select count(*) as n from public.discovery_provenance')).rows[0].n,2);
  const events=(await db.query('select event from public.discovery_changes order by id')).rows.map(r=>r.event);
  assert.deepEqual(events,['discovered','metadata_changed']);
  await db.exec('set role anon');
  try {
    assert.equal((await db.query("select public.discovery_search(p_query=>'research',p_price=>'usdc') as rows")).rows[0].rows.length,1);
    await assert.rejects(db.query("select public.discovery_claim('bazaar')"),{code:'42501'});
    await assert.rejects(db.query('delete from public.discovery_listings'),{code:'42501'});
  } finally { await db.exec('reset role'); }
});

test('members control their own bookmarks and submissions, and only an owner can publish',async()=>{
  const slug=(await bazaarListing(resource())).slug;
  let id;
  await asUser(submitter,async()=>{
    await assert.rejects(db.query("select public.discovery_submit('Unsafe','https://127.0.0.1','http')"), /Invalid submission/);
    id=(await db.query("select public.discovery_submit('Publisher docs','https://docs.example.com/service','openapi') as id")).rows[0].id;
    await assert.rejects(db.query('select public.discovery_review($1,true)',[id]),/Owner access required/);
    await db.query('insert into public.discovery_bookmarks(user_id,slug) values($1,$2)',[submitter,slug]);
    await assert.rejects(db.query('insert into public.discovery_bookmarks(user_id,slug) values($1,$2)',[stranger,slug]),{code:'42501'});
  });
  await asUser(stranger,async()=>{
    assert.equal((await db.query('select * from public.discovery_submissions')).rows.length,0);
    assert.equal((await db.query('select * from public.discovery_bookmarks')).rows.length,0);
    assert.equal((await db.query('delete from public.discovery_bookmarks where slug=$1',[slug])).affectedRows,0);
  });
  await asUser(owner,async()=>{
    assert.equal((await db.query('select public.discovery_review($1,true) as accepted',[id])).rows[0].accepted,true);
  });
  const inserted=(await db.query("select verification,method from public.discovery_listings where title='Publisher docs'")).rows[0];
  assert.deepEqual(inserted,{verification:'unverified',method:null});
});
