# Vendored dependencies

## `qrcode.mjs`

QR Code Generator for JavaScript — © 2009 Kazuhiko Arase — MIT licensed.
Source: https://www.npmjs.com/package/qrcode-generator (v2.0.4, `dist/qrcode.mjs`).

It is vendored (instead of installed) so the Worker has **zero runtime
dependencies** and can be deployed without a `node_modules` install step.
Only the module-generation API is used; rendering to SVG lives in
`src/lib/qr.js`.
