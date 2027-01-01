# office

Time tracking and invoicing for a one-person company with German clients: record the hours, and turn them
into an invoice that meets the German e-invoicing rules. The interface is in German.

![A day in the time sheet: client, topic, time and activity per row](docs/screenshots/time.webp)

## What it does

- **Time:** a day is a list of rows. Type `1,5`, `1:30`, `90m` or `9–10:30`; topics and activities are
  suggested from earlier entries, and rows copied from a spreadsheet can be pasted in.
- **Suggestions from GitLab** (optional): the day's GitLab activity becomes ready-made rows, which Claude
  words in the style of earlier entries.
- **Invoices:** draft with a live PDF preview, issue, mark as paid. Issuing takes the next number, freezes
  content and PDF, and marks the hours as billed; cancelling keeps the number and frees the hours.
- **E-invoices:** every issued invoice is a ZUGFeRD PDF (profile EN 16931) and can also be downloaded as
  XRechnung. If a detail is missing, the page says which one and an ordinary PDF is issued.
- **Reports:** averages, hours by month, week, client and topic, and a search over all entries.

| Invoice                                                               | Time sheet attached to it                                                          |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| ![Example invoice in German, one page](docs/screenshots/invoice.webp) | ![Example time sheet listing days and activities](docs/screenshots/timesheet.webp) |

Every name, number and amount here is made up.

## Built with

SvelteKit (Svelte 5), TypeScript, SQLite through Node's built-in `node:sqlite`, and
[Typst](https://typst.app), which sets the PDFs from one template (`invoice/template.typ`) shared by the app
and the command line. Signing in is left to Cloudflare Access; the app checks its token on every request.
Issued PDFs are stored in the database, so a copy of `data/office.db` holds every invoice.

Why it is built the way it is: [docs/decisions.md](docs/decisions.md).

## Run it

Needs `typst` on the PATH (`brew install typst`); the container image brings its own.

```bash
npm install
echo 'DEV_USER=tom@example.com' > .env   # who you are without Cloudflare Access
npm run dev
```

```bash
npm run lint && npm run check && npm test
npm run e2e   # browser tests against the production build
```

`.env.example` lists the optional settings, such as the GitLab and Claude keys. With `RECEIVABLES_TOKEN` and
`ME_TOKEN`, two other apps of mine can read open invoices and unbilled hours ([D33](docs/decisions.md#d33),
[D38](docs/decisions.md#d38)).

## Invoices from the command line

Without the app, straight from a TOML file:

```bash
./rechnung.sh examples/stunden.toml examples/issuer.toml   # writes out/stunden.pdf
```

For real invoices, copy `examples/issuer.toml` to `data/issuer.toml` and fill it in; it is then used by default.

- `tax`: `reverse-charge` (§ 13b, the default), `vat` (with `vat-rate`, default 19) or `none`
- `period`: when the work was done; it also makes the title ("Rechnung Oktober 2026") unless `title` is set
- `[[items]]`: `description`, `unit`, `price`, optional `detail` (a second line) and `quantity`; without
  `quantity`, the hours of `[[timesheet]]` are added up
- `[[timesheet]]`: `date`, `hours`, `description`; printed as an attachment
- optional: `due-days` (default 14), `intro`, `note`, `currency`

`examples/stunden.toml` bills hours with a time sheet, `examples/pauschale.toml` a monthly flat fee.

## Real data stays out

The code is generic. `data/` (database, sender, invoices) and `out/` (PDFs) are ignored by git, and `examples/`
holds dummy data only.

## Hosting

`ops/` releases to my own server and needs a private repo, so it won't run elsewhere: `ops/first-deploy.sh`
once, then `ops/release.sh X.Y.Z` (`--dry-run` checks and builds without pushing). `ops/set-secret.sh` puts a
secret live without showing it.

## License

[MIT](LICENSE) for the code. The font [Inter](https://rsms.me/inter/) in `fonts/` is under the
[SIL Open Font License](fonts/Inter-LICENSE.txt).
