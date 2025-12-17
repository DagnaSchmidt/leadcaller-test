import fs from 'fs';
import path from 'path';

export type Snippet = {
	file: string;
	snippet: string;
};

const KB_DIR = path.join(process.cwd(), 'kb');

function tokenize(text: string): string[] {
	return text
		.toLowerCase()
		.replace(/[^a-z0-9åäö\s]/gi, '')
		.split(/\s+/)
		.filter(Boolean);
}

export function retrieveSnippets(query: string, maxSnippets = 3): Snippet[] {
	const queryTokens = tokenize(query);

	const files = fs.readdirSync(KB_DIR);

	const scored: Array<{ file: string; score: number; content: string }> = [];

	for (const file of files) {
		const fullPath = path.join(KB_DIR, file);
		const content = fs.readFileSync(fullPath, 'utf-8');
		const tokens = tokenize(content);

		let score = 0;
		for (const qt of queryTokens) {
			score += tokens.includes(qt) ? 1 : 0;
		}

		if (score > 0) {
			scored.push({ file, score, content });
		}
	}

	return scored
		.sort((a, b) => b.score - a.score)
		.slice(0, maxSnippets)
		.map(({ file, content }) => ({
			file: `kb/${file}`,
			snippet: content.split('\n').slice(0, 3).join('\n'),
		}));
}
