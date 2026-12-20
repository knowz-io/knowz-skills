// The test-only bridge keeps the .NET fixture's ephemeral credential inside TestServer.
import { createInterface } from 'node:readline';
import { mkdirSync, realpathSync } from 'node:fs';
import { openManaged } from '../../../knowz/skills/knowz-auto/scripts/managed.mjs';
const stream = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const receive = async () => JSON.parse((await stream.next()).value);
const { identity, directory, id, owner, action, now } = await receive();
mkdirSync(directory, { mode: 0o700, recursive: true });
const events = [];
const client = openManaged({
  ...identity,
  origin: 'https://example.invalid',
  credential: async () => 'fixture',
  directory: realpathSync(directory),
  now: () => now,
  invalidate: (r) => events.push(r),
  fetch: async (url, { method, headers, body }) => {
    const path = new URL(url).pathname;
    console.log(
      JSON.stringify({
        path,
        method,
        body: body ?? null,
        client: headers['X-Knowz-Agent'],
        binding: headers['X-Knowz-Binding'],
      }),
    );
    const { status, text } = await receive();
    if (
      action === 'interrupt' &&
      method === 'POST' &&
      status === 200 &&
      JSON.parse(text).events[0]?.operation === 'delete'
    )
      process.exit(42);
    return new Response(text, { status, headers: { 'Content-Type': 'application/json' } });
  },
});
const result = action === 'read' ? await client.resolver([{ id, owner }])({}) : await client.pull(id);
client.close();
console.log(
  JSON.stringify({
    done: result.operation ?? result.reason ?? result.status,
    revision: result.revision ?? result.evidence?.[0]?.revision ?? 0,
    events,
  }),
);
process.stdin.destroy();
