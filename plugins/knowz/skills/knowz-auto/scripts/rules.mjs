// Optional enterprise host boundary. Pins must be provisioned by an authenticated
// administrator outside agent-writable state. A ranked item cannot approve itself.
import { createHash } from 'node:crypto';

export const hashContent = (text) => createHash('sha256').update(text, 'utf8').digest('hex');
const blocked = (reason) => ({ status: 'blocked', reason });
const match = (pin, item) =>
  pin &&
  item &&
  item.id === pin.id &&
  item.version === pin.version &&
  typeof item.content === 'string' &&
  item.content.length <= 16384 &&
  hashContent(item.content) === pin.sha256;
const valid = (s) => typeof s === 'string' && s.length > 0 && s.length <= 512;

// Policy is structured data, never executable text. Only the consumer role is
// supported here. Admin writes, approvals, and model tool permissions live elsewhere.
export async function governedRead({
  scope,
  loadRegistry,
  loadPin,
  identity,
  readLive,
  local,
  deadlineMs = 3000,
}) {
  const keys = ['endpoint', 'tenant', 'vault', 'project', 'subject'];
  if (
    !keys.every((k) => valid(scope?.[k])) ||
    !Number.isInteger(deadlineMs) ||
    deadlineMs < 1 ||
    deadlineMs > 30000
  )
    return blocked('scope');
  const signal = new AbortController();
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => {
      signal.abort();
      resolve(blocked('timeout'));
    }, deadlineMs);
  });
  async function check() {
    async function permissions() {
      const registry = await loadRegistry(signal.signal);
      const decisions = ['read-decision', 'share-with-model'].map((operation) =>
        operatingDecision({ scope, operation, registry }),
      );
      if (decisions.some((r) => r.effect !== 'allow')) return null;
      return decisions[0].sources;
    }
    const sources = await permissions();
    if (!sources) return blocked('operating-policy');
    const pin = { ...(await loadPin(signal.signal)) };
    if (
      !keys.every((k) => scope[k] === pin?.[k]) ||
      !valid(pin.id) ||
      !Number.isInteger(pin.version) ||
      pin.version < 0
    )
      return blocked('pin');
    const actor = await identity(signal.signal);
    if (actor?.active !== true || !keys.every((k) => scope[k] === actor[k])) return blocked('identity');
    const get = async (id) => {
      signal.signal.throwIfAborted();
      const item = await readLive(id, signal.signal);
      if (item?.vaultId !== scope.vault || item.id !== id) throw Error('unscoped');
      return item;
    };
    const policy = await get(pin.id);
    if (!match(pin, policy)) return blocked('policy-revision');
    const rule = JSON.parse(policy.content);
    const effective = () =>
      Number.isSafeInteger(rule.starts) &&
      Number.isSafeInteger(rule.expires) &&
      rule.starts <= Date.now() &&
      Date.now() < rule.expires;
    if (rule.schema !== 1 || rule.project !== scope.project || rule.vault !== scope.vault || !effective())
      return blocked('policy-inactive');
    if (rule.decision !== 'allow' || rule.operation !== 'read-decision' || rule.transfer !== 'agent-context')
      return blocked('prohibited');
    if (
      !valid(rule.item?.id) ||
      rule.item.id === pin.id ||
      !Number.isInteger(rule.item.version) ||
      rule.item.version < 0
    )
      return blocked('item');
    const item = await get(rule.item.id);
    if (!match(rule.item, item)) return blocked('unapproved-revision');
    if (local && (local.id !== item.id || local.vaultId !== scope.vault || local.content !== item.content))
      return blocked('stale-local');
    const current = await loadPin(signal.signal);
    const latest = await permissions();
    if (!latest || JSON.stringify(sources) !== JSON.stringify(latest)) return blocked('operating-policy');
    if (!effective() || !keys.every((k) => current?.[k] === scope[k]) || !match(current, policy))
      return blocked('superseded');
    return {
      status: 'ok',
      sources,
      policy: { id: policy.id, version: policy.version },
      evidence: { id: item.id, version: item.version, text: item.content },
    };
  }
  try {
    return await Promise.race([check().catch(() => blocked('unavailable')), timeout]);
  } finally {
    clearTimeout(timer);
    signal.abort();
  }
}

// Pure decision function for a host-managed snapshot. Every required layer must
// be present. Retrieved notes and repo text never contribute authority.
// A positive result only permits the host to continue to its own checks.
export function operatingDecision({ scope, operation, registry }) {
  const deny = (reason) => ({ effect: 'deny', reason });
  const allowed = ['read-decision', 'share-with-model', 'propose-note', 'apply-patch', 'publish'];
  if (
    !allowed.includes(operation) ||
    !Array.isArray(registry) ||
    !valid(scope?.tenant) ||
    !valid(scope?.project)
  )
    return deny('invalid-request');
  const sources = [];
  let effect = 'allow';
  for (const [level, expected] of [
    ['enterprise', scope.tenant],
    ['project', scope.project],
  ]) {
    const matches = registry.filter(
      (x) => x?.level === level && x.scopeId === expected && x.tenant === scope.tenant,
    );
    if (matches.length !== 1) return deny('missing-or-conflicting-policy');
    const rule = matches[0];
    if (
      !valid(rule.owner) ||
      !valid(rule.id) ||
      !Number.isSafeInteger(rule.revision) ||
      rule.revision < 1 ||
      !Number.isSafeInteger(rule.effectiveAt) ||
      !Number.isSafeInteger(rule.expiresAt) ||
      rule.effectiveAt > Date.now() ||
      rule.expiresAt <= Date.now() ||
      rule.state !== 'approved'
    )
      return deny('inactive-policy');
    const decision = rule.actions?.[operation];
    if (decision !== 'allow' && decision !== 'review') return deny('prohibited');
    if (decision === 'review') effect = 'review';
    sources.push({ id: rule.id, revision: rule.revision, level, owner: rule.owner });
  }
  return { effect, sources };
}
