import type {
	IExecuteSingleFunctions,
	IN8nHttpFullResponse,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes } from 'n8n-workflow';

// Shows the API's own error message (for example "'payeeVpa' must be a UPI ID like
// store@okaxis.") instead of n8n's generic "Bad request" text, also when the node is set
// to continue on error.
async function throwOnApiError(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
	response: IN8nHttpFullResponse,
): Promise<INodeExecutionData[]> {
	if (response.statusCode < 400) {
		return items;
	}
	const responseBody = (response.body ?? {}) as { error?: { code?: string; message?: string } };
	const message =
		responseBody.error?.message ?? `The DevDesk App API returned HTTP ${response.statusCode}`;
	throw new NodeApiError(this.getNode(), responseBody as JsonObject, {
		message,
		description: responseBody.error?.code
			? `Error code: ${responseBody.error.code}. See https://docs.devdeskapp.com/api/#errors`
			: undefined,
		httpCode: String(response.statusCode),
	});
}

// Every operation is a POST to the DevDesk App API: {baseUrl}/{resource}/{operation}.
// Parameter names are the JSON body fields, so `body(name)` sends a parameter as-is.
const body = (property: string) => ({ send: { type: 'body' as const, property } });

const post = (resource: string, operation: string) => ({
	request: {
		method: 'POST' as const,
		url: `/${resource}/${operation}`,
		ignoreHttpStatusErrors: true,
	},
	output: { postReceive: [throwOnApiError] },
});

const show = (resource: string, operation?: string[]) => ({
	show: operation ? { resource: [resource], operation } : { resource: [resource] },
});

const calculatorProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show('calculator'),
		options: [
			{
				name: 'CTC to In-Hand Salary',
				value: 'ctcToInHand',
				description: 'Calculate monthly take-home salary, PF and estimated TDS from annual CTC (India, FY 2025-26)',
				action: 'Calculate monthly take home salary',
				routing: post('calculator', 'ctcToInHand'),
			},
		],
		default: 'ctcToInHand',
	},
	{
		displayName: 'Annual CTC',
		name: 'annualCtc',
		type: 'number',
		required: true,
		displayOptions: show('calculator', ['ctcToInHand']),
		default: 1200000,
		description: 'Annual cost to company in INR',
		routing: body('annualCtc'),
	},
	{
		displayName: 'Basic Salary Percentage',
		name: 'basicPercentage',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 100 },
		displayOptions: show('calculator', ['ctcToInHand']),
		default: 50,
		description: 'Share of CTC paid as basic salary, usually 40 to 50',
		routing: body('basicPercentage'),
	},
];

const cryptoProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show('crypto'),
		options: [
			{
				name: 'Base64 Decode',
				value: 'base64Decode',
				description: 'Decode Base64 text back to plain UTF-8 text',
				action: 'Decode base64 text',
				routing: post('crypto', 'base64Decode'),
			},
			{
				name: 'Base64 Encode',
				value: 'base64Encode',
				description: 'Encode plain text as Base64',
				action: 'Encode text as base64',
				routing: post('crypto', 'base64Encode'),
			},
			{
				name: 'Generate UUID',
				value: 'uuid',
				description: 'Create a random UUID v4',
				action: 'Generate a UUID',
				routing: post('crypto', 'uuid'),
			},
			{
				name: 'Hash',
				value: 'hash',
				description: 'Create an MD5, SHA-1, SHA-256 or SHA-512 hash of text',
				action: 'Hash text',
				routing: post('crypto', 'hash'),
			},
		],
		default: 'hash',
	},
	{
		displayName: 'Text',
		name: 'textPayload',
		type: 'string',
		displayOptions: show('crypto', ['hash', 'base64Encode', 'base64Decode']),
		default: '',
		placeholder: 'e.g. nathan@example.com',
		description: 'The text to hash, encode or decode',
		routing: body('textPayload'),
	},
	{
		displayName: 'Algorithm',
		name: 'hashAlgorithm',
		type: 'options',
		displayOptions: show('crypto', ['hash']),
		options: [
			{ name: 'MD5', value: 'md5' },
			{ name: 'SHA-1', value: 'sha1' },
			{ name: 'SHA-256', value: 'sha256' },
			{ name: 'SHA-512', value: 'sha512' },
		],
		default: 'sha256',
		routing: body('hashAlgorithm'),
	},
];

const ecommerceProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show('ecommerce'),
		options: [
			{
				name: 'Build WhatsApp Button Message',
				value: 'whatsappPayload',
				description: 'Build a WhatsApp Cloud API interactive message with up to three reply buttons',
				action: 'Build an interactive button message',
				routing: post('ecommerce', 'whatsappPayload'),
			},
			{
				name: 'Calculate Profit and ROAS',
				value: 'profitCalculator',
				description: 'Calculate net profit, margin and break-even ROAS after fees, GST, returns and ad spend',
				action: 'Calculate profit and break even ROAS',
				routing: post('ecommerce', 'profitCalculator'),
			},
			{
				name: 'Convert GST JSON to Rows',
				value: 'gstJsonToTable',
				description: 'Turn GSTR-1, GSTR-3B or GSTR-2B return JSON into flat rows with totals',
				action: 'Convert GST return JSON to rows',
				routing: post('ecommerce', 'gstJsonToTable'),
			},
			{
				name: 'Create UPI Payment Link',
				value: 'upiQr',
				description: 'Create a UPI payment link (upi://pay) for a QR code or pay button',
				action: 'Create a UPI payment link',
				routing: post('ecommerce', 'upiQr'),
			},
			{
				name: 'Get Shipping Label Crop Size',
				value: 'shippingLabelCrop',
				description: 'Get the crop box and printer size for a 4x6 marketplace shipping label',
				action: 'Get shipping label crop size',
				routing: post('ecommerce', 'shippingLabelCrop'),
			},
			{
				name: 'Map Product Catalog',
				value: 'catalogMapper',
				description: 'Map products between Shopify, WooCommerce and Google Merchant Center formats',
				action: 'Map a product catalog to another platform',
				routing: post('ecommerce', 'catalogMapper'),
			},
			{
				name: 'Verify Webhook Signature',
				value: 'webhookVerifier',
				description: 'Check a Razorpay, Shopify, Stripe or custom HMAC-SHA256 webhook signature',
				action: 'Verify a webhook signature',
				routing: post('ecommerce', 'webhookVerifier'),
			},
		],
		default: 'whatsappPayload',
	},

	// Build WhatsApp Button Message
	{
		displayName: 'Event Type',
		name: 'eventType',
		type: 'options',
		displayOptions: show('ecommerce', ['whatsappPayload']),
		options: [
			{ name: 'Abandoned Cart', value: 'abandonedCart' },
			{ name: 'Custom', value: 'custom' },
			{ name: 'Order Confirmation', value: 'orderConfirmation' },
			{ name: 'Payment Request', value: 'paymentRequest' },
		],
		default: 'orderConfirmation',
		description: 'The store event this message is for. It is returned with the result for your own routing.',
		routing: body('eventType'),
	},
	{
		displayName: 'Recipient Phone',
		name: 'recipientPhone',
		type: 'string',
		required: true,
		displayOptions: show('ecommerce', ['whatsappPayload']),
		default: '919876543210',
		placeholder: 'e.g. 919876543210',
		description: 'Phone number with country code. Spaces, + and dashes are removed.',
		routing: body('recipientPhone'),
	},
	{
		displayName: 'Header Text',
		name: 'headerText',
		type: 'string',
		displayOptions: show('ecommerce', ['whatsappPayload']),
		default: 'Order Confirmed! 📦',
		placeholder: 'e.g. Order confirmed',
		description: 'Bold line shown above the message. Leave empty for no header.',
		routing: body('headerText'),
	},
	{
		displayName: 'Body Text',
		name: 'bodyText',
		type: 'string',
		required: true,
		typeOptions: { rows: 4 },
		displayOptions: show('ecommerce', ['whatsappPayload']),
		default: 'Hi Customer, your order #4092 has been shipped and will be delivered tomorrow.',
		placeholder: 'e.g. Hi Priya, your order #4092 has shipped.',
		description: 'Main message text. WhatsApp formatting such as *bold* and _italic_ works.',
		routing: body('bodyText'),
	},
	{
		displayName: 'Footer Text',
		name: 'footerText',
		type: 'string',
		displayOptions: show('ecommerce', ['whatsappPayload']),
		default: 'Powered by DevDeskApp',
		placeholder: 'e.g. Reply STOP to opt out',
		description: 'Small grey line at the bottom. Leave empty for no footer.',
		routing: body('footerText'),
	},
	{
		displayName: 'Buttons',
		name: 'buttons',
		type: 'string',
		displayOptions: show('ecommerce', ['whatsappPayload']),
		default: 'Confirm Delivery, Change Address, Talk to Support',
		description: 'Up to three button titles, comma-separated or as a JSON array. Each title is cut to 20 characters.',
		routing: body('buttons'),
	},

	// Create UPI Payment Link
	{
		displayName: 'Payee UPI ID',
		name: 'payeeVpa',
		type: 'string',
		required: true,
		displayOptions: show('ecommerce', ['upiQr']),
		default: 'merchant@icici',
		placeholder: 'e.g. store@okaxis',
		description: 'The UPI ID (VPA) that receives the payment',
		routing: body('payeeVpa'),
	},
	{
		displayName: 'Payee Name',
		name: 'payeeName',
		type: 'string',
		displayOptions: show('ecommerce', ['upiQr']),
		default: 'DevDesk Store',
		placeholder: 'e.g. My Store',
		description: 'Business name shown in the payer’s UPI app',
		routing: body('payeeName'),
	},
	{
		displayName: 'Amount',
		name: 'amount',
		type: 'number',
		typeOptions: { minValue: 0.01, numberPrecision: 2 },
		displayOptions: show('ecommerce', ['upiQr']),
		default: 499,
		description: 'Amount in INR',
		routing: body('amount'),
	},
	{
		displayName: 'Order ID',
		name: 'transactionRef',
		type: 'string',
		displayOptions: show('ecommerce', ['upiQr']),
		default: 'ORD4092',
		placeholder: 'e.g. ORD4092',
		description: 'Your order or invoice number, used to match the payment later',
		routing: body('transactionRef'),
	},
	{
		displayName: 'Payment Note',
		name: 'transactionNote',
		type: 'string',
		displayOptions: show('ecommerce', ['upiQr']),
		default: 'Order ORD4092',
		placeholder: 'e.g. Order ORD4092',
		description: 'Short note shown on the payment screen',
		routing: body('transactionNote'),
	},

	// Calculate Profit and ROAS
	{
		displayName: 'Platform',
		name: 'platform',
		type: 'options',
		displayOptions: show('ecommerce', ['profitCalculator']),
		options: [
			{ name: 'Amazon India', value: 'amazon' },
			{ name: 'Custom Marketplace', value: 'custom' },
			{ name: 'Flipkart', value: 'flipkart' },
			{ name: 'Shopify or Own Store', value: 'shopify' },
		],
		default: 'shopify',
		description: 'Where the product is sold. Returned with the result; enter the fees for it below.',
		routing: body('platform'),
	},
	{
		displayName: 'Selling Price',
		name: 'sellingPrice',
		type: 'number',
		typeOptions: { minValue: 0 },
		displayOptions: show('ecommerce', ['profitCalculator']),
		default: 999,
		description: 'Price the customer pays, including GST',
		routing: body('sellingPrice'),
	},
	{
		displayName: 'Product Cost',
		name: 'cogs',
		type: 'number',
		typeOptions: { minValue: 0 },
		displayOptions: show('ecommerce', ['profitCalculator']),
		default: 350,
		description: 'What one unit costs you to make or buy',
		routing: body('cogs'),
	},
	{
		displayName: 'Shipping Fee',
		name: 'shippingFee',
		type: 'number',
		typeOptions: { minValue: 0 },
		displayOptions: show('ecommerce', ['profitCalculator']),
		default: 70,
		description: 'Forward shipping cost per order',
		routing: body('shippingFee'),
	},
	{
		displayName: 'Ad Spend per Order',
		name: 'adSpend',
		type: 'number',
		typeOptions: { minValue: 0 },
		displayOptions: show('ecommerce', ['profitCalculator']),
		default: 180,
		description: 'Average ad cost to get one order',
		routing: body('adSpend'),
	},
	{
		displayName: 'Return Rate (%)',
		name: 'rtoRatePct',
		type: 'number',
		typeOptions: { minValue: 0, maxValue: 100 },
		displayOptions: show('ecommerce', ['profitCalculator']),
		default: 15,
		description: 'Share of orders returned or refused at delivery (RTO)',
		routing: body('rtoRatePct'),
	},
	{
		displayName: 'Commission (%)',
		name: 'commissionFeePct',
		type: 'number',
		typeOptions: { minValue: 0, maxValue: 100 },
		displayOptions: show('ecommerce', ['profitCalculator']),
		default: 12,
		description: 'Marketplace commission or payment gateway fee as a percentage of the selling price',
		routing: body('commissionFeePct'),
	},
	{
		displayName: 'Fixed Closing Fee',
		name: 'closingFee',
		type: 'number',
		typeOptions: { minValue: 0 },
		displayOptions: show('ecommerce', ['profitCalculator']),
		default: 25,
		description: 'Fixed fee the marketplace charges per order',
		routing: body('closingFee'),
	},
	{
		displayName: 'GST on Fees (%)',
		name: 'gstRatePct',
		type: 'number',
		typeOptions: { minValue: 0, maxValue: 100 },
		displayOptions: show('ecommerce', ['profitCalculator']),
		default: 18,
		description: 'GST charged on commission, closing fee and shipping',
		routing: body('gstRatePct'),
	},

	// Verify Webhook Signature
	{
		displayName: 'Provider',
		name: 'provider',
		type: 'options',
		displayOptions: show('ecommerce', ['webhookVerifier']),
		options: [
			{ name: 'Custom HMAC-SHA256', value: 'custom' },
			{ name: 'Razorpay', value: 'razorpay' },
			{ name: 'Shopify', value: 'shopify' },
			{ name: 'Stripe', value: 'stripe' },
		],
		default: 'razorpay',
		description: 'The service that signed the webhook',
		routing: body('provider'),
	},
	{
		displayName: 'Webhook Secret',
		name: 'webhookSecret',
		type: 'string',
		typeOptions: { password: true },
		required: true,
		displayOptions: show('ecommerce', ['webhookVerifier']),
		default: '',
		description: 'Webhook secret from the provider’s dashboard',
		routing: body('webhookSecret'),
	},
	{
		displayName: 'Signature',
		name: 'signatureHeader',
		type: 'string',
		required: true,
		displayOptions: show('ecommerce', ['webhookVerifier']),
		default: '',
		placeholder: 'e.g. {{ $json.headers["x-razorpay-signature"] }}',
		description: 'Value of the signature header: x-razorpay-signature, x-shopify-hmac-sha256 or stripe-signature',
		routing: body('signatureHeader'),
	},
	{
		displayName: 'Raw Body',
		name: 'rawBody',
		type: 'string',
		displayOptions: show('ecommerce', ['webhookVerifier']),
		default: '={{ $json }}',
		description: 'The request body exactly as received. Turn on the Webhook node’s raw body option for a reliable match.',
		routing: body('rawBody'),
	},
	{
		displayName: 'Event Name',
		name: 'webhookEvent',
		type: 'string',
		displayOptions: show('ecommerce', ['webhookVerifier']),
		default: 'payment.captured',
		description: 'Event name returned with the result, for your logs',
		routing: body('webhookEvent'),
	},

	// Map Product Catalog
	{
		displayName: 'Source Platform',
		name: 'sourcePlatform',
		type: 'options',
		displayOptions: show('ecommerce', ['catalogMapper']),
		options: [
			{ name: 'Google Merchant Center', value: 'googleMerchant' },
			{ name: 'Shopify', value: 'shopify' },
			{ name: 'WooCommerce', value: 'woocommerce' },
		],
		default: 'woocommerce',
		description: 'Format of the products you send',
		routing: body('sourcePlatform'),
	},
	{
		displayName: 'Target Platform',
		name: 'targetPlatform',
		type: 'options',
		displayOptions: show('ecommerce', ['catalogMapper']),
		options: [
			{ name: 'Google Merchant Center', value: 'googleMerchant' },
			{ name: 'Shopify', value: 'shopify' },
			{ name: 'WooCommerce', value: 'woocommerce' },
		],
		default: 'shopify',
		description: 'Format to convert the products to',
		routing: body('targetPlatform'),
	},
	{
		displayName: 'Products',
		name: 'catalogInput',
		type: 'string',
		displayOptions: show('ecommerce', ['catalogMapper']),
		default: '={{ $json.items || [$json] }}',
		description: 'An array of product objects, one product object, or JSON text',
		routing: body('catalogInput'),
	},

	// Convert GST JSON to Rows
	{
		displayName: 'Return Type',
		name: 'returnType',
		type: 'options',
		displayOptions: show('ecommerce', ['gstJsonToTable']),
		options: [
			{ name: 'GSTR-1 (Outward Supplies)', value: 'gstr1' },
			{ name: 'GSTR-2B (Input Tax Credit)', value: 'gstr2b' },
			{ name: 'GSTR-3B (Monthly Summary)', value: 'gstr3b' },
		],
		default: 'gstr1',
		description: 'The GST return the JSON file belongs to',
		routing: body('returnType'),
	},
	{
		displayName: 'Section',
		name: 'gstSection',
		type: 'options',
		displayOptions: { show: { resource: ['ecommerce'], operation: ['gstJsonToTable'], returnType: ['gstr1'] } },
		options: [
			{ name: 'All Sections', value: 'all' },
			{ name: 'B2B Invoices', value: 'b2b' },
			{ name: 'B2C Small (B2CS)', value: 'b2cs' },
		],
		default: 'all',
		description: 'Which GSTR-1 section to return',
		routing: body('gstSection'),
	},
	{
		displayName: 'GST JSON',
		name: 'gstJsonInput',
		type: 'string',
		displayOptions: show('ecommerce', ['gstJsonToTable']),
		default: '={{ $json }}',
		description: 'The return JSON from the GST portal or offline tool, as an object or text',
		routing: body('gstJsonInput'),
	},

	// Get Shipping Label Crop Size
	{
		displayName: 'Marketplace or Carrier',
		name: 'carrier',
		type: 'options',
		displayOptions: show('ecommerce', ['shippingLabelCrop']),
		options: [
			{ name: 'Amazon', value: 'amazon' },
			{ name: 'Delhivery', value: 'delhivery' },
			{ name: 'Flipkart', value: 'flipkart' },
			{ name: 'Generic A4 Label', value: 'custom' },
			{ name: 'Meesho', value: 'meesho' },
		],
		default: 'flipkart',
		description: 'Who generated the label PDF',
		routing: body('carrier'),
	},
	{
		displayName: 'Page Format',
		name: 'pageFormat',
		type: 'options',
		displayOptions: show('ecommerce', ['shippingLabelCrop']),
		options: [
			{ name: 'A4', value: 'a4', description: '595 x 842 pt' },
			{ name: 'US Letter', value: 'letter', description: '612 x 792 pt' },
		],
		default: 'a4',
		description: 'Page size of the label PDF',
		routing: body('pageFormat'),
	},
	{
		displayName: 'Label Size',
		name: 'labelSize',
		type: 'options',
		displayOptions: show('ecommerce', ['shippingLabelCrop']),
		options: [
			{ name: '4x6 Inch', value: '4x6', description: '100 x 150 mm' },
			{ name: 'A6', value: 'a6' },
		],
		default: '4x6',
		description: 'Size of the thermal label roll',
		routing: body('labelSize'),
	},
	{
		displayName: 'Printer DPI',
		name: 'thermalDpi',
		type: 'options',
		displayOptions: show('ecommerce', ['shippingLabelCrop']),
		options: [
			{ name: '203 DPI', value: '203' },
			{ name: '300 DPI', value: '300' },
		],
		default: '203',
		description: 'Resolution of the thermal printer',
		routing: body('thermalDpi'),
	},
];

const jsonProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show('json'),
		options: [
			{
				name: 'Format',
				value: 'prettify',
				description: 'Format JSON with clean indentation',
				action: 'Format JSON',
				routing: post('json', 'prettify'),
			},
			{
				name: 'Minify',
				value: 'minify',
				description: 'Remove all whitespace from JSON',
				action: 'Minify JSON',
				routing: post('json', 'minify'),
			},
			{
				name: 'Validate',
				value: 'validate',
				description: 'Check whether text is valid JSON and return the parse message',
				action: 'Validate JSON',
				routing: post('json', 'validate'),
			},
		],
		default: 'prettify',
	},
	{
		displayName: 'JSON',
		name: 'jsonInput',
		type: 'string',
		displayOptions: show('json'),
		default: '={{ $json }}',
		description: 'JSON text or an object from a previous node',
		routing: body('jsonInput'),
	},
	{
		displayName: 'Indentation',
		name: 'indentation',
		type: 'options',
		displayOptions: show('json', ['prettify']),
		options: [
			{ name: '2 Spaces', value: '2' },
			{ name: '4 Spaces', value: '4' },
			{ name: 'Tab', value: 'tab' },
		],
		default: '2',
		routing: body('indentation'),
	},
];

const textProperties: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: show('text'),
		options: [
			{
				name: 'Change Case',
				value: 'caseConverter',
				description: 'Convert text to camelCase, PascalCase, kebab-case, snake_case, upper or lower case',
				action: 'Change text case',
				routing: post('text', 'caseConverter'),
			},
			{
				name: 'Create Slug',
				value: 'slugify',
				description: 'Turn a title into a clean URL slug',
				action: 'Create a slug from text',
				routing: post('text', 'slugify'),
			},
			{
				name: 'URL Decode',
				value: 'urlDecode',
				description: 'Decode percent-encoded text',
				action: 'Decode percent encoded text',
				routing: post('text', 'urlDecode'),
			},
			{
				name: 'URL Encode',
				value: 'urlEncode',
				description: 'Percent-encode text for use in a URL',
				action: 'Encode text for a link',
				routing: post('text', 'urlEncode'),
			},
		],
		default: 'slugify',
	},
	{
		displayName: 'Text',
		name: 'textInput',
		type: 'string',
		displayOptions: show('text'),
		default: '',
		placeholder: 'e.g. Summer Sale: 50% Off Cotton Kurtas',
		description: 'The text to convert',
		routing: body('textInput'),
	},
	{
		displayName: 'Target Case',
		name: 'targetCase',
		type: 'options',
		displayOptions: show('text', ['caseConverter']),
		options: [
			{ name: 'camelCase', value: 'camelCase' },
			{ name: 'kebab-case', value: 'kebabCase' },
			{ name: 'Lower Case', value: 'lowerCase' },
			{ name: 'PascalCase', value: 'pascalCase' },
			{ name: 'Snake Case', value: 'snakeCase' },
			{ name: 'Upper Case', value: 'upperCase' },
		],
		default: 'kebabCase',
		routing: body('targetCase'),
	},
];

