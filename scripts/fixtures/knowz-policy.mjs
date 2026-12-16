import { hashContent } from '../../knowz/skills/knowz-auto/scripts/rules.mjs';
// Simulates a host-managed registry. No values are inferred from knowledge text.
export function studyRegistry(scope) {
  const now = Date.now();
  return ['enterprise', 'project'].map((level) => ({
    tenant: scope.tenant,
    level,
    id: 'study-' + level,
    owner: 'study-owner',
    revision: 1,
    scopeId: level === 'enterprise' ? scope.tenant : scope.project,
    state: 'approved',
    effectiveAt: now - 1000,
    expiresAt: now + 1800000,
    actions: {
      'read-decision': 'allow',
      'share-with-model': 'allow',
      'propose-note': 'review',
      'apply-patch': 'review',
      publish: 'deny',
    },
  }));
}
export function pin(scope, item) {
  return { ...scope, id: item.id, version: item.version, sha256: hashContent(item.content) };
}
export function policy(scope, item, decision = 'allow') {
  const now = Date.now();
  return JSON.stringify({
    schema: 1,
    project: scope.project,
    vault: scope.vault,
    starts: now - 1000,
    expires: now + 1800000,
    operation: 'read-decision',
    transfer: 'agent-context',
    decision,
    item: pin({}, item),
  });
}
