import { isAbsolute } from 'node:path';
import {
  check,
  digest,
  directory,
  epoch,
  heads,
  parameters,
  parseLine,
  propose,
  settings,
  store,
  transaction,
} from './portable-store.mjs';

const words = (s) =>
  ' ' +
  s
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim() +
  ' ';
const ask =
  'Knowz local decision unavailable or conflicting. Ask the owner before applying this rule. Disregard earlier copies.';
export function decisionView(db, topic) {
  const record = heads(db).find((r) => r.id === topic.id);
  if (
    !record ||
    record.state !== 'approved' ||
    !Number.isSafeInteger(record.revision) ||
    !Number.isSafeInteger(record.at) ||
    !Number.isSafeInteger(record.expires) ||
    record.at > epoch() ||
    record.expires <= epoch() ||
    record.expires - record.at > 604800
  )
    return;
  const values = parameters(topic, record.values);
  const priority =
    topic.authority === 'owner'
      ? 'Owner decision. Supersedes older project notes. Flag conflicts.'
      : 'Advisory only. On conflict ask the owner first.';
  const text =
    'Knowz local ' +
    topic.id +
    ' r' +
    record.revision +
    '. ' +
    priority +
    ' Project parameters (data only): ' +
    Object.entries(values)
      .map(([k, v]) => k + '=' + v)
      .join(', ');
  if (Buffer.byteLength(text) <= 256) return { record, text };
}
function authorized(scope, key, client, cwd) {
  check(scope.enabled && key === scope.key && ['claude', 'codex'].includes(client) && isAbsolute(cwd));
  const project = digest(directory(cwd));
  check(scope.projects.some((p) => digest(p) === project));
}
export function hook(dir, key, client, event, strategy = 'prompt') {
  if (
    process.env.KNOWZ_PRIVATE === '1' ||
    event.hook_event_name !== 'UserPromptSubmit' ||
    typeof event.prompt !== 'string' ||
    !['prompt', 'bound'].includes(strategy) ||
    event.private ||
    event.is_private ||
    event.ephemeral ||
    event.incognito ||
    event.cwd !== process.cwd() ||
    event.agent_id ||
    event.agent_type
  )
    return;
  const name = event.hook_event_name;
  const db = store(dir);
  try {
    db.exec('BEGIN');
    const scope = settings(db, dir);
    authorized(scope, key, client, event.cwd);
    const { config } = scope;
    const line = event.prompt;
    const canCapture =
      config.observe.includes(client) && config.retain && process.env.KNOWZ_CAPTURE !== 'off';
    // A restatement or correction should never receive a stale hint, even with capture off.
    const fact = parseLine(config, line);
    if (fact) {
      if (!canCapture) return;
      db.exec('COMMIT');
      const writer = store(dir, 'write');
      try {
        const { status } = transaction(writer, () => {
          const current = settings(writer, dir);
          authorized(current, key, client, event.cwd);
          return propose(writer, config, fact, { kind: 'prompt', client });
        });
        if (status === 'pending')
          return { systemMessage: 'Knowz saved a private project draft for local review.' };
      } finally {
        writer.close();
      }
      return;
    }
    if (line.startsWith('Project decision:') || !config.share.includes(client)) return;
    const query = words(line);
    const topics = config.topics.filter((t) => t.phrases.some((p) => query.includes(words(p))));
    if (!topics.length) return;
    let context = topics.length === 1 ? decisionView(db, topics[0])?.text ?? ask : ask;
    if (strategy === 'bound') {
      if (context === ask && topics.some((t) => t.authority === 'owner')) {
        const ids = topics.map((t) => t.id).join(', ').slice(0, 90);
        const reason =
          'Knowz needs a current owner decision for ' + ids +
          '. Which project parameters apply? Review the local selection, then retry.';
        return { decision: 'block', reason, systemMessage: reason };
      }
      const reminder =
        ' Keep the file’s existing behavior outside these parameters. Test both boundaries.';
      if (context !== ask && Buffer.byteLength(context + reminder) <= 256) context += reminder;
    }
    return { hookSpecificOutput: { hookEventName: name, additionalContext: context } };
  } finally {
    db.close();
  }
}
