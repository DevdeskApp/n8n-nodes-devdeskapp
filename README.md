# @devdeskapp/n8n-nodes-devdeskapp

[![npm version](https://img.shields.io/npm/v/@devdeskapp/n8n-nodes-devdeskapp.svg)](https://www.npmjs.com/package/@devdeskapp/n8n-nodes-devdeskapp)
[![Release](https://github.com/DevdeskApp/n8n-nodes-devdeskapp/actions/workflows/publish.yml/badge.svg?branch=main)](https://github.com/DevdeskApp/n8n-nodes-devdeskapp/actions/workflows/publish.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

This is an n8n community node for [DevDesk Invoices](https://www.devdeskapp.com/invoices). It creates and manages your businesses, customers, products and invoices, records payments and downloads invoice PDFs.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Usage](#usage) · [Data and privacy](#data-and-privacy) · [Compatibility](#compatibility) · [Resources](#resources) · [Development](#development) · [Version history](#version-history)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation, and use the package name `@devdeskapp/n8n-nodes-devdeskapp`.

On a self-hosted n8n:

1. Open **Settings → Community Nodes** and select **Install**.
2. Enter `@devdeskapp/n8n-nodes-devdeskapp`, accept the notice and select **Install**.
3. Search for **DevDesk Invoices** in the node panel.

## Credentials

The node uses a **DevDesk App API** credential (API key).

1. Open [devdeskapp.com/developers](https://www.devdeskapp.com/developers), enter your email, accept the API terms and pass the security check.
2. Copy the key. It starts with `ddk_` and is shown only once.
3. In n8n, add a **DevDesk Invoices** node, choose **Create new credential**, paste the key into **API Key** and save. n8n checks the key by calling `GET /api/v1/me`.
4. Leave **Base URL** as `https://www.devdeskapp.com/api/v1`. The node finds the invoices address from it.

Your invoices belong to the key that made them. Use the same key in n8n and on the [invoices page](https://www.devdeskapp.com/invoices) to see the same records, and keep it in a safe place.

## Operations

| Resource | Operations |
|---|---|
| **Business** | Create, Delete, Get, Get Many, Update |
| **Customer** | Create, Create or Update (by external ID), Delete, Get, Get Many, Update |
| **Invoice** | Create, Delete (drafts), Download PDF, Get, Get Many, Issue, Record Payment, Update (drafts), Void |
| **Product** | Create, Create or Update (by SKU), Delete, Get, Get Many, Update |

An invoice starts as a draft or is issued right away. An issued invoice has a number and is final: it can be paid or voided, not edited or deleted. This follows the rules for tax invoices in India. GST is split into CGST, SGST and IGST from the states of the seller and the buyer. VAT and invoices without tax work too.

The free plan allows 120 requests per minute, 500 invoices per month, 5,000 customers, 5,000 products and 10 businesses per key.

The node can also be used as a tool by n8n AI agents.

## Usage

### Send a GST invoice for each paid order

1. **Shopify Trigger**, or any trigger that gives you an order.
2. **DevDesk Invoices** → **Customer** → **Create or Update**. External ID: the customer ID from the shop. Name: the name of the customer.
3. **DevDesk Invoices** → **Invoice** → **Create**. Pick your business, choose **Saved Customer** with the ID from step 2, set **Save As** to **Issued Invoice**, and **Specify Line Items** to **Using JSON**:

   ```
   {{ $('Shopify Trigger').item.json.line_items.map(i => ({ description: i.title, quantity: i.quantity, unitPrice: i.price, taxRate: 5 })) }}
   ```

   Turn on **Prices Include Tax** under **Additional Fields** when the prices in your shop already contain the tax.

4. **DevDesk Invoices** → **Invoice** → **Download PDF** with the invoice ID, then attach the file in Gmail or WhatsApp.

### Mark an invoice as paid

After a payment webhook, use **DevDesk Invoices** → **Invoice** → **Record Payment**. Leave **Amount** out to record the full balance, and put the payment ID under **Reference**.

### Good to know

- **Many items at once:** n8n sends all items together, and the free plan allows 120 requests per minute. For more items, open the node settings, add **Batching** under **Request Options**, and use for example 50 items per batch with an interval of 30000 ms. Do not turn on **Retry On Fail** for Create and Record Payment: n8n then sends all items again, also the ones that were saved.
- **Tax rate:** each line needs a tax rate, or a saved product that has one. Use 0 when no tax applies.
- **Empty values:** an empty field under **Update Fields** clears the stored value. A filter, an amount or an external ID that turns out empty stops the node with a message.
- **Dates:** a date and time with a zone, such as an order time in UTC, becomes the day it is in the time zone of your workflow.

### Errors

API errors appear in n8n with the message of the API and, where it helps, the line and field to correct. Turn on **Settings → On Error → Continue** to keep the workflow running and get the error on the item instead.

## Data and privacy

DevDesk Invoices stores what you save: businesses, customers, products, invoices and payments. They sit in a database in Singapore, under the ID of your API key, and no other key can open them. You can delete customers, products and drafts yourself. See the [Privacy Policy](https://www.devdeskapp.com/privacy-policy#api).

## Compatibility

Tested with n8n 2.8.4 (self-hosted). The node uses version 1 of the n8n nodes API. It has no runtime dependencies.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Get a free API key](https://www.devdeskapp.com/developers)
- [Node documentation](https://docs.devdeskapp.com/n8n/)
- [Report a problem](https://github.com/DevdeskApp/n8n-nodes-devdeskapp/issues)
- Support: support@devdeskapp.com

## Development

```bash
npm ci
npm run lint
npm run build
npm test
```

Releases are automatic. Raise the version in `package.json`, describe the change in `CHANGELOG.md`, push to `master` and open a pull request into `main`. After the merge, GitHub Actions runs the checks, creates the tag and the release, tests the tag and publishes it to npm with a [provenance statement](https://docs.npmjs.com/generating-provenance-statements).

## Version history

See [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE)
