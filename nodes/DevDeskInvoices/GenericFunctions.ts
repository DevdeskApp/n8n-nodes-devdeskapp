import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IN8nHttpFullResponse,
	INodeExecutionData,
	INodeListSearchItems,
	INodeListSearchResult,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';

const DOCS = 'https://www.devdeskapp.com/developers';

// ---------- response handling ----------

/** With `encoding: arraybuffer` (PDF download) an API error arrives as bytes, not as JSON. */
function readBody(body: unknown): IDataObject {
	if (body instanceof ArrayBuffer || Buffer.isBuffer(body) || typeof body === 'string') {
		try {
			return JSON.parse(typeof body === 'string' ? body : Buffer.from(body as Buffer).toString('utf8'));
		} catch {
			return {};
		}
	}
	return (body ?? {}) as IDataObject;
}

function helpFor(status: number, code?: string): string | undefined {
	if (status === 401) return `Check the API key in your DevDesk App API credential. Get a free key at ${DOCS}`;
	if (status === 404) return 'Pick the item from the list, or check that the ID belongs to this API key';
	if (status === 429) return "Some items may already be saved, so do not run all of them again. Wait a minute and send the rest slower, with 'Batching' under 'Request Options' in the node settings.";
	if (code === 'conflict') return 'Check the status of the invoice, and whether other records still use this one';
	return undefined;
}

/** Shows the API's own message, which names the field to correct, and says what to do next. */
export async function throwOnApiError(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
	response: IN8nHttpFullResponse,
): Promise<INodeExecutionData[]> {
	if (response.statusCode < 400) return items;
	const body = readBody(response.body);
	const { code, message } = (body.error ?? {}) as { code?: string; message?: string };
	throw new NodeApiError(this.getNode(), body as JsonObject, {
		// "lines.0.taxRate: ..." counts from zero; people count from one.
		message: message?.replace(/\blines\.(\d+)\.(\w+)/g, (_, index, field) => `Line ${Number(index) + 1}, ${field}`)
			?? `DevDesk Invoices answered with HTTP ${response.statusCode}`,
		description: helpFor(response.statusCode, code),
		httpCode: String(response.statusCode),
		itemIndex: this.getItemIndex(),
	});
}

const pick = (source: IDataObject, fields: string[]) =>
	Object.fromEntries(fields.map((field) => [field, source[field] ?? null])) as IDataObject;

const SIMPLE: Record<string, (item: IDataObject) => IDataObject> = {
	business: (b) => pick(b, ['id', 'name', 'gstin', 'stateCode', 'email', 'phone', 'upiId', 'currency', 'taxMode', 'invoicePrefix']),
	customer: (c) => pick(c, ['id', 'name', 'email', 'phone', 'externalId', 'gstin', 'stateCode', 'country', 'createdAt', 'updatedAt']),
	product: (p) => pick(p, ['id', 'name', 'sku', 'unitPrice', 'currency', 'taxRate', 'hsn', 'unit', 'createdAt', 'updatedAt']),
	invoice: (i) => {
		const totals = (i.totals ?? {}) as IDataObject;
		return {
			...pick(i, ['id', 'number', 'status']),
			buyerName: ((i.buyer ?? {}) as IDataObject).name ?? null,
			total: totals.total ?? null,
			balanceDue: totals.balanceDue ?? null,
			...pick(i, ['currency', 'issueDate', 'dueDate', 'upiLink']),
		};
	},
};

export async function simplify(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	if (!this.getNodeParameter('simplify', false)) return items;
	const short = SIMPLE[this.getNodeParameter('resource') as string];
	return items.map((item) => ({ ...item, json: short(item.json) }));
}

export async function toPdfFile(
	this: IExecuteSingleFunctions,
	_items: INodeExecutionData[],
	response: IN8nHttpFullResponse,
): Promise<INodeExecutionData[]> {
	const field = this.getNodeParameter('binaryPropertyName', 'data') as string;
	const disposition = String(response.headers['content-disposition'] ?? '');
	const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'invoice.pdf';
	const id = this.getNodeParameter('invoiceId', '', { extractValue: true }) as string;
	const file = await this.helpers.prepareBinaryData(Buffer.from(response.body as Buffer), fileName, 'application/pdf');
	return [{ json: { id, fileName }, binary: { [field]: file } }];
}

// ---------- values ----------

/** Nothing usable: an empty field, or an expression that found nothing. */
const isEmpty = (value: unknown) => value === undefined || value === null || (typeof value === 'string' && value.trim() === '');

