import { health } from '@/lib/health';

export const dynamic = 'force-dynamic';

export async function GET() {
  const state = await health();
  return Response.json(state, {
    status: state.auth === 'unreachable' || state.auth === 'configuration_error' ? 503 : 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
