type Obj = Record<string, unknown>;
export const object = (value: unknown): Obj =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Obj : {};
export const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];

const secret = /(?:\b(?:sk|pk|rk|xox[baprs]|ghp|github_pat|api[_-]?key)[-_][a-z0-9_-]{10,}|(?:bearer|(?:api[_ -]?key|password|secret|token)\s*[:=])\s*[a-z0-9_.+=/-]{8,}|\beyJ[a-z0-9_-]+\.[a-z0-9_-]+\.[a-z0-9_-]+|\b[a-z0-9_=+-]{38,})/gi;
const blockedSuffix = /\.(?:localhost|local|internal|test|invalid|home|onion|arpa)$/i;

export function plain(value: unknown, limit: number) {
  return typeof value === 'string' ? value.slice(0,2000)
    .replace(secret,'[redacted]').replace(/[\p{Cc}<>]/gu,' ').replace(/\s+/g,' ').trim().slice(0,limit) : '';
}

export function publicUrl(value: unknown) {
  if (typeof value !== 'string' || value.length > 640 || /[\p{Cc}\\]/u.test(value)) return null;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash ||
        !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) || blockedSuffix.test(host)) return null;
    const decoded = decodeURIComponent(url.pathname);
    if (/[?#!{}\p{Cc}\\]/u.test(decoded) || plain(decoded,640).includes('[redacted]') || /%(?:25|2f|5c)/i.test(url.pathname)) return null;
    const path = url.pathname === '/' ? '' : url.pathname;
    const canonical=`https://${host}${path}`;
    return canonical.length<=600?canonical:null;
  } catch { return null; }
}

