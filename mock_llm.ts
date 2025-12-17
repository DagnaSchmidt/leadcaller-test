import { LLMStream } from './src/types';

type MockLLMOptions = {
	signal?: AbortSignal;
	hallucinationRate?: number; // 0..1
};

export async function* mockLLM(
	prompt: string,
	options: MockLLMOptions = {},
): LLMStream {
	const { signal, hallucinationRate = 0.3 } = options;

	const tokens = [
		'Sure, ',
		'according ',
		'to ',
		'our ',
		'policy, ',
		'you ',
		'have ',
		'30 ',
		'days ',
		'to ',
		'return ',
		'the ',
		'product.',
	];

	const hallucinatedNumbers = ['14', '42%', '999'];

	for (const token of tokens) {
		if (signal?.aborted) {
			return;
		}

		// Random hallucination
		if (Math.random() < hallucinationRate) {
			const fake =
				hallucinatedNumbers[
					Math.floor(Math.random() * hallucinatedNumbers.length)
				];
			yield { type: 'token', value: fake + ' ' };
		}

		yield { type: 'token', value: token };

		await new Promise((r) => setTimeout(r, 80));
	}
}