const NUMBERS = ['quantity', 'taxRate', 'discountPercent', 'dueInDays'];
const AMOUNTS = ['unitPrice', 'amount'];

/** Expressions often give "18" for a number, or 1042 for a text like an ID. The API is strict about both. */
function toApiType(key: string, value: unknown): unknown {
	if (typeof value === 'string' && NUMBERS.includes(key) && Number.isFinite(Number(value))) return Number(value);
	if (typeof value === 'number' && !NUMBERS.includes(key) && !AMOUNTS.includes(key)) return String(value);
	return value;
}

/** The fields in use, each in the type the API takes. */
const clean = (values: IDataObject) =>
	Object.fromEntries(Object.entries(values).filter(([, v]) => !isEmpty(v)).map(([k, v]) => [k, toApiType(k, v)])) as IDataObject;

/** "customerId" becomes "Customer", for messages. */
const labelOf = (key: string) =>
	key === 'q' ? 'Search' : key.replace(/Id$/, '').replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());

const problem = (context: IExecuteSingleFunctions, message: string, description: string) =>
	new NodeOperationError(context.getNode(), message, { description, itemIndex: context.getItemIndex() });

/** What a clock on the wall in this time zone shows at the given moment, as if it were UTC. */
function wallClock(moment: number, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
	}).formatToParts(moment);
	const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
	return Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second'));
}

const isoText = (value: unknown) => (value instanceof Date ? value.toISOString() : String(value).trim().replace(/^(\d{4}-\d\d-\d\d) /, '$1T'));
const hasZone = (text: string) => /T.*(Z|[+-]\d{2}:?\d{2})$/i.test(text);

/** A day like "2026-12-31". A moment with a zone, such as an order time in UTC, becomes the day it is in the workflow's zone. */
export function toDate(value: unknown, timeZone: string): string {
	const text = isoText(value);
	const moment = hasZone(text) ? Date.parse(text) : NaN;
	return Number.isNaN(moment) ? text.replace(/^(\d{4}-\d\d-\d\d)T.*$/, '$1') : new Date(wallClock(moment, timeZone)).toISOString().slice(0, 10);
}

/** The API needs a time zone; a date picked in the editor has none, so the workflow's zone is added. */
export function withTimeZone(value: unknown, timeZone: string): string {
	const text = isoText(value);
	if (hasZone(text)) return text;
	const local = Date.parse(`${text.includes('T') ? text : `${text}T00:00:00`}Z`);
	if (Number.isNaN(local)) return text;
	const offsetAt = (moment: number) => wallClock(moment, timeZone) - moment;
	// The second look gets the hours after a daylight saving change right.
	return new Date(local - offsetAt(local - offsetAt(local))).toISOString();
}

/** Without its ID a request would go to the whole list instead of one record. */
export async function requireId(this: IExecuteSingleFunctions, options: IHttpRequestOptions): Promise<IHttpRequestOptions> {
	const name = `${this.getNodeParameter('resource') as string}Id`;
	const picked = this.getNodeParameter(name) as unknown;
	const id = picked !== null && typeof picked === 'object' ? (picked as IDataObject).value : picked;
	if (isEmpty(id)) throw problem(this, `'${labelOf(name)}' is empty`, 'Pick it from the list, or check the expression that gives its ID');
	return options;
}

// ---------- request bodies ----------

const DATE_FIELDS = ['issueDate', 'dueDate'];

/** Fields the API can empty, and what it takes for that. */
const CLEARABLE: Record<string, { fields: string[]; value: null | '' }> = {
	business: { fields: ['legalName', 'gstin', 'taxId', 'stateCode', 'email', 'phone', 'upiId', 'bank', 'defaultNotes', 'defaultTerms'], value: null },
	customer: { fields: ['externalId', 'email', 'phone', 'gstin', 'taxId', 'stateCode', 'shippingAddress', 'notes'], value: null },
	invoice: { fields: ['notes', 'terms'], value: '' },
	product: { fields: ['description', 'hsn', 'unit'], value: '' },
};

/** One setting from a collection in the form the API takes. Addresses and bank details arrive as { details: {...} }. */
function toApiValue(this: IExecuteSingleFunctions, key: string, value: unknown): IDataObject[string] {
	if (DATE_FIELDS.includes(key)) return toDate(value, this.getTimezone());
	if (value !== null && typeof value === 'object') return clean(((value as IDataObject).details ?? {}) as IDataObject);
	return toApiType(key, value) as IDataObject[string];
}

