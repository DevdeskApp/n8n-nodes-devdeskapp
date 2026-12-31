import type { INodeProperties, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';
import { address, collection, contact, currency, date, flag, getManyFields, locator, longText, show, simplifyField, state, taxMode, text } from './Fields';
import { searchBusinesses, searchCustomers, searchInvoices, searchProducts } from './GenericFunctions';
import { operations } from './Operations';

const updatedAfter = date('Updated After', 'updatedAfter', 'Only return records changed after this time');
const nameField = (resource: 'business' | 'customer' | 'product', operation: string[], description: string, placeholder: string) =>
	text('Name', 'name', description, placeholder, { required: true, displayOptions: show(resource, operation) });

// ---------- business ----------

const businessDetails: INodeProperties[] = [
	address('Address', 'address'),
	{
		displayName: 'Bank Account',
		name: 'bank',
		description: 'An update replaces all bank details',
		type: 'fixedCollection',
		placeholder: 'Add Bank Account',
		default: {},
		options: [
			{
				displayName: 'Bank Account',
				name: 'details',
				values: [
					text('Account Name', 'accountName', 'Name on the bank account', 'e.g. My Store'),
					text('Account Number', 'accountNumber', 'Account number printed on the invoice'),
					text('Bank Name', 'bankName', 'Name of the bank', 'e.g. State Bank of India'),
					text('IBAN', 'iban', 'International bank account number'),
					text('IFSC', 'ifsc', 'Branch code of an Indian bank', 'e.g. SBIN0000300'),
					text('SWIFT', 'swift', 'Bank code for payments from other countries'),
				],
			},
		],
	},
	contact.country,
	currency(),
	longText('Default Notes', 'defaultNotes', 'Notes printed on each new invoice'),
	longText('Default Terms', 'defaultTerms', 'Payment terms printed on each new invoice'),
	contact.email,
	contact.gstin,
	text('Invoice Prefix', 'invoicePrefix', 'Start of each invoice number, 1 to 6 letters or digits', 'e.g. INV'),
	text('Legal Name', 'legalName', 'Registered name, when it differs from the trade name', 'e.g. My Store Private Limited'),
	contact.phone,
	contact.taxId,
	text('UPI ID', 'upiId', 'Adds a UPI payment link and QR code to invoices in INR', 'e.g. store@okaxis'),
];

const businessFields: INodeProperties[] = [
	locator('business', 'The business to work with', { displayOptions: show('business', ['delete', 'get', 'update']) }),
	nameField('business', ['create'], 'Trade name printed at the top of the invoice', 'e.g. My Store'),
	taxMode({ displayOptions: show('business', ['create']) }),
	state({ displayOptions: show('business', ['create'], { taxMode: ['gst'] }), description: 'Needed for GST unless you add a GSTIN under Additional Fields' }, false),
	collection('Additional Fields', 'additionalFields', show('business', ['create']), businessDetails),
	collection('Update Fields', 'updateFields', show('business', ['update']), [
		...businessDetails,
		text('Name', 'name', 'Trade name printed at the top of the invoice', 'e.g. My Store'),
		state({}, false),
		taxMode(),
	]),
	...getManyFields('business', [text('Search', 'q', 'Text to look for in the name or GSTIN', 'e.g. store'), updatedAfter]),
	simplifyField('business', ['create', 'get', 'getAll', 'update']),
];

// ---------- customer ----------

const externalId = text('External ID', 'externalId', 'Your own ID for this customer, for example from Shopify or your CRM', 'e.g. shopify-1042');
const customerDetails: INodeProperties[] = [
	address('Billing Address', 'billingAddress'),
	contact.country,
	contact.email,
	contact.gstin,
	longText('Notes', 'notes', 'Private notes. They are not printed on invoices.'),
	contact.phone,
	address('Shipping Address', 'shippingAddress'),
	state(),
	contact.taxId,
];

const customerFields: INodeProperties[] = [
	locator('customer', 'The customer to work with', { displayOptions: show('customer', ['delete', 'get', 'update']) }),
	{ ...externalId, required: true, displayOptions: show('customer', ['upsert']) },
	nameField('customer', ['create', 'upsert'], 'Name of the person or company', 'e.g. Nathan Smith'),
	collection('Additional Fields', 'additionalFields', show('customer', ['create']), [
		...customerDetails,
		externalId,
	]),
	collection('Additional Fields', 'additionalFields', show('customer', ['upsert']), customerDetails),
	collection('Update Fields', 'updateFields', show('customer', ['update']), [
		...customerDetails,
		externalId,
		text('Name', 'name', 'Name of the person or company', 'e.g. Nathan Smith'),
	]),
	...getManyFields('customer', [text('Search', 'q', 'Text to look for in the name, email, GSTIN or external ID', 'e.g. nathan@example.com'), updatedAfter]),
	simplifyField('customer', ['create', 'get', 'getAll', 'update', 'upsert']),
];

// ---------- product ----------

const price = (more: Partial<INodeProperties> = {}): INodeProperties => ({
	displayName: 'Unit Price', name: 'unitPrice', type: 'number', typeOptions: { minValue: 0 }, default: 0, description: 'Price of one unit', ...more,
});
const rate = (more: Partial<INodeProperties> = {}): INodeProperties => ({
	displayName: 'Tax Rate (%)', name: 'taxRate', type: 'number', typeOptions: { minValue: 0, maxValue: 100 }, default: 18, description: 'Tax rate in percent. GST rates are 0, 0.25, 3, 5, 12, 18, 28 and 40.', ...more,
});
const sku = text('SKU', 'sku', 'Your own code for this product', 'e.g. KURTA-M-BLUE');
const hsn = text('HSN or SAC', 'hsn', 'Tax code of the goods or service, 4, 6 or 8 digits', 'e.g. 6204');
const unit = text('Unit', 'unit', 'Unit printed next to the quantity', 'e.g. pcs');
const productDetails: INodeProperties[] = [longText('Description', 'description', 'Longer text about the product'), hsn, unit];

const productFields: INodeProperties[] = [
	locator('product', 'The product to work with', { displayOptions: show('product', ['delete', 'get', 'update']) }),
	{ ...sku, required: true, displayOptions: show('product', ['upsert']) },
	nameField('product', ['create', 'upsert'], 'Name printed on the invoice line', 'e.g. Cotton Kurta'),
	price({ required: true, displayOptions: show('product', ['create', 'upsert']) }),
	currency({ displayOptions: show('product', ['create', 'upsert']) }),
	rate({ displayOptions: show('product', ['create', 'upsert']) }),
	collection('Additional Fields', 'additionalFields', show('product', ['create']), [...productDetails, sku]),
	collection('Additional Fields', 'additionalFields', show('product', ['upsert']), productDetails),
	collection('Update Fields', 'updateFields', show('product', ['update']), [
		...productDetails,
		currency(),
		text('Name', 'name', 'Name printed on the invoice line', 'e.g. Cotton Kurta'),
		price(),
		rate(),
		sku,
	]),
	...getManyFields('product', [text('Search', 'q', 'Text to look for in the name, SKU or HSN', 'e.g. kurta'), updatedAfter]),
	simplifyField('product', ['create', 'get', 'getAll', 'update', 'upsert']),
];

// ---------- invoice ----------

const quantity: INodeProperties = { displayName: 'Quantity', name: 'quantity', type: 'number', typeOptions: { minValue: 0 }, default: 1, description: 'How many units you sell' };
const discount: INodeProperties = { displayName: 'Discount (%)', name: 'discountPercent', type: 'number', typeOptions: { minValue: 0, maxValue: 100 }, default: 0, description: 'Discount on this line in percent' };

const lineFields = (displayOptions: { create: INodeProperties['displayOptions']; fields: INodeProperties['displayOptions']; json: INodeProperties['displayOptions'] }): INodeProperties[] => [
	{
		displayName: 'Specify Line Items',
		name: 'specifyLines',
		type: 'options',
		displayOptions: displayOptions.create,
		options: [
			{ name: 'Using Fields Below', value: 'fields', description: 'Add each line by hand' },
			{ name: 'Using JSON', value: 'json', description: 'Use a list from an earlier node, for example the lines of an order' },
		],
		default: 'fields',
		description: 'How to give the lines of the invoice',
	},
	{
		displayName: 'Line Items',
		name: 'lines',
		type: 'fixedCollection',
		placeholder: 'Add Line Item',
		typeOptions: { multipleValues: true },
		displayOptions: displayOptions.fields,
		default: {},
		description: 'Lines of the invoice. Saved products are printed first.',
		options: [
			{
				displayName: 'New Item',
				name: 'item',
				values: [
					text('Description', 'description', 'Text printed on the line', 'e.g. Website design'),
					quantity,
					price(),
					rate(),
					discount,
					hsn,
					unit,
				],
			},
			{
				displayName: 'Saved Product',
				name: 'product',
				values: [locator('product', 'Name, price, tax rate and HSN come from the saved product'), quantity, discount],
			},
		],
	},
	{
		displayName: 'Line Items (JSON)',
		name: 'linesJson',
		type: 'json',
		displayOptions: displayOptions.json,
		default: '[\n  { "description": "Cotton kurta", "quantity": 2, "unitPrice": 799, "taxRate": 5 }\n]',
		description: 'List of lines with description, quantity, unitPrice and taxRate (0 when no tax applies), and optionally hsn, unit and discountPercent. A line with a productId only needs a quantity.',
	},
];

const issueDate = date('Issue Date', 'issueDate', 'Date printed on the invoice. Leave empty for today.');
const customNumber = text('Invoice Number', 'number', 'Your own number, up to 16 characters. Leave empty for the next one in the series.', 'e.g. INV/26-27/0042');
const invoiceDetails: INodeProperties[] = [
	currency({ description: 'Currency of the invoice, when it differs from the currency of the business' }),
	date('Due Date', 'dueDate', 'Last day to pay'),
	{ displayName: 'Due in Days', name: 'dueInDays', type: 'number', typeOptions: { minValue: 0, maxValue: 365 }, default: 15, description: 'Days between the issue date and the due date' },
	flag('Export Under LUT', 'exportUnderLut', 'Whether to charge no IGST on an export because you filed a letter of undertaking'),
	issueDate,
	longText('Notes', 'notes', 'Text printed under the lines'),
	state({ displayName: 'Place of Supply', name: 'placeOfSupply', description: 'State that decides between CGST with SGST, and IGST. It follows the buyer when left out.' }),
	flag('Prices Include Tax', 'pricesIncludeTax', 'Whether the unit prices already contain the tax'),
	flag('Round Total', 'roundOff', 'Whether to round the total to a whole amount', { default: true }),
	taxMode({ description: 'How tax is worked out, when it differs from the setting of the business' }),
	longText('Terms', 'terms', 'Payment terms printed at the bottom'),
];

const invoiceFields: INodeProperties[] = [
	locator('invoice', 'The invoice to work with', { displayOptions: show('invoice', ['delete', 'download', 'get', 'issue', 'recordPayment', 'update', 'void']) }),
	locator('business', 'The business that sells', { displayOptions: show('invoice', ['create']) }),
	{
		displayName: 'Buyer',
		name: 'buyerType',
		type: 'options',
		displayOptions: show('invoice', ['create']),
		options: [
			{ name: 'New Buyer', value: 'new', description: 'Give the name and details here, without saving a customer' },
			{ name: 'Saved Customer', value: 'saved', description: 'Use a customer you saved before' },
		],
		default: 'saved',
		description: 'Who the invoice is for',
	},
	locator('customer', 'The customer who buys', { displayOptions: show('invoice', ['create'], { buyerType: ['saved'] }) }),
	text('Buyer Name', 'buyerName', 'Name of the person or company that buys', 'e.g. Nathan Smith', { required: true, displayOptions: show('invoice', ['create'], { buyerType: ['new'] }) }),
	collection('Buyer Details', 'buyerDetails', show('invoice', ['create'], { buyerType: ['new'] }), customerDetails.filter((field) => field.name !== 'notes')),
	{
		displayName: 'Save As',
		name: 'saveAs',
		type: 'options',
		displayOptions: show('invoice', ['create']),
		options: [
			{ name: 'Draft', value: 'draft', description: 'You can still change or delete it. It has no number yet.' },
			{ name: 'Issued Invoice', value: 'issued', description: 'Final, with the next invoice number. It can only be voided.' },
		],
		default: 'draft',
		description: 'Whether the invoice is final right away',
	},
	...lineFields({
		create: show('invoice', ['create']),
		fields: show('invoice', ['create'], { specifyLines: ['fields'] }),
		json: show('invoice', ['create'], { specifyLines: ['json'] }),
	}),
	collection('Additional Fields', 'additionalFields', show('invoice', ['create']), [
		...invoiceDetails,
		{ ...customNumber, displayOptions: { show: { '/saveAs': ['issued'] } } },
	]),
	flag('Replace Line Items', 'replaceLines', 'Whether to replace all lines of the draft with new ones', { displayOptions: show('invoice', ['update']) }),
	...lineFields({
		create: show('invoice', ['update'], { replaceLines: [true] }),
		fields: show('invoice', ['update'], { replaceLines: [true], specifyLines: ['fields'] }),
		json: show('invoice', ['update'], { replaceLines: [true], specifyLines: ['json'] }),
	}),
	collection('Update Fields', 'updateFields', show('invoice', ['update']), invoiceDetails),
	collection('Additional Fields', 'issueFields', show('invoice', ['issue']), [
		customNumber,
		date('Issue Date', 'issueDate', 'Date printed on the invoice. Leave empty to keep the date of the draft.'),
	]),
	collection('Payment Details', 'paymentFields', show('invoice', ['recordPayment']), [
		{ displayName: 'Amount', name: 'amount', type: 'number', typeOptions: { minValue: 0 }, default: 0, description: 'Amount received. Leave this field out to record the full balance.' },
		date('Paid At', 'paidAt', 'When the money arrived. Leave empty for now.'),
		text('Reference', 'reference', 'Payment ID from your bank or payment provider', 'e.g. pay_29QQoUBi66xm2f'),
	]),
	text('Put Output File in Field', 'binaryPropertyName', 'Name of the output field that holds the PDF file', 'e.g. data', {
		default: 'data', required: true, hint: 'The name of the output binary field to put the file in', displayOptions: show('invoice', ['download']),
	}),
	...getManyFields('invoice', [
		locator('business', 'Only return invoices of this business', { required: false }),
		locator('customer', 'Only return invoices for this customer', { required: false }),
		date('Issued From', 'issuedFrom', 'Only return invoices dated on or after this day'),
		date('Issued To', 'issuedTo', 'Only return invoices dated on or before this day'),
		text('Search', 'q', 'Text to look for in the invoice number or buyer name', 'e.g. INV/26-27'),
		{
			displayName: 'Status',
			name: 'status',
			type: 'options',
			options: [
				{ name: 'Draft', value: 'draft' },
				{ name: 'Issued', value: 'issued' },
				{ name: 'Paid', value: 'paid' },
				{ name: 'Void', value: 'void' },
			],
			default: 'issued',
			description: 'Only return invoices with this status',
		},
		updatedAfter,
	]),
	simplifyField('invoice', ['create', 'get', 'getAll', 'issue', 'recordPayment', 'update', 'void']),
];

export class DevDeskInvoices implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'DevDesk Invoices',
		name: 'devDeskInvoices',
		icon: { light: 'file:devdeskapp.svg', dark: 'file:devdeskapp.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Create, issue and track GST and VAT invoices, customers and products in DevDesk Invoices',
		usableAsTool: true,
		defaults: { name: 'DevDesk Invoices' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'devDeskAppApi', required: true }],
		requestDefaults: {
			baseURL: '={{$credentials.baseUrl.replace("/api/v1", "/api/invoices/v1")}}',
			headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Business', value: 'business', description: 'The seller printed on your invoices' },
					{ name: 'Customer', value: 'customer', description: 'The people and companies you bill' },
					{ name: 'Invoice', value: 'invoice', description: 'Drafts, issued invoices, payments and PDF files' },
					{ name: 'Product', value: 'product', description: 'Goods and services with price and tax rate' },
				],
				default: 'invoice',
			},
			...operations,
			...businessFields,
			...customerFields,
			...invoiceFields,
			...productFields,
		],
	};

	methods = {
		listSearch: { searchBusinesses, searchCustomers, searchInvoices, searchProducts },
	};
}
