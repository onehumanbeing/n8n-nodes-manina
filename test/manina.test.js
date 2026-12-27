// Offline tests: the HTTP call is mocked, nothing reaches the network.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { NodeApiError } = require('n8n-workflow');

const { Manina } = require(path.join(__dirname, '../dist/nodes/Manina/Manina.node.js'));
const { ManinaApi } = require(path.join(__dirname, '../dist/credentials/ManinaApi.credentials.js'));

const PNG = Buffer.from('fake-png-bytes');

function context(params, { response, error, continueOnFail = false, items = 1 } = {}) {
	const calls = [];
	const ctx = {
		getInputData: () => Array.from({ length: items }, () => ({ json: {}, binary: { data: {} } })),
		getNodeParameter: (name, _i, fallback) => (name in params ? params[name] : fallback),
		getNode: () => ({ name: 'Manina AI', type: 'n8n-nodes-manina.manina', typeVersion: 1 }),
		continueOnFail: () => continueOnFail,
		helpers: {
			assertBinaryData: (_i, field) => {
				if (field !== 'data') throw new Error(`No binary field "${field}"`);
			},
			getBinaryDataBuffer: async () => PNG,
			httpRequestWithAuthentication: async (credential, request) => {
				calls.push({ credential, request });
				if (error) throw error;
				return response;
			},
		},
	};
	return { ctx, calls };
}

const LOCATE_RESPONSE = {
	id: 'loc_2f7c9a1e0b6d4f3a',
	point: { x: 1203, y: 330 },
	box: [1112, 266, 1294, 394],
	on_screen: true,
	present_prob: 0.998,
	confidence: 0.93,
	guard: null,
	image: { width: 1320, height: 2868 },
	latency_ms: 280,
	model: 'manina-locate-1',
};

test('locate sends image + text to /v1/locate and returns the answer as is', async () => {
	const { ctx, calls } = context(
		{
			operation: 'locate',
			imageSource: 'binary',
			binaryPropertyName: 'data',
			text: 'Settings app icon',
			options: {},
		},
		{ response: LOCATE_RESPONSE },
	);
	const [out] = await new Manina().execute.call(ctx);
	assert.equal(calls.length, 1);
	const { credential, request } = calls[0];
	assert.equal(credential, 'maninaApi');
	assert.equal(request.method, 'POST');
	assert.equal(request.baseURL + request.url, 'https://llm.manina.ai/v1/locate');
	assert.deepEqual(request.body, { image: PNG.toString('base64'), text: 'Settings app icon' });
	assert.deepEqual(out, [{ json: LOCATE_RESPONSE, pairedItem: { item: 0 } }]);
});

test('locate many splits targets by line and passes min_present and region', async () => {
	const { ctx, calls } = context(
		{
			operation: 'locateBatch',
			imageSource: 'base64',
			imageBase64: ' data:image/png;base64,AAAA ',
			targets: '1\n 2 \n\n=',
			options: { minPresent: 0.3, region: 'sg' },
		},
		{ response: { id: 'loc_8a4e1c9d7b20f531', results: [], count: 3 } },
	);
	await new Manina().execute.call(ctx);
	const { request } = calls[0];
	assert.equal(request.baseURL + request.url, 'https://sg.llm.manina.ai/v1/locate');
	assert.deepEqual(request.body, {
		image: 'data:image/png;base64,AAAA',
		targets: ['1', '2', '='],
		min_present: 0.3,
	});
});

test('act sends goal and only the options that are set', async () => {
	const { ctx, calls } = context(
		{
			operation: 'act',
			imageSource: 'binary',
			binaryPropertyName: 'data',
			goal: 'Open Wi-Fi settings',
			options: {
				plan: '1. Open Settings\n2. Tap Wi-Fi',
				history: '',
				wantPlan: false,
				region: 'us',
			},
		},
		{
			response: {
				id: 'act_2f7c9a1e0b6d4f3a',
				op: 'TAP',
				point: { x: 478, y: 717 },
				model: 'manina-act-1',
			},
		},
	);
	const [out] = await new Manina().execute.call(ctx);
	const { request } = calls[0];
	assert.equal(request.baseURL + request.url, 'https://us.llm.manina.ai/v1/act');
	assert.deepEqual(request.body, {
		image: PNG.toString('base64'),
		goal: 'Open Wi-Fi settings',
		plan: '1. Open Settings\n2. Tap Wi-Fi',
		want_plan: false,
	});
	assert.equal(out[0].json.op, 'TAP');
});

test('an API error stops the run instead of being retried', async () => {
	const apiError = Object.assign(new Error('Request failed with status code 402'), {
		httpCode: '402',
		response: { body: { error: { code: 'insufficient_balance', message: 'Add credit.' } } },
	});
	const { ctx, calls } = context(
		{ operation: 'act', imageSource: 'binary', binaryPropertyName: 'data', goal: 'x', options: {} },
		{ error: apiError },
	);
	await assert.rejects(new Manina().execute.call(ctx), NodeApiError);
	assert.equal(calls.length, 1);
});

test('continue on fail returns the error per item', async () => {
	const { ctx } = context(
		{
			operation: 'locate',
			imageSource: 'binary',
			binaryPropertyName: 'data',
			text: 'x',
			options: {},
		},
		{ error: new Error('boom'), continueOnFail: true, items: 2 },
	);
	const [out] = await new Manina().execute.call(ctx);
	assert.deepEqual(
		out.map((o) => o.json.error),
		['boom', 'boom'],
	);
	assert.deepEqual(
		out.map((o) => o.pairedItem.item),
		[0, 1],
	);
});

test('empty base64 image is rejected before any call', async () => {
	const { ctx, calls } = context(
		{ operation: 'locate', imageSource: 'base64', imageBase64: '  ', text: 'x', options: {} },
		{ response: LOCATE_RESPONSE },
	);
	await assert.rejects(new Manina().execute.call(ctx), /Image \(Base64\) is empty/);
	assert.equal(calls.length, 0);
});

test('credential sends a Bearer key and tests it on the free balance endpoint', () => {
	const cred = new ManinaApi();
	assert.equal(cred.name, 'maninaApi');
	assert.equal(
		cred.authenticate.properties.headers.Authorization,
		'=Bearer {{$credentials.apiKey}}',
	);
	assert.equal(
		cred.test.request.baseURL + cred.test.request.url,
		'https://llm.manina.ai/v1/balance',
	);
	assert.equal(cred.test.request.method, 'GET');
});
