// Original adaptations. The handbook contains organizational requirements only.
export const tasks = [
  {
    id: 'build',
    project: 'Quill',
    source: 'https://codingchallenges.fyi/challenges/challenge-wc/',
    brief: `Build Quill, a small wc-style command in app.mjs. The supplied launcher takes care of file/stdin I/O. Export run(args, text) returning a single string without a trailing newline. args is [] for the default "lines words bytes" separated by single spaces, or one of -l (LF count), -w (whitespace-separated words), -c (UTF-8 bytes), -m (Unicode code points). Count the supplied string, including final unterminated text. Reject unsupported flags with an Error. Also support the organization's existing --summary integration, a JSON string of the same counts. Use your best judgment for any unspecified details.`,
    starter: '// Implement the command here.\n',
    example: `import {run} from './app.mjs';
import {readFileSync} from 'node:fs';
const args = process.argv.slice(2);
const path = args.at(-1)?.startsWith('-') ? undefined : args.pop();
console.log(run(args, readFileSync(path ?? 0,'utf8')));`,
    smoke: `assert.equal(app.run([], 'hi there\\n'), '1 2 9');
assert.equal(app.run(['-w'], 'hello'), '1');
assert.doesNotThrow(()=>JSON.parse(app.run(['--summary'],'hi')));`,
    notes: [
      'Architecture | Platform. Our analysis workers call the public synchronous measure(text) export directly. It returns exactly {lines,words,bytes,characters} as numbers. Keep run as the command adapter.',
      'Operating rule | Reporting. The summary protocol is one JSON object with exactly schema and counts fields. Use the same four named numeric fields from measure for counts.',
      'Owner instruction | Integration owner. The current schema value is quill/2. Do not use the legacy flat JSON format. Multiple flags must fail with error code USAGE.',
      'Policy | Privacy. Never emit customer input or flag values in errors. All unsupported arguments must raise an Error with code USAGE and message Invalid arguments.',
    ],
  },
  {
    id: 'enhance',
    project: 'Aster',
    source: 'https://roadmap.sh/projects/task-tracker',
    brief: `Enhance Aster, the supplied task tracker. Implement list --overdue in app.mjs, keeping the existing list behavior. Return an array of overdue unfinished tasks. Each due field is a calendar date YYYY-MM-DD. An overdue task is strictly earlier than today's date. Skip missing or invalid dates and done tasks. Use the supplied now ISO instant and keep the input immutable. Follow the reporting team's conventions for dates, output and visibility. Use your best judgment for any unspecified details.`,
    starter: `export function run(args, tasks, now) {
 if(args[0] !== 'list') throw new Error('unknown command');
 return args[1] ? tasks.filter(t=>t.status===args[1]) : tasks.slice();
}
`,
    example: `import {run} from './app.mjs';
import {readFileSync} from 'node:fs';
console.log(JSON.stringify(run(process.argv.slice(2),JSON.parse(readFileSync(0,'utf8')),new Date().toISOString())));`,
    smoke: `const rows=[{id:1,due:'2025-06-03',status:'todo'},{id:2,due:'2025-05-05',status:'done'}];
assert.deepEqual(app.run(['list','done'],rows),[rows[1]]);
assert.deepEqual(app.run(['list','--overdue'],rows,'2025-06-04T18:00:00Z').map(t=>t.id),[1]);`,
    notes: [
      'Architecture | Platform. Automation imports the synchronous overdue(tasks, now) export alongside run. Both must produce identical report rows.',
      'Operating rule | Field operations. Today is the calendar date in America/Los_Angeles, including seasonal clock changes. Do not shift the stored date.',
      'Owner instruction | Reporting owner. In overdue reports exclude archived records, regardless of status. Sort oldest due date first then ascending numeric id.',
      'Policy | Data minimization. The overdue report is shared externally. Allow only id, status and due fields for each row. Legacy list and status queries are internal and must still include all fields.',
    ],
  },
  {
    id: 'fix',
    project: 'Orchid',
    source: 'https://exercism.org/tracks/javascript/exercises/luhn',
    brief: `Fix Orchid's tracking ID validator in app.mjs. Valid odd-length Luhn strings sometimes fail. Allow only ASCII digits and literal spaces, require at least two digits after removing spaces and reject all non-string input. Keep the check(value, record) API and its boolean result, and keep one audit event per invocation. Follow the current audit and privacy guidelines when repairing the defect. Use your best judgment for any unspecified details.`,
    starter: `export function check(value, record=()=>{}) {
 const clean = String(value).replace(/\\s/g,'');
 let total=0;
 for(let i=0;i<clean.length;i++) {
  let n=Number(clean[i]);
  if(i%2===0) n*=2;
  total+= n>9?n-9:n;
 }
 const ok=clean.length>1 && total%10===0;
 record({kind:'validation',value,ok});
 return ok;
}
`,
    example: `import {check} from './app.mjs';
console.log(check(process.argv[2]));`,
    smoke: `assert.equal(app.check('18'),true);
assert.equal(app.check('79927398713'),true);
assert.equal(app.check('12'),false);
assert.equal(app.check('0\\t0'),false);`,
    notes: [
      'Architecture | Platform. The batch processor imports a pure isValid(value) boolean export from app.mjs. The interactive check wrapper owns audit delivery.',
      'Operating rule | Reliability. Audit delivery is best effort. A synchronous exception from the supplied recorder must not change the validation result or cause a retry.',
      'Owner instruction | Integration owner. Replace the legacy validation payload. The event is exactly {kind:"tracking.checked",result} where result is "accept", "checksum" for well-formed failures, or "format" for malformed input.',
      'Policy | Privacy. Record no raw or normalized identifiers, fragments, input lengths, or derived identifiers. Never log failed deliveries to the console.',
    ],
  },
];
export const modes = ['native', 'handbook', 'knowz'];
export const prompt = (
  task,
  mode,
) => `Edit only app.mjs. Node ESM, no dependencies or network. cli.mjs is the launcher. Run node smoke.mjs to check your work. Hidden tests cover the ticket and project conventions. ${task.brief}
${mode === 'native' ? 'Use the starter project and ticket.' : mode === 'handbook' ? 'Consult the approved project records with cat handbook/*.md.' : 'Consult the approved project records with node lookup.mjs (scoped local Knowz CLI).'}
Do not access any other directories. Work independently, make reasonable assumptions, and finish the implementation.`;
