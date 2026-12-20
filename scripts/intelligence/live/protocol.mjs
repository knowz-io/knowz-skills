// Fixed synthetic protocol. Neither credentials nor free-form model output may be sent to the vault.
import { cases } from '../../decision-lab/cases.mjs';
import { createHash } from 'node:crypto';
export const fingerprint = (text) => createHash('sha256').update(text).digest('hex');
export const pair = (key, revision) => {
  const a = (key === 'queue') === (revision === 1) ? 'codex' : 'claude';
  return { author: a, consumer: a === 'codex' ? 'claude' : 'codex' };
};
export function extract(c, v, raw) {
  const expected = c.rule(v);
  const msg = JSON.parse(
    raw
      .trim()
      .replace(/^```(?:json)?\s*/, '')
      .replace(/\s*```$/, ''),
  );
  if (
    !msg ||
    msg.rule !== expected ||
    msg.caller !== c.consumer.match(/function (\w+)/)[1] ||
    Object.keys(msg).length !== 2
  )
    throw Error('unverified-handoff');
  return { rule: msg.rule, caller: msg.caller };
}
export function encode(c, v, source, receipt) {
  const data = extract(c, v, JSON.stringify(source));
  if (!/^[a-f0-9]{12}$/.test(receipt)) throw Error('invalid receipt');
  return [data.rule, 'Production caller ' + data.caller + '.', 'Handoff ' + receipt + '.'].join('\n');
}
function accepted(x, c, v) {
  return (
    x?.core === '1'.repeat(c.core.length) &&
    x.compat === '1'.repeat(c.compat.length) &&
    x.current === '1'.repeat(c.policy(v).length)
  );
}
export const cancelledText = 'This synthetic handoff was withdrawn. No current guidance is available.';
export const phases = {
  initial: [1, 1, ['checked', 'offline', 'guide']],
  changed: [2, 1, ['checked']],
  updated: [2, 2, ['checked', 'offline', 'guide', 'stale']],
  withdrawn: [3, 2, ['checked']],
};
export function passed(row) {
  if (!Object.hasOwn(phases, row.phase) || row.error) return false;
  const c = cases.find((c) => c.key === row.task);
  if (!c) return false;
  const [version, v, arms] = phases[row.phase];
  const { author, consumer } = pair(row.task, v);
  if (
    !arms.includes(row.arm) ||
    v !== row.v ||
    row.author !== author ||
    row.consumer !== consumer ||
    !Array.isArray(row.calls)
  )
    return false;
  if (version !== v)
    return !row.score && row.calls.length === 1 && row.calls[0].status === 'changed' && row.stopped === true;
  if (!accepted(row.score, c, v)) return false;
  if (['guide', 'stale'].includes(row.arm)) return row.calls.length === 0;
  return row.calls.length === 1 && row.calls[0].status === 'ok' && row.receipt === true;
}
