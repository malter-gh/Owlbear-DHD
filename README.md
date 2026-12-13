# Basic Usage

## Interface and Modes

The interface is organized into tabs. Use the tabs to move between sections of the character sheet. In **Edit Mode**, you can edit character details, traits, equipment, and custom rolls; changes are saved locally. In **Dice Mode**, input fields are locked and roll selection is enabled.

Use the mode switch to toggle between **Edit** and **Dice**. Turn on Dice Mode to roll; return to Edit Mode to change values or manage custom rolls. In Dice Mode, select a trait, weapon roll, or saved custom roll, then press **Roll**. Some areas, such as the sidebar, also provide roll selection and a Roll button.

## Selecting and Changing the Language

On first launch, the language defaults to the browser language: German is used if the browser language starts with German; otherwise, English is used. You can override this manually: open **Settings** and choose **Deutsch** or **English** from the **Language** selector. Your choice is saved locally and restored the next time you open the extension. If the translation cannot be loaded, the interface falls back to English.

# Features

## Using Notes

Open the **Notes** tab to write and format notes with the rich-text editor. Use the toolbar for bold, italic, lists, headings, quotes, and strikethrough. Notes are saved locally as you edit.

The editor stays available in both modes. In **Edit Mode**, inline notation remains visible as text so you can enter or change it. In **Dice Mode**, supported inline notations are rendered as interactive controls; clicking a roll control sends that roll to Dice+. Switching back to Edit Mode shows the notation text again. Supported notation types include `[trait:...]`, `[reaction:...]`, `[damage:...]`, `[general:...]`, `[pool:...]`, `[hope:...]`, `[stress:...]`, and `[token:...]`.

## Exporting and Importing JSON Files

In Settings, open **JSON Import / Export**. Select **Export JSON** to download a backup named `daggerheart-dashboard.json`. It includes the character sheet, domain cards, and character and class features; character images are not included.

Select **Import JSON** and choose a previously exported `.json` file. After validation, the file's data is loaded and replaces the corresponding current data. Full backups and older JSON files containing only the character sheet are supported. Import files only from trusted sources.

## Rolling and the Duality/Reaction Switch

Each selected Experience costs 1 Hope when a trait roll using it is successfully sent to Dice+. Multiple selected Experiences cost 1 Hope each. New Experiences can only be selected when enough Hope is available for all selected Experiences. Failed or unsent rolls do not spend Hope.

Switch to Dice Mode, select a trait, a weapon damage die, or a saved custom roll, and press **Roll**. Select a trait using its selection control; for damage, select the weapon's damage die. For a custom roll, select a saved custom notation or use the additional dice notation field. The selected roll is sent to Dice+.

The switch toggles between **Duality** and **Reaction**. In **Duality**, a trait roll uses two d12s—one Hope die and one Fear die—in addition to the trait value and any modifiers. In **Reaction**, no Hope/Fear pair is rolled; instead, the trait value is combined with the applicable reaction notation. General and damage rolls use their specified dice notation; the switch does not determine their dice.

# Dice Notation

## Custom Rolls

To create a custom roll, enter a notation in square brackets in the custom roll's notation field. Select it in Dice Mode to use it. The custom roll's optional title is its default label; any notation type can specify a custom label after `|`, for example `[general:1d8|Aid]`.

## Inline Tokens and Dice Notation in Text Fields

Inline dice notation can be used in description fields displayed as formatted text: domain cards, character and class features, ability or equipment descriptions when rendered through the relevant description field, and Notes. Notes retain their rich-text editor in both modes; in Dice Mode supported inline notation is rendered as clickable rolls, while Edit Mode displays the notation as text. Write the notation in square brackets directly in the text. The supported inline dice types are `[trait:...]`, `[reaction:...]`, and `[damage:...]`; they appear as clickable roll buttons. `[general:...]` appears as a clickable general-roll button in inline text. Titles, number fields, and simple name fields do not support inline notation.

Formatted description fields also support Dice Pools using `[pool:DICE_NOTATION|LABEL]`, for example `[pool:1d10|d10]` or `[pool:-1d8|Label]`. In Edit Mode the notation remains visible as text. In Dice Mode it is shown as decrease and increase controls surrounding the pool count followed directly by its label, for example `↤ 1d10 ↦` with label `d10`, or `↤ 2 attacks ↦` with label `attacks`. The count cannot go below one; sign, die size, modifier, and label are preserved. Clicking the displayed pool rolls the full dice notation, including die size and modifier, through Dice+. The selected count is saved locally and restored after reload.