const methods = ['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS'];
const chainAliases: Record<string,string> = { base:'eip155:8453', 'base-sepolia':'eip155:84532', solana:'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp' };
const canonicalUsdc: Record<string,string> = {
  'eip155:8453':'0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
  'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp':'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
};
export type Price = { amount:string; network:string; asset:string; scheme:string; unit:string|null };
function offer(value: unknown): Price | null {
  const row = object(value);
  const rawNetwork = plain(row.network,80);
  const network = chainAliases[rawNetwork] ?? rawNetwork;
  const amount = row.amount ?? row.maxAmountRequired;
  const asset = row.asset;
  const scheme = plain(row.scheme,24);
  if (!/^[a-z0-9-]{3,8}:[A-Za-z0-9_\-]{1,40}$/.test(network) || typeof amount !== 'string' ||
    !/^[0-9]{1,30}$/.test(amount) || typeof asset !== 'string' ||
    !/^(?:0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(asset) || !/^[a-z0-9-]{1,24}$/.test(scheme)) return null;
  const address = asset.startsWith('0x')?asset.toLowerCase():asset;
  return { amount:BigInt(amount).toString(),network,asset:address,scheme,unit:canonicalUsdc[network]===address?'USDC':null };
}

export const categories = ['AI & models','Research & search','Data & analytics','Finance','Commerce','Infrastructure','Developer tools','Uncategorized'] as const;
export function categorize(text: string) {
  if (/finance|financial|stock|trading|swap|market data|wallet|crypto|payment|transfer|bank/i.test(text)) return categories[3];
  if (/language model|llm|embedd|image generat|chat completion|artificial intelligence|inference|text.generat|transcri/i.test(text)) return categories[0];
  if (/search|web crawl|scrap|research|retriev/i.test(text)) return categories[1];
  if (/weather|analytics|monitor|metrics|data set|database|dataset|insight|forecast/i.test(text)) return categories[2];
  if (/commerce|product|shopping|bookings|price|retail|stock availability/i.test(text)) return categories[4];
  if (/deploy|hosting|cloud|compute|workflow|infrastructure|network|proxy|storage/i.test(text)) return categories[5];
  if (/source code|github|gitlab|developer|documentation|testing|code|api tools/i.test(text)) return categories[6];
  return categories[7];
}

type Shape = { type?:string; fields?:Record<string,Shape>; required?:string[]; items?:Shape; reference?:true };
export function shape(value: unknown, depth = 0, budget = {remaining:48}): Shape | null {
  if (depth > 3 || budget.remaining-- <= 0) return null;
  const row = object(value);
  const type = typeof row.type === 'string' && ['object','array','string','integer','number','boolean','null'].includes(row.type) ? row.type : undefined;
  const entries = Object.entries(object(row.properties)).slice(0,16).filter(([key]) =>
    /^[A-Za-z_][A-Za-z0-9_.-]{0,39}$/.test(key) && !['__proto__','constructor','prototype'].includes(key) &&
    !plain(key,40).includes('[redacted]'));
  const fields = Object.fromEntries(entries.map(([key,schema])=>[key,shape(schema,depth+1,budget)??{}]));
  const required = array(row.required).filter((key):key is string=>typeof key==='string' && Object.hasOwn(fields,key));
  const items = shapeChildren(row.items,depth,budget);
  if (!type && !entries.length && !items && typeof row.$ref !== 'string') return null;
  return { ...(type && {type}), ...(entries.length && {fields}), ...(required.length && {required}),
    ...(items && {items}), ...(typeof row.$ref==='string' && {reference:true}) };
}
function shapeChildren(value: unknown,depth:number,budget:{remaining:number}):Shape|null { return value ? shape(value,depth+1,budget) : null; }

export type Listing = {
  slug:string; identity_key:string; title:string; summary:string|null; provider:string; endpoint:string|null; docs_url:string|null;
  protocol:'x402'|'mcp'|'openapi'|'http'; method:string|null; category:string; networks:string[];
  pricing:Price[]; input_schema:Shape|null; output_schema:Shape|null;
  verification:'unverified'|'namespace_verified'; source_rank:number; content_hash:string; reported_calls:number|null;
  record_id:string; upstream_updated:string|null;
};

export async function digest(value:string) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))))
    .map(byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function finish(data:Omit<Listing,'slug'|'content_hash'>):Promise<Listing> {
  const {reported_calls: _calls, upstream_updated: _timestamp, ...stable}=data;
  return { ...data,slug:(await digest(data.identity_key)).slice(0,32),content_hash:await digest(JSON.stringify(stable)) };
}

const timestamp = (value:unknown) => typeof value==='string' && Number.isFinite(Date.parse(value)) &&
  Date.parse(value)<=Date.now() ? new Date(value).toISOString() : null;

export async function bazaarListing(value:unknown):Promise<Listing|null> {
  const item=object(value);
  const endpoint=publicUrl(item.resource);
  if (!endpoint || item.type!=='http') return null;
  const provider=new URL(endpoint).hostname;
  const bazaar=object(object(item.extensions).bazaar);
  const info=object(bazaar.info);
  const schemas=object(object(bazaar.schema).properties);
  const inputInfo=object(info.input);
  const verb=plain(inputInfo.method,10).toUpperCase();
  const method=methods.includes(verb)?verb:null;
  const summary=plain(item.description,360)||null;
  const title=plain(item.serviceName,160) || plain(new URL(endpoint).pathname.split('/').filter(Boolean).at(-1)?.replace(/[-_]/g,' '),120) || provider;
  const pricing=array(item.accepts).slice(0,16).map(offer).filter((price):price is Price=>Boolean(price));
  const networks=[...new Set(pricing.map(price=>price.network))].sort();
  const quality=object(item.quality);
  const lastCalled=timestamp(quality.lastCalledAt);
  const calls=quality.l30DaysTotalCalls;
  const reported_calls=lastCalled && Date.now()-Date.parse(lastCalled)<30*86400_000 &&
    typeof calls==='number' && Number.isSafeInteger(calls) && calls>=0 ? calls:null;
  const identity_key=`${method??'HTTP'} ${endpoint}`;
  return finish({ title,identity_key, summary,provider,endpoint, docs_url:null,protocol:'x402',method,
    category:categorize([title,summary,...array(item.tags).slice(0,8).map(tag=>plain(tag,40))].join(' ')),
    networks,pricing,input_schema:shape(schemas.input),output_schema:shape(schemas.output),
    verification:'unverified',source_rank:30,reported_calls,record_id:identity_key,upstream_updated:timestamp(item.lastUpdated) });
}

export async function mcpListing(value:unknown):Promise<Listing|null> {
  const envelope=object(value);
  const server=object(envelope.server);
  const official=object(object(envelope._meta)['io.modelcontextprotocol.registry/official']);
  const name=plain(server.name,180);
  if (!/^[A-Za-z0-9.-]+\/[A-Za-z0-9._/-]+$/.test(name) || official.status!=='active' || official.isLatest!==true) return null;
  const endpoint=array(server.remotes).map(remote=>publicUrl(object(remote).url)).find(Boolean)??null;
  const summary=plain(server.description,360)||null;
  const title=plain(server.title,160)||name.slice(0,160);
  const provider=name.split('/')[0];
  return finish({ title,identity_key:endpoint?'MCP '+endpoint:'MCP registry '+name,summary,provider,endpoint,
    docs_url:publicUrl(server.websiteUrl)||publicUrl(object(server.repository).url),protocol:'mcp',method:null,
    category:categorize(title+' '+summary),networks:[],pricing:[],input_schema:null,output_schema:null,
    verification:'namespace_verified',source_rank:25,reported_calls:null,record_id:name,upstream_updated:timestamp(official.updatedAt) });
}

export async function openApiListings(value:unknown):Promise<Listing[]> {
  const document=object(value);
  if (typeof document.openapi!=='string' || !document.openapi.startsWith('3.')) return [];
  const info=object(document.info);
  const server=publicUrl(object(array(document.servers)[0]).url);
  if (!server) return [];
  const provider=new URL(server).hostname;
  const docs=publicUrl(object(document.externalDocs).url)||(provider==='api.openai.com'?'https://platform.openai.com/docs/api-reference':null);
  const activeOpenAiPaths=new Set(['/models','/chat/completions','/embeddings','/moderations','/files','/images/generations',
    '/v1/models','/v1/chat/completions','/v1/embeddings','/v1/moderations','/v1/files','/v1/images/generations']);
  const components=object(object(document.components).schemas);
  const resolve=(value:unknown,depth=0):unknown=>{
    const row=object(value);
    if (depth>=3) return row;
    const ref=typeof row.$ref==='string'?/^#\/components\/schemas\/([A-Za-z0-9_-]+)$/.exec(row.$ref):null;
    if(ref && Object.hasOwn(components,ref[1])) return resolve(components[ref[1]],depth+1);
    return {...row,
      ...(row.properties ? {properties:Object.fromEntries(Object.entries(object(row.properties)).slice(0,16).map(
        ([key,child])=>[key,resolve(child,depth+1)]))} : {}),
      ...(row.items ? {items:resolve(row.items,depth+1)} : {})};
  };
  const candidates:Promise<Listing>[]=[];
  for (const [path,methodsByPath] of Object.entries(object(document.paths)).slice(0,25)) {
    if (provider==='api.openai.com' && !activeOpenAiPaths.has(path)) continue;
    if (!/^\/[a-z0-9_./-]+$/i.test(path) || /(?:^|\/)\.{1,2}(?:\/|$)/.test(path)) continue;
    const endpoint=publicUrl(server.replace(/\/$/,'')+path);
    if (!endpoint) continue;
    for (const [key,operation] of Object.entries(object(methodsByPath))) {
      const method=key.toUpperCase();
      if (!methods.includes(method)) continue;
      const spec=object(operation);
      if (spec.deprecated===true) continue;
      const title=plain(spec.summary,160)||plain(`${method} ${path}`,160);
      const responses=object(spec.responses);
      const success=Object.entries(responses).find(([code])=>/^2\d\d$/.test(code))?.[1];
      const schema=(container:unknown)=>shape(resolve(object(object(object(container).content)['application/json']).schema));
      const parameters=Object.fromEntries(array(spec.parameters).slice(0,16).flatMap(item=>{
        const p=object(item);
        const name=plain(p.name,40);
        return /^[a-zA-Z_][a-zA-Z0-9_-]{0,39}$/.test(name)?[[name,shape(p.schema)??{}]]:[];
      }));
      const identity_key=`${method} ${endpoint}`;
      candidates.push(finish({ title,identity_key,summary:plain(spec.description,360)||null,provider,endpoint,
        docs_url:publicUrl(object(spec.externalDocs).url)||docs,protocol:'openapi',method,category:categorize(title+' '+plain(info.title,120)),
        networks:[],pricing:[],input_schema:schema(spec.requestBody)??(Object.keys(parameters).length?{type:'object',fields:parameters}:null),
        output_schema:schema(success),verification:'unverified',source_rank:15,reported_calls:null,record_id:identity_key,upstream_updated:null }));
      if (candidates.length>=40) return await Promise.all(candidates);
    }
  }
  return await Promise.all(candidates);
}
