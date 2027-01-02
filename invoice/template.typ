// Rechnungslayout. Bekommt Absender (issuer) und Rechnung (invoice) als Dictionaries,
// so wie sie aus den TOML-Dateien gelesen werden — siehe examples/.

#let accent = rgb("#1f4e79")
#let muted = rgb("#6b7280")
#let rule = rgb("#d1d5db")
#let tint = rgb("#f3f6f9")

// 1234.5 -> "1.234,50"
#let num(value, digits: 2) = {
  let negative = value < 0
  let cents = calc.round(calc.abs(value) * calc.pow(10, digits))
  let whole = str(int(calc.floor(cents / calc.pow(10, digits))))
  let fraction = str(int(calc.rem(cents, calc.pow(10, digits))))
  while fraction.len() < digits { fraction = "0" + fraction }
  let grouped = ""
  for (i, c) in whole.clusters().enumerate() {
    if i > 0 and calc.rem(whole.len() - i, 3) == 0 { grouped += "." }
    grouped += c
  }
  (if negative { "−" } else { "" }) + grouped + (if digits > 0 { "," + fraction } else { "" })
}

// Mengen ohne überflüssige Nullen: 1 -> "1", 57.75 -> "57,75", 2.5 -> "2,5"
#let qty(value) = {
  let s = num(value)
  if s.ends-with(",00") { s.slice(0, -3) } else if s.ends-with("0") { s.slice(0, -1) } else { s }
}

#let money(value, currency) = num(value) + " " + currency
#let date(d) = d.display("[day].[month].[year]")

#let months = (
  "Januar", "Februar", "März", "April", "Mai", "Juni",
  "Juli", "August", "September", "Oktober", "November", "Dezember",
)

#let label(body) = text(fill: muted, size: 8pt, tracking: 0.04em, upper(body))

#let head(body, align: left) = table.cell(align: align, text(size: 8pt, weight: "semibold", fill: muted, upper(body)))

// Seite, Schrift und Fußzeile, gleich für Rechnung und eigenständigen Tätigkeitsnachweis
#let layout(issuer, inv, title, body) = {
  set document(title: title, author: issuer.name)
  set text(font: "Inter", size: 9.5pt, lang: "de", fill: rgb("#111827"))
  set par(leading: 0.65em)

  // Die App gibt die gewählten Angaben als "footer" mit; ohne sie stehen alle da
  let footer-line = issuer.at("footer", default: none)
  if footer-line == none {
    footer-line = (
      issuer.name,
      issuer.address.join(", "),
      issuer.tax-id-label + " " + issuer.tax-id,
      ..(issuer.at("email", default: none), issuer.at("website", default: none)).filter(x => x != none),
    )
  }

  set page(
    paper: "a4",
    // Vorschau eines Entwurfs: noch ohne Nummer, deutlich als Entwurf erkennbar
    background: if inv.at("draft", default: false) {
      rotate(-30deg, text(size: 96pt, weight: "bold", fill: rgb(0, 0, 0, 12), "ENTWURF"))
    },
    margin: (top: 20mm, bottom: 28mm, left: 22mm, right: 20mm),
    footer: context {
      // Seitenzahlen erst ab zwei Seiten, etwa mit Tätigkeitsnachweis, und nur wenn gewünscht
      let numbered = issuer.at("page-numbers", default: true) and counter(page).final().first() > 1
      // Ohne Angaben und ohne Seitenzahlen bleibt die Fußzeile ganz leer, auch ohne Linie
      if footer-line.len() == 0 and not numbered { return }
      set text(size: 7.5pt, fill: muted)
      line(length: 100%, stroke: 0.5pt + rule)
      v(-2pt)
      grid(
        columns: (1fr, auto),
        footer-line.join("  ·  "),
        if numbered [Seite #counter(page).display() von #counter(page).final().first()],
      )
    },
  )

  body
}

#let weekdays = ("Mo", "Di", "Mi", "Do", "Fr", "Sa", "So")
#let short-date(d) = d.display("[day].[month].")

