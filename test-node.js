// Offline checks of the built node and credential (run after `npm run build`).
// The API itself is tested in the DevDesk App API repository; here we make sure every
// operation routes to the right endpoint and every parameter is sent in the request body.
const assert = require('assert');
const { DevDeskApp } = require('./dist/nodes/DevDeskApp/DevDeskApp.node.js');
const { DevDeskAppApi } = require('./dist/credentials/DevDeskAppApi.credentials.js');
const pkg = require('./package.json');

const EXPECTED = {
	calculator: ['ctcToInHand'],
	crypto: ['base64Decode', 'base64Encode', 'hash', 'uuid'],
	ecommerce: ['catalogMapper', 'gstJsonToTable', 'profitCalculator', 'shippingLabelCrop', 'upiQr', 'webhookVerifier', 'whatsappPayload'],
	json: ['minify', 'prettify', 'validate'],
	text: ['caseConverter', 'slugify', 'urlDecode', 'urlEncode'],
};

let passed = 0;
function test(name, fn) {
	fn();
	passed++;
	console.log(`ok ${passed} - ${name}`);
}

const { description } = new DevDeskApp();
const props = description.properties;

test('node has no execute method (declarative)', () => {
	assert.strictEqual(typeof new DevDeskApp().execute, 'undefined');
});

test('node requires the DevDesk App API credential', () => {
	assert.deepStrictEqual(description.credentials, [{ name: 'devDeskAppApi', required: true }]);
	assert.strictEqual(description.requestDefaults.baseURL, '={{$credentials.baseUrl}}');
});

test('resources match the API', () => {
	const resource = props.find((p) => p.name === 'resource');
	assert.deepStrictEqual(resource.options.map((o) => o.value).sort(), Object.keys(EXPECTED).sort());
});

let operationCount = 0;
for (const [resource, operations] of Object.entries(EXPECTED)) {
	test(`${resource}: every operation POSTs to /${resource}/{operation}`, () => {
		const op = props.find((p) => p.name === 'operation' && p.displayOptions.show.resource[0] === resource);
		assert.ok(op, `operation selector for ${resource}`);
		assert.deepStrictEqual(op.options.map((o) => o.value).sort(), operations);
		for (const option of op.options) {
			assert.deepStrictEqual(option.routing.request, { method: 'POST', url: `/${resource}/${option.value}`, ignoreHttpStatusErrors: true });
			assert.strictEqual(option.routing.output.postReceive.length, 1, 'API error handler');
			assert.ok(option.action && option.description, `${option.value} has action and description`);
			operationCount++;
		}
		const names = op.options.map((o) => o.name);
		assert.deepStrictEqual(names, [...names].sort((a, b) => a.localeCompare(b)), 'operations sorted by name');
	});
}

test('19 operations in total', () => {
	assert.strictEqual(operationCount, 19);
});

test('every parameter is sent in the body under its own name', () => {
	for (const p of props) {
		if (p.name === 'resource' || p.name === 'operation') {
			continue;
		}
		assert.deepStrictEqual(p.routing, { send: { type: 'body', property: p.name } }, p.name);
	}
});

test('sensitive fields are password fields', () => {
	assert.strictEqual(props.find((p) => p.name === 'webhookSecret').typeOptions.password, true);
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

test('package.json registers the node and credential', () => {
	assert.deepStrictEqual(pkg.n8n.credentials, ['dist/credentials/DevDeskAppApi.credentials.js']);
	assert.deepStrictEqual(pkg.n8n.nodes, ['dist/nodes/DevDeskApp/DevDeskApp.node.js']);
	assert.strictEqual(pkg.license, 'MIT');
	assert.ok(!pkg.dependencies || Object.keys(pkg.dependencies).length === 0, 'no runtime dependencies');
});

console.log(`\nAll ${passed} checks passed.`);
