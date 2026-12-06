import { rpc, scanBase, scanSolana, type Batch, type Checkpoint } from './chains.ts';
import { scanEvidence } from './evidence.ts';

const project = Deno.env.get('SUPABASE_URL');
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if (!project || !key) throw new Error('Supabase function configuration unavailable');

async function database<T>(name: string, body: object): Promise<T> {
  const response = await fetch(`${project}/rest/v1/rpc/${name}`, {
    method:'POST', headers:{ apikey:key!, Authorization:`Bearer ${key}`, 'Content-Type':'application/json' },
    body: JSON.stringify(body), signal:AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error(`Database ${name} returned ${response.status}`);
  return await response.json() as T;
}

const base = rpc(Deno.env.get('BASE_RPC_URL') ?? 'https://base-rpc.publicnode.com');
const solana = rpc(Deno.env.get('SOLANA_RPC_URL') ?? 'https://solana-rpc.publicnode.com');
const sources: {name:string; read:(state:Checkpoint)=>Promise<Batch>}[] = [
  {name:'base-permit2',read:state=>scanBase(base,state)},
  {name:'solana-channels',read:state=>scanSolana(solana,state)},
];
for (const [network, call] of [['base',base], ['solana',solana]] as const) {
  const url = Deno.env.get(`X402_${network.toUpperCase()}_EVIDENCE_URL`);
  if (url) sources.push({name:`${network}-attested`,read:state=>scanEvidence(url,network,call,state)});
}

async function ingest(source: typeof sources[number]) {
  const claim = await database<{ lease:string; checkpoint:Checkpoint } | null>('x402_claim',{p_source:source.name});
  if (!claim) return {source:source.name,state:'unavailable_or_busy'};
  try {
    const result = await source.read(claim.checkpoint);
    const count = await database<number>('x402_finish',{
      p_source:source.name,p_lease:claim.lease,p_rows:result.rows,p_checkpoint:result.checkpoint,
      p_coverage_from:result.from,p_covered_through:result.through,p_backlog:result.backlog,
    });
    return { source:source.name,state:result.backlog?'backlog':'ok',count };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    // Keep URLs, credentials, request contents and raw upstream errors out of the public health data.
    const safe = /^(RPC [A-Za-z_ ]{2,60}(?:\([0-9a-z -]+\)|[0-9]{3})|Database [A-Za-z_]+ returned [0-9]{3})$/.test(message)
      ? message : 'Source validation or availability failure';
    await database('x402_finish',{
      p_source:source.name,p_lease:claim.lease,p_rows:[],p_checkpoint:claim.checkpoint,
      p_coverage_from:null,p_covered_through:null,p_backlog:false,p_error:safe,
    });
    console.warn(JSON.stringify({event:'x402.ingest_failed',source:source.name,error:safe}));
    return {source:source.name,state:'error'};
  }
}

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response(null,{status:405,headers:{Allow:'POST'}});
  const token = request.headers.get('x-agentstreet-ingest') ?? '';
  if (!/^[0-9a-f]{64}$/.test(token)) return new Response(null,{status:401});
  try {
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))))
      .map(byte=>byte.toString(16).padStart(2,'0')).join('');
    if (!await database<boolean>('x402_authorize',{p_hash:hash})) return new Response(null,{status:401});
    const results = await Promise.all(sources.map(ingest));
    console.info(JSON.stringify({event:'x402.ingest_finished',results}));
    return Response.json({results},{status:results.some(result=>result.state==='error')?503:200});
  } catch {
    console.error(JSON.stringify({event:'x402.ingest_unavailable'}));
    return Response.json({error:'Ingestion unavailable'},{status:503});
  }
});
