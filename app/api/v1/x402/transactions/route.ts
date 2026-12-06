import { apiLimit, apiResponse } from '@/lib/explorer/api';
import { getActivity } from '@/lib/explorer/data';
import { filterSchema } from '@/lib/explorer/params';

export async function GET(request: Request) {
  const limit = await apiLimit();
  if (limit) return limit;
  const options = filterSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!options.success) return Response.json({ error:'Invalid parameters' },{status:400});
  return apiResponse(await getActivity(options.data));
}
