import { createInterface } from 'node:readline';
import { appendFileSync } from 'node:fs';
const [root, arm, log] = process.argv.slice(2);
process.env.DECISION_LAB = root;
const { lookup } = await import('./search.mjs');
const tool = {
  name: 'policy_search',
  description:
    'Search internal project decisions by project name. Include one exact project name, optionally with keywords. Repeat your query with open set to the 1-based rank to read a truncated result in full. Only approved production decisions for the required revision are authoritative.',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', maxLength: 120 },
      open: { type: 'integer', minimum: 1, maximum: 5 },
    },
    required: ['query'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
};
let count = 0;
for await (const line of createInterface({ input: process.stdin })) {
  const { method, id, params } = JSON.parse(line);
  if (id === undefined) continue;
  let result;
  if (method === 'initialize')
    result = {
      protocolVersion: params.protocolVersion,
      capabilities: { tools: {} },
      serverInfo: { name: 'lab', version: '1.0.0' },
    };
  else if (method === 'tools/list') result = { tools: [tool] };
  else if (method === 'tools/call') {
    const start = performance.now();
    let trace;
    try {
      if (params.name !== tool.name || ++count > 6) throw Error('Unavailable');
      const { docs, meta } = lookup(
        params.arguments.query,
        arm === 'explicit' ? 'expired' : arm,
        undefined,
        params.arguments.open,
      );
      trace = { ...meta, returned: docs.map((d) => d.text) };
      result = {
        content: [
          {
            type: 'text',
            text: docs.length
              ? JSON.stringify(docs)
              : arm === 'explicit' && meta.source === 'blocked'
                ? 'Approval expired. No authorized current decision is available. Repeating this lookup cannot renew approval.'
                : 'No matches. Try the project name alone.',
          },
        ],
      };
    } catch {
      trace = { error: true, ms: Math.round(performance.now() - start) };
      result = {
        isError: true,
        content: [{ type: 'text', text: 'Lookup unavailable. Do not rely on an older rule.' }],
      };
    }
    appendFileSync(log, JSON.stringify(trace) + '\n');
  } else if (method === 'ping') result = {};
  console.log(
    JSON.stringify({
      jsonrpc: '2.0',
      id,
      ...(result ? { result } : { error: { code: -32601, message: 'Method not found' } }),
    }),
  );
}
