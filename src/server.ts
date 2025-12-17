import WebSocket, { WebSocketServer } from 'ws';
import { mockLLM } from '../mock_llm';

const wss = new WebSocketServer({ port: 8787 });

console.log('WebSocket server running on ws://localhost:8787');

wss.on('connection', (ws) => {
	console.log('Client connected');

	let currentAbort: AbortController | null = null;

	ws.on('message', async (data) => {
		const msg = JSON.parse(data.toString());

		if (msg.type === 'cancel') {
			if (currentAbort) {
				currentAbort.abort();
				currentAbort = null;
			}

			ws.send(
				JSON.stringify({
					type: 'stream_end',
					reason: 'cancelled',
				}),
			);
			return;
		}

		if (msg.type !== 'message') return;

		// Cancel any previous stream
		if (currentAbort) {
			currentAbort.abort();
		}

		currentAbort = new AbortController();

		const stream = mockLLM(msg.text, {
			signal: currentAbort.signal,
		});

		let fullText = '';

		try {
			for await (const chunk of stream) {
				if (currentAbort.signal.aborted) break;

				fullText += chunk.value;

				ws.send(
					JSON.stringify({
						type: 'stream',
						delta: chunk.value,
					}),
				);
			}

			if (!currentAbort.signal.aborted) {
				ws.send(
					JSON.stringify({
						type: 'stream_end',
						reason: 'done',
					}),
				);

				ws.send(
					JSON.stringify({
						type: 'response',
						text: fullText,
						citations: [],
					}),
				);
			}
		} catch (err) {
			console.error('Streaming error', err);
		} finally {
			currentAbort = null;
		}
	});
});
