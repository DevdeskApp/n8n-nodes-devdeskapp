// Offline checks of the built node and credential (run after `npm run build`).
// The API itself is tested in its own repository.
const assert = require('assert');
const { DevDeskInvoices } = require('./dist/nodes/DevDeskInvoices/DevDeskInvoices.node.js');
const { INVOICES_URL, buildBody, buildFilters, buildIssue, buildPayment, requireId, throwOnApiError, toDate, withTimeZone } = require('./dist/nodes/DevDeskInvoices/GenericFunctions.js');
const { DevDeskAppApi } = require('./dist/credentials/DevDeskAppApi.credentials.js');
const pkg = require('./package.json');

let passed = 0;
const later = [];
function test(name, fn) {
	const result = fn();
	if (result instanceof Promise) return void later.push(result.then(() => done(name), (error) => { console.error(`FAILED - ${name}`); throw error; }));
	done(name);
}
function done(name) {
	passed++;
	console.log(`ok ${passed} - ${name}`);
}

test('sensitive fields are password fields', () => {
	const cred = new DevDeskAppApi();
	assert.strictEqual(cred.properties.find((p) => p.name === 'apiKey').typeOptions.password, true);
});

test('credential sends a Bearer token and tests GET /me', () => {
	const cred = new DevDeskAppApi();
	assert.strictEqual(cred.name, 'devDeskAppApi');
	assert.strictEqual(cred.authenticate.properties.headers.Authorization, '=Bearer {{$credentials.apiKey}}');
	assert.deepStrictEqual(cred.test.request, { baseURL: '={{$credentials.baseUrl}}', url: '/me' });
	assert.strictEqual(cred.properties.find((p) => p.name === 'baseUrl').default, 'https://www.devdeskapp.com/api/v1');
});

// ---------- DevDesk Invoices node ----------

const INVOICES = {
	business: ['create', 'delete', 'get', 'getAll', 'update'],
	customer: ['create', 'upsert', 'delete', 'get', 'getAll', 'update'],
	invoice: ['create', 'delete', 'download', 'get', 'getAll', 'issue', 'recordPayment', 'update', 'void'],
	product: ['create', 'upsert', 'delete', 'get', 'getAll', 'update'],
};
const METHODS = { create: 'POST', upsert: 'PUT', delete: 'DELETE', get: 'GET', getAll: 'GET', update: 'PATCH', download: 'GET', issue: 'POST', recordPayment: 'POST', void: 'POST' };
const invoices = new DevDeskInvoices();
const fields = invoices.description.properties;
const operationsOf = (resource) => fields.find((p) => p.name === 'operation' && p.displayOptions.show.resource[0] === resource).options;

// Every field of the node, also the ones inside collections.
function walk(list, visit, path = '') {
	for (const p of list) {
		if (p.type) visit(p, path);
		if (Array.isArray(p.options) && p.type !== 'options') for (const o of p.options) walk(o.values ?? [o], visit, `${path}/${p.name}`);
	}
}

test('invoices: declarative, same credential, own address', () => {
	assert.strictEqual(typeof invoices.execute, 'undefined');
	assert.deepStrictEqual(invoices.description.credentials, [{ name: 'devDeskAppApi', required: true }]);
	assert.strictEqual(INVOICES_URL('https://www.devdeskapp.com/api/v1'), 'https://www.devdeskapp.com/api/invoices/v1');
	assert.strictEqual(INVOICES_URL('http://localhost:3000/api/v1/'), 'http://localhost:3000/api/invoices/v1');
});

for (const [resource, expected] of Object.entries(INVOICES)) {
	test(`invoices: ${resource} has ${expected.length} operations with the right method and error handling`, () => {
		const options = operationsOf(resource);
		assert.deepStrictEqual(options.map((o) => o.value), expected);
		const names = options.map((o) => o.name);
		assert.deepStrictEqual(names, [...names].sort((a, b) => a.localeCompare(b)), 'sorted by name');
		for (const o of options) {
			assert.strictEqual(o.routing.request.method, METHODS[o.value], o.value);
			assert.strictEqual(o.routing.request.ignoreHttpStatusErrors, true, o.value);
			assert.strictEqual(o.routing.output.postReceive[0].name, 'throwOnApiError', `${o.value} checks for API errors first`);
			const preSend = o.routing.send.preSend.map((f) => f.name);
			assert.strictEqual(preSend[0] === 'requireId', String(o.routing.request.url).includes(`${resource}Id`), `${o.value} checks its ID before the request`);
			assert.ok(o.action.toLowerCase().includes(resource === 'business' ? 'business' : resource), `${o.value} action names the resource`);
		}
	});
}