export class DevDeskApp implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'DevDesk App',
		name: 'devDeskApp',
		icon: { light: 'file:devdeskapp.svg', dark: 'file:devdeskapp.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Use the DevDesk App API for UPI payment links, GST return JSON, CTC salary, profit and ROAS, webhook signatures, WhatsApp messages, JSON and text',
		usableAsTool: true,
		defaults: {
			name: 'DevDesk App',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'devDeskAppApi',
				required: true,
			},
		],
		requestDefaults: {
			baseURL: '={{$credentials.baseUrl}}',
			headers: {
				Accept: 'application/json',
				'Content-Type': 'application/json',
			},
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Crypto',
						value: 'crypto',
						description: 'Hash, Base64 and UUID',
					},
					{
						name: 'E-Commerce',
						value: 'ecommerce',
						description: 'UPI links, GST returns, profit, webhooks, WhatsApp, catalogs and labels',
					},
					{
						name: 'HR Calculator',
						value: 'calculator',
						description: 'CTC to in-hand salary for India',
					},
					{
						name: 'JSON',
						value: 'json',
						description: 'Format, minify and validate JSON',
					},
					{
						name: 'Text',
						value: 'text',
						description: 'Slugs, case conversion and URL encoding',
					},
				],
				default: 'json',
			},
			...calculatorProperties,
			...cryptoProperties,
			...ecommerceProperties,
			...jsonProperties,
			...textProperties,
		],
	};
}
