import { array, bazaarListing, mcpListing, object, openApiListings, type Listing } from './metadata.ts';

const endpoints = {
  bazaar: 'https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources',
  'mcp-registry': 'https://registry.modelcontextprotocol.io/v0.1/servers',
  'apis-guru': 'https://api.apis.guru/v2/specs/openai.com/1.2.0/openapi.json',
} as const;

export type Source = keyof typeof endpoints;
export type Cursor = { offset?: number; cursor?: string; since?: string; sweep?: string; etag?: string };
type Batch = { rows:Listing[]; cursor:Cursor; more:boolean };

export async function retrieve(source:Source, parameters:Record<string,string>={}, etag?:string, transport:typeof fetch=fetch) {
  const url=new URL(endpoints[source]);
  for (const [key,value] of Object.entries(parameters)) url.searchParams.set(key,value);
  const response=await transport(url,{
    redirect:'error', signal:AbortSignal.timeout(8500),headers:{
      Accept:'application/json', ...(etag && { 'If-None-Match':etag }),
    },
  });
  if (response.status===304 && source==='apis-guru') return { unchanged:true, data:{}, etag };
  if (!response.ok) throw new Error(`Registry HTTP ${response.status}`);
  if (!/^application\/(?:json|[\w.+-]+\+json)(?:\s*;|$)/i.test(response.headers.get('content-type')??'')) {
    await response.body?.cancel();
    throw new Error('Unexpected registry content type');
  }
  const cap=source==='apis-guru'?2_000_000:750_000;
  if (Number(response.headers.get('content-length'))>cap) {
    await response.body?.cancel();
    throw new Error('Registry response exceeded size limit');
  }
  if (!response.body) throw new Error('Registry returned an empty response');
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let bytes=0, text='';
  try {
    while (true) {
      const {value,done}=await reader.read();
      if (done) break;
      bytes+=value.byteLength;
      if (bytes>cap) { await reader.cancel(); throw new Error('Registry response exceeded size limit'); }
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();
  } finally { reader.releaseLock(); }
  return { unchanged:false, data:object(JSON.parse(text)), etag:response.headers.get('etag')?.slice(0,160) };
}

export async function readSource(source:Source, checkpoint:Cursor):Promise<Batch> {
  const now=new Date().toISOString();
  if (source==='bazaar') {
    const offset=checkpoint.offset??0;
    const {data}=await retrieve(source,{limit:'20',offset:String(offset)});
    if (!Array.isArray(data.items)) throw new Error('Unexpected Bazaar response');
    const slice=data.items.slice(0,50);
    const rows=(await Promise.all(slice.map(bazaarListing))).filter((row):row is Listing=>Boolean(row));
    const pagination=object(data.pagination);
    const next=offset+slice.length;
    const more=slice.length>0 && next<Math.min(2000,Number(pagination.total)||2000);
    return {rows,cursor:{offset:more?next:0},more};
  }

  if (source==='mcp-registry') {
    const sweep=checkpoint.sweep??now;
    const {data}=await retrieve(source,{
      limit:'30',version:'latest',
      ...(checkpoint.cursor && {cursor:checkpoint.cursor}),
      ...(checkpoint.since && {updated_since:checkpoint.since}),
    });
    if (!Array.isArray(data.servers)) throw new Error('Unexpected MCP Registry response');
    const rows=(await Promise.all(array(data.servers).slice(0,60).map(mcpListing))).filter((row):row is Listing=>Boolean(row));
    const next=object(data.metadata).nextCursor;
    if (typeof next==='string' && next.length<=512 && next!==checkpoint.cursor) return {
      rows,cursor:{cursor:next,sweep,since:checkpoint.since},more:true,
    };
    return {rows,cursor:{since:new Date(Date.parse(sweep)-120_000).toISOString()},more:false};
  }

  const page=await retrieve(source,{},checkpoint.etag);
  if (page.unchanged) return {rows:[],cursor:{etag:checkpoint.etag},more:false};
  if (typeof page.data.openapi!=='string') throw new Error('Unexpected OpenAPI document');
  return {rows:await openApiListings(page.data),cursor:{etag:page.etag},more:false};
}