Domain card descriptions also support inline resource actions: `[hope:+N|LABEL]` or `[hope:-N|LABEL]` to gain or spend Hope, and `[stress:+N|LABEL]` or `[stress:-N|LABEL]` to mark or clear Stress (for example, `[hope:-1|Spend 1 Hope]`). `N` is a non-zero signed integer. These actions are shown in Dice Mode with the available Hope or free Stress count in parentheses. They are disabled when the change would exceed the resource's current limits; no confirmation dialog is shown. Clicking a valid action updates and saves the character sheet.

Domain card descriptions also support inline token trackers in the form `[token:MAX:CURRENT|LABEL]`, for example `[token:3:1|Spell Tokens]`. `MAX` sets the number of pips, and `CURRENT` sets how many are active, from 0 to `MAX`. The label appears before the pips. Click a pip to set the active count to its number; clicking the first pip when one token is active sets the count to 0. Changes are saved in the description automatically and persist after reloading the page. The label is optional.

Domain card descriptions also support `[token:MAX:CURRENT|LABEL]`, for example `[token:3:1|Spell Tokens]`. It displays `MAX` selectable pips with `CURRENT` active. Selecting a pip sets the active count to its number; selecting the first pip when the count is 1 sets it to zero. The description notation is updated and saved automatically. `LABEL` is optional.

## Notation Formats

| Type | Syntax | Effect |
|---|---|---|
| General roll | `[general:DICE_NOTATION]` or `[general:DICE_NOTATION\|LABEL]` | Sends the dice notation to Dice+ unchanged; the optional label names the roll. |
| Trait roll | `[trait:TRAIT]` or `[trait:TRAIT:EXTRA]` | Uses the current trait value and, when enabled, the Duality dice. The extra notation is appended to the roll. |
| Any roll with custom label | Append `\|LABEL` to any notation, for example `[trait:TRAIT:EXTRA\|LABEL]` or `[damage:DICE_NOTATION\|LABEL]`. | Uses the specified label instead of the custom roll title. |
| Reaction roll | `[reaction:TRAIT:DICE_NOTATION]` | Uses the current value of the specified trait plus the given dice notation; no Duality dice are rolled. |
| Damage roll | `[damage:DICE_NOTATION]` | Sends the notation as a damage roll. For a matching weapon notation, Proficiency scales the number of damage dice. |

`TRAIT` can be one of these keys: `agility`, `strength`, `finesse`, `instinct`, `presence`, `knowledge`, or `evasion`. Matching is case-insensitive. Trait and reaction rolls also accept the localized trait name.

## Examples

- `[general:1d20+3]` — a d20 roll with +3.
- `[general:2d6+1]` — two d6s plus 1.
- `[general:1d8|Enchanted Aid]` — one d8 with the label “Enchanted Aid”.
- `[trait:agility]` — a trait roll using the current Agility value.
- `[trait:strength:+1d6]` — a trait roll with an extra d6 and +1.
- `[trait:instinct|Perception]` — a trait roll labeled “Perception” in the list.
- `[reaction:evasion:1d6]` — a reaction roll using the current Evasion value plus 1d6.
- `[damage:2d8+2]` — a damage roll with 2d8+2.

## Additional Dice Notation and Advantage/Disadvantage

In Dice Mode, select **special dice notations** to show the additional dice notation field. Enter Dice+ notation, such as `+1d6` or `+2`, then make the selected roll. The extra notation is appended to the selected trait or damage roll; for weapon damage, it is added after the normal or critical damage notation. A selected general or damage custom roll can also be combined with a selected trait roll; its dice notation is added to that same trait roll. Select the Trait first, then the custom roll. Only one custom roll can be selected at a time. After the roll, the field is cleared and hidden. Press **Esc** to discard it before rolling.

With a trait selected, activate its selection control repeatedly to cycle between no modifier, **Advantage**, and **Disadvantage**. The selected state is applied to the trait roll and is separate from additional dice notation. You can cycle the same states for a custom trait roll using its selection control. Dice+ handles the actual dice evaluation.

## Proficiency on Damage Rolls

