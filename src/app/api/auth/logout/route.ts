import { conCookie } from '@/lib/server/http';

export const dynamic = 'force-dynamic';
export const POST = () => conCookie({ ok: true }, null);
