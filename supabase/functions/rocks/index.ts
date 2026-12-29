// The Rocks server. It checks who you are, counts, and asks the brain. It keeps no chats.
//
// Secrets, in Supabase > Edge Functions > Secrets: OPENROUTER_KEY for talking, ROCK_KEY and ROCK_KEY2 (aistudio.google.com) for his voice, ears and hands
// Optional: ROCKS_DAILY_LIMIT
import { createClient } from 'npm:@supabase/supabase-js@2';
import { door, plan, type Wish } from './door.ts';
import { talk, type Talk } from './talk.ts';

const env = (n: string, or = '') => Deno.env.get(n) || or;
// How many messages a day one person can send. This only stops a runaway: the money has its own limit in talk.ts.
const LIMIT = Number(env('ROCKS_DAILY_LIMIT', '600'));
const secret = (() => { try { return Object.values(JSON.parse(env('SUPABASE_SECRET_KEYS', '{}')))[0] as string; } catch { return ''; } })() || env('SUPABASE_SERVICE_ROLE_KEY');
const db = createClient(env('SUPABASE_URL'), secret, { auth: { persistSession: false, autoRefreshToken: false } });
const no = (status: number, error: string, more = false) => Response.json({ error, more }, { status });

Deno.serve(async request => {
  try {
    if (request.method !== 'POST') return no(405, 'POST only.');
    const token = request.headers.get('authorization')?.replace(/^Bearer /i, ''), { data } = token ? await db.auth.getClaims(token) : { data: null };
    if (!data?.claims?.sub || data.claims.role !== 'authenticated') return no(401, 'Sign in again.');
    const raw = await request.text(); if (raw.length > 4_000_000) return no(413, 'That is too much at once.');
    let wish: Wish & { talk?: Talk; warm?: unknown; plan?: unknown }; try { wish = JSON.parse(raw) ?? {}; } catch { return no(400, 'I could not read that.'); }
    if (wish.warm === true) return Response.json({ ok: true });
    const spend = () => db.rpc('app_spend', { person: data.claims.sub, which: 'rocks', ceiling: LIMIT }), full = 'That is all for today. Back tomorrow.';
    if (wish.talk && typeof wish.talk === 'object') {
      const count = await spend(); if (count.error) throw new Error(count.error.message); if (count.data === null) return no(429, full);
      const back = await talk(wish.talk);
      return back.status === 200 ? Response.json(back) : back.status === 503 ? no(503, 'The Rocks server is missing its key.') : no(410, 'Everyone is asleep. Try again in a minute.');
    }
    if (raw.length > 200_000) return no(413, 'That is too much at once.');
    const step = Math.max(0, Math.floor(Number(wish.step) || 0));
    if (wish.plan === true) { const p = plan(step, wish); return p.status === 200 ? Response.json(p) : no(410, 'Everyone is asleep. Try again in a minute.'); }
    // Counting and opening at the same time saves a trip.
    const [count, open] = await Promise.all([spend(), door(step, wish)]);
    if (count.error) throw new Error(count.error.message);
    if (count.data === null) return no(429, full);
    if (open.status === 200) return Response.json(open);
    return open.status === 410 ? no(410, 'Everyone is asleep. Try again in a minute.') : open.status === 503 ? no(503, 'The Rocks server is missing its key.') : no(502, 'That did not work.', open.more);
  } catch (e) { console.error(e instanceof Error ? e.message : e); return no(500, 'That did not work. Try again.'); }
});