// Überschrift und Stundentabelle des Tätigkeitsnachweises: jeder Tag als Zeile mit Wochentag
// über seinen Einträgen, damit die Tätigkeit die volle Breite hat; nach Kalenderwoche gruppiert,
// jede Woche mit eigener Summe. Uhrzeiten nur, wenn Einträge sie haben.
#let timesheet-body(inv, heading) = {
  let timesheet = inv.timesheet
  let period = inv.at("period", default: none)
  let hours = timesheet.map(e => e.hours).sum(default: 0)
  let with-times = timesheet.any(e => "start" in e)
  let week-of(d) = d.display("[year base:iso_week]-[week_number repr:iso]")

  // Wochen in Reihenfolge, je mit ihren Einträgen
  let weeks = ()
  for e in timesheet {
    if weeks.len() == 0 or weeks.last().key != week-of(e.date) {
      weeks.push((key: week-of(e.date), entries: ()))
    }
    weeks.last().entries.push(e)
  }

  // Montag bis Freitag der Woche, auf den Zeitraum begrenzt und bis zu einem Wochenendtag verlängert
  let span(entries) = {
    let first = entries.first().date
    let monday = first - duration(days: first.weekday() - 1)
    let from = if period != none and period.from > monday { period.from } else { monday }
    let to = monday + duration(days: 4)
    if entries.last().date > to { to = entries.last().date }
    if period != none and period.to < to { to = period.to }
    short-date(from) + "–" + short-date(to)
  }

  let columns = if with-times { 3 } else { 2 }
  let rows = ()
  for week in weeks {
    let previous = none
    for e in week.entries {
      if e.date != previous {
        // Die Tagessumme nur bei mehreren Einträgen, sonst stünde dieselbe Zahl zweimal da
        let day = week.entries.filter(x => x.date == e.date)
        rows.push(table.hline(stroke: 0.5pt + rule))
        rows.push(table.cell(colspan: columns - 1, inset: (top: 8pt, bottom: 3pt, x: 6pt),
          text(weight: "semibold", weekdays.at(e.date.weekday() - 1) + " " + date(e.date))))
        rows.push(table.cell(align: right, inset: (top: 8pt, bottom: 3pt, x: 6pt), if day.len() > 1 { text(fill: muted, num(day.map(x => x.hours).sum())) }))
      }
      previous = e.date
      if with-times {
        rows.push(if "start" in e and "end" in e { e.start + "–" + e.end } else { [] })
      }
      rows.push(e.description)
      rows.push(table.cell(align: right, num(e.hours)))
    }
    let first = week.entries.first().date
    rows.push(table.hline(stroke: 0.5pt + rule))
    rows.push(table.cell(
      colspan: columns - 1,
      fill: tint,
      text(weight: "semibold", "KW " + first.display("[week_number repr:iso padding:none]"))
        + text(fill: muted, "  ·  " + span(week.entries)),
    ))
    rows.push(table.cell(align: right, fill: tint, text(weight: "semibold", num(week.entries.map(e => e.hours).sum()))))
  }

  text(size: 14pt, weight: "bold", heading)
  linebreak()
  text(fill: muted, (
    inv.client.name,
    ..if not inv.at("draft", default: false) { ("zu Rechnung " + inv.number,) },
    ..if period != none { (date(period.from) + " – " + date(period.to),) },
  ).join(" · "))
  v(8pt)
  table(
    columns: if with-times { (auto, 1fr, auto) } else { (1fr, auto) },
    stroke: none,
    inset: (x: 6pt, y: 6pt),
    table.header(
      table.hline(stroke: 0.75pt + rule),
      ..if with-times { (head[Zeit],) }, head[Tätigkeit], head(align: right)[Stunden],
      table.hline(stroke: 0.75pt + rule),
    ),
    ..rows,
    table.hline(stroke: 0.75pt + rule),
    table.cell(colspan: columns - 1, text(weight: "bold", "Summe")),
    table.cell(align: right, text(weight: "bold", num(hours))),
  )
}

// Der Tätigkeitsnachweis als eigenes Dokument, zum Versand neben der Rechnung
#let timesheet(issuer, inv) = {
  let period = inv.at("period", default: none)
  let title = "Tätigkeitsnachweis" + if period != none {
    " " + months.at(period.from.month() - 1) + " " + str(period.from.year())
  }
  layout(issuer, inv, title + " – " + inv.number, timesheet-body(inv, title))
}

