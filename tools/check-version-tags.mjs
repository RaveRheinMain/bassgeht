// Checks that every changed script or style is loaded with a new "?v=" tag.
// Run it with:  node tools/check-version-tags.mjs [commit to compare with]
// Without a commit it compares with where your branch left origin/main.
// The Checks workflow (.github/workflows/checks.yml) runs it on every pull request and push to main.
//
// Phones keep assets/app.js, assets/style.css and so on in their cache. The pages load them as
// "assets/app.js?v=2026-12-15-review", and only a new tag makes phones fetch the new file.
// The same goes for the Worker file, which assets/form.js loads with RULES_URL.
// So when such a file changes, the tag in every page that loads it has to change too.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// "assets/app.js?v=2026-12-15-review" or "worker/bassgeht-submit.mjs?v=…" inside a page or script
const TAGGED = /((?:assets|worker)\/[\w./-]+?)\?v=([\w.-]+)/g;

export function findVersionTags(text) {
  return [...text.matchAll(TAGGED)].map((m) => ({ file: m[1], tag: m[2] }));
}

// changed: paths that changed since the base commit
// before / after: { path of a page or script: its text } at the base commit and now
// Returns one sentence per page that still loads a changed file with its old tag.
export function staleTags({ changed, before, after }) {
  const problems = [];
  const changedSet = new Set(changed);
  for (const [page, text] of Object.entries(after)) {
    if (before[page] === undefined) continue; // a new page has nothing to compare with
    const old = new Map(findVersionTags(before[page]).map((t) => [t.file, t.tag]));
    for (const { file, tag } of findVersionTags(text)) {
      if (changedSet.has(file) && old.get(file) === tag) {
        problems.push(`${file} changed, but ${page} still loads it with ?v=${tag}. ` +
          'Raise that tag (for example to today\'s date), or phones may keep the old file.');
      }
    }
  }
  return problems;
}

// ---------- Command line ----------

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function main(base) {
  // on your computer without a commit: compare with where this branch left main
  if (!base && !process.env.GITHUB_ACTIONS) {
    try { base = git('merge-base', 'origin/main', 'HEAD').trim(); } catch { /* no origin/main */ }
  }
  if (base && !/^0+$/.test(base)) {
    try { git('cat-file', '-e', `${base}^{commit}`); } catch {
      console.log(`::warning::Commit ${base} is not in this copy (main was force-pushed?): skipping the ?v= check.`);
      return 0;
    }
  }
  if (!base || /^0+$/.test(base)) {
    console.log('No commit to compare with (new branch or first push): skipping the ?v= check.');
    return 0;
  }
  const changed = git('diff', '--name-only', base, 'HEAD').split('\n').filter(Boolean);
  const pages = git('ls-files', '*.html', 'assets/*.js').split('\n').filter(Boolean);
  const before = {};
  const after = {};
  for (const page of pages) {
    after[page] = git('show', `HEAD:${page}`);
    try { before[page] = git('show', `${base}:${page}`); } catch { /* new page */ }
  }
  const problems = staleTags({ changed, before, after });
  if (problems.length) {
    console.error('The ?v= tags need a raise:\n' + problems.map((p) => '  - ' + p).join('\n'));
    return 1;
  }
  console.log(`?v= tags are fine (${changed.length} files changed since ${/^[0-9a-f]{40}$/.test(base) ? base.slice(0, 7) : base}).`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main(process.argv[2]));
