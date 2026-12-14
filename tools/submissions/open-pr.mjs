// Turns one entry of the event form into a pull request.
// Runs in .github/workflows/event-form.yml when the Worker (worker/bassgeht-submit.mjs)
// sends an entry ("repository_dispatch", type "event-form").
//
// 1. checks the entry again with the Worker's rules (it comes from the internet),
// 2. writes it into data/events.json on a new branch "submit/…" from main,
// 3. runs tools/check-events.mjs,
// 4. opens a pull request with a readable summary and a label.
//
// Run by hand for a test:  GITHUB_EVENT_PATH=entry.json node tools/submissions/open-pr.mjs --dry-run
// (entry.json: { "client_payload": { … } }). --dry-run changes nothing and prints the result.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import worker from '../../worker/bassgeht-submit.mjs';
import { applyEntry, prText, stringify } from './lib.mjs';
import { REPO, api, git, addLabel } from './github.mjs';

const { normalizeSubmission, berlinDate } = worker.rules;
const dryRun = process.argv.includes('--dry-run');
const FILE = 'data/events.json';

async function main() {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const raw = event.client_payload || {};
  const data = JSON.parse(readFileSync(FILE, 'utf8'));
  const today = berlinDate();

  // same checks as the Worker; "lenient" because this runs a little later
  const { errors, payload } = normalizeSubmission(raw, {
    events: data.events,
    genres: Object.keys(data.genres || {}),
    today,
    lenient: true
  });
  if (Object.keys(errors).length) {
    if (errors.form === 'gone') {
      console.log(`::notice::The event "${raw.id}" is no longer in ${FILE}. No pull request needed.`);
      return;
    }
    console.log(`::error::The entry did not pass the checks: ${JSON.stringify(errors)}`);
    process.exitCode = 1;
    return;
  }
  payload.sentAt = typeof raw.sentAt === 'string' && !isNaN(Date.parse(raw.sentAt)) ? raw.sentAt : new Date().toISOString();

  const result = applyEntry(data, payload, today);
  if (result.skip) {
    console.log('::notice::' + result.skip + ' No pull request needed.');
    return;
  }
  const pr = prText(payload, result);
  const kindWord = payload.kind === 'new' ? 'neu' : result.removed ? 'entfernen' : 'korrektur';
  const branch = `submit/${kindWord}-${result.event.id.slice(0, 60).replace(/-+$/, '')}-${randomBytes(3).toString('hex')}`;

  if (dryRun) {
    console.log(JSON.stringify({ branch, title: pr.title, label: pr.label, commit: pr.commit }, null, 2));
    console.log('\n' + pr.body + '\n');
    writeFileSync(process.env.DRY_RUN_OUT || '/dev/null', stringify(result.data));
    return;
  }

  git('checkout', '-b', branch);
  writeFileSync(FILE, stringify(result.data));
  execFileSync('node', ['tools/check-events.mjs'], { stdio: 'inherit' }); // stops here if the file is broken
  git('add', FILE);
  git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
    'commit', '-q', '-m', pr.commit);
  git('push', '-q', 'origin', branch);

  const created = await api('POST', `/repos/${REPO}/pulls`, {
    title: pr.title,
    head: branch,
    base: 'main',
    body: pr.body,
    maintainer_can_modify: true
  });
  await addLabel(created.number, pr.label);
  console.log(`Opened pull request #${created.number}: ${created.html_url}`);
}

main().catch((err) => {
  console.log('::error::' + (err && err.message || err));
  process.exitCode = 1;
});
