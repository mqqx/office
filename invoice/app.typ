// Einstieg für die App: bekommt Absender und Rechnung als JSON in sys.inputs.data
// ({ "issuer": …, "invoice": … }, Tage als "YYYY-MM-DD") und schreibt das PDF nach stdout.
#import "template.typ": invoice

#let day(s) = {
  let (y, m, d) = s.split("-").map(int)
  datetime(year: y, month: m, day: d)
}

#let data = json(bytes(sys.inputs.data))
#let inv = data.invoice
#let inv = inv + (date: day(inv.date))
#let inv = if "period" in inv { inv + (period: (from: day(inv.period.from), to: day(inv.period.to))) } else { inv }
#let inv = if "timesheet" in inv { inv + (timesheet: inv.timesheet.map(e => e + (date: day(e.date)))) } else { inv }

#invoice(data.issuer, inv)
