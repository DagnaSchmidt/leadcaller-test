const WebSocket = require('ws');
const { spawn } = require('child_process');
const path = require('path');

const SERVER_PATH = path.resolve(__dirname, '../src/server.ts');

let serverProcess;

function connect() {
	return new Promise((resolve) => {
		const ws = new WebSocket('ws://localhost:8787');
		ws.on('open', () => resolve(ws));
	});
}

function waitForMessage(ws, type, timeoutMs = 30000) {
	return new Promise((resolve, reject) => {
		const timer = setTimeout(
			() => reject(new Error(`Timeout waiting for ${type}`)),
			timeoutMs,
		);
		const handler = (data) => {
			const msg = JSON.parse(data.toString());
			if (msg.type === type) {
				clearTimeout(timer);
				ws.off('message', handler);
				resolve(msg);
			}
		};
		ws.on('message', handler);
	});
}

describe('Realtime Agent Server', () => {
	beforeAll((done) => {
		serverProcess = spawn('npx', ['ts-node', SERVER_PATH], {
			stdio: ['pipe', 'pipe', 'pipe'],
			shell: true,
		});

		serverProcess.stdout.on('data', (data) => {
			const text = data.toString();
			if (text.includes('WebSocket server running')) {
				done();
			}
		});

		serverProcess.stderr.on('data', (data) => {
			console.error('Server stderr:', data.toString());
		});
	});

	afterAll(() => {
		if (serverProcess) {
			serverProcess.kill();
			serverProcess = null;
		}
	});

	test('Number grounding - fail on hallucinated number', async () => {
		const ws = await connect();

		ws.send(
			JSON.stringify({
				type: 'message',
				id: '1',
				text: 'Test hallucinated number',
			}),
		);

		const finalResponse = await waitForMessage(ws, 'response');
		ws.close();

		expect(finalResponse).toBeDefined();
		expect(finalResponse.text).toBe("I can't verify that.");
		expect(finalResponse.citations.length).toBeGreaterThan(0);
	});
});
