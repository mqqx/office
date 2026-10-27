// Einstieg: typst compile --root . --font-path fonts \
//   --input issuer=examples/issuer.toml --input invoice=examples/stunden.toml invoice/main.typ out.pdf
#import "template.typ": invoice

#let issuer = toml("/" + sys.inputs.at("issuer", default: "data/issuer.toml"))
#let inv = toml("/" + sys.inputs.at("invoice"))

#invoice(issuer, inv)
