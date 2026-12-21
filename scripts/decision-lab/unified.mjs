// Opt-in hosted QA only. No writes to the server or the editable local store.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { cases } from './cases.mjs';
import { connect } from './tenant.mjs';

const { verify, state, cli, measure } = connect();
verify();
assert.ok(state.vault && cases.every(c => state.items[c.key]), 'Publish the synthetic lab first');
const scope = ['--vault', state.vault];
const status = () => cli('sync','cache',...scope);
const before = status();
assert.ok(before.items === undefined && before.refresh === 'idle', 'Use a lab with no existing snapshot');
const report = { topics: cases.length, topOneCorrect: 0, coldMs: null, warmMs: [], cloudMs: [] };
const lookup = (c, expected, flags) => {
  const { rows, source, ms } = measure('search', c.topic, ...scope, '--limit','1',...flags);
  assert.ok(source === expected, 'Unexpected search route');
  assert.ok(rows.length === 1 && rows[0].vaultId === state.vault && rows[0].knowledgeId === state.items[c.key],
    'Missing, wrong, or out-of-scope first result');
  report.topOneCorrect++;
  return ms;
};
const unified = ['--unified','--explain'];
try {
  report.coldMs = lookup(cases[0], 'cloud', unified);
  for (let i=0; i<20; i++) {
    const snapshot = status();
    if (snapshot.usable) break;
    assert.notEqual(snapshot.refresh,'failed');
    await delay(300);
  }
  assert.ok(status().usable, 'No detached snapshot');
  const incremental = cli('sync','cache','--refresh',...scope);
  assert.equal(incremental.fetched,0);
  report.unchangedBodiesFetched = incremental.fetched;
  for (let round=0;round<5;round++) {
    for (const c of cases) {
      const modes = ['warm','cloud'];
      if (report.topOneCorrect % 4 === 3) modes.reverse();
      for (const mode of modes) {
        report[mode+'Ms'].push(mode === 'warm' ? lookup(c,'cache',unified) : lookup(c,undefined,[]));
      }
    }
  }
  const miss = measure('search','unmatchedSyntheticTopic',...scope,...unified);
  assert.equal(miss.source, 'cloud');
  report.missMs=miss.ms;
  for (const mode of ['warm','cloud']) {
    const sorted = [...report[mode+'Ms']].sort((a,b)=>a-b);
    report[mode+'MedianMs'] = sorted[Math.floor(sorted.length/2)];
  }
  console.log(JSON.stringify(report,null,2));
} finally {
  cli('sync','cache','--clear',...scope);
}
