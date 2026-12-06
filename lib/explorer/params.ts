import { z } from 'zod';

export const windows = { '24h': 24, '7d': 168, '30d': 720, history: 2160 } as const;
export const windowLabels = { '24h': '24 hours', '7d': '7 days', '30d': '30 days', history: 'Available history' };
export const networks = { base: 'Base', solana: 'Solana' } as const;

const wallet = /^(?:0x[a-f0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/;
const reference = /^(?:0x[a-f0-9]{64}|[1-9A-HJ-NP-Za-km-z]{64,90})$/;
const address = z.string().trim().transform(value => /^0x/i.test(value) ? value.toLowerCase() : value);
export const walletSchema = address.refine(value => wallet.test(value));
export const serviceSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
export const filterSchema = z.object({
  period: z.enum(['24h','7d','30d','history']).default('24h'),
  network: z.enum(['base','solana']).optional(),
  q: address.refine(value => wallet.test(value) || reference.test(value)).optional(),
  wallet: walletSchema.optional(),
  service: serviceSchema.optional(),
  cursor: z.string().regex(/^\d{4}-\d{2}-\d{2}T[\d:.+-]+(?:Z)?~[1-9]\d{0,17}$/).refine(value =>
    Number.isFinite(Date.parse(value.split('~')[0]))).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export type Filters = z.infer<typeof filterSchema>;

export function filterParams(filters: Partial<Filters>) {
  const params = new URLSearchParams();
  for (const [key,value] of Object.entries(filters)) if (value !== undefined) params.set(key,String(value));
  return params;
}
