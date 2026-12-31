import type { IHttpRequestMethods, INodeProperties, INodePropertyOptions, INodeRequestSend } from 'n8n-workflow';
import { buildBody, buildFilters, buildIssue, buildPayment, requireId, simplify, throwOnApiError, toPdfFile } from './GenericFunctions';
import { PATH, type Resource } from './Fields';

type PreSend = NonNullable<INodeRequestSend['preSend']>[number];

const call = (method: IHttpRequestMethods, url: string, ...preSend: PreSend[]): INodePropertyOptions['routing'] => ({
	request: { method, url, ignoreHttpStatusErrors: true },
	send: { preSend },
	output: { postReceive: [throwOnApiError, simplify] },
});

const one = (resource: Resource) => `=/${PATH[resource]}/{{ encodeURIComponent($parameter["${resource}Id"]) }}`;

const crud = (resource: Resource, words: { create: string; delete: string; many: string; update: string }): Record<string, INodePropertyOptions> => ({
	create: { name: 'Create', value: 'create', action: `Create ${resource}`, description: words.create, routing: call('POST', `/${PATH[resource]}`, buildBody) },
	delete: {
		name: 'Delete', value: 'delete', action: `Delete ${resource}`, description: words.delete,
		routing: { request: { method: 'DELETE', url: one(resource), ignoreHttpStatusErrors: true }, send: { preSend: [requireId] }, output: { postReceive: [throwOnApiError] } },
	},
	get: { name: 'Get', value: 'get', action: `Get ${resource}`, description: `Retrieve a ${resource}`, routing: call('GET', one(resource), requireId) },
	getAll: {
		name: 'Get Many', value: 'getAll', action: `Get many ${PATH[resource]}`, description: words.many,
		routing: {
			request: { method: 'GET', url: `/${PATH[resource]}`, qs: { limit: 100 }, ignoreHttpStatusErrors: true },
			send: { preSend: [buildFilters] },
			output: { postReceive: [throwOnApiError, { type: 'rootProperty', properties: { property: 'data' } }, simplify] },
		},
	},
	update: { name: 'Update', value: 'update', action: `Update ${resource}`, description: words.update, routing: call('PATCH', one(resource), requireId, buildBody) },
});

const select = (resource: Resource, options: INodePropertyOptions[], value: string): INodeProperties => ({
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: [resource] } },
	options,
	default: value,
});

const business = crud('business', {
	create: 'Create a new business, the seller printed on your invoices',
	delete: 'Delete a business permanently. It must have no invoices.',
	many: 'Retrieve a list of businesses',
	update: 'Update the details of a business',
});
const customer = crud('customer', {
	create: 'Create a new customer',
	delete: 'Delete a customer permanently. It must have no invoices.',
	many: 'Retrieve a list of customers',
	update: 'Update the details of a customer',
});
const product = crud('product', {
	create: 'Create a new product or service with its price and tax rate',
	delete: 'Delete a product permanently. Invoices keep their own copy.',
	many: 'Retrieve a list of products',
	update: 'Update the details of a product',
});
const invoice = crud('invoice', {
	create: 'Create a new invoice, issued with a number or saved as a draft',
	delete: 'Delete a draft permanently. Void an issued invoice instead.',
	many: 'Retrieve a list of invoices',
	update: 'Update a draft. An issued invoice cannot be changed.',
});

const upsert = (resource: 'customer' | 'product', key: string, parameter: string): INodePropertyOptions => ({
	name: 'Create or Update',
	value: 'upsert',
	action: `Create or update ${resource}`,
	description: 'Create a new record, or update the current one if it already exists (upsert)',
	routing: call('PUT', `=/${PATH[resource]}/by-${key}/{{ encodeURIComponent($parameter["${parameter}"]) }}`, buildBody),
});

export const operations: INodeProperties[] = [
	select('business', [business.create, business.delete, business.get, business.getAll, business.update], 'create'),
	select('customer', [customer.create, upsert('customer', 'external-id', 'externalId'), customer.delete, customer.get, customer.getAll, customer.update], 'create'),
	select('invoice', [
		invoice.create,
		invoice.delete,
		{
			name: 'Download PDF', value: 'download', action: 'Download invoice PDF', description: 'Retrieve an invoice as a PDF file',
			routing: {
				request: { method: 'GET', url: `${one('invoice')}/pdf`, encoding: 'arraybuffer', returnFullResponse: true, ignoreHttpStatusErrors: true, headers: { Accept: 'application/pdf' } },
				send: { preSend: [requireId] },
				output: { postReceive: [throwOnApiError, toPdfFile] },
			},
		},
		invoice.get,
		invoice.getAll,
		{ name: 'Issue', value: 'issue', action: 'Issue invoice', description: 'Give a draft its invoice number and make it final', routing: call('POST', `${one('invoice')}/issue`, requireId, buildIssue) },
		{ name: 'Record Payment', value: 'recordPayment', action: 'Record invoice payment', description: 'Add a full or partial payment to an issued invoice', routing: call('POST', `${one('invoice')}/payments`, requireId, buildPayment) },
		invoice.update,
		{ name: 'Void', value: 'void', action: 'Void invoice', description: 'Cancel an issued invoice. Its number stays in the records.', routing: call('POST', `${one('invoice')}/void`, requireId) },
	], 'create'),
	select('product', [product.create, upsert('product', 'sku', 'sku'), product.delete, product.get, product.getAll, product.update], 'create'),
];
