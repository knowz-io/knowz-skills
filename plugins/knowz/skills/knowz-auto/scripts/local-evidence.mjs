// Advisory host API for a small, explicitly approved offline collection.
// A trusted host pins the profile, project, principal and sharing destination.
// Never construct bindings from checkout files or model input.
import { localStore, readStore } from './store.mjs';
import { openEvidence, fingerprint } from './semantic.mjs';

export function openLocalEvidence({ profile, vault, approved, authorize }) {
  if (
    typeof profile !== 'string' ||
    !/^[\w][\w.-]{0,127}$/.test(profile) ||
    typeof vault !== 'string' ||
    !/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(vault) ||
    typeof authorize !== 'function' ||
    !Array.isArray(approved) ||
    !approved.length ||
    approved.length > 32 ||
    approved.some(
      (r) =>
        typeof r?.id !== 'string' ||
        !r.id ||
        r.id.length > 256 ||
        typeof r.digest !== 'string' ||
        !/^[a-f0-9]{64}$/.test(r.digest),
    ) ||
    new Set(approved.map((r) => r.id)).size !== approved.length
  )
    throw Error('Invalid offline binding');
  const fixed = approved.map(({ id, digest }) => ({ id, digest }));
  const file = localStore(profile);
  let index,
    closed = false;
  function close() {
    closed = true;
    index?.invalidate();
    index = undefined;
  }
  function guard() {
    if (closed || authorize() !== true || localStore(profile) !== file) throw Error('Inactive');
  }
  async function read(fn) {
    try {
      guard();
      const rows = await readStore(file, (db) => {
        const select = db.prepare(
          "SELECT id,title,content,tags FROM items WHERE id=? AND vault_id=? AND sync_state='synced' AND length(content)<=16384 AND length(title)<=512 AND length(tags)<=8192",
        );
        return fixed.map(({ id, digest }) => {
          const result = select.get(id, vault);
          if (!result) throw Error('Missing');
          const row = {
            id: result.id,
            title: result.title,
            content: result.content,
            aliases: JSON.parse(result.tags),
          };
          if (fingerprint(row) !== digest) throw Error('Changed');
          return row;
        });
      });
      guard();
      index ??= openEvidence(rows, [], { allowCatalog: true });
      return fn(index);
    } catch {
      close();
      throw Error('Offline evidence withheld');
    }
  }
  return {
    catalog: () => read((i) => i.catalog()),
    packet: (query, { routes = [] } = {}) =>
      read((i) => {
        const packet = i.packet(query, { routes });
        return { records: packet.records, resolve: (n) => read(() => packet.resolve(n)) };
      }),
    close,
  };
}
