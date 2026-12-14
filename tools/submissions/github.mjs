// Small helpers for the event form workflow: git without a shell, and the GitHub REST API.
// Untrusted text (event names, notes) only ever goes into files and JSON bodies,
// never into a shell command line.
import { execFileSync } from 'node:child_process';

export const REPO = process.env.GITHUB_REPOSITORY || 'RaveRheinMain/rave-kalender';
const API = (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, '');
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';

// runs git with a list of arguments (no shell), returns its output
export function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

// like git(), but returns the exit code instead of failing
export function gitStatus(...args) {
  try {
    execFileSync('git', args, { stdio: 'ignore' });
    return 0;
  } catch (err) {
    return typeof err.status === 'number' ? err.status : 1;
  }
}

export async function api(method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'bassgeht-event-form',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await r.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (err) { data = text; }
  if (!r.ok) {
    const e = new Error(`GitHub API ${method} ${path}: ${r.status} ${typeof data === 'string' ? data : JSON.stringify(data)}`);
    e.status = r.status;
    throw e;
  }
  return data;
}

const LABEL_INFO = {
  einreichung: { color: 'e4ff1a', description: 'New event sent with the form on the site' },
  korrektur: { color: 'ff4fa8', description: 'Correction sent with the form on the site' }
};

// adds a label to a pull request, creating the label first if the repository does not have it yet
export async function addLabel(number, name) {
  try {
    await api('POST', `/repos/${REPO}/labels`, { name, ...(LABEL_INFO[name] || { color: 'ece6d6' }) });
  } catch (err) {
    if (err.status !== 422) console.log(`::warning::Could not create the label "${name}": ${err.message}`); // 422 = exists already
  }
  try {
    await api('POST', `/repos/${REPO}/issues/${number}/labels`, { labels: [name] });
  } catch (err) {
    console.log(`::warning::Could not add the label "${name}": ${err.message}`);
  }
}

// open pull requests made by the form (their branches start with "submit/")
export async function openFormPulls() {
  const all = [];
  for (let page = 1; page <= 10; page++) {
    const list = await api('GET', `/repos/${REPO}/pulls?state=open&per_page=100&page=${page}`);
    all.push(...list);
    if (list.length < 100) break;
  }
  return all.filter((p) => p.head && p.head.ref.startsWith('submit/') && p.head.repo && p.head.repo.full_name === REPO);
}