For a roll using the selected weapon damage die, the number of dice is multiplied by the current Proficiency value. For a weapon with `d8+2` and Proficiency 3, the roll is `3d8+2`. With `2d6+1` and Proficiency 3, it becomes `6d6+1`; the modifier remains unchanged. If Proficiency is below 1 or the notation does not match `dDIE` or `NUMBERdDIE`, this automatic scaling is not applied.

Inline `[damage:...]` rolls multiply the notation's number of dice by the active Proficiency pips, preserving the die size and modifier. For example, `[damage:2d8]` with Proficiency 2 rolls `4d8`; `[damage:d8+2]` with Proficiency 2 rolls `2d8+2`. If Proficiency is below 1 or the notation does not match the supported dice format, no automatic scaling is applied.

## Normal and Critical Damage Rolls

The weapon damage selection cycles through three states: unselected, normal, and critical. A normal roll uses the damage dice scaled by Proficiency, plus the entered modifier. A critical roll uses the same damage dice and adds a fixed bonus equal to their maximum possible total. For example, with `d8+2` and Proficiency 3, a normal roll is `3d8+2`; a critical roll is `3d8+2+24` (three d8s have a maximum total of 24). Any additional dice notation is appended to either version. Click the selected damage die again to switch between normal and critical; click once more to clear the selection.

All notation is sent to Dice+; Dice+ determines how it is evaluated.

---

# Grundsätzliche Bedienung

## Interface und Modi

Das Interface ist in Tabs gegliedert. Wechsle über die Tabs zwischen den Bereichen des Charakterbogens. Im **Edit Mode** kannst du Charakterdaten, Traits, Ausrüstung und Custom Rolls bearbeiten; Änderungen werden lokal gespeichert. Im **Dice Mode** sind die Eingabefelder gesperrt und die Wurf-Auswahl wird aktiviert.

Mit dem Modus-Schalter wechselst du zwischen **Edit** und **Dice**. Um Würfe auszuführen, aktiviere den Dice Mode; um Werte zu ändern oder Custom Rolls zu pflegen, kehre in den Edit Mode zurück. Im Dice Mode wählst du die gewünschte Trait-, Waffen- oder Custom-Roll-Auswahl und drückst **Roll**. Manche Bereiche, etwa die Seitenleiste, bieten ebenfalls eine Roll-Auswahl und eine Roll-Schaltfläche.

## Sprache auswählen und ändern

Beim ersten Start richtet sich die Sprache standardmäßig nach der Browsersprache: Deutsch wird verwendet, wenn die Browsersprache mit Deutsch beginnt; andernfalls ist Englisch die Standardsprache. Du kannst die Einstellung manuell überschreiben: Öffne **Settings** und wähle unter **Language** im Auswahlfeld **Deutsch** oder **English**. Die Auswahl wird lokal gespeichert und beim nächsten Öffnen wiederverwendet. Wenn die Übersetzung nicht geladen werden kann, wird auf Englisch zurückgegriffen.

# Funktionen

## Notes verwenden

Öffne den Tab **Notes**, um Notizen im Rich-Text-Editor zu schreiben und zu formatieren. Die Werkzeugleiste bietet Fett- und Kursivschrift, Listen, Überschriften, Zitate und Durchstreichungen. Änderungen werden lokal gespeichert.

Der Editor bleibt in beiden Modi verfügbar. Im **Editiermodus** werden Inline-Notationen als Text angezeigt, damit du sie eingeben und ändern kannst. Im **Würfelmodus** erscheinen unterstützte Notationen als interaktive Elemente; ein Klick auf einen Wurf sendet ihn an Dice+. Beim Zurückwechseln in den Editiermodus wird wieder der Notationstext angezeigt. Unterstützte Notationstypen sind `[trait:...]`, `[reaction:...]`, `[damage:...]`, `[general:...]`, `[pool:...]`, `[hope:...]`, `[stress:...]` und `[token:...]`.

## JSON-Dateien exportieren und importieren

Öffne in den Einstellungen den Bereich **JSON Import / Export**. Mit **Export JSON** lädst du eine Sicherung als `daggerheart-dashboard.json` herunter. Sie enthält den Charakterbogen, Domain-Karten und Charakter- sowie Klassenmerkmale; Charakterbilder sind nicht enthalten.

Mit **Import JSON** wählst du eine zuvor exportierte `.json`-Datei aus. Nach erfolgreicher Prüfung werden die enthaltenen Daten geladen und ersetzen die entsprechenden aktuellen Daten. Unterstützt werden vollständige Sicherungen sowie ältere JSON-Dateien, die nur den Charakterbogen enthalten. Importiere nur Dateien aus vertrauenswürdiger Quelle.

