import { getDb } from '@/db/client';
import { handleRetention } from '@/server/retention/handle-retention';

export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  return handleRetention(request, getDb());
}
