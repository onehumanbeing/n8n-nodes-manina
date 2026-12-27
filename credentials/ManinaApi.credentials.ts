import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ManinaApi implements ICredentialType {
	name = 'maninaApi';

	displayName = 'Manina AI API';

	icon: Icon = { light: 'file:../icons/manina.svg', dark: 'file:../icons/manina.dark.svg' };

	documentationUrl = 'https://manina.ai/docs/quickstart';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Your Manina API key (the value you would put in MANINA_API_KEY): hsk_live_… for production or hsk_test_… for the Sandbox',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	// GET /v1/balance is free and needs only a valid key.
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://llm.manina.ai',
			url: '/v1/balance',
			method: 'GET',
		},
	};
}