## Würfe auslösen und Duality/Reaction

Jede ausgewählte Experience kostet bei einem Trait-Wurf, der erfolgreich an Dice+ gesendet wird, 1 Hope. Mehrere ausgewählte Experiences kosten jeweils 1 Hope. Neue Experiences lassen sich nur auswählen, wenn genug Hope für alle aktiven Experiences verfügbar ist. Bei fehlgeschlagenen oder nicht gesendeten Würfen wird keine Hope ausgegeben.

Wechsle in den Dice Mode, wähle einen Trait, einen Waffen-Schadenswürfel oder einen gespeicherten Custom Roll aus und drücke **Roll**. Ein Trait lässt sich über seine Auswahl aktivieren; für Schaden wählst du den Schadenswürfel der Waffe. Für einen eigenen Wurf kannst du eine Custom-Notation auswählen oder das Feld für zusätzliche Würfelnotation verwenden. Der ausgewählte Wurf wird an Dice+ gesendet.

Der Schalter wechselt zwischen **Duality** und **Reaction**. Bei **Duality** wird ein Trait-Wurf mit zwei W12 ausgeführt, einem Hope- und einem Fear-Würfel, zusätzlich zum Trait-Wert und möglichen Modifikatoren. Bei **Reaction** wird kein Hope/Fear-Würfelpaar geworfen; stattdessen wird der Trait-Wert mit der jeweiligen Reaktionsnotation kombiniert. Allgemeine und Schadenswürfe verwenden ihre angegebene Würfelnotation; der Schalter bestimmt hier nicht selbst die Würfel.

# Dice Notation

## Eigene Custom Rolls

Für eigene Würfe im Charakterbogen werden Notationen in eckigen Klammern verwendet. Lege einen Custom Roll an, trage die Notation in das Notationsfeld ein und wähle ihn im Dice Mode aus. Der optionale Titel des Custom Rolls ist die Standard-Beschriftung; jeder Notationstyp kann nach `|` eine eigene Beschriftung erhalten, zum Beispiel `[general:1d8|Hilfe]`.

## Inline Dice Notation in Textfeldern

Inline Dice Notation ist in Beschreibungsfeldern möglich, die als formatierter Beschreibungstext angezeigt werden: bei Domain-Karten, Charakter- und Klassenmerkmalen, Beschreibungen von Fähigkeiten und Ausrüstung, sofern diese über den entsprechenden Beschreibungstext gerendert werden, sowie in den Notes. Der Rich-Text-Editor der Notes bleibt in beiden Modi erhalten; im Würfelmodus werden unterstützte Inline-Notationen als anklickbare Würfe gerendert, im Editiermodus als Text angezeigt. Schreibe die Notation direkt in eckigen Klammern in den Text. Gültige Inline-Typen sind `[trait:...]`, `[reaction:...]` und `[damage:...]`; sie werden in der Anzeige zu anklickbaren Wurf-Schaltflächen. `[general:...]` wird in Inline-Text als anklickbare Schaltfläche für einen allgemeinen Wurf angezeigt. Titel-, Zahlen- und einfache Namensfelder sind keine Inline-Notationsfelder.

Formatierte Beschreibungsfelder unterstützen Dice Pools mit `[pool:WÜRFELNOTATION|LABEL]`, zum Beispiel `[pool:1d10|d10]` oder `[pool:-1d8|Label]`. Im Editiermodus bleibt die Notation als Text sichtbar. Im Würfelmodus erscheint sie zwischen Steuerelementen zum Verringern und Erhöhen der Würfelanzahl. Angezeigt werden die Anzahl und direkt dahinter das Label, zum Beispiel `↤ 1d10 ↦` mit dem Label `d10` oder `↤ 2 Angriffe ↦` mit dem Label `Angriffe`. Die Anzahl kann nicht unter eins fallen; Vorzeichen, Würfelgröße, Modifikator und Beschriftung bleiben erhalten. Ein Klick auf die Anzeige würfelt die vollständige Notation einschließlich Würfelgröße und Modifikator über Dice+. Die gewählte Anzahl wird lokal gespeichert und nach einem Neuladen wiederhergestellt.