test('invoices: every field that is shown belongs to a real operation', () => {
	for (const p of fields.filter((f) => f.displayOptions?.show.operation)) {
		const [resource] = p.displayOptions.show.resource;
		for (const o of p.displayOptions.show.operation) assert.ok(INVOICES[resource].includes(o), `${resource}.${p.name} -> ${o}`);
	}
});

test('invoices: no field appears twice on the same screen', () => {
	for (const [resource, operations] of Object.entries(INVOICES)) {
		for (const operation of operations) {
			const seen = new Set();
			for (const p of fields) {
				const s = p.displayOptions?.show;
				if (!s?.operation?.includes(operation) || s.resource[0] !== resource) continue;
				const key = JSON.stringify([p.name, s.saveAs, s.buyerType, s.specifyLines, s.returnAll]);
				assert.ok(!seen.has(key), `${resource}.${operation}: ${p.name}`);
				seen.add(key);
			}
		}
	}
	walk(fields, (p, path) => {
		if (p.type !== 'collection') return;
		const names = p.options.map((o) => o.name);
		assert.strictEqual(new Set(names).size, names.length, `${path}/${p.name}`);
		const labels = p.options.map((o) => o.displayName);
		assert.deepStrictEqual(labels, [...labels].sort((a, b) => a.localeCompare(b)), `${p.name} is sorted`);
	});
});

test('invoices: every field has a description, examples start with "e.g."', () => {
	walk(fields, (p, path) => {
		if (['operation', 'resource'].includes(p.name)) return;
		if (!['collection', 'fixedCollection'].includes(p.type)) assert.ok(p.description, `${path}/${p.name}`);
		if (p.type === 'string' && p.placeholder) assert.ok(p.placeholder.startsWith('e.g. '), p.name);
		if (p.type === 'boolean') assert.ok(p.description.startsWith('Whether '), p.name);
	});
});

test('invoices: lists offer From List first, and each list has its search', () => {
	walk(fields, (p) => {
		if (p.type !== 'resourceLocator') return;
		assert.strictEqual(p.default.mode, 'list');
		assert.strictEqual(typeof invoices.methods.listSearch[p.modes[0].typeOptions.searchListMethod], 'function');
	});
});

test('invoices: a time picked in the editor gets the zone of the workflow', () => {
	assert.strictEqual(withTimeZone('2026-12-31T10:00:00', 'Asia/Kolkata'), '2026-12-31T04:30:00.000Z');
	assert.strictEqual(withTimeZone('2026-07-01 10:00:00', 'America/New_York'), '2026-07-01T14:00:00.000Z');
	assert.strictEqual(withTimeZone('2026-12-31', 'UTC'), '2026-12-31T00:00:00.000Z');
	assert.strictEqual(withTimeZone('2026-12-31T10:00:00+05:30', 'UTC'), '2026-12-31T10:00:00+05:30');
	assert.strictEqual(withTimeZone('2026-12-31T10:00:00Z', 'Asia/Kolkata'), '2026-12-31T10:00:00Z');
	assert.strictEqual(withTimeZone(new Date('2026-12-31T10:00:00Z'), 'Asia/Kolkata'), '2026-12-31T10:00:00.000Z');
	// The hours after the clocks change, in both directions.
	assert.strictEqual(withTimeZone('2026-03-08T03:30:00', 'America/New_York'), '2026-03-08T07:30:00.000Z');
	assert.strictEqual(withTimeZone('2026-11-01T03:30:00', 'America/New_York'), '2026-11-01T08:30:00.000Z');
});

test('invoices: a moment becomes the day it is in the zone of the workflow', () => {
	assert.strictEqual(toDate('2026-12-31T00:00:00', 'America/New_York'), '2026-12-31');
	assert.strictEqual(toDate('2026-12-31', 'Asia/Kolkata'), '2026-12-31');
	assert.strictEqual(toDate('2026-12-31T20:00:00Z', 'Asia/Kolkata'), '2027-01-01');
	assert.strictEqual(toDate('2026-12-31 20:00:00Z', 'Asia/Kolkata'), '2027-01-01');
	assert.strictEqual(toDate('2027-01-01T01:00:00.000+05:30', 'UTC'), '2026-12-31');
	assert.strictEqual(toDate(new Date('2026-12-31T20:00:00Z'), 'Asia/Kolkata'), '2027-01-01');
	assert.strictEqual(toDate('Tuesday', 'UTC'), 'Tuesday', 'the API names the field with the wrong date');
});

