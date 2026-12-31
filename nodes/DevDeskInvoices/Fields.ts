import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

export type Resource = 'business' | 'customer' | 'invoice' | 'product';

export const show = (resource: Resource, operation: string[], more: Record<string, Array<string | boolean>> = {}) => ({
	show: { resource: [resource], operation, ...more },
});

const STATES: Array<[string, string]> = [
	['Andaman and Nicobar Islands', '35'], ['Andhra Pradesh', '37'], ['Arunachal Pradesh', '12'], ['Assam', '18'],
	['Bihar', '10'], ['Chandigarh', '04'], ['Chhattisgarh', '22'], ['Dadra and Nagar Haveli and Daman and Diu', '26'],
	['Delhi', '07'], ['Goa', '30'], ['Gujarat', '24'], ['Haryana', '06'], ['Himachal Pradesh', '02'],
	['Jammu and Kashmir', '01'], ['Jharkhand', '20'], ['Karnataka', '29'], ['Kerala', '32'], ['Ladakh', '38'],
	['Lakshadweep', '31'], ['Madhya Pradesh', '23'], ['Maharashtra', '27'], ['Manipur', '14'], ['Meghalaya', '17'],
	['Mizoram', '15'], ['Nagaland', '13'], ['Odisha', '21'], ['Other Territory', '97'], ['Outside India (Export)', '96'],
	['Puducherry', '34'], ['Punjab', '03'], ['Rajasthan', '08'], ['Sikkim', '11'], ['Tamil Nadu', '33'],
	['Telangana', '36'], ['Tripura', '16'], ['Uttar Pradesh', '09'], ['Uttarakhand', '05'], ['West Bengal', '19'],
];
const CURRENCIES = 'AED AUD BDT BHD BRL CAD CHF CNY DKK EGP EUR GBP HKD IDR ILS INR JPY KES KRW KWD LKR MXN MYR NGN NOK NPR NZD OMR PHP PKR PLN QAR SAR SEK SGD THB TRY USD VND ZAR';

const stateOptions = (withExport: boolean): INodePropertyOptions[] => [
	{ name: 'Not Set', value: '' },
	...STATES.filter(([, code]) => withExport || code !== '96').map(([name, value]) => ({ name, value })),
];

export const currency = (more: Partial<INodeProperties> = {}): INodeProperties => ({
	displayName: 'Currency',
	name: 'currency',
	type: 'options',
	options: CURRENCIES.split(' ').map((code) => ({ name: code, value: code })),
	default: 'INR',
	description: 'Three letter code of the currency',
	...more,
});

export const state = (more: Partial<INodeProperties> = {}, withExport = true): INodeProperties => ({
	displayName: 'State',
	name: 'stateCode',
	type: 'options',
	options: stateOptions(withExport),
	default: '',
	description: 'State for Indian GST. It is read from the GSTIN when you give one.',
	...more,
});

export const taxMode = (more: Partial<INodeProperties> = {}): INodeProperties => ({
	displayName: 'Tax',
	name: 'taxMode',
	type: 'options',
	options: [
		{ name: 'GST (India)', value: 'gst', description: 'Splits the tax into CGST, SGST and IGST' },
		{ name: 'No Tax', value: 'none', description: 'Adds no tax to the invoice' },
		{ name: 'VAT or Sales Tax', value: 'vat', description: 'Adds one tax amount per rate' },
	],
	default: 'gst',
	description: 'How tax is worked out on the invoice',
	...more,
});

export const text = (displayName: string, name: string, description: string, placeholder = '', more: Partial<INodeProperties> = {}): INodeProperties => ({
	displayName, name, type: 'string', default: '', description, ...(placeholder ? { placeholder } : {}), ...more,
});

export const longText = (displayName: string, name: string, description: string): INodeProperties =>
	text(displayName, name, description, '', { typeOptions: { rows: 3 } });

export const date = (displayName: string, name: string, description: string): INodeProperties => ({
	displayName, name, type: 'dateTime', default: '', description,
});

export const flag = (displayName: string, name: string, description: string, more: Partial<INodeProperties> = {}): INodeProperties => ({
	displayName, name, type: 'boolean', default: false, description, ...more,
});

