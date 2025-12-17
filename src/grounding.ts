function numberRegex() {
	return /(\+?\d+(?:[.,]\d+)?%?|\d{4}-\d{2}-\d{2})/g;
}

export function normalizeNumber(raw: string): string {
	return raw.replace(',', '.');
}

export function extractNumbers(text: string): string[] {
	const matches = text.match(numberRegex());
	if (!matches) return [];
	return matches.map(normalizeNumber);
}

export function extractNumbersFromSnippets(
	snippets: { snippet: string }[],
): Set<string> {
	const set = new Set<string>();

	for (const s of snippets) {
		const matches = s.snippet.match(numberRegex());
		if (!matches) continue;

		for (const m of matches) {
			set.add(normalizeNumber(m));
		}
	}

	return set;
}

export function verifyNumbersAgainstSnippets(
	answerText: string,
	snippets: { snippet: string }[],
): boolean {
	const answerNumbers = extractNumbers(answerText);
	if (answerNumbers.length === 0) return true;

	const snippetNumbers = extractNumbersFromSnippets(snippets);

	return answerNumbers.every((num) => snippetNumbers.has(num));
}
