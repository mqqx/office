# office

Rechnungen, Zeiterfassung und (später) etwas Buchhaltung unter `office.hmmr.dev`. Die PDFs setzt
[Typst](https://typst.app) mit einer Vorlage (`invoice/template.typ`), die App und Kommandozeile
gemeinsam nutzen.

## App

SvelteKit + SQLite (`node:sqlite`), hinter Cloudflare Access, gebaut wie `../travel`.

- **Einstellungen:** Absender, Bankverbindungen, nächste Rechnungsnummer
- **Kunden:** Kundennummer, Anschrift, USt-IdNr., Stundensatz, Steuerart, Zahlungsziel
- **Zeiten:** ein Tag als Liste von Zeilen (Kunde, Thema, Zeit, Tätigkeit). Zeit als `1,5`, `1:30`,
  `90m` oder Spanne `9–10:30`, auf Viertelstunden gerundet. Neue Zeilen übernehmen Kunde und Thema,
  Themen und Tätigkeiten werden aus früheren Einträgen vorgeschlagen, ein Vortag lässt sich
  übernehmen, und aus einer Tabelle kopierte Zeilen werden beim Einfügen zu Einträgen. Mit
  `GITLAB_TOKEN` schlägt _GitLab abgleichen_ Zeilen aus der GitLab-Aktivität des Tages vor; welche
  Projekte zu welchem Kunden gehören, steht beim Kunden. Mit `ANTHROPIC_API_KEY` formuliert Claude Haiku die Vorschläge
  als kurze deutsche Zeile im Stil der bisherigen Einträge und wählt das Thema.
  _Auswertung:_ Ø pro Tag und Woche, Stunden je Monat, KW, Kunde und Thema, Wert zum Stundensatz und
  Suche über alle Einträge mit Anteil an der Zeit
- **Rechnungen:** Entwurf mit PDF-Vorschau → _Ausstellen_ (nächste Nummer, Inhalt und PDF werden
  eingefroren, erfasste Stunden des Zeitraums gelten als abgerechnet) → _bezahlt_. Stornieren lässt
  die Nummer stehen und gibt die Stunden wieder frei. _Für Folgemonat kopieren_ schiebt den
  Zeitraum weiter und zählt „Monat 3 von 24“ auf „Monat 4 von 24“.
  Welche Absenderangaben die Fußzeile von Rechnung und Tätigkeitsnachweis zeigt, wird je
  Rechnung angehakt und gilt für die nächste des Kunden weiter ([D34](docs/decisions.md#d34)).
  Den Tätigkeitsnachweis einer ausgestellten Rechnung gibt es auch mit anderer Fußzeile und mit
  oder ohne Uhrzeiten, nur für den Download ([D35](docs/decisions.md#d35)).

- **E-Rechnung:** Jede ausgestellte Rechnung ist ein ZUGFeRD-PDF (Profil EN 16931) und lässt sich
  zusätzlich als XRechnung herunterladen. Fehlt eine Angabe dafür, nennt die Rechnung sie; ohne sie
  wird ein gewöhnliches PDF ausgestellt ([D37](docs/decisions.md#d37)).

- **Für wealth:** offene Rechnungen und noch nicht abgerechnete Stunden als JSON unter
  `/api/receivables`, nur über das Docker-Netz des Hosts und mit `RECEIVABLES_TOKEN`
  ([D33](docs/decisions.md#d33)).

Warum etwas so gebaut ist, wie es ist, steht in [docs/decisions.md](docs/decisions.md).

Ausgestellte PDFs liegen in der Datenbank. Wer `data/office.db` sichert, sichert alle Rechnungen.

```bash
npm install
npm run dev          # http://localhost:5173, meldet sich als DEV_USER aus .env an
npm test && npm run check && npm run lint
npm run e2e          # Browser-Tests gegen den Produktions-Build (Playwright)
```

`npm run e2e` baut die App und startet sie wie auf dem Host: hinter einem Ersatz für Cloudflare
Access (ein Wegwerf-Signaturschlüssel, `e2e/serve.ts`) und einem Proxy, der `x-forwarded-proto`
setzt. Ein Test schlägt fehl, sobald eine Seite einen CSP-Verstoß meldet; `ops/release.sh` führt
sie vor jedem Release aus.

Lokal braucht es `typst` im PATH (`brew install typst`); das Image bringt eine gepinnte Version mit.

## Release

```bash
cp .env.example office.env   # Cloudflare-Access-Werte eintragen
ops/release.sh 0.1.0         # Checks, Image, Tag, Deploy nach /opt/office
ops/release.sh 0.1.0 --dry-run   # nur Checks und Image-Build, nichts wird gepusht
# einmalig stattdessen: ops/first-deploy.sh (GitHub-Repo, office.env, Release, Backup-Cron)
```

Voraussetzungen auf Seiten der Infrastruktur stehen in `../infra/README.md`
(DNS-Eintrag über Cloudflare, Access-Application, Offsite-Backup).

## Kommandozeile

Ohne App, direkt aus einer TOML-Datei:

## Vertraulichkeit

Der Code ist generisch. **Echte Daten liegen nie im Repo:** `data/` (Datenbank, Absender, Rechnungen) und
`out/` (PDFs) sind per `.gitignore` ausgeschlossen. `examples/` enthält nur Dummy-Daten.

### Setup

```bash
mkdir -p data && cp examples/issuer.toml data/issuer.toml   # dann mit echten Werten füllen
```

### Rechnung erstellen

```bash
cp examples/stunden.toml data/2026/900001.toml   # Nummer, Datum, Zeitraum, Positionen anpassen
./rechnung.sh data/2026/900001.toml              # -> out/900001.pdf
./rechnung.sh examples/stunden.toml examples/issuer.toml   # Beispiel mit Dummy-Absender
```

### Rechnungsdatei

- `tax`: `reverse-charge` (§ 13b, Standard), `vat` (mit `vat-rate`, Standard 19) oder `none`
- `period`: Leistungszeitraum; daraus entsteht auch der Titel („Rechnung Oktober 2026“), außer `title` ist gesetzt
- `[[items]]`: `description`, optional `detail` (zweite Zeile), `quantity`, `unit`, `price`.
  Ohne `quantity` werden die Stunden aus `[[timesheet]]` summiert.
- `[[timesheet]]`: `date`, `hours`, `description` — erscheint als Anlage „Tätigkeitsnachweis“
- optional: `due-days` (Standard 14), `intro`, `note`, `currency`

Beispiele: `examples/stunden.toml` (Stunden mit Nachweis), `examples/pauschale.toml` (Monatspauschale).

Schrift: [Inter](https://rsms.me/inter/) liegt unter `fonts/` (SIL Open Font License), damit das
PDF überall gleich aussieht, auch später im Container.
