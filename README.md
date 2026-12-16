# n8n-nodes-devdeskapp

This is an n8n community node for the [DevDesk App API](https://docs.devdeskapp.com/api/). It lets you use DevDesk App in your n8n workflows.

DevDesk App is a free REST API for jobs Indian online sellers, payroll teams and automation builders repeat every day: UPI payment links, GST return JSON, CTC salary breakup, profit and ROAS, webhook signature checks and WhatsApp messages, plus JSON and text helpers.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Usage](#usage) · [Compatibility](#compatibility) · [Resources](#resources) · [Version history](#version-history)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation, and use the package name `n8n-nodes-devdeskapp`.

Step by step guide with screenshots: [docs.devdeskapp.com/n8n/installation](https://docs.devdeskapp.com/n8n/installation).

## Credentials

The node uses a **DevDesk App API** credential (API key).

1. Open [devdeskapp.com/developers](https://www.devdeskapp.com/developers), enter your email, accept the API terms and pass the security check.
2. Copy the key. It starts with `ddk_` and is shown only once.
3. In n8n, add a **DevDesk App** node, choose **Create new credential**, paste the key into **API Key** and save. n8n checks the key by calling `GET /api/v1/me`.
4. Leave **Base URL** as `https://www.devdeskapp.com/api/v1`.

The free plan allows 1,000 requests per key per day (reset at 00:00 UTC). See [authentication](https://docs.devdeskapp.com/api/#authentication).

## Operations

| Resource | Operations |
|---|---|
| **E-Commerce** | Build WhatsApp Button Message, Calculate Profit and ROAS, Convert GST JSON to Rows, Create UPI Payment Link, Get Shipping Label Crop Size, Map Product Catalog, Verify Webhook Signature |
| **HR Calculator** | CTC to In-Hand Salary (India, FY 2025-26 new regime) |
| **JSON** | Format, Minify, Validate |
| **Crypto** | Base64 Decode, Base64 Encode, Generate UUID, Hash (MD5, SHA-1, SHA-256, SHA-512) |
| **Text** | Change Case, Create Slug, URL Decode, URL Encode |

Every operation sends one HTTPS request to `https://www.devdeskapp.com/api/v1/{resource}/{operation}` per input item. Parameters and output fields: [operations reference](https://docs.devdeskapp.com/n8n/operations) and [API reference](https://docs.devdeskapp.com/api/).

The node can also be used as a tool by n8n AI agents.

## Usage

### Create a UPI payment link for each new order

1. **Shopify Trigger** (or any trigger with an order).
2. **DevDesk App** → Resource **E-Commerce** → Operation **Create UPI Payment Link**:
   - **Payee UPI ID**: `store@okaxis`
   - **Amount**: `{{ $json.total_price }}`
   - **Order ID**: `{{ $json.name }}`
3. Send `{{ $json.upiUri }}` to the customer by WhatsApp, email or SMS.

### Check a Razorpay webhook before trusting it

1. **Webhook** node with **Raw Body** turned on.
2. **DevDesk App** → **E-Commerce** → **Verify Webhook Signature**:
   - **Provider**: Razorpay
   - **Webhook Secret**: your Razorpay webhook secret
   - **Signature**: `{{ $json.headers["x-razorpay-signature"] }}`
   - **Raw Body**: the raw request body
3. **If** node on `{{ $json.verified }}`.

Ready made workflows: [docs.devdeskapp.com/templates](https://docs.devdeskapp.com/templates/).

### Errors

API errors appear in n8n with the API's message, for example `'payeeVpa' must be a UPI ID like store@okaxis.` Turn on **Settings → On Error → Continue** to keep the workflow running and get the error on the item instead.

## Data and privacy

Request bodies are processed in memory to build the response and are not stored or logged. Webhook secrets are used once to check the signature. See the [Privacy Policy](https://www.devdeskapp.com/privacy-policy#api).

## Compatibility

Tested with n8n 2.8.4 (self-hosted). Uses n8n nodes API version 1, so it is built for current n8n 1.x and 2.x releases. Requires the DevDesk App API credential from version 0.2.0.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [DevDesk App API reference](https://docs.devdeskapp.com/api/)
- [Get a free API key](https://www.devdeskapp.com/developers)
- [Node documentation](https://docs.devdeskapp.com/n8n/)
- Support: support@devdeskapp.com

## Version history

- **0.2.0**: every operation now calls the DevDesk App API and needs a free API key. Parameter names and outputs are unchanged. See [CHANGELOG.md](CHANGELOG.md).
- **0.1.x**: operations ran inside n8n without a key.

## License

[MIT](LICENSE)