#let invoice(issuer, inv) = {
  let currency = inv.at("currency", default: "€")
  let tax-mode = inv.at("tax", default: "reverse-charge")
  let vat-rate = inv.at("vat-rate", default: 19)
  let timesheet = inv.at("timesheet", default: ())
  let timesheet-hours = timesheet.map(e => e.hours).sum(default: 0)

  // Position ohne quantity übernimmt die Stunden aus dem Tätigkeitsnachweis.
  let items = inv.items.map(item => {
    let quantity = item.at("quantity", default: none)
    if quantity == none {
      assert(timesheet.len() > 0, message: "Position '" + item.description + "' hat keine quantity und es gibt keinen Tätigkeitsnachweis")
      quantity = timesheet-hours
    }
    item + (quantity: quantity, total: calc.round(quantity * item.price, digits: 2))
  })

  let net = items.map(i => i.total).sum(default: 0)
  let vat = if tax-mode == "vat" { calc.round(net * vat-rate / 100, digits: 2) } else { 0 }
  let gross = net + vat

  let period = inv.at("period", default: none)
  let title = inv.at("title", default: if period != none {
    "Rechnung " + months.at(period.from.month() - 1) + " " + str(period.from.year())
  } else { "Rechnung" })
  let due = inv.date + duration(days: inv.at("due-days", default: 14))
  let reference = "Kundennummer " + inv.client.number + " – Rechnungsnummer " + inv.number

  show: layout.with(issuer, inv, title + " – " + inv.number)

  // Kopf: Wortmarke links, Rechnungsdaten rechts
  grid(
    columns: (1fr, auto),
    align: (left + top, right + top),
    {
      if "logo" in issuer {
        image(issuer.logo, height: 12mm)
      } else if lower(issuer.name.trim()) == "hmmr dev llc" {
        image("wordmark.svg", width: 48mm, alt: "hmmr.dev")
        v(2mm)
        text(size: 9pt, fill: muted, issuer.name)
      } else {
        text(size: 18pt, weight: "bold", fill: accent, tracking: -0.02em, issuer.name)
      }
    },
    {
      set text(size: 9pt)
      grid(
        columns: (auto, auto),
        column-gutter: 10pt,
        row-gutter: 5pt,
        align: (left, right),
        text(fill: muted, "Rechnungsnummer"), text(weight: "semibold", inv.number),
        text(fill: muted, "Rechnungsdatum"), date(inv.date),
        ..if period != none {
          (text(fill: muted, "Leistungszeitraum"), date(period.from) + " – " + date(period.to))
        },
        text(fill: muted, "Kundennummer"), inv.client.number,
        ..if "vat-id" in inv.client {
          (text(fill: muted, "USt-IdNr. Kunde"), inv.client.vat-id)
        },
        text(fill: muted, issuer.tax-id-label), issuer.tax-id,
      )
    },
  )

  // Anschrift im Sichtfenster-Bereich (DIN 5008 Form B, ab 45 mm vom oberen Rand)
  place(top + left, dy: 45mm - 20mm, block(width: 85mm, {
    // Nur die Anschrift: der Name steht schon groß im Kopf
    text(size: 6.5pt, fill: muted, issuer.address.join(" · "))
    v(4pt)
    text(weight: "semibold", inv.client.name)
    linebreak()
    inv.client.address.join(linebreak())
  }))

  v(80mm - 20mm - 22mm)

  text(size: 16pt, weight: "bold", title)
  v(10pt)
  par(inv.at("intro", default: "Sehr geehrte Damen und Herren,\n\nhiermit stelle ich Ihnen folgende Leistungen in Rechnung:"))
  v(6pt)

  // Positionen
  table(
    columns: (auto, 1fr, auto, auto, auto),
    stroke: none,
    inset: (x: 6pt, y: 7pt),
    fill: (_, y) => if y > 0 and calc.even(y) { tint },
    table.hline(stroke: 0.75pt + rule),
    head[Pos.], head[Beschreibung], head(align: right)[Menge], head(align: right)[Einzelpreis], head(align: right)[Betrag],
    table.hline(stroke: 0.75pt + rule),
    ..items.enumerate().map(((i, item)) => (
      str(i + 1),
      {
        item.description
        if "detail" in item {
          linebreak()
          text(size: 8.5pt, fill: muted, item.detail)
        }
      },
      table.cell(align: right, qty(item.quantity) + " " + item.at("unit", default: "")),
      table.cell(align: right, money(item.price, currency)),
      table.cell(align: right, money(item.total, currency)),
    )).flatten(),
    table.hline(stroke: 0.75pt + rule),
  )

  // Summen
  align(right, block(width: 70mm, {
    set text(size: 9.5pt)
    grid(
      columns: (1fr, auto),
      inset: (x: 6pt, y: 4pt),
      [Nettobetrag], money(net, currency),
      ..if tax-mode == "vat" {
        ([Umsatzsteuer #vat-rate %], money(vat, currency))
      } else if tax-mode == "reverse-charge" {
        ([Umsatzsteuer], text(fill: muted, "siehe Hinweis"))
      },
      grid.cell(colspan: 2, inset: (top: 3pt, bottom: 6pt), line(length: 100%, stroke: 0.75pt + rule)),
      text(weight: "bold", "Gesamtbetrag"), text(weight: "bold", money(gross, currency)),
    )
  }))

  v(10pt)
  if tax-mode == "reverse-charge" {
    par[Steuerschuldnerschaft des Leistungsempfängers: Der Leistungsempfänger schuldet die Umsatzsteuer gemäß § 13b UStG (Reverse-Charge-Verfahren).]
  }
  if "note" in inv { par(inv.note) }

  // Zahlung
  v(6pt)
  // GiroCode (EPC-QR-Code): die App gibt ihn als SVG mit, die Banking-App füllt daraus die
  // Überweisung auf das erste Konto aus. Ohne ihn, etwa von der Kommandozeile, bleibt alles wie vorher.
  let code = inv.at("girocode", default: none)
  let payment-code = if code != none {
    set text(size: 7pt, fill: muted)
    set par(justify: false)
    block(width: 26mm, {
      image(bytes(code.svg), width: 26mm)
      v(-2pt)
      align(center)[Mit der Banking-App scannen#if issuer.bank.len() > 1 [ \ (Konto #issuer.bank.first().label)]]
    })
  }

  block(width: 100%, fill: tint, inset: 10pt, radius: 3pt, breakable: false, grid(
    columns: if code != none { (1fr, auto) } else { (1fr,) },
    column-gutter: 14pt,
    {
    let banks = issuer.bank
    par[Bitte überweisen Sie den Gesamtbetrag von *#money(gross, currency)* bis zum *#date(due)* #if banks.len() == 1 [auf folgendes Konto:] else [auf eines der folgenden Konten:]]
    // Zwei Konten pro Zeile, damit auch lange IBANs bei drei oder vier Konten nicht umbrechen
    for (row, group) in banks.chunks(2).enumerate() {
      if row > 0 { v(8pt) } else { v(4pt) }
      let cells(f) = group.map(f) + if group.len() < 2 { ([],) } else { () }
      grid(
        columns: (auto, 1fr, 1fr),
        column-gutter: 14pt,
        row-gutter: 5pt,
        // Eine Überschrift unterscheidet nur mehrere Konten
        ..if banks.len() > 1 { ([], ..cells(b => label(b.label))) },
        text(fill: muted, "Kontoinhaber"), ..cells(b => b.holder),
        text(fill: muted, "IBAN"), ..cells(b => b.iban),
        text(fill: muted, "BIC"), ..cells(b => b.bic),
        text(fill: muted, "Bank"), ..cells(b => b.bank),
      )
    }
    v(6pt)
    label[Verwendungszweck]
    linebreak()
    text(weight: "semibold", reference)
    },
    ..if code != none { (payment-code,) },
  ))

  v(14pt)
  [Vielen Dank für die gute Zusammenarbeit.]
  v(8pt)
  [Mit freundlichen Grüßen]
  if "signature" in issuer {
    linebreak()
    issuer.signature
  }

  // Anlage: Tätigkeitsnachweis
  if timesheet.len() > 0 {
    pagebreak()
    timesheet-body(inv, "Anlage: Tätigkeitsnachweis")
  }
}