// Runs a request builder with the given node parameters, as n8n does for one item.
const run = (builder, parameters, key = 'body') => {
	const context = {
		getNode: () => ({ name: 'DevDesk Invoices', type: 'devDeskInvoices', typeVersion: 1, parameters: {} }),
		getItemIndex: () => 0,
		getTimezone: () => 'Asia/Kolkata',
		getNodeParameter: (name, fallback, options) => {
			const value = name in parameters ? parameters[name] : fallback;
			return options?.extractValue && value !== null && typeof value === 'object' ? value.value : value;
		},
	};
	return builder.call(context, { url: '/x', qs: { limit: 5 } }).then((options) => options[key]);
};
const update = (resource, updateFields) => run(buildBody, { resource, operation: 'update', updateFields });
const draft = (more) => run(buildBody, { resource: 'invoice', operation: 'create', businessId: { value: 'biz_1' }, buyerType: 'saved', customerId: { value: 'cus_1' }, saveAs: 'draft', specifyLines: 'json', additionalFields: {}, ...more });

test('invoices: an empty field on update clears it, or says that it cannot be empty', async () => {
	assert.deepStrictEqual(await update('customer', { email: '', phone: null, shippingAddress: {}, billingAddress: {} }), { email: null, phone: null, shippingAddress: null, billingAddress: {} });
	assert.deepStrictEqual(await update('business', { bank: { details: { ifsc: '' } }, stateCode: '' }), { bank: null, stateCode: null });
	assert.deepStrictEqual(await update('product', { hsn: '', unit: '', description: '' }), { hsn: '', unit: '', description: '' });
	assert.deepStrictEqual(await update('invoice', { notes: '', terms: '' }), { notes: '', terms: '' });
	await assert.rejects(update('customer', { name: '' }), /'Name' cannot be empty/);
	await assert.rejects(update('invoice', { dueDate: '' }), /'Due Date' cannot be empty/);
	await assert.rejects(update('product', { unitPrice: null }), /'Unit Price' cannot be empty/);
});

test('invoices: an expression that finds no field changes nothing', async () => {
	assert.deepStrictEqual(await update('customer', { phone: undefined, name: 'New' }), { name: 'New' });
	await assert.rejects(update('customer', { phone: undefined }), /nothing to update/);
});

test('invoices: numbers and texts from expressions get the type the API takes', async () => {
	assert.deepStrictEqual(await update('product', { taxRate: '18', unitPrice: '799.50', hsn: 6204, unitPriceless: false }), { taxRate: 18, unitPrice: '799.50', hsn: '6204', unitPriceless: false });
	assert.deepStrictEqual(await run(buildBody, { resource: 'customer', operation: 'create', name: 2026, additionalFields: { externalId: 1042, billingAddress: { details: { postalCode: 110001, line2: '' } }, email: ' ' } }), { externalId: '1042', billingAddress: { postalCode: '110001' }, name: '2026' });
	assert.deepStrictEqual(await run(buildBody, { resource: 'product', operation: 'create', name: 'Kurta', unitPrice: 0, currency: 'INR', taxRate: '', additionalFields: {} }), { name: 'Kurta', unitPrice: 0, currency: 'INR' });
	const { lines, dueInDays } = await draft({ linesJson: [{ description: 'A', quantity: '2', unitPrice: '10', taxRate: '0', hsn: 6204, unit: null }], additionalFields: { dueInDays: '7' } });
	assert.deepStrictEqual({ lines, dueInDays }, { lines: [{ description: 'A', quantity: 2, unitPrice: '10', taxRate: 0, hsn: '6204' }], dueInDays: 7 });
});

test('invoices: a line without a tax rate or product is refused', async () => {
	const line = { description: 'A', quantity: 1, unitPrice: 10 };
	await assert.rejects(draft({ linesJson: JSON.stringify([{ ...line, taxRate: 0 }, line]) }), /Line 2 has no tax rate/);
	await assert.rejects(draft({ linesJson: [{ ...line, taxRate: null }] }), /Line 1 has no tax rate/);
	await assert.rejects(draft({ specifyLines: 'fields', lines: { item: [{ ...line, taxRate: undefined }] } }), /Line 1 has no tax rate/);
	await assert.rejects(draft({ specifyLines: 'fields', lines: { product: [{ productId: { mode: 'list', value: '' }, quantity: 1 }] } }), /Line 1 has no product/);
	await assert.rejects(draft({ linesJson: [] }), /no lines yet/);
	await assert.rejects(draft({ linesJson: '[5]' }), /JSON array of lines/);
	assert.strictEqual((await draft({ linesJson: [{ productId: 'prd_1', quantity: 1 }] })).lines.length, 1);
	assert.strictEqual((await draft({ linesJson: [line], additionalFields: { taxMode: 'none' } })).lines.length, 1);
});