/** Optional settings of a new record: empty ones are left out. */
function fromCollection(this: IExecuteSingleFunctions, name: string): IDataObject {
	const values = Object.entries(this.getNodeParameter(name, {}) as IDataObject).filter(([, value]) => !isEmpty(value));
	return Object.fromEntries(values.map(([key, value]) => [key, toApiValue.call(this, key, value)]));
}

/** Update Fields: an empty field clears the stored value. An expression that finds no field at all changes nothing. */
function changes(this: IExecuteSingleFunctions, resource: string): IDataObject {
	const out: IDataObject = {};
	for (const [key, value] of Object.entries(this.getNodeParameter('updateFields', {}) as IDataObject)) {
		if (value === undefined) continue;
		const next = isEmpty(value) ? undefined : toApiValue.call(this, key, value);
		const { fields, value: cleared } = CLEARABLE[resource];
		const nothing = next === undefined || (next !== null && typeof next === 'object' && !Object.keys(next).length);
		if (nothing && fields.includes(key)) out[key] = cleared;
		else if (next !== undefined) out[key] = next;
		else throw problem(this, `'${labelOf(key)}' cannot be empty`, "Give it a value, or remove it from 'Update Fields' to keep the stored one");
	}
	return out;
}

type LineGroups = { product?: IDataObject[]; item?: IDataObject[] };

function linesFromFields(this: IExecuteSingleFunctions): IDataObject[] {
	const groups = this.getNodeParameter('lines', {}) as LineGroups;
	const saved = (groups.product ?? []).map(({ productId, ...rest }, index) => {
		const id = productId !== null && typeof productId === 'object' ? (productId as IDataObject).value : productId;
		if (isEmpty(id)) throw problem(this, `Line ${index + 1} has no product`, "Pick a saved product, or add the line as 'New Item'");
		return { productId: id, ...rest };
	});
	return [...saved, ...(groups.item ?? [])];
}

function linesFromJson(this: IExecuteSingleFunctions): IDataObject[] {
	let lines = this.getNodeParameter('linesJson', '[]') as unknown;
	if (typeof lines === 'string') {
		try {
			lines = JSON.parse(lines);
		} catch {
			lines = undefined;
		}
	}
	if (Array.isArray(lines) && lines.every((line) => line !== null && typeof line === 'object' && !Array.isArray(line))) return lines as IDataObject[];
	throw problem(this, "'Line Items (JSON)' must be a JSON array of lines", 'Use a list like [{ "description": "Cotton kurta", "quantity": 2, "unitPrice": 799, "taxRate": 5 }]');
}

function readLines(this: IExecuteSingleFunctions, taxMode: unknown): IDataObject[] {
	const json = this.getNodeParameter('specifyLines', 'fields') === 'json';
	const lines = (json ? linesFromJson.call(this) : linesFromFields.call(this)).map(clean);
	if (!lines.length) {
		throw problem(this, 'The invoice has no lines yet', json ? "The list in 'Line Items (JSON)' is empty" : "Add at least one line under 'Line Items'");
	}
	// The API takes a missing rate as 0 percent. On a tax invoice that must be a choice, not a slip.
	const untaxed = taxMode === 'none' ? -1 : lines.findIndex((line) => !('productId' in line) && !('taxRate' in line));
	if (untaxed >= 0) throw problem(this, `Line ${untaxed + 1} has no tax rate`, 'Add taxRate in percent, or 0 when no tax applies');
	return lines;
}

function buyer(this: IExecuteSingleFunctions): IDataObject {
	if (this.getNodeParameter('buyerType', 'saved') === 'saved') {
		return { customerId: this.getNodeParameter('customerId', '', { extractValue: true }) as string };
	}
	return { buyer: { ...clean({ name: this.getNodeParameter('buyerName') as string }), ...fromCollection.call(this, 'buyerDetails') } };
}

const UPSERT_KEYS: Record<string, [string, string]> = { customer: ['externalId', 'External ID'], product: ['sku', 'SKU'] };

