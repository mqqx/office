# Entscheidungen

Was wir bewusst so entschieden haben, und warum. Neue Einträge oben, mit Datum. Ändert sich eine
Entscheidung, bleibt der alte Eintrag stehen und bekommt einen Verweis auf den neuen.

## 2026-10-28 · Buchhaltung aus Buchungen und App-Rechnungen

Die Buchhaltung zeigt Einnahmen und Ausgaben aus zwei Quellen: Buchungen (Rechnungen, die vor der
App per Tabelle gestellt wurden, und Ausgaben) und in der App ausgestellte Rechnungen. Eine Buchung
hat ein Rechnungs- und ein Zahlungsdatum, einen Leistungsmonat und die abgerechneten Stunden.
Daneben stehen die erfassten Stunden des Monats; liegen sie darüber, war die Abrechnung gekappt
(etwa 80 h im Monat). Ein Jahr zählt Rechnungen nach Rechnungsdatum und Ausgaben nach
Zahlungsdatum, wie die alte Tabelle. Altrechnungen bekommen keine Nummer und kein PDF, weil es
dafür keine verlässliche Quelle gibt.

## 2026-10-28 · Überschneidende Zeiten desselben Kunden lassen sich nicht speichern

Zwei Zeitspannen eines Kunden, die sich überschneiden, sind immer ein Tippfehler. Der Tageseditor
lehnt das Speichern ab, auch gegen schon abgerechnete Einträge des Tages. Überschneidungen über
Kunden hinweg und solche in abgerechneten Altdaten zeigen nur eine Warnung: Die Altdaten wurden
so abgerechnet und bleiben, wie sie sind.

## 2026-10-28 · Warnungen zur Arbeitszeit nach ArbZG

Ein Tag warnt bei mehr als 8 h Arbeit und bei zu kurzer Pause: 30 min ab mehr als 6 h, 45 min ab
mehr als 9 h. Als Pause zählen Lücken von mindestens 15 min zwischen Zeitspannen. Pausen lassen sich
nur beurteilen, wenn jeder Block des Tages Von–Bis-Zeiten hat. Es sind Warnungen, keine Sperren.

## 2026-10-28 · Stundensatz ändert sich ab einem Tag

Ein Kunde führt eine Liste von Satzänderungen (Tag, bisheriger Satz). Die Auswertung bewertet jede
Stunde zum Satz ihres Tages; der Satz am Kunden ist der seit der letzten Änderung und gilt für neue
Rechnungen. Verworfen: ein Satz pro Zeiteintrag, weil sich Sätze in der Praxis ab einem Datum ändern.

## 2026-10-28 · Außerhalb der App abgerechnet

Stunden, die vor der App per Tabelle abgerechnet wurden, tragen ein Kennzeichen statt einer
Rechnung. Sie zählen überall als abgerechnet, landen auf keiner neuen Rechnung und sind im
Tageseditor gesperrt. Grund: Für Altrechnungen gibt es keine Nummer und kein PDF in der App.

## 2026-10-27 · Zeiterfassung in Viertelstunden, Von–Bis optional

- Jede Zeit wird auf 15 min gerundet. Feiner lohnt sich nicht, gröber wäre als Nachweis zu dünn.
- Eine Zeile ist entweder eine Dauer (`1,5`, `1:30`, `90m`) oder eine Spanne (`9–10:30`); eine
  Spanne speichert Beginn und Ende mit.
- Kein eigenes Pausenfeld: Abgerechnet wird gearbeitete Zeit, eine Pause ist die Lücke zwischen
  Zeilen.
- Ein Thema pro Zeile (Projekt oder Unterkunde, freier Text mit Vorschlägen). Auf dem
  Tätigkeitsnachweis erscheint es als „Thema: Tätigkeit“.
- Keine Anbindung an KI oder GitLab in der App: Das könnte unbeaufsichtigt Kosten verursachen.
  Auswertungen von Commits bleiben ein Skript, das man von Hand startet.