test('invoices: a payment always has a date, and never a lost amount', async () => {
	const full = await run(buildPayment, { paymentFields: {} });
	assert.deepStrictEqual(Object.keys(full), ['paidAt']);
	assert.ok(Math.abs(Date.parse(full.paidAt) - Date.now()) < 5000);
	assert.deepStrictEqual(await run(buildPayment, { paymentFields: { amount: 100, reference: 77, paidAt: '2026-12-31T10:00:00' } }), { amount: 100, reference: '77', paidAt: '2026-12-31T04:30:00.000Z' });
	for (const amount of [undefined, null, '']) await assert.rejects(run(buildPayment, { paymentFields: { amount } }), /'Amount' is empty/);
});

test('invoices: a filter without a value never returns every record', async () => {
	assert.deepStrictEqual(await run(buildFilters, { filters: {} }, 'qs'), { limit: 5 });
	assert.deepStrictEqual(await run(buildFilters, { filters: { customerId: { value: 'cus_1' }, issuedFrom: '2026-12-31T20:00:00Z', updatedAfter: '2026-12-31T00:00:00' } }, 'qs'), { limit: 5, customerId: 'cus_1', issuedFrom: '2027-01-01', updatedAfter: '2026-12-30T18:30:00.000Z' });
	await assert.rejects(run(buildFilters, { filters: { customerId: { mode: 'list', value: '' } } }), /filter 'Customer' is empty/);
	await assert.rejects(run(buildFilters, { filters: { q: undefined } }), /filter 'Search' is empty/);
});

test('invoices: an empty ID stops before the request', async () => {
	for (const value of ['', undefined, null]) await assert.rejects(run(requireId, { resource: 'customer', customerId: { mode: 'id', value } }), /'Customer' is empty/);
	assert.strictEqual(await run(requireId, { resource: 'customer', customerId: { mode: 'id', value: 'cus_1' } }, 'url'), '/x');
});

test('invoices: Create or Update needs its key', async () => {
	const upsert = (resource, more) => run(buildBody, { resource, operation: 'upsert', name: 'X', unitPrice: 1, currency: 'INR', taxRate: 5, additionalFields: {}, ...more });
	await assert.rejects(upsert('customer', { externalId: undefined }), /'External ID' is empty/);
	await assert.rejects(upsert('product', { sku: ' ' }), /'SKU' is empty/);
	assert.deepStrictEqual(await upsert('customer', { externalId: 1042 }), { name: 'X' });
});

test('invoices: Issue keeps the date of the draft unless one is given', async () => {
	assert.deepStrictEqual(await run(buildIssue, { issueFields: { number: '', issueDate: '' } }), {});
	assert.deepStrictEqual(await run(buildIssue, { issueFields: { number: 42, issueDate: '2026-12-30T00:00:00' } }), { number: '42', issueDate: '2026-12-30' });
});

test('invoices: "too many requests" warns about sending items twice', async () => {
	const context = { getNode: () => ({ name: 'n', type: 't', typeVersion: 1, parameters: {} }), getItemIndex: () => 0 };
	const answer = (statusCode, error) => throwOnApiError.call(context, [], { statusCode, headers: {}, body: { error } });
	await assert.rejects(answer(429, { code: 'rate_limited', message: 'Too many requests' }), (e) => /Batching/.test(e.description) && !/Retry On Fail/.test(e.description));
	await assert.rejects(answer(422, { code: 'validation_failed', message: 'lines.0.taxRate: wrong' }), /Line 1, taxRate: wrong/);
});

test('package.json registers the node and credential', () => {
	assert.deepStrictEqual(pkg.n8n.credentials, ['dist/credentials/DevDeskAppApi.credentials.js']);
	assert.deepStrictEqual(pkg.n8n.nodes, ['dist/nodes/DevDeskInvoices/DevDeskInvoices.node.js']);
	assert.strictEqual(pkg.license, 'MIT');
	assert.ok(!pkg.dependencies || Object.keys(pkg.dependencies).length === 0, 'no runtime dependencies');
});

Promise.all(later).then(() => console.log(`\nAll ${passed} checks passed.`));