export const address = (displayName: string, name: string): INodeProperties => ({
	displayName,
	name,
	description: 'An update replaces the whole address',
	type: 'fixedCollection',
	placeholder: 'Add Address',
	default: {},
	options: [
		{
			displayName: 'Address',
			name: 'details',
			values: [
				text('Line 1', 'line1', 'House or office number and street', 'e.g. 12 Market Road'),
				text('Line 2', 'line2', 'Area or landmark', 'e.g. Near City Mall'),
				text('City', 'city', 'City or town', 'e.g. Jaipur'),
				text('State', 'state', 'State or region, as printed', 'e.g. Rajasthan'),
				text('Postal Code', 'postalCode', 'PIN or ZIP code', 'e.g. 302001'),
				text('Country', 'country', 'Country, as printed', 'e.g. India'),
			],
		},
	],
});

export const contact: Record<'email' | 'phone' | 'gstin' | 'taxId' | 'country', INodeProperties> = {
	email: text('Email', 'email', 'Email address printed on the invoice', 'e.g. nathan@example.com'),
	phone: text('Phone', 'phone', 'Phone number printed on the invoice', 'e.g. +91 98765 43210'),
	gstin: text('GSTIN', 'gstin', 'GST number of 15 characters. The check digit is verified.', 'e.g. 27AAPFU0939F1ZV'),
	taxId: text('Tax ID', 'taxId', 'VAT number or another tax ID outside India', 'e.g. GB123456789'),
	country: text('Country Code', 'country', 'Two letter country code', 'e.g. IN'),
};

const PICK: Record<Resource, { label: string; prefix: string; method: string }> = {
	business: { label: 'Business', prefix: 'biz', method: 'searchBusinesses' },
	customer: { label: 'Customer', prefix: 'cus', method: 'searchCustomers' },
	invoice: { label: 'Invoice', prefix: 'inv', method: 'searchInvoices' },
	product: { label: 'Product', prefix: 'prd', method: 'searchProducts' },
};

/** Pick a saved record from a searchable list, or by ID. */
export const locator = (kind: Resource, description: string, more: Partial<INodeProperties> = {}): INodeProperties => {
	const { label, prefix, method } = PICK[kind];
	return {
		displayName: label,
		name: `${kind}Id`,
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		description,
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: `Select ${kind === 'invoice' ? 'an' : 'a'} ${kind}...`,
				typeOptions: { searchListMethod: method, searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: `e.g. ${prefix}_8k2m4q9x7r1t5v3w`,
				validation: [
					{ type: 'regex', properties: { regex: `${prefix}_[0-9a-z]{16}`, errorMessage: `The ${kind} ID starts with ${prefix}_ and has 16 more characters` } },
				],
			},
		],
		...more,
	};
};

/** n8n shows optional fields in alphabetical order. */
export const sorted = (fields: INodeProperties[]) => [...fields].sort((a, b) => a.displayName.localeCompare(b.displayName));

export const PATH: Record<Resource, string> = { business: 'businesses', customer: 'customers', invoice: 'invoices', product: 'products' };

/** Return All, Limit and Filters of a Get Many operation. */
export const getManyFields = (resource: Resource, filters: INodeProperties[]): INodeProperties[] => [
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		displayOptions: show(resource, ['getAll']),
		default: false,
		description: 'Whether to return all results or only up to a given limit',
		routing: {
			send: { paginate: '={{ $value }}' },
			operations: {
				pagination: {
					type: 'generic',
					properties: {
						continue: '={{ !!$response.body?.nextCursor }}',
						// The cursor goes into the address: the filters stay untouched in the query settings.
						request: { url: `=/${PATH[resource]}{{ $response.body?.nextCursor ? "?cursor=" + $response.body.nextCursor : "" }}` },
					},
				},
			},
		},
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 100 },
		displayOptions: show(resource, ['getAll'], { returnAll: [false] }),
		default: 50,
		description: 'Max number of results to return',
		routing: { send: { type: 'query', property: 'limit' } },
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show(resource, ['getAll']),
		options: sorted(filters),
	},
];

export const simplifyField = (resource: Resource, operation: string[]): INodeProperties => ({
	displayName: 'Simplify',
	name: 'simplify',
	type: 'boolean',
	default: true,
	displayOptions: show(resource, operation),
	description: 'Whether to return a simplified version of the response instead of the raw data',
});

export const collection = (displayName: string, name: string, displayOptions: INodeProperties['displayOptions'], options: INodeProperties[]): INodeProperties => ({
	displayName, name, type: 'collection', placeholder: 'Add Field', default: {}, displayOptions, options: sorted(options),
});
