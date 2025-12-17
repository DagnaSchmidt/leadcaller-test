export type StreamChunk = {
	type: 'token';
	value: string;
};

export type LLMStream = AsyncGenerator<StreamChunk, void, unknown>;
