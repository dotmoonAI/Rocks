// Looks something up on the web. Google does not give search away, so it asks others. Nothing about the person goes with it, only the words to search for.
//
// Optional secret: TAVILY_KEY, from tavily.com (1,000 a month free). Without it, or when it runs out, the free servers of Exa and Parallel answer. Neither asks for a key.
const short = (v: unknown, n: number) => String(v ?? '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
type Page = { title: string; site: string; when: string; text: string };
const site = (u: unknown) => { try { return new URL(String(u)).hostname.replace(/^www\./, ''); } catch { return ''; } };
const post = (url: string, headers: Record<string, string>, body: unknown, ms: number) => fetch(url, { method: 'POST', signal: AbortSignal.timeout(ms), headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

async function tavily(query: string): Promise<Page[]> {
  const key = Deno.env.get('TAVILY_KEY')?.trim(); if (!key) return [];
  const r = await post('https://api.tavily.com/search', { authorization: 'Bearer ' + key }, { query, max_results: 5, search_depth: 'basic' }, 5000);
  if (!r.ok) throw new Error('tavily ' + r.status);
  return ((await r.json()).results ?? []).map((p: Record<string, unknown>) => ({ title: short(p.title, 120), site: site(p.url), when: short(p.published_date, 30), text: short(p.content, 800) }));
}

async function exa(query: string): Promise<Page[]> {
  const r = await post('https://mcp.exa.ai/mcp', { accept: 'application/json, text/event-stream' }, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'web_search_exa', arguments: { query, numResults: 5 } } }, 7000);
  if (!r.ok) throw new Error('exa ' + r.status); const raw = await r.text(), line = raw.split('\n').filter(l => l.startsWith('data:')).at(-1)?.slice(5) ?? raw, got = JSON.parse(line);
  if (got.error || got.result?.isError) throw new Error('exa ' + short(got.error?.message ?? got.result?.content?.[0]?.text, 200));
  return String((got.result?.content ?? []).map((c: { text?: string }) => c.text ?? '').join('\n')).split(/\n(?=Title: )/).map(b => { const at = (n: string) => b.match(new RegExp(`^${n}: (.*)$`, 'm'))?.[1]; const when = at('Published(?: Date)?') ?? ''; return { title: short(at('Title'), 120), site: site(at('URL')), when: when === 'N/A' ? '' : short(when, 10), text: short(b.split(/^(?:Highlights|Text|Summary):/m)[1] ?? '', 800) }; }).filter(p => p.site && p.text);
}

const SESSION = crypto.randomUUID();   // Parallel counts its free searches by this
async function parallel(query: string): Promise<Page[]> {
  const r = await post('https://search.parallel.ai/mcp', { accept: 'application/json, text/event-stream' }, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'web_search', arguments: { objective: query, search_queries: [query], session_id: SESSION } } }, 7000);
  if (!r.ok) throw new Error('parallel ' + r.status); const got = await r.json(), said = got.result?.content?.[0]?.text; if (got.error || got.result?.isError) throw new Error('parallel ' + short(got.error?.message ?? said, 200));
  return ((got.result?.structuredContent ?? JSON.parse(said)).results ?? []).slice(0, 5).map((p: Record<string, unknown>) => ({ title: short(p.title, 120), site: site(p.url), when: short(p.publish_date, 10), text: short((p.excerpts as string[] ?? []).join(' '), 800) }));
}

/** What the web says, short enough to think with. Empty when nobody answered. */
export async function look(query: string): Promise<{ found: string; sites: string[] }> {
  for (const ask of [tavily, exa, parallel]) {
    const pages = await ask(short(query, 200)).catch(e => { console.error(e instanceof Error ? e.message : e); return []; });
    if (pages.length) return { found: pages.map(p => `${p.site}${p.when ? ` (${p.when})` : ''}: ${p.title}. ${p.text}`).join('\n\n').slice(0, 4500), sites: [...new Set(pages.map(p => p.site))] };
  }
  return { found: '', sites: [] };
}
