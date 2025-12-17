import WebSocket, { WebSocketServer } from 'ws';
import crypto from 'crypto';
import { ACTION_TRIGGERS, ActionSuggestion } from './actions';
import { mockLLM } from '../mock_llm';
import { retrieveSnippets } from './retrieval';

// --- Grounding helpers ---
function normalizeNumber(num: string) {
	return num.replace(',', '.').replace('%', '');
}

function extractNumbers(text: string): string[] {
	return (text.match(/(\+?\d[\d.,%]*)/g) || []).map(normalizeNumber);
}

function verifyNumbersAgainstSnippets(
	answerText: string,
	snippets: { snippet: string }[],
): boolean {
	const answerNumbers = extractNumbers(answerText);
	if (answerNumbers.length === 0) return true;

	const snippetText = snippets.map((s) => s.snippet).join(' ');
	const snippetNumbers = new Set(extractNumbers(snippetText));

	return answerNumbers.every((n) => snippetNumbers.has(n));
}

// --- Helper to detect actions ---
function detectAction(text: string): ActionSuggestion | null {
	const lower = text.toLowerCase();
	for (const key in ACTION_TRIGGERS) {
		if (lower.includes(key)) {
			return {
				suggestionId: crypto.randomUUID(),
				action: ACTION_TRIGGERS[key],
				payload: { userText: text },
			};
		}
	}
	return null;
}

// --- Idempotency ---
const recentSuggestions: Map<string, number> = new Map();
const IDEMPOTENCY_WINDOW_MS = 30 * 1000;

// --- WebSocket server ---
const wss = new WebSocketServer({ port: 8787 });
console.log('WebSocket server running on ws://localhost:8787');

wss.on('connection', (ws) => {
	console.log('Client connected');
	let currentAbort: AbortController | null = null;

	ws.on('message', async (data) => {
		let msg: any;
		try {
			msg = JSON.parse(data.toString());
		} catch {
			return;
		}

		// --- CANCEL ---
		if (msg.type === 'cancel') {
			if (currentAbort) {
				currentAbort.abort();
				currentAbort = null;
			}
			ws.send(JSON.stringify({ type: 'stream_end', reason: 'cancelled' }));
			return;
		}

		// --- CONFIRM ACTION ---
		if (msg.type === 'confirm_action') {
			const { suggestionId } = msg;
			const timestamp = recentSuggestions.get(suggestionId);

			if (!timestamp || Date.now() - timestamp > IDEMPOTENCY_WINDOW_MS) {
				ws.send(
					JSON.stringify({
						type: 'action_executed',
						suggestionId,
						result: { ignored: true },
					}),
				);
				return;
			}

			const result = { success: true, executedAt: new Date().toISOString() };
			ws.send(
				JSON.stringify({
					type: 'action_executed',
					suggestionId,
					result,
				}),
			);

			recentSuggestions.delete(suggestionId);
			return;
		}

		if (msg.type !== 'message') return;

		// --- Abort previous stream ---
		if (currentAbort) {
			currentAbort.abort();
		}
		currentAbort = new AbortController();

		// --- RETRIEVE FIRST ---
		const snippets = retrieveSnippets(msg.text);

		if (snippets.length === 0) {
			ws.send(
				JSON.stringify({
					type: 'response',
					text: "I can't find any support in the knowledge base.",
					citations: [],
				}),
			);
			currentAbort = null;
			return;
		}

		const context = snippets.map((s) => `${s.file}\n${s.snippet}`).join('\n\n');
		const prompt = `
Use ONLY facts from the provided snippets.
If you cannot verify something, say so.

${context}

User question:
${msg.text}
`;

		const stream = mockLLM(prompt, { signal: currentAbort.signal });
		let fullText = '';

		try {
			for await (const chunk of stream) {
				if (currentAbort.signal.aborted) break;

				fullText += chunk.value;
				ws.send(JSON.stringify({ type: 'stream', delta: chunk.value }));
			}

			if (!currentAbort.signal.aborted) {
				ws.send(JSON.stringify({ type: 'stream_end', reason: 'done' }));

				// --- NUMBER GROUNDING CHECK ---
				const isValid = verifyNumbersAgainstSnippets(fullText, snippets);

				ws.send(
					JSON.stringify({
						type: 'response',
						text: isValid ? fullText : "I can't verify that.",
						citations: snippets,
					}),
				);

				// --- ACTION DETECTION ---
				const action = detectAction(msg.text);
				if (action) {
					const now = Date.now();
					recentSuggestions.set(action.suggestionId, now);
					ws.send(
						JSON.stringify({
							type: 'action_suggestion',
							suggestionId: action.suggestionId,
							action: action.action,
							payload: action.payload,
						}),
					);
				}
			}
		} catch (err) {
			console.error('Streaming error', err);
		} finally {
			currentAbort = null;
		}
	});

	ws.on('close', () => {
		console.log('Client disconnected');
		if (currentAbort) {
			currentAbort.abort();
			currentAbort = null;
		}
	});
});
