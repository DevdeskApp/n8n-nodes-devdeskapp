# Changelog

All notable changes to this package are written down here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [0.1.1] - 2027-01-01

This release is about the package, not the node. Your workflows behave the same as with 0.1.0.

### Added

- Releases now come straight from GitHub Actions, so npm can show which commit a version was built from.
- A security policy that tells you where to report a vulnerability.
- A link for reporting problems on GitHub.

### Changed

- The README now walks you through the installation, names the n8n version we tested with and explains how to build the package yourself.

## [0.1.0] - 2027-01-01

The first release of the DevDesk Invoices node.

### Added

- Businesses, customers and products: create, read, list, update and delete them. Customers and products can also be created or updated in one step, so running a workflow twice does not leave you with duplicates.
- Invoices: save a draft or issue it right away, record payments, void an invoice, delete a draft and download the PDF.
- Line items can be typed in, taken from saved products or passed as JSON from an earlier node.
- If a tax rate, amount or ID is missing, the node stops before it sends anything and tells you what to fix.

[0.1.1]: https://github.com/DevdeskApp/n8n-nodes-devdeskapp/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/DevdeskApp/n8n-nodes-devdeskapp/releases/tag/v0.1.0