/** Builds the JSON body for create, create or update, and update from the fields on screen. */
export async function buildBody(
	this: IExecuteSingleFunctions,
	options: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const resource = this.getNodeParameter('resource') as string;
	const operation = this.getNodeParameter('operation') as string;

	if (operation === 'update') {
		const body = changes.call(this, resource);
		if (resource === 'invoice' && this.getNodeParameter('replaceLines', false)) body.lines = readLines.call(this, body.taxMode);
		if (Object.keys(body).length) return { ...options, body };
		throw problem(this, 'There is nothing to update yet', "Add at least one field under 'Update Fields'");
	}

	if (operation === 'upsert') {
		// Without its own key every record would be saved over the same one.
		const [key, label] = UPSERT_KEYS[resource];
		if (isEmpty(this.getNodeParameter(key))) throw problem(this, `'${label}' is empty`, 'It decides which record is updated, so each item needs its own value');
	}

	const body = fromCollection.call(this, 'additionalFields');
	if (resource === 'invoice') {
		Object.assign(body, buyer.call(this), {
			businessId: this.getNodeParameter('businessId', '', { extractValue: true }) as string,
			status: this.getNodeParameter('saveAs') as string,
			lines: readLines.call(this, body.taxMode),
		});
		return { ...options, body };
	}
	const fields = { business: ['name', 'taxMode', 'stateCode'], customer: ['name'], product: ['name', 'unitPrice', 'currency', 'taxRate'] }[resource] ?? [];
	Object.assign(body, clean(Object.fromEntries(fields.map((field) => [field, this.getNodeParameter(field, '')])) as IDataObject));
	return { ...options, body };
}

export async function buildPayment(
	this: IExecuteSingleFunctions,
	options: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const details = this.getNodeParameter('paymentFields', {}) as IDataObject;
	// Without an amount the API records the full balance, so an amount that got lost must stop here.
	if ('amount' in details && isEmpty(details.amount)) {
		throw problem(this, "'Amount' is empty", "Give the amount received, or remove 'Amount' to record the full balance");
	}
	const paidAt = isEmpty(details.paidAt) ? new Date().toISOString() : withTimeZone(details.paidAt, this.getTimezone());
	return { ...options, body: { ...clean(details), paidAt } };
}

export async function buildIssue(
	this: IExecuteSingleFunctions,
	options: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	return { ...options, body: fromCollection.call(this, 'issueFields') };
}

/** Filters of Get Many. An added filter without a value must not quietly return every record. */
export async function buildFilters(
	this: IExecuteSingleFunctions,
	options: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const qs: IDataObject = { ...options.qs };
	for (const [key, raw] of Object.entries(this.getNodeParameter('filters', {}) as IDataObject)) {
		const value = raw !== null && typeof raw === 'object' && 'value' in raw ? raw.value : raw;
		if (isEmpty(value)) throw problem(this, `The filter '${labelOf(key)}' is empty`, 'Give it a value, or remove the filter to get all records');
		if (key === 'updatedAfter') qs[key] = withTimeZone(value, this.getTimezone());
		else if (key === 'issuedFrom' || key === 'issuedTo') qs[key] = toDate(value, this.getTimezone());
		else qs[key] = value as string;
	}
	return { ...options, qs };
}

// ---------- "From List" search ----------

export const INVOICES_URL = (baseUrl: string) => baseUrl.replace(/\/api\/v1\/?$/, '/api/invoices/v1');

function search(path: string, label: (item: IDataObject) => string) {
	return async function (this: ILoadOptionsFunctions, filter?: string, cursor?: string): Promise<INodeListSearchResult> {
		const { baseUrl } = await this.getCredentials<{ baseUrl: string }>('devDeskAppApi');
		const qs: IDataObject = { limit: 50 };
		if (filter) qs.q = filter;
		if (cursor) qs.cursor = cursor;
		const page = (await this.helpers.httpRequestWithAuthentication.call(this, 'devDeskAppApi', {
			url: `${INVOICES_URL(baseUrl)}/${path}`,
			qs,
			json: true,
		})) as { data: IDataObject[]; nextCursor: string | null };
		const results: INodeListSearchItems[] = page.data.map((item) => ({ name: label(item), value: item.id as string }));
		return { results, paginationToken: page.nextCursor ?? undefined };
	};
}

const extra = (name: unknown, more: unknown) => (more ? `${name} (${more})` : String(name));

export const searchBusinesses = search('businesses', (b) => extra(b.name, b.gstin));
export const searchCustomers = search('customers', (c) => extra(c.name, c.email ?? c.externalId));
export const searchProducts = search('products', (p) => extra(p.name, p.sku));
export const searchInvoices = search('invoices', (i) => {
	const { name } = (i.buyer ?? {}) as IDataObject;
	return `${i.number ? `${i.number} - ` : ''}${name} (${i.status}, ${((i.totals ?? {}) as IDataObject).total} ${i.currency})`;
});
