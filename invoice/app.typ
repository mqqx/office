// Einstieg für die App: bekommt Absender und Rechnung als JSON in sys.inputs.data
// ({ "issuer": …, "invoice": … }, Tage als "YYYY-MM-DD") und schreibt das PDF nach stdout.
// "zugferd" ist die Rechnung als XML, die ein ZUGFeRD-PDF als Anhang mitträgt.
// Mit "kind": "timesheet" wird nur der Tätigkeitsnachweis gesetzt.
#import "template.typ": invoice, timesheet

#let day(s) = {
  let (y, m, d) = s.split("-").map(int)
  datetime(year: y, month: m, day: d)
}

#let data = json(bytes(sys.inputs.data))
#let inv = data.invoice
#let inv = inv + (date: day(inv.date))
#let inv = if "period" in inv { inv + (period: (from: day(inv.period.from), to: day(inv.period.to))) } else { inv }
#let inv = if "timesheet" in inv { inv + (timesheet: inv.timesheet.map(e => e + (date: day(e.date)))) } else { inv }

#if "zugferd" in data {
  pdf.attach("/factur-x.xml", bytes(data.zugferd), relationship: "alternative", mime-type: "text/xml", description: "Rechnung als XML (ZUGFeRD)")
}

#if data.at("kind", default: "invoice") == "timesheet" { timesheet(data.issuer, inv) } else { invoice(data.issuer, inv) }
