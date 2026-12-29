// The Rocks server. It checks who you are, counts, and hands out a pass to the brain. It keeps no chats.
//
// Secrets, in Supabase > Edge Functions > Secrets: ROCK_KEY and ROCK_KEY2, from aistudio.google.com
// Optional: ROCKS_DAILY_LIMIT, TAVILY_KEY
import { createClient } from 'npm:@supabase/supabase-js@2';
import { door, type Wish } from './door.ts';
import { look } from './look.ts';

const env = (n: string, or = '') => Deno.env.get(n) || or;
// How many times a day one person can open a line. One line lasts a whole conversation, so this only stops a runaway.
const LIMIT = Number(env('ROCKS_DAILY_LIMIT', '600'));
const LOOKS = 100;
const secret = (() => { try { return Object.values(JSON.parse(env('SUPABASE_SECRET_KEYS', '{}')))[0] as string; } catch { return ''; } })() || env('SUPABASE_SERVICE_ROLE_KEY');
const db = createClient(env('SUPABASE_URL'), secret, { auth: { persistSession: false, autoRefreshToken: false } });
const no = (status: number, error: string, more = false) => Response.json({ error, more }, { status });

Deno.serve(async request => {
  try {
    if (request.method !== 'POST') return no(405, 'POST only.');
    const token = request.headers.get('authorization')?.replace(/^Bearer /i, ''), { data } = token ? await db.auth.getClaims(token) : { data: null };
    if (!data?.claims?.sub || data.claims.role !== 'authenticated') return no(401, 'Sign in again.');
    const raw = await request.text(); if (raw.length > 200_000) return no(413, 'That is too much at once.');
    let wish: Wish; try { wish = JSON.parse(raw) ?? {}; } catch { return no(400, 'I could not read that.'); }
    // He looks something up. That has its own, smaller count.
    if (typeof wish.look === 'string') {
      const count = await db.rpc('app_spend', { person: data.claims.sub, which: 'rocks-look', ceiling: LOOKS });
      if (count.error) throw new Error(count.error.message);
      return count.data === null ? no(429, 'That is all the searching for today.') : Response.json(await look(wish.look));
    }
    const step = Math.max(0, Math.floor(Number(wish.step) || 0));
    // Counting and opening at the same time saves a trip.
    const [count, open] = await Promise.all([db.rpc('app_spend', { person: data.claims.sub, which: 'rocks', ceiling: LIMIT }), door(step, wish)]);
    if (count.error) throw new Error(count.error.message);
    if (count.data === null) return no(429, 'That is all for today. Back tomorrow.');
    if (open.status === 200) return Response.json(open);
    return open.status === 410 ? no(410, 'Everyone is asleep. Try again in a minute.') : open.status === 503 ? no(503, 'The Rocks server is missing its key.') : no(502, 'That did not work.', open.more);
  } catch (e) { console.error(e instanceof Error ? e.message : e); return no(500, 'That did not work. Try again.'); }
});
