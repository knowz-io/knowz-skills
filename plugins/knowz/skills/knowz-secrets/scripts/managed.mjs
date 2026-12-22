// For an isolated owner-operated host. Only the empty-argument handler crosses
// the agent boundary. Use the official platform client and crypto module.
import { randomUUID } from 'node:crypto';

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const prefix = 'knowz-secret:v1:';
const validId = id => typeof id === 'string' && uuid.test(id) && id !== '00000000-0000-0000-0000-000000000000';
const live = expiry => expiry === null || (Number.isSafeInteger(expiry) && expiry > Date.now() / 1000);

export function createManagedTool({
  client, crypto, tenantId, userId, action, reference, revision, label, expiresAt, source, consume,
}) {
  const create = action === 'create';
  const deliver = action === 'deliver';
  const invalid = () => { throw new Error('Invalid managed secret configuration.'); };
  if (!create && !deliver && action !== 'rotate') invalid();
  if (!create && typeof reference !== 'string') invalid();
  const id = create ? randomUUID() : reference.slice(prefix.length);
  if (![tenantId, userId, id].every(validId) || client.dialect !== 'platform' ||
      !URL.canParse(client.baseUrl)) invalid();
  const url = new URL(client.baseUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) invalid();
  if (create) {
    if (reference !== undefined || revision !== undefined || !crypto.validManagedLabel(label) ||
        !live(expiresAt ?? null)) invalid();
  } else if (reference !== prefix + id || !Number.isSafeInteger(revision) || revision < 1 ||
             label !== undefined || expiresAt !== undefined) invalid();
  if (deliver) {
    if (typeof consume !== 'function' || source !== undefined) invalid();
  } else if (typeof source !== 'function' || consume !== undefined) invalid();

  const api = client.secrets;
  const deadline = performance.now() + 300_000;
  let spent = false;
  async function run(args) {
    if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).length ||
        spent || performance.now() >= deadline) throw new Error('Managed operation unavailable.');
    spent = true; // Claim before any I/O, including a failed or ambiguous request.
    let bytes;
    try {
      const index = await api.listManaged();
      if (index.tenantId !== tenantId || index.userId !== userId ||
          (!deliver && index.canWrite !== true)) throw Error();
      const matches = index.items.filter(item => item.id === id);
      const item = matches[0];
      if (create) {
        if (item || !live(expiresAt ?? null)) throw Error();
      } else if (matches.length !== 1 || item.revision !== revision ||
                 !crypto.validManagedLabel(item.label) || !live(item.expiresAt)) throw Error();

      if (deliver) {
        bytes = await crypto.openManagedSecret(index, item, key => api.useManaged(id, revision, key));
        await consume(bytes);
        return { delivered: true };
      }

      const draft = {
        id,
        revision: create ? 1 : revision + 1,
        expiresAt: create ? expiresAt ?? null : item.expiresAt,
      };
      bytes = await source();
      if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 16384) throw Error();
      const upload = await api.prepareManaged(id);
      const body = await crypto.sealManagedSecret(index, draft, create ? label : item.label, bytes, upload);
      bytes.fill(0);
      const receipt = await api.putManaged(id, body);
      if (receipt.id !== id || receipt.revision !== draft.revision) throw Error();
      return { reference: prefix + id, revision: draft.revision };
    } catch {
      // Transport and consumer errors can contain sensitive context.
      throw new Error('Managed operation unconfirmed. Check privately before proceeding.');
    } finally {
      if (bytes instanceof Uint8Array && bytes.byteLength) bytes.fill(0);
    }
  }
  return {
    name: action + '_managed_secret',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run,
  };
}