Domain-Kartenbeschreibungen unterstützen außerdem Inline-Ressourcenaktionen: `[hope:+N|LABEL]` oder `[hope:-N|LABEL]`, um Hope zu erhalten oder auszugeben, sowie `[stress:+N|LABEL]` oder `[stress:-N|LABEL]`, um Stress zu markieren oder zu entfernen (zum Beispiel `[hope:-1|Spend 1 Hope]`). `N` ist eine vorzeichenbehaftete Ganzzahl ungleich null. Im Würfelmodus wird die verfügbare Hope- beziehungsweise freie Stress-Anzahl in Klammern angezeigt. Aktionen, die die aktuellen Grenzen überschreiten würden, sind deaktiviert; es erscheint kein Bestätigungsdialog. Ein Klick auf eine mögliche Aktion aktualisiert und speichert den Charakterbogen.

Domain-Kartenbeschreibungen unterstützen außerdem Token-Tracker in der Form `[token:MAX:CURRENT|LABEL]`, zum Beispiel `[token:3:1|Spell Tokens]`. `MAX` legt die Anzahl der Pips fest; `CURRENT` bestimmt, wie viele davon aktiv sind (0 bis `MAX`). Das Label wird vor den Pips angezeigt. Ein Klick auf einen Pip setzt den aktiven Zähler auf dessen Nummer; ist genau ein Token aktiv, setzt ein Klick auf den ersten Pip den Zähler auf 0. Änderungen werden automatisch in der Beschreibung gespeichert und bleiben nach dem Neuladen der Seite erhalten. Das Label ist optional.

## Notationsformate

| Typ | Syntax | Wirkung |
|---|---|---|
| Allgemeiner Wurf | `[general:WÜRFELNOTATION]` oder `[general:WÜRFELNOTATION\|BESCHRIFTUNG]` | Sendet die Würfelnotation unverändert an Dice+; die optionale Beschriftung benennt den Wurf. |
| Trait-Wurf | `[trait:TRAIT]` oder `[trait:TRAIT:ZUSATZ]` | Verwendet den aktuellen Trait-Wert und – sofern aktiviert – die Dualitätswürfel. Der Zusatz wird an den Wurf angehängt. |
| Eigene Beschriftung für jeden Wurf | Ergänze `\|BESCHRIFTUNG` bei jeder Notation, zum Beispiel `[trait:TRAIT:ZUSATZ\|BESCHRIFTUNG]` oder `[damage:WÜRFELNOTATION\|BESCHRIFTUNG]`. | Verwendet die angegebene Beschriftung anstelle des Custom-Roll-Titels. |
| Reaktionswurf | `[reaction:TRAIT:WÜRFELNOTATION]` | Verwendet den aktuellen Wert des angegebenen Traits plus die angegebene Würfelnotation; keine Dualitätswürfel. |
| Schadenswurf | `[damage:WÜRFELNOTATION]` | Führt die Würfelnotation als Schadenswurf aus. Bei einer passenden Waffen-Notation skaliert die Waffenkunde die Anzahl der Schadenswürfel. |

`TRAIT` kann einer der Schlüssel `agility`, `strength`, `finesse`, `instinct`, `presence`, `knowledge` oder `evasion` sein. Die Schreibweise ist nicht von Groß-/Kleinschreibung abhängig. Trait- und Reaktionswürfe akzeptieren außerdem den lokalisierten Trait-Namen.

## Beispiele

- `[general:1d20+3]` – allgemeiner Wurf mit einem W20 und +3.
- `[general:2d6+1]` – zwei W6 und +1.
- `[trait:agility]` – Trait-Wurf mit dem aktuellen Agility-Wert.
- `[trait:strength:+1d6]` – Trait-Wurf mit zusätzlichem W6 und +1.
- `[trait:instinct|Wahrnehmung]` – Trait-Wurf, in der Liste als „Wahrnehmung“ beschriftet.
- `[reaction:evasion:1d6]` – Reaktionswurf mit dem aktuellen Evasion-Wert plus 1d6.
- `[damage:2d8+2]` – Schadenswurf mit 2d8+2.

## Zusätzliche Würfelnotation und Vorteil/Nachteil

Im Dice Mode kannst du über **special dice notations** das zusätzliche Würfelnotationsfeld einblenden. Gib dort eine Dice+-Notation ein, zum Beispiel `+1d6` oder `+2`, und löse den ausgewählten Wurf aus. Der Zusatz wird an den ausgewählten Trait- oder Schadenswurf angehängt; bei einem Waffen-Schadenswurf zusätzlich zur normalen oder kritischen Schadensnotation. Nach dem Wurf wird das Feld geleert und ausgeblendet. Mit **Esc** kannst du es vor dem Würfeln verwerfen.

