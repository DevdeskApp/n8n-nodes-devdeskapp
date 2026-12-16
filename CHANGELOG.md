# Changelog

All notable changes to the `n8n-nodes-devdeskapp` package will be documented in this file.

## [0.2.0] - 2026-12-17

### Changed
- **Every operation now calls the [DevDesk App API](https://docs.devdeskapp.com/api/)** (`https://www.devdeskapp.com/api/v1`) instead of running inside n8n. Add a **DevDesk App API** credential with a free key from [devdeskapp.com/developers](https://www.devdeskapp.com/developers).
- The node is now declarative (built with `@n8n/node-cli`), so n8n handles requests, item linking and errors.
- Clearer names in the editor, for example **Create UPI Payment Link**, **Verify Webhook Signature** and **Convert GST JSON to Rows**. Internal parameter and operation values are unchanged, so existing workflows keep their settings and only need the credential.
- Invalid input now returns a clear error naming the field, for example a UPI ID without `@`, a negative CTC, or an unknown hash algorithm.
- Stripe signatures with several `v1=` values are accepted when any of them matches, and signatures are compared in constant time.

### Removed
- The **Currency** field of the UPI operation (UPI only supports INR, which is always used).

## [0.1.8] - 2026-11-24

### Fixed
- **CTC to In-Hand Salary**: income tax now follows the new regime slabs from Budget 2025 (FY 2025-26 onward): 75,000 standard deduction, 4 lakh slabs from 0% to 30%, Section 87A rebate up to 12 lakh taxable income with marginal relief, and 4% cess. Tax is computed on gross salary (CTC minus employer PF) instead of CTC. A 12 lakh CTC now shows zero TDS, matching the DevDesk App web calculator.

## [0.1.7] - 2026-11-24

### Changed
- Node icon now uses the light DevDeskApp logo instead of the dark neon logo.

### Fixed
- **Slugify String**: accented letters keep their base letter instead of being dropped (`Crème Brûlée` becomes `creme-brulee`, not `crme-brle`).
- **Catalog Schema Mapper**:
  - Reads WooCommerce REST API fields as returned by the n8n WooCommerce node (`name`, `regular_price`, `sale_price`, `stock_quantity`, `short_description`, `images[].src`, `categories[].name`), so titles and prices no longer fall back to `Product 1` and `0.00`.
  - A product on sale now maps the sale price to the selling price and the regular price to compare-at (previously reversed).
  - A stock quantity of 0 is kept as 0 instead of being replaced by the default of 10.
  - Shopify CSV input now reads `Title`, `Variant SKU` and `Body (HTML)`, and Google Merchant input reads `id` as the SKU and prices such as `649.00 INR`.
  - WooCommerce output writes the higher price to `Regular price` and the discounted one to `Sale price`; Google Merchant output adds `sale_price` for discounted items.
- Added unit tests for accented slugs and WooCommerce REST input; all 20 tests pass. Every operation and option (84 cases, including all 9 catalog source and target pairs, every webhook provider and every label size) was verified in a local n8n 2.8.4 workflow run.

## [0.1.6] - 2026-10-27

### Fixed
- Resolved all 8 `@n8n/scan-community-package` lint errors raised in n8n creator review:
  - Alphabetized Resource, E-Commerce Operation, and Marketplace / Carrier options by name.
  - Sentence-cased the WhatsApp Interactive Payload and Profit Margin & ROAS Calculator actions.
  - Title-cased Page Format and Label Size option names (dimensions moved to option descriptions).

### Changed
- Node description now lists the operations this node actually provides instead of the full DevDeskApp platform tool count.

## [0.1.5] - 2026-10-22

### Added
- **7 New E-Commerce & FinTech Operations**:
  - **WhatsApp Interactive Payload**: Meta Cloud API v20.0 interactive button generator with quick-reply buttons (Max 3, 20 chars limit) for order confirmation, shipping updates, and abandoned cart recovery.
  - **Dynamic UPI QR & URI Generator**: Generates NPCI-compliant payment strings (upi://pay) with merchant VPA, order amount, and transaction reference.
  - **Profit Margin & ROAS Calculator**: Calculates net profit, margin percentage, break-even ROAS, and RTO return loss for Shopify, Amazon, and Flipkart.
  - **Webhook Signature Verifier**: Cryptographic HMAC-SHA256 validation for Razorpay (Hex), Shopify (Base64), and Stripe (timestamped v1) webhook events.
  - **Catalog Schema Mapper**: Cross-platform catalog mapping between Shopify, WooCommerce, and Google Merchant Center.
  - **GST JSON to Tabular Data**: In-workflow parser flattening GSTR-1 (B2B, B2CS), GSTR-3B, and GSTR-2B offline JSON files into flat tabular rows.
  - **Shipping Label Cropper Coordinates**: Calculates 4x6 / A6 thermal label crop box coordinates and pixel dimensions at 203 & 300 DPI for marketplace invoices.
- Extended automated test suite to 20 comprehensive unit and integration tests passing with 100% accuracy.

## [0.1.4] - 2026-10-16

### Fixed
- **n8n Community Node Verification Pass**:
  - Resolved `node-param-operation-option-action-miscased` error by updating `action` for in-hand salary calculation to exact sentence case (`Calculate in hand salary`).
  - Added themed icon support with `{ light, dark }` variants matching `@n8n/community-nodes/icon-prefer-themed-variants`.
  - Added `index.js` explicitly to `files` field in `package.json` ensuring complete tarball packaging.

## [0.1.3] - 2026-10-16

### Changed
- **n8n Community Review Linter Compliance**:
  - Normalized action descriptions and parameter options to strict sentence case and title case.
  - Formatted casing options for `Snake_Case` and `UUID V4` complying with official n8n linter rules.

## [0.1.2] - 2026-10-16

### Added
- **Official n8n Community Node Verification & Compliance**:
  - Added `peerDependencies` with `"n8n-workflow": "*"` in `package.json` matching n8n community verification standards.
  - Enabled `usableAsTool: true` on node description for n8n AI agent and tool integration.
  - Replaced literal connection strings with `NodeConnectionTypes.Main`.
  - Added explicit `pairedItem: { item: i }` on execution output data to maintain input-output item linking.
  - Wrapped error handling with `NodeOperationError` for standardized diagnostics.
  - Added root `index.js` module export.
- **Documentation & Standards Revamp**:
  - Comprehensive update to `README.md` following official n8n community node guidelines.
  - Removed all em-dash and en-dash typography characters across the entire project.

## [0.1.1] - 2026-10-15

### Added
- **URL Encoding & Decoding Operations**:
  - **URL Encode**: Converts raw strings into RFC 3986 percentage-encoded strings suitable for query parameters and webhook payload transmission.
  - **URL Decode**: Converts URL percentage-encoded strings back to clean UTF-8 text with robust error handling for malformed sequences.
- **Enterprise Release Dispatch & CI Automation**:
  - Added dedicated manual `publish.yml` workflow allowing one-click publishing to NPM by specifying the git tag.
  - Added unified multi-branch CI pipeline (`ci.yml`) validating builds, asset bundling, and test suites across `main` and `master` branches.
- Extended unit test suite to 13 automated tests covering 100% of node operations.

## [0.1.0] - 2026-10-15

### Added
- **Initial Official Release** of `n8n-nodes-devdeskapp` community node for n8n.
- **10 Core Developer & Financial Operations**:
  - **JSON Prettifier**: Format raw or unformatted JSON strings with customizable indentation (2 spaces, 4 spaces, tabs).
  - **JSON Minifier**: Compact and strip unnecessary whitespace from JSON payloads for optimized network transmission.
  - **JSON Validator**: High-speed validation of JSON strings with actionable syntax and lint error diagnostics.
  - **SHA-256 Generator**: Cryptographic SHA-256 hash generation with Hex and Base64 output digests.
  - **MD5 Generator**: Legacy checksum and fingerprint generation with Hex and Base64 output digests.
  - **Base64 Encoder**: Robust UTF-8 text to Base64 encoding.
  - **Base64 Decoder**: Base64 to clean UTF-8 text decoding.
  - **UUID v4 Generator**: Cryptographically secure random UUID v4 generation with configurable batch/count generation.
  - **Text Slugify**: URL-safe slug generator with lowercase normalization and character sanitization.
  - **Text Case Converter**: Transform string casing to `camelCase`, `snake_case`, `kebab-case`, `UPPERCASE`, `lowercase`, or `Title Case`.
  - **CTC to In-Hand Salary Calculator**: Comprehensive Indian income tax and monthly in-hand salary computation for FY 2024-25 / 2025-26 (New Regime), including standard deduction (₹75,000), Section 87A tax rebate up to ₹7,00,000 taxable income, 4% Health & Education cess, and statutory EPF deductions.
- **Vector Brand Icon**:
  - High-resolution SVG icon (`devdeskapp.svg`) bundled into node distribution, featuring the official neon cyan-blue glowing diamond with `</>` code brackets.
- **Automated Unit Test Suite**:
  - Standalone automated test runner (`test-node.js`) verifying all operations and calculations without external runtime dependencies.
- **CI/CD Automation**:
  - GitHub Actions pipeline for automated linting, building, and unit testing on every push to `main`.
  - Automated release workflow with Sigstore Provenance attestation when publishing tags matching `v*`.
