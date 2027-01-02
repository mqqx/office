# Decision log

What was decided, when, and **why**: the reasoning that is expensive to reconstruct and easy to
re-litigate.

Two rules keep it usable:

- **Append-only, stable numbers.** A decision keeps its `D<n>` forever, so `decisions.md#d7` stays a
  valid link (each heading carries its own `<a id="d7">`). A decision that turns out wrong gets a
  _Superseded by …_ line and stays; it is not edited away, because the reasoning that led there is
  the part worth keeping. A new decision adds its row to the [index](#index), and a superseding one
  fills in the old row's last column.
- **Answers only, no open items.** Anything still unknown belongs in an issue or a conversation, not
  here.

The code is generic and so is this file: no client names, no real figures.

---

## Index

|             | Decision                                                                     | Superseded                                                     |
| ----------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------- |
| [D1](#d1)   | Time is tracked in quarter hours                                             |                                                                |
| [D2](#d2)   | A row is a duration or a span; start and end are optional                    |                                                                |
| [D3](#d3)   | No break field: a break is the gap between rows                              |                                                                |
| [D4](#d4)   | One free-text topic per row, printed as "topic: activity"                    |                                                                |
| [D5](#d5)   | No AI or GitLab integration inside the app                                   | [D13](#d13)                                                    |
| [D6](#d6)   | Imported sheets keep every row, including ones their sums missed             |                                                                |
| [D7](#d7)   | Hours billed before the app are flagged, not given invoices                  |                                                                |
| [D8](#d8)   | A client's hourly rate changes from a date                                   |                                                                |
| [D9](#d9)   | Working-time limits warn, they don't block                                   |                                                                |
| [D10](#d10) | Overlapping times of one client can't be saved                               | [D20](#d20) (across clients)                                   |
| [D11](#d11) | The books combine bookings and app invoices, and show capped hours           |                                                                |
| [D12](#d12) | The month list reads a day in order of time, with client headings and breaks |                                                                |
| [D13](#d13) | Entries are suggested from GitLab activity by fixed rules, without AI        | [D14](#d14) (topic), [D15](#d15) (days), [D16](#d16) (wording) |
| [D14](#d14) | A suggestion's topic comes from its titles, not from the project             |                                                                |
| [D15](#d15) | A sync covers every day from the newest entry up to today                    | [D18](#d18) (start)                                            |
| [D16](#d16) | Haiku words suggestions in German and picks their topic                      |                                                                |
| [D17](#d17) | Tracked time reads as hours and minutes, invoices stay decimal               |                                                                |
| [D18](#d18) | A sync starts at the open day when that lies before the newest entry         |                                                                |
| [D19](#d19) | A strict CSP and a locked-down container on top of Cloudflare Access         |                                                                |
| [D20](#d20) | The day editor falls into order of time and marks overlapping times          | [D22](#d22) (when)                                             |
| [D21](#d21) | A time can take priority, and what it overlaps gives way                     |                                                                |
| [D22](#d22) | A paste is sorted in at once and its rows stand out                          |                                                                |
| [D23](#d23) | The day editor shows breaks between its times                                |                                                                |
| [D24](#d24) | The month header shows the hours of each calendar week                       |                                                                |
| [D25](#d25) | Each calendar week shows its workdays, Bavarian holidays striped             |                                                                |
| [D26](#d26) | The overview reads the books, month by month                                 |                                                                |
| [D27](#d27) | The month's times read newest first, by calendar week                        |                                                                |
| [D28](#d28) | The overview lists every earlier year's totals                               |                                                                |
| [D29](#d29) | The timesheet downloads as a PDF of its own next to the invoice              |                                                                |
| [D30](#d30) | The timesheet shows weekdays and week sums; times only per client            | [D31](#d31), the date column                                   |
| [D31](#d31) | Each day heads its entries, so the activity gets the full width              |                                                                |
| [D32](#d32) | A draft's amounts are worked out when read, not stored                       |                                                                |
| [D33](#d33) | wealth reads open invoices and unbilled hours past Access, by token          |                                                                |
| [D34](#d34) | Each invoice chooses which sender details its footer shows                   |                                                                |
| [D35](#d35) | An issued invoice's timesheet downloads with a footer and times of its own   |                                                                |
| [D36](#d36) | Invoice wordmark with a visible issuer name                                  |                                                                |

---

## 2026-10-27 · Day editor

### <a id="d1"></a>D1 — Time is tracked in quarter hours

Every time is rounded to 15 minutes. Finer adds bookkeeping without adding proof; coarser would be
too thin as evidence towards a client. Long blocks stay long blocks: the quarter hour is the
resolution, not the size of an entry.

### <a id="d2"></a>D2 — A row is a duration or a span; start and end are optional

A row takes either a duration (`1,5`, `1:30`, `90m`, `1h 15m`) or a span (`9–10:30`, past midnight
allowed). A span stores its start and end; a duration stores hours only. Logging to a ticket rarely
has exact times, but where they exist they back the hours up, and they make break and overlap
checks possible ([D9](#d9), [D10](#d10)).

### <a id="d3"></a>D3 — No break field: a break is the gap between rows

A contractor bills worked time, so a break only ever subtracted from a total. With rows instead of
one start/end per day, the break is simply the time no row covers.

### <a id="d4"></a>D4 — One free-text topic per row, printed as "topic: activity"

Below the client sits a topic (project, end customer, subject), free text suggested from earlier
entries rather than a managed list. The invoice's timesheet prints it as a prefix, which is how the
spreadsheets wrote it by hand.

### <a id="d5"></a>D5 — No AI or GitLab integration inside the app

Drafting entries from commits worked well as a supervised session, but inside the app it would need
credentials for an LLM and the code host and could spend money unattended. It stays a script run by
hand.

_Superseded by [D13](#d13): without an LLM nothing can spend money, and a read-only token is a small
risk for an app with a single user._

---

## 2026-10-28 · History, rates, limits and the books

### <a id="d6"></a>D6 — Imported sheets keep every row, including ones their sums missed

Some sheet days had a SUM range that skipped a row, so those hours were never billed. They are
imported anyway: the row records work that happened. Tracked hours of those months therefore sit a
little above billed hours, which [D11](#d11) makes visible.

### <a id="d7"></a>D7 — Hours billed before the app are flagged, not given invoices

Old invoices have no number or PDF the app could hold, so imported hours carry a "billed outside the
app" flag instead of an invoice. Flagged hours count as billed everywhere, never land on a new
invoice and are read-only in the day editor. A client's page sets the flag up to a date.

### <a id="d8"></a>D8 — A client's hourly rate changes from a date

A client keeps a list of rate changes: the day a rate took effect and the rate before it. Each hour
is valued at the rate of its day; the client's own rate is the one since the latest change and is
what new invoices use. Rejected: a rate on every time entry, because rates change from a date and a
per-entry rate would have to be maintained row by row.

### <a id="d9"></a>D9 — Working-time limits warn, they don't block

Following ArbZG §§ 3–4, a day warns past 8 hours of work and when breaks fall short: 30 minutes past
6 hours, 45 past 9. Only gaps of at least 15 minutes count as a break, and breaks are judged only
when every block of the day has times. These are warnings: the log records what happened, even when
it shouldn't have.

### <a id="d10"></a>D10 — Overlapping times of one client can't be saved

Two spans of the same client that overlap are always a typo, and they inflate billed hours. Saving
the day is refused, also against already billed entries of that day. Overlaps across clients, and
those in billed history, only warn: history was billed that way and stays as it is.

_Superseded across clients by [D20](#d20): times of different clients may overlap without a
warning._

### <a id="d11"></a>D11 — The books combine bookings and app invoices, and show capped hours

The accounting page reads two sources: bookings (invoices sent before the app, and expenses, with
signed amounts) and invoices issued in the app. An invoice row shows its billed hours next to the
hours tracked for that client and month; more tracked than billed means a cap applied, such as a
monthly maximum. A year counts invoices by the day they were sent and expenses by the day they were
paid, as the old spreadsheet did.

### <a id="d12"></a>D12 — The month list reads a day in order of time, with client headings and breaks

Within a day, entries are sorted by start time (those without times last), and the client is a
heading rather than a column: it repeats only when the client changes, so a day that switches
between clients still reads top to bottom. Every gap of at least 15 minutes between spans shows as a
break line, the same threshold the working-time warnings use ([D9](#d9)), so the breaks that
[D3](#d3) leaves implicit become visible.

## 2026-10-28 · Suggestions from GitLab

### <a id="d13"></a>D13 — Entries are suggested from GitLab activity by fixed rules, without AI

A button in the day editor fetches the day's GitLab events (pushes, merge requests opened, merged,
approved or commented on) with a read-only token and drafts them into rows to accept, edit or
dismiss; nothing is saved without the user. Each activity reaches 30 minutes before and 15 after
itself, on quarter hours, and activity whose reach touches makes one block, since a push marks the
end of a piece of work, not its start. Projects belong to a client by path prefix on the client
page, optionally with a topic. Descriptions are the shortened titles, at most four, with dependency
updates counted; they are a draft to rewrite, not a finished line. Dismissed suggestions are stored
per day, and one that overlaps an entry of its client counts as logged. Events, not commits, are
the source: one request per page covers every project and branch, at the cost of a push's time
standing for its commits.

_The topic part is superseded by [D14](#d14), the single day by [D15](#d15), the wording by [D16](#d16)._

### <a id="d14"></a>D14 — A suggestion's topic comes from its titles, not from the project

One repository holds work for several topics, so a project can't carry a topic. A block takes the
client's known topic that its titles name most often, matched as whole words in any case and with
any separator, so "acme bau" names "Acme-Bau" but "internal" doesn't name "Intern". When no
title names one, the block gets the topic the client had the most hours of in the last 90 days: a
guess that's right most of the time and quick to change per row. The project path only decides the
client.

_With a Claude API key, [D16](#d16) picks the topic; this stays the fallback._

### <a id="d15"></a>D15 — A sync covers every day from the newest entry up to today

Entries are usually caught up after a few days, not daily, so syncing only the open day meant one
click per day. A sync now drafts every day from the newest one with entries (which may be half
logged; what overlaps is hidden anyway) up to today, at most 31 days back, from one events request
over the whole range. The result stays in the browser while moving between days: the open day's
suggestions show in the editor, other days are listed as links.

_Where the range starts is superseded by [D18](#d18)._

### <a id="d16"></a>D16 — Haiku words suggestions in German and picks their topic

Shortened commit titles stayed English, technical and long, while entries are short German lines;
rules can't bridge that, so suggestions weren't usable as they were. With an API key set, one call
per sync to the smallest model (Claude Haiku 5.5, low effort, structured output) gets every block's
projects and titles, the client's topics and the latest 80 entries as examples, and returns one line
and a topic per block. The examples carry what rules can't know, such as which abbreviation or
project means which topic. It costs a fraction of a cent per sync and runs only on the button, never
unattended, which answers [D5](#d5)'s concern. Without a key, on an error or a refusal, the rule-
based text and topic stay, with a notice. Commit titles and recent entries leave the server for the
Claude API for this.

### <a id="d17"></a>D17 — Tracked time reads as hours and minutes, invoices stay decimal

Decimal hours like 2,25 have to be converted in one's head; "2h 15m" doesn't. Durations in the time
views, stats, warnings and the open hours on the start page show as hours and minutes, and the time
field reads them back. Invoices and accounting keep decimal hours, because the invoice quantity is
multiplied by the hourly rate and that's how the customer's documents show it.

### <a id="d18"></a>D18 — A sync starts at the open day when that lies before the newest entry

Starting at the newest day with entries left a gap for good once a later day was logged first: an
empty day before it could never be synced again. When the day open in the editor lies before the
newest entry, the sync starts there instead, still at most 31 days back. Days in between that are
already logged show nothing new, since what overlaps logged entries is hidden.

---

## 2026-10-28 · Hardening

### <a id="d19"></a>D19 — A strict CSP and a locked-down container on top of Cloudflare Access

Cloudflare Access does the sign-in, and the app checks its token on every request, so login,
throttling and sessions are not the app's to build. What Access can't stop is markup or a
dependency running script in the page, or code that gets into the container. So:

- **Content-Security-Policy** (`vite.config.ts`): everything from the app's own origin, scripts
  only from there plus SvelteKit's start-up script by nonce; no plugins, no foreign frames
  (`frame-ancestors 'self'`, since the invoice page frames its own PDF), `base-uri` and forms to
  the origin. Styles keep `'unsafe-inline'` for Svelte's style attributes. The one inline script
  is the `onload="this.__e=event"` Svelte renders on the PDF frame, allowed by its hash alone.
- **`nosniff` and `Referrer-Policy: same-origin`** from the hook, on every response.
- **The container** runs `read_only`, with every capability dropped and `no-new-privileges`: it
  writes only `/data`, and Typst sets PDFs to stdout without a temporary file.

The Playwright suite (`npm run e2e`, run by every release) drives the production build through
every page, a draft invoice with its preview included, and fails on any violation logged. Rejected: checking the owner's email in the app as
well. It would only catch a wrong Access policy, and the policy is one person's to keep.

---

## 2026-10-28 · Day editor, again

### <a id="d20"></a>D20 — The day editor falls into order of time and marks overlapping times

Rows typed out of order read like the spreadsheet they replaced, not like the day, and an overlap
only showed as one warning under the editor without saying which rows. The rows now sort by start
as the month list does ([D12](#d12)), rows without times after them, once focus leaves a row:
sorting on every keystroke would move the row being typed in. Overlaps matter only within one
client: a time that overlaps another block of its client, billed ones included, is marked and
names what it overlaps, since the save refuses it ([D10](#d10)). Across clients times may overlap
without a mark or a warning, also in the month list; two clients can share an hour, a call for
one while a build runs for the other.

_The timing is superseded by [D22](#d22): rows sort as soon as they come in, and when a time
field is left._

### <a id="d21"></a>D21 — A time can take priority, and what it overlaps gives way

A long block often has a short one inside it that counts on its own, a meeting in an afternoon of
work. A marked row's _Vorrang_ keeps its time, and every row of its client it overlaps gives
that time up: split in two when the row lies inside it, trimmed when it covers a start or an end.
It is an edit in the editor, not a stored flag: once split, nothing overlaps, and nothing is saved
until the day is. A row it covers completely would go, so that is asked first, naming the rows.
Billed entries never give way, so a row overlapping one has no _Vorrang_.

### <a id="d22"></a>D22 — A paste is sorted in at once and its rows stand out

Sorting only once focus left a row ([D20](#d20)) left pasted rows out of order, since a paste
doesn't move focus, and a row typed into stayed in the wrong place until the whole row was done.
Rows now sort as soon as they come in (pasted, accepted from GitLab, copied from an earlier day)
and when a time field is left, still never while typing. Pasted rows land anywhere in the day, so
they keep a soft highlight, and the foot says how many came in, until the row is edited or the day
saved.

### <a id="d23"></a>D23 — The day editor shows breaks between its times

The month list shows a break line for every gap of at least 15 minutes ([D12](#d12)), the editor
didn't, so a gap was only visible by reading the times. The editor now shows the same line before
a row whose start lies at least 15 minutes after every earlier block has ended, billed entries
included, so a gap they fill shows no break. Both use one `formatBreak`.

### <a id="d24"></a>D24 — The month header shows the hours of each calendar week

How many hours a week had was only visible on the statistics page or by adding up days. The month
header now lists every ISO week that touches the month with its hours, next to the month it
belongs to, so it follows the arrows; it counts only the month's own days, so a week split
between two months shows its part in each, and a week without hours shows a dash.

### <a id="d25"></a>D25 — Each calendar week shows its workdays, Bavarian holidays striped

Next to a week's hours ([D24](#d24)) stand its workdays in the month, `/4`: Monday to Friday
without the days off, computed in the app (Easter by the Gregorian algorithm), no service to ask.
Days off are the nationwide holidays, Bavaria's (6 January, Corpus Christi, 15 August, 1 November)
and 24 and 31 December, which aren't holidays but aren't worked either. All of them count the
same, but a week with a Bavarian holiday gets a striped underline, since those don't hold
everywhere; the tooltip names each day off. Augsburg's Friedensfest is left out, it holds in one
city only.

## 2026-10-29 · Overview

### <a id="d26"></a>D26 — The overview reads the books, month by month

The overview summed only the app's own invoices, so a year begun before the app looked nearly
empty. It now reads the same books as the accounting page ([D11](#d11)): invoices sent before the
app count too, and the open ones among them are listed beside the app's. Billed is the invoice's
gross amount in the month it was sent, received the same amount in the month its money arrived,
so a December invoice paid in January counts as received in January; the old "billed (net)" tile
goes, since a booking only knows the amount that came in. A table lists both per month of the year
up to the current one. Unbilled hours show what they are worth at the rate of their day
([D8](#d8)), a dash when the client has no rate.

## 2026-10-29 · Time list

### <a id="d27"></a>D27 — The month's times read newest first, by calendar week

The month list began with the 1st, so the days just booked were at the bottom, a long scroll
below the editor. It now starts with the newest day, right under the editor, and groups the days
under a row per calendar week with its Monday to Friday in the month, its hours and workdays
([D24](#d24), [D25](#d25)); the row is a solid band in the accent colour, since a lighter rule was
lost among the grey day rows. A week without hours gets no row, and its chip in the month header
links to its row. Within a day the
entries keep their time order, and the totals per client and for the month stay at the foot. Past
weeks aren't folded away: before an invoice the whole month is read anyway, and one order for
every month beats one that flips when the month changes.

## 2026-10-29 · Overview

### <a id="d28"></a>D28 — The overview lists every earlier year's totals

The overview only showed the current year ([D26](#d26)), so how a year compares to the ones before
meant switching years on the accounting page one by one. Below the months, a table now lists every
earlier year in the books, newest first, with what it billed and received, counted like the months:
billed by the year an invoice was sent, received by the year its money arrived. Each year links to
its accounting page. The current year stays out of the table, the tiles above already show it.

## 2026-10-29 · Invoices

### <a id="d29"></a>D29 — The timesheet downloads as a PDF of its own next to the invoice

The timesheet could only travel as the invoice's last page, but some clients want it as a separate
document, e.g. to file it apart from the invoice. Every invoice that bills hours now offers the
timesheet as a PDF of its own, set from the same Typst template as the attachment page, so both
look alike, and whether the invoice attaches it doesn't matter. It is set fresh on each download
rather than stored like the issued invoice: an issued invoice's timesheet lists exactly the hours
it billed, which can no longer change, so it comes out the same every time, while hours tracked
in the period after issuing stay out. A draft's shows the hours as they stand, marked as a draft;
a cancelled invoice has none, since its hours are free again.

### <a id="d30"></a>D30 — The timesheet shows weekdays and week sums; times only per client

Plain dates made a month's sheet hard to check, so every day now carries its weekday ("Mo
05.10.2026"), the date shows only on a day's first row, and each calendar week ends with a band
giving its number, its Monday to Friday within the period ([D27](#d27)) stretched to a worked
weekend day, and its hours, above the grand total. Weeks are ISO weeks, so one crossing New Year
stays one week. The sheet reads oldest first, unlike the time list: it is a document read from the
1st on. Start and end stay off by default: the sheet proves the billed hours, which the duration
does, and fixed working times on it look like an employee's record, which a freelancer's papers
shouldn't suggest. A client that asks for them gets them by a setting on the client; rows tracked
as a duration leave the time cell empty ([D2](#d2)). Both apply to the attached page as well, which
is set from the same template ([D29](#d29)).

_Superseded by [D31](#d31) for where the date goes; weekdays, week sums and times stand._

### <a id="d31"></a>D31 — Each day heads its entries, so the activity gets the full width

A date column ([D30](#d30)) took a fifth of the width on every row to show one value per day, so
long activities wrapped over three or four lines. The day now stands on a row of its own above its
entries, with its weekday, and the table keeps only time (where the client wants it), activity and
hours. The day's row shows its hours in grey only when it has several entries; with one, the same
number would stand twice.

### <a id="d32"></a>D32 — A draft's amounts are worked out when read, not stored

A draft bills the hours tracked for its client in its period, and those change whenever a day is
booked, a rate changes, hours are marked as billed outside the app or another invoice takes or frees
them. Storing the draft's amounts on save left the overview, the invoice list and the check before
issuing on a stale total. A draft now works out its net and gross each time it is read; only issuing
writes them, and from then on the issued invoice keeps them.

## 2026-10-30 · Other apps

### <a id="d33"></a>D33 — wealth reads open invoices and unbilled hours past Access, by token

wealth (`wealth.hmmr.dev`) counts what is still owed as part of a net worth. The figures are this
app's: invoices sent and not paid, its own and those booked from before it ([D11](#d11)), and
unbilled hours at the rate of their day. So wealth asks for them rather than having them typed in
twice: `GET /api/receivables` returns the sums as JSON (`src/lib/server/receivables.ts`).

wealth calls it container to container over the host's docker network (`http://office:3000`), so
the request never meets Cloudflare Access, and this one path skips the Access check in the hook.
In its place, `internalCaller` lets a request in only with the shared `RECEIVABLES_TOKEN` as a
bearer token and only when it did not come through Cloudflare (no `cf-connecting-ip`), so even a
leaked token is no use from the internet. Anything else gets a 404, as does every request while no
token is set. Rejected: a Cloudflare Access service token for wealth, which would send the
figures out through Cloudflare and back to the same host; and wealth reading `office.db` from a
shared volume, which would tie wealth to this schema and give it a way to write the invoices.

## 2026-11-02 · Invoices

### <a id="d34"></a>D34 — Each invoice chooses which sender details its footer shows

The footer listed name, address, tax number, email and website on every page, also on the timesheet
sent along with the invoice, where a client often needs no more than who it is from. An invoice now
ticks which of them its footer shows, and whether it numbers the pages; the editor previews the
choice live, and the timesheet follows the invoice. Nothing ticked leaves the footer empty, without
even its rule. Page numbers only ever show from two pages on, as before. Dropping details there is
safe for the invoice itself: its header and address line carry name, address and tax number, which
an invoice must show.

A new draft starts with the footer of the client's latest invoice, and a copy for the next month
keeps it, so the choice is made once per client. All details ticked is stored as "all", so a detail
filled in later in the settings shows up without touching each invoice. Issued invoices keep the
footer they were issued with, as they keep everything else. Rejected: a separate timesheet page
for any client and date range with its own footer, since the invoice already has a period, a
live preview and the timesheet download.

### <a id="d35"></a>D35 — An issued invoice's timesheet downloads with a footer and times of its own

Once issued, an invoice keeps its footer ([D34](#d34)), but its timesheet was never stored: each
download sets it anew from the hours the invoice billed. So an issued invoice's page offers the
footer's details and whether to list start and end as checkboxes for the timesheet's download,
starting from the invoice's footer and the client's setting, with a live preview. The choice goes
into the download's URL and is not saved; nothing that was sent changes.

The invoice's own PDF stays the one stored at issuing, with no such choice. Rejected: setting it
again with another footer, which would put a second, slightly different PDF of the same invoice
number into circulation once the template has changed since, while the archive keeps the original.

## 2026-11-25 · Invoices

### <a id="d36"></a>D36 — The payment box carries a GiroCode for the first account

Clients typed IBAN, amount and Verwendungszweck off the PDF by hand. The payment box now shows an
EPC QR code (EPC069-12 v3.1, version 002, UTF-8, error correction M) that banking apps turn into a
filled-in SEPA transfer: the gross, the invoice's Verwendungszweck and the first account the invoice
lists. A code holds one IBAN only, so with several accounts it pays into the first, the preferred
one, and its caption names that account; the others stay listed for typing by hand. The
Verwendungszweck uses a plain hyphen in the code, since not every bank's character set has the en
dash the PDF prints. Nothing to pay, no code; the separate timesheet never has one.

The app encodes the code (with `uqr`, no dependencies of its own) and hands it to Typst as an SVG
in the PDF data, so an issued invoice's snapshot keeps what its code said and the command line
template works unchanged without it. Rejected: one code per account, which makes the box tall and
busy for a choice clients rarely make; and a Typst QR package, which would have to be vendored.

## 2026-12-23 · Invoices

### <a id="d37"></a>D37 — Issued invoices are ZUGFeRD, and download as XRechnung too

Both formats carry the same EN 16931 invoice as CII XML, so one function writes both
(`src/lib/server/einvoice.ts`): ZUGFeRD embeds it in the PDF a client gets anyway, XRechnung is the
XML alone with a contact and electronic addresses on top. The structured invoice is frozen in the
snapshot at issuing. An XRechnung is written from it on download, with contact, email and buyer
reference as they are today, since a client often names its Leitweg-ID only when it asks for one.

Missing details never stop an invoice: it is then issued as a plain PDF, as before, and the draft
names what is missing beforehand. Such an invoice stays without e-invoice, like all issued before.
Text the font cannot print, such as an emoji in a time entry, does stop a ZUGFeRD one, because
PDF/A forbids it; the message names the character.

Typst attaches the XML and writes PDF/A-3 but cannot write the metadata that marks a PDF as ZUGFeRD,
so `markAsZugferd` appends it as an incremental update. It throws when a Typst update changes how
the PDF is written, and the tests render through the real Typst, so that shows up before a release.
After changing the XML, validate a PDF with
[Mustang](https://github.com/ZUGFeRD/mustangproject) and an XRechnung with the
[KoSIT validator](https://github.com/itplr-kosit/validator); both need Java, so they are not part
of the checks. Rejected: an npm library for the XML or the PDF, a large dependency for one template.

A client's postcode and town are fields of their own now; the migration split those ending in a
German one. The sender keeps its printed address as free text next to the separate fields, since a
US address does not print as "postcode town". Not covered: cancelling writes no corrective e-invoice,
and an XRechnung does not include the timesheet.

## 2026-12-27 · me

### <a id="d38"></a>D38 — me reads what is owed and overdue by token over the docker network

`GET /api/dashboard` gives `me.hmmr.dev` the open and unbilled sums of [D33](#d33), the overdue
invoices by number, and this month's hours with the average per day worked. Guarded the same way by
a token of its own, `ME_TOKEN`. Client names stay here: the dashboard links to the invoice instead.

## 2027-01-02 · office

### <a id="d36"></a>D36 — Invoice wordmark with a visible issuer name

The built-in wordmark only applies to its own issuer. The configured name stays below it because the footer is optional. Explicit logos take precedence and other issuers keep the text header.
