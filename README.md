# PasteVeil

**Share the bug without sharing the customer’s email.** Paste a ticket, log or AI prompt and review a masked copy side by side. Repeated values keep the same label, so a conversation still makes sense.

[**Try the live demo →**](https://thegreatkashif.github.io/pasteveil/) · [Download the offline app](https://github.com/thegreatkashif/pasteveil/raw/refs/heads/main/index.html) · [MIT license](LICENSE)

Select **Try example** to see this transformation with fictional data. Add `Mira` as a custom term if you’re pasting the example yourself.

#### Before

```text
Mira (mira@example.org) reported a timeout from 192.0.2.8.
Authorization: Bearer demo-only

Send an update to mira@example.org.
```

#### After

```text
[TERM_1] ([EMAIL_1]) reported a timeout from [IP_1].
Authorization: Bearer [SECRET_1]

Send an update to [EMAIL_1].
```

## How to use it

1. Open the demo, or save [index.html](index.html) and open it locally in a modern browser. No installation or account required.
2. Paste plain text. Add names, internal domains or IDs separated by commas. Terms match literal substrings, ignoring case.
3. Review the entire preview, then choose **Copy masked text**. If clipboard access is unavailable, copy the selected preview manually.
4. Choose **Clear all** to reset the fields. This does not clear your system clipboard or clipboard history.

## What stays private?

The page processes text in memory. It has no analytics, external dependencies, storage calls or upload endpoint. GitHub Pages receives ordinary page requests when you use the hosted version. For offline use, inspect the file and open it disconnected. Browser extensions and clipboard managers can still access data.

**Always review the result.** This is a pattern matcher. It looks for common email formats (including internationalized names and domains), phone-like numbers, IPv4-like strings, bearer tokens, Basic authorization credentials, single-line Cookie and Set-Cookie header values (including quoted strings and arrays in JSON logs), some token prefixes and credential assignments, and PEM/OpenSSH private key blocks. Recognized quoted credential assignments, JSON cookie strings and arrays, and private key blocks without closing delimiters are masked through the end of the input; this deliberately may mask otherwise harmless trailing text. It can miss unusual formats, names, addresses, multiline secrets and encoded data. It can mistake long IDs for phone numbers. Standalone unquoted API key and token assignments also mask punctuation within their values; inline query parameters retain their separators. Labels preserve relationships and surrounding context can still identify people. Output is plain text and may no longer be valid JSON.

Limits per pass are 100,000 UTF-16 code units of input, 1,000 for custom terms and 20,000 matches before merging overlaps.

## Contribute

Run `node --test` with Node.js 22 or 24. Tests exercise the same engine embedded in the downloadable file. No package install or build step.

Found a missed pattern? [Open an issue](https://github.com/thegreatkashif/pasteveil/issues/new) with **fictional data only**, the expected result and the actual result. Please include a regression test with rule changes.
