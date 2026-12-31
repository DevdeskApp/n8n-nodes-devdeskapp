import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class DevDeskAppApi implements ICredentialType {
	name = 'devDeskAppApi';

	displayName = 'DevDesk App API';

	icon: Icon = {
		light: 'file:../nodes/DevDeskApp/devdeskapp.svg',
		dark: 'file:../nodes/DevDeskApp/devdeskapp.svg',
	};

	documentationUrl = 'https://docs.devdeskapp.com/api/#authentication';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'Your DevDesk App API key. Create a free key at https://www.devdeskapp.com/developers.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://www.devdeskapp.com/api/v1',
			description: 'Leave as it is unless DevDesk App support gives you a different address',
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

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/me',
		},
	};
}
