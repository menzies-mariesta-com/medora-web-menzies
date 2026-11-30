/**
 * Enforces WashDataLoading for in-app data fetch states (stroke sweep).
 * WashButton may still use loading-spinner for button loading.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const BASELINE_PATH = join('scripts', 'check-wash-data-loading-baseline.txt');

function loadBaseline() {
	try {
		return new Set(
			readFileSync(BASELINE_PATH, 'utf8')
				.split('\n')
				.map((line) => line.trim())
				.filter(Boolean)
		);
	} catch {
		return new Set();
	}
}

const baseline = loadBaseline();
const ALLOW_SPINNER = new Set([
	'src/lib/component/wash/button/WashButton.svelte'
]);

const SPINNER_RE = /\bloading-spinner\b/;
const TEXT_ONLY_LOADING_RE =
	/<p[^>]*>\s*\{m\.loading\(\)\}\s*<\/p>|<p[^>]*>\s*Loading[^<]*<\/p>|[\s>]Loading visit…|[\s>]Loading beds…/;

function walk(dir, out) {
	for (const name of readdirSync(dir, { withFileTypes: true })) {
		if (name.name === 'node_modules' || name.name === '.git') continue;
		const p = join(dir, name.name);
		if (name.isDirectory()) walk(p, out);
		else out.push(p);
	}
}

const violations = [];
const files = [];
walk('src', files);

for (const f of files) {
	if (!f.endsWith('.svelte')) continue;
	if (f.includes('WashDataLoading.svelte')) continue;
	let text;
	try {
		text = readFileSync(f, 'utf8');
	} catch {
		continue;
	}
	const hits = [];
	if (!ALLOW_SPINNER.has(f) && SPINNER_RE.test(text)) {
		hits.push('loading-spinner (use WashDataLoading stroke sweep)');
	}
	if (/\bWashDataLoading[^>]*\blayout=/.test(text)) {
		hits.push('WashDataLoading layout= removed (use centered default)');
	}
	if (/\bWashDataLoading[^>]*showLabel=\{false\}/.test(text)) {
		hits.push('WashDataLoading ring-only forbidden (always show label)');
	}
	if (TEXT_ONLY_LOADING_RE.test(text) && !text.includes('WashDataLoading')) {
		hits.push('text-only m.loading()/Loading… (use WashDataLoading)');
	}
	if (!hits.length) continue;
	const line = `${f}: ${hits.join('; ')}`;
	if (!baseline.has(line)) violations.push(line);
}

if (violations.length) {
	console.error('check-wash-data-loading: new violations:\n' + violations.join('\n'));
	process.exit(1);
}

console.log('check-wash-data-loading: ok');