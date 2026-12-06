import { apiLimit, apiResponse } from '@/lib/explorer/api';
import { getHealth } from '@/lib/explorer/data';

export async function GET() {
  const limit = await apiLimit();
  if (limit) return limit;
  const sources = await getHealth();
  return apiResponse(sources && {sources});
}
