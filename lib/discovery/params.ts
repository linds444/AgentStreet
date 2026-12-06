import { z } from 'zod';

export const categories=['AI & models','Research & search','Data & analytics','Finance','Commerce','Infrastructure','Developer tools','Uncategorized'] as const;
export const protocols=['x402','mcp','openapi','http'] as const;
export const networkLabels:Record<string,string>={
  'eip155:8453':'Base','solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp':'Solana','eip155:1':'Ethereum',
  'eip155:137':'Polygon','eip155:42161':'Arbitrum','eip155:84532':'Base Sepolia',
};
export const protocolLabels:Record<(typeof protocols)[number],string>={x402:'x402',mcp:'MCP',openapi:'OpenAPI',http:'HTTP'};
export const slugSchema=z.string().regex(/^[a-f0-9]{32}$/);
export const providerSchema=z.string().regex(/^[A-Za-z0-9][A-Za-z0-9.-]{0,179}$/);
export const filtersSchema=z.object({
  q:z.string().trim().max(80).optional(),
  protocol:z.enum(protocols).optional(),
  category:z.enum(categories).optional(),
  network:z.string().regex(/^[a-z0-9-]{3,8}:[A-Za-z0-9_-]{1,40}$/).optional(),
  verified:z.enum(['true','false']).optional(),
  sort:z.enum(['recent','trending','price']).default('recent'),
  price:z.enum(['listed','unknown','usdc']).optional(),
  provider:providerSchema.optional(),
  offset:z.coerce.number().int().min(0).max(2000).default(0),
  limit:z.coerce.number().int().min(1).max(50).default(18),
});
export type Filters=z.infer<typeof filtersSchema>;
export function queryParams(filters:Partial<Filters>) {
  const params=new URLSearchParams();
  for (const [key,value] of Object.entries(filters)) if (value!==undefined && value!=='') params.set(key,String(value));
  return params;
}
export function normalizeParams(input:Record<string,unknown>) {
  return Object.fromEntries(Object.entries(input).filter(([,v])=>v!==''));
}