Ein ausgewählter allgemeiner oder Schadens-Custom-Roll kann zusammen mit einem ausgewählten Trait-Wurf verwendet werden; seine Würfelnotation wird zum selben Trait-Wurf addiert. Wähle zuerst den Trait und dann den Custom Roll. Es kann jeweils nur ein Custom Roll ausgewählt sein.

Um einen Trait-Wurf mit **Advantage** oder **Disadvantage** auszuführen, wähle im Dice Mode den Trait und betätige seinen Auswahlknopf wiederholt: Der Zustand wechselt zwischen keinem Modifikator, Advantage und Disadvantage. Der aktuelle Zustand wird am Auswahlknopf angezeigt und beim Drücken von **Roll** auf den Trait-Wurf angewendet. Bei einem Custom Trait Roll funktioniert es genauso: Wähle den Custom Roll und betätige dessen Auswahlknopf, bis der gewünschte Zustand angezeigt wird.

Um **kritischen Schaden** zu würfeln, wähle im Dice Mode den Schadenswürfel der gewünschten Waffe. Klicke den Auswahlknopf, um den normalen Schadenswurf auszuwählen, und klicke ihn erneut, bis der kritische Zustand angezeigt wird. Drücke dann **Roll**. Der kritische Wurf umfasst die normalen, durch Waffenkunde skalierten Schadenswürfel sowie den zusätzlichen festen Bonus in Höhe ihrer maximalen Augensumme. Ein weiterer Klick auf den Schadenswürfel hebt die Auswahl auf. Der gewählte Zustand wird beim Trait-Wurf berücksichtigt und ist kein Ersatz für die zusätzliche Würfelnotation. Für Custom Trait Rolls lässt sich der Zustand ebenso über die Auswahl des Custom Rolls durchschalten. Die konkrete Auswertung der Würfel übernimmt Dice+.

## Waffenkunde bei Schadenswürfen

Bei einem Schadenswurf über den ausgewählten Waffen-Schadenswürfel wird die Würfelanzahl mit dem aktuellen Waffenkunde-Wert multipliziert. Bei einer Waffe mit `d8+2` und Waffenkunde 3 wird `3d8+2` gewürfelt. Bei `2d6+1` und Waffenkunde 3 ergibt sich `6d6+1`; der Zusatz bleibt unverändert. Ist die Waffenkunde kleiner als 1 oder passt die Notation nicht zum Format `dWÜRFEL` beziehungsweise `ANZAHLdWÜRFEL`, wird dieser Effekt nicht angewendet.

Inline-`[damage:...]`-Würfe multiplizieren die in der Notation angegebene Würfelanzahl mit den aktiven Waffenkunde-Pips; Würfelgröße und Modifikator bleiben erhalten. Beispiel: `[damage:2d8]` ergibt bei Waffenkunde 2 den Wurf `4d8`; `[damage:d8+2]` ergibt `2d8+2`. Ist die Waffenkunde kleiner als 1 oder entspricht die Notation nicht dem unterstützten Würfelformat, erfolgt keine automatische Skalierung.

## Normaler und kritischer Schadenswurf

Beim ausgewählten Waffen-Schadenswürfel durchläuft die Auswahl drei Zustände: nicht ausgewählt, normal und kritisch. Ein normaler Wurf verwendet die durch Waffenkunde skalierte Würfelanzahl samt eingetragenem Zusatz. Beim kritischen Wurf werden dieselben Schadenswürfel geworfen und zusätzlich ein fixer Bonus in Höhe ihrer maximalen Augensumme addiert. Beispiel: Bei `d8+2` und Waffenkunde 3 ist der normale Wurf `3d8+2`; kritisch `3d8+2+24` (drei W8 mit maximal 24). Eine zusätzlich eingegebene Würfelnotation wird bei beiden Varianten angehängt. Klicke den ausgewählten Schadenswürfel erneut, um zwischen normal und kritisch zu wechseln; ein weiterer Klick hebt die Auswahl auf.

Alle Notationen werden an Dice+ übermittelt; die genaue Auswertung der Würfelnotation hängt von Dice+ ab.
