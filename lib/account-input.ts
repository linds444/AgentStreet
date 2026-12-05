import { z } from 'zod';

const password = z.string().min(12).max(72).refine(value => new TextEncoder().encode(value).length <= 72);
export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password,
  intent: z.enum(['signin', 'signup']),
});
export const confirmationSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/),
  type: z.literal('email'),
});
export const profileSchema = z.string().trim().min(1).max(60).regex(/^[^\p{Cc}]+$/u);
