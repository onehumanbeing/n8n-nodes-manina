import {
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	type IDataObject,
	type IExecuteFunctions,
	type IHttpRequestOptions,
	type INodeExecutionData,
	type INodeType,
	type INodeTypeDescription,
	type JsonObject,
} from 'n8n-workflow';

const REGION_URLS: Record<string, string> = {
	auto: 'https://llm.manina.ai',
	us: 'https://us.llm.manina.ai',
	sg: 'https://sg.llm.manina.ai',
};

export class Manina implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Manina AI',
		name: 'manina',
		icon: { light: 'file:../../icons/manina.svg', dark: 'file:../../icons/manina.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description:
			'Find where to tap on an iPhone or Android screenshot, or get the next action for a phone task',
		defaults: {
			name: 'Manina AI',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'maninaApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Locate',
						value: 'locate',
						description: 'Find where to tap for one described control (POST /v1/locate)',
						action: 'Locate a control on a screenshot',
					},
					{
						name: 'Locate Many',
						value: 'locateBatch',
						description: 'Find up to 64 controls on the same screenshot (POST /v1/locate)',
						action: 'Locate many controls on a screenshot',
					},
					{
						name: 'Act',
						value: 'act',
						description:
							'Get the next action and its pixel coordinates for a phone task (POST /v1/act)',
						action: 'Get the next action for a phone task',
					},
				],
				default: 'locate',
			},
			{
				displayName: 'Image Source',
				name: 'imageSource',
				type: 'options',
				noDataExpression: true,
				required: true,
				options: [
					{
						name: 'Binary File',
						value: 'binary',
						description: 'A PNG, JPEG or WebP screenshot in a binary field of the input item',
					},
					{
						name: 'Base64 String',
						value: 'base64',
						description: 'A base64-encoded screenshot (a data:image/… prefix is fine)',
					},
				],
				default: 'binary',
			},
			{
				displayName: 'Input Binary Field',
				name: 'binaryPropertyName',
				type: 'string',
				default: 'data',
				required: true,
				displayOptions: { show: { imageSource: ['binary'] } },
				hint: 'The name of the input binary field that holds the screenshot',
			},
			{
				displayName: 'Image (Base64)',
				name: 'imageBase64',
				type: 'string',
				default: '',
				required: true,
				displayOptions: { show: { imageSource: ['base64'] } },
				description: 'Base64-encoded PNG, JPEG or WebP screenshot',
			},
			{
				displayName: 'Description',
				name: 'text',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'e.g. Settings app icon',
				displayOptions: { show: { operation: ['locate'] } },
				description:
					'One control to find, in plain language and any language (1 to 1,000 characters). Name one control, not a task.',
			},
			{
				displayName: 'Targets',
				name: 'targets',
				type: 'string',
				typeOptions: { rows: 4 },
				default: '',
				required: true,
				placeholder: 'e.g. 1\n2\n=',
				displayOptions: { show: { operation: ['locateBatch'] } },
				description:
					'One control per line, 1 to 64 lines (each up to 300 characters). Billed as one call per target.',
			},
			{
				displayName: 'Goal',
				name: 'goal',
				type: 'string',
				default: '',
				required: true,
				placeholder: 'e.g. Open Wi-Fi settings',
				displayOptions: { show: { operation: ['act'] } },
				description: 'The task in plain language (1 to 1,000 characters)',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Allow Bridge',
						name: 'allowBridge',
						type: 'boolean',
						default: true,
						description:
							'Whether to let the server re-ground uncertain steps (Act only). Off returns the single-pass prediction.',
					},
					{
						displayName: 'History',
						name: 'history',
						type: 'string',
						typeOptions: { rows: 4 },
						default: '',
						placeholder: '{"action": "open", "app": "Settings"} -> screen changed',
						description:
							'Act only: the last ~5 executed actions, oldest first, one per line, each ending in "-> screen changed", "-> screen did NOT change" or "-> unknown"',
					},
					{
						displayName: 'Memo',
						name: 'memo',
						type: 'string',
						default: '',
						description: 'Act only: scratchpad carried across steps (up to 1,000 characters)',
					},
					{
						displayName: 'Min Present',
						name: 'minPresent',
						type: 'number',
						typeOptions: { minValue: 0, maxValue: 1, numberPrecision: 2 },
						default: 0.5,
						description:
							'Locate only: presence threshold for on_screen. Lower to 0.30–0.35 for subtle unlabeled icons.',
					},
					{
						displayName: 'Plan',
						name: 'plan',
						type: 'string',
						typeOptions: { rows: 4 },
						default: '',
						placeholder: '1. Open Settings\n2. Tap Wi-Fi',
						description:
							'Act only: numbered steps, one action per line (up to 4,000 characters). Leave empty for a one-shot call.',
					},
					{
						displayName: 'Region',
						name: 'region',
						type: 'options',
						options: [
							{ name: 'Nearest (Default)', value: 'auto' },
							{ name: 'United States', value: 'us' },
							{ name: 'Singapore', value: 'sg' },
						],
						default: 'auto',
						description: 'Which Manina endpoint answers the call',
					},
					{
						displayName: 'Want Plan',
						name: 'wantPlan',
						type: 'boolean',
						default: false,
						description:
							'Whether the server should draft a numbered plan when Plan is empty (Act only, returned in "planned")',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const options = this.getNodeParameter('options', i, {}) as IDataObject;
				const body: IDataObject = { image: await readImage(this, i) };

				if (operation === 'locate' || operation === 'locateBatch') {
					if (operation === 'locate') {
						body.text = this.getNodeParameter('text', i) as string;
					} else {
						body.targets = (this.getNodeParameter('targets', i) as string)
							.split('\n')
							.map((t) => t.trim())
							.filter((t) => t.length > 0);
					}
					if (options.minPresent !== undefined) body.min_present = options.minPresent;
				} else if (operation === 'act') {
					body.goal = this.getNodeParameter('goal', i) as string;
					for (const key of ['plan', 'history', 'memo']) {
						if (typeof options[key] === 'string' && options[key] !== '') body[key] = options[key];
					}
					if (options.wantPlan !== undefined) body.want_plan = options.wantPlan;
					if (options.allowBridge !== undefined) body.allow_bridge = options.allowBridge;
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown operation "${operation}"`, {
						itemIndex: i,
					});
				}

				const request: IHttpRequestOptions = {
					method: 'POST',
					baseURL: REGION_URLS[(options.region as string) ?? 'auto'] ?? REGION_URLS.auto,
					url: operation === 'act' ? '/v1/act' : '/v1/locate',
					headers: { 'Content-Type': 'application/json' },
					body,
					json: true,
				};
				const response = (await this.helpers.httpRequestWithAuthentication.call(
					this,
					'maninaApi',
					request,
				)) as IDataObject;

				returnData.push({ json: response, pairedItem: { item: i } });
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				throw error instanceof NodeOperationError
					? error
					: new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}

async function readImage(ctx: IExecuteFunctions, i: number): Promise<string> {
	const source = ctx.getNodeParameter('imageSource', i) as string;
	if (source === 'base64') {
		const image = (ctx.getNodeParameter('imageBase64', i) as string).trim();
		if (!image) {
			throw new NodeOperationError(ctx.getNode(), 'Image (Base64) is empty', { itemIndex: i });
		}
		return image;
	}
	const field = ctx.getNodeParameter('binaryPropertyName', i) as string;
	ctx.helpers.assertBinaryData(i, field);
	const buffer = await ctx.helpers.getBinaryDataBuffer(i, field);
	return buffer.toString('base64');
}
