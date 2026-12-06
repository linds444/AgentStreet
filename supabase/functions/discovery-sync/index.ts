import { digest } from './metadata.ts';
import { readSource, type Cursor, type Source } from './sources.ts';

const project=Deno.env.get('SUPABASE_URL');
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!project || !key) throw new Error('Discovery database unavailable');

async function database<T>(procedure:string,body:object):Promise<T> {
  const response=await fetch(`${project}/rest/v1/rpc/${procedure}`,{
    method:'POST',
    headers:{apikey:key!,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
    body:JSON.stringify(body),signal:AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Database ${procedure} returned ${response.status}`);
  return response.json() as Promise<T>;
}

async function sync(source:Source) {
  const lease=await database<{lease:string;cursor:Cursor}|null>('discovery_claim',{p_source:source});
  if (!lease) return {source,state:'busy'};
  try {
    const batch=await readSource(source,lease.cursor);
    const seen=await database<number>('discovery_finish',{
      p_source:source,p_lease:lease.lease,p_rows:batch.rows,p_cursor:batch.cursor,p_more:batch.more,
    });
    return {source,state:batch.more?'backlog':'ok',seen};
  } catch (error) {
    const reason=error instanceof Error?error.message:'';
    const safe=/^(Registry HTTP \d{3}|Registry response exceeded size limit|Unexpected registry content type|Database discovery_finish returned \d{3})$/.test(reason)
      ? reason:'Registry synchronization failed';
    console.warn(JSON.stringify({event:'discovery.source_failed',source,reason:safe}));
    await database('discovery_finish',{
      p_source:source,p_lease:lease.lease,p_rows:[],p_cursor:lease.cursor,p_more:false,p_error:safe,
    });
    return {source,state:'error'};
  }
}

Deno.serve(async (request:Request)=>{
  if (request.method!=='POST') return new Response(null,{status:405,headers:{Allow:'POST'}});
  const token=request.headers.get('x-agentstreet-discovery')??'';
  if (!/^[a-f0-9]{64}$/.test(token)) return new Response(null,{status:401});
  try {
    if (!await database<boolean>('discovery_authorize',{p_hash:await digest(token)})) return new Response(null,{status:401});
    const results=[];
    for (const source of ['bazaar','mcp-registry','apis-guru'] as const) results.push(await sync(source));
    console.info(JSON.stringify({event:'discovery.sync_finished',results}));
    return Response.json({results},{status:results.some(result=>result.state==='error')?503:200});
  } catch {
    console.error(JSON.stringify({event:'discovery.sync_unavailable'}));
    return Response.json({error:'Registry synchronization unavailable'},{status:503});
  }
});
