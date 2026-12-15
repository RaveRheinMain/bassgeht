// Keeps the open pull requests of the event form mergeable.
// Runs in .github/workflows/event-form.yml after every change of data/events.json
// on main (for example after merging the daily update), once a day, and by hand.
//
// For every open pull request from a "submit/…" branch:
//   - the event it adds is over                        -> closes it with a comment
//   - git can no longer merge it into main (conflict)  -> rebuilds the branch on the current main,
//     doing the same change event by event (tools/submissions/lib.mjs, rebaseEvents).
//     Edits made by hand on the branch are kept.
//   - the event it changes is gone from main           -> closes it with a comment
//
// Run by hand:  node tools/submissions/refresh.mjs [--dry-run]
import { writeFileSync } from 'node:fs';
import { REPO, api, git, gitStatus, openFormPulls } from './github.mjs';
import { rebaseEvents, addedEvents, stringify } from './lib.mjs';
import { berlinNow, endOf } from '../lib/event-time.mjs';
import { checkEvents } from '../check-events.mjs';

const dryRun = process.argv.includes('--dry-run');
const FILE = 'data/events.json';
const readAt = (ref) => JSON.parse(git('show', `${ref}:${FILE}`));

async function close(pr, text) {
  console.log(`#${pr.number}: closing. ${text}`);
  if (dryRun) return;
  await api('POST', `/repos/${REPO}/issues/${pr.number}/comments`, { body: text + '\n\n<sub>Closed automatically by the event form workflow.</sub>' });
  await api('PATCH', `/repos/${REPO}/pulls/${pr.number}`, { state: 'closed' });
  try {
    await api('DELETE', `/repos/${REPO}/git/refs/heads/${pr.head.ref.split('/').map(encodeURIComponent).join('/')}`);
  } catch (err) { /* the branch may be gone already */ }
}

async function main() {
  const pulls = await openFormPulls();
  if (!pulls.length) { console.log('No open pull requests from the event form.'); return; }
  git('fetch', '-q', 'origin', 'main', ...pulls.map((p) => `+refs/heads/${p.head.ref}:refs/remotes/origin/${p.head.ref}`));
  const now = berlinNow();
  const main = readAt('origin/main');

  for (const pr of pulls) {
    const head = `origin/${pr.head.ref}`;
    try {
      const base = git('merge-base', 'origin/main', head);
      const baseData = readAt(base);
      const headData = readAt(head);

      // the new event is over: nothing to merge any more
      const added = addedEvents(baseData, headData);
      if (added.length && added.every((e) => endOf(e) && endOf(e) <= now)) {
        await close(pr, `The event is over (${added.map((e) => '`' + e.id + '`').join(', ')}), so this entry is no longer needed.`);
        continue;
      }

      // still merges cleanly: leave it alone, unless main has the same change already
      // (for example the daily cleanup removed the same event): then it changes nothing any more
      if (gitStatus('merge-tree', '--write-tree', 'origin/main', head) === 0) {
        const merged = git('merge-tree', '--write-tree', 'origin/main', head).split('\n')[0];
        if (merged === git('rev-parse', 'origin/main^{tree}')) {
          await close(pr, 'The live site has this change already, so this entry is no longer needed.');
          continue;
        }
        console.log(`#${pr.number}: merges cleanly.`);
        continue;
      }

      const changedFiles = git('diff', '--name-only', base, head).split('\n').filter(Boolean);
      if (changedFiles.some((f) => f !== FILE)) {
        console.log(`::warning::#${pr.number} changes more than ${FILE} and has a conflict. Please solve it on GitHub.`);
        continue;
      }

      const { data, applied, problems } = rebaseEvents(baseData, headData, main);
      if (!applied) {
        await close(pr, `This change cannot be applied any more: ${problems.join(' ') || 'the current data/events.json already has it.'}`);
        continue;
      }
      if (problems.length) console.log(`::warning::#${pr.number}: ${problems.join(' ')}`);

      console.log(`#${pr.number}: had a conflict, rebuilding it on the current main.`);
      if (dryRun) continue;
      const broken = checkEvents(data);
      if (broken.length) {
        console.log(`::warning::#${pr.number} could not be rebuilt, the result has problems. Please solve the conflict on GitHub:\n${broken.join('\n')}`);
        continue;
      }
      git('checkout', '-q', '-B', 'form-refresh', 'origin/main');
      writeFileSync(FILE, stringify(data));
      git('add', FILE);
      git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
        'commit', '-q', '-m', `Neu aufgebaut auf dem aktuellen Stand (#${pr.number})`);
      git('push', '-q', '--force-with-lease=' + pr.head.ref + ':' + git('rev-parse', head), 'origin', 'HEAD:refs/heads/' + pr.head.ref);
      git('checkout', '-q', '--detach', 'origin/main');
    } catch (err) {
      console.log(`::warning::#${pr.number}: ${err && err.message || err}`);
    }
  }
}

main().catch((err) => {
  console.log('::error::' + (err && err.message || err));
  process.exitCode = 1;
});
