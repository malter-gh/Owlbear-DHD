Die Anleitung auf Deutsch befindet sich unter dem englischen Text.

# Basic Usage

## Interface and Modes

The interface is organized into tabs. Use the tabs to move between sections of the character sheet. In **Edit Mode**, you can edit character details, traits, equipment, and custom rolls; changes are saved locally. In **Dice Mode**, input fields are locked and roll selection is enabled.

Use the mode switch to toggle between **Edit** and **Dice**. Turn on Dice Mode to roll; return to Edit Mode to change values or manage custom rolls. In Dice Mode, select a trait, weapon roll, or saved custom roll, then press **Roll**. Some areas, such as the sidebar, also provide roll selection and a Roll button.

## Selecting and Changing the Language

On first launch, the language defaults to the browser language: German is used if the browser language starts with German; otherwise, English is used. You can override this manually: open **Settings** and choose **Deutsch** or **English** from the **Language** selector. Your choice is saved locally and restored the next time you open the extension. If the translation cannot be loaded, the interface falls back to English.

# Features

## Exporting and Importing JSON Files

In Settings, open **JSON Import / Export**. Select **Export JSON** to download a backup named `daggerheart-dashboard.json`. It includes the character sheet, domain cards, and character and class features; character images are not included.

Select **Import JSON** and choose a previously exported `.json` file. After validation, the file's data is loaded and replaces the corresponding current data. Full backups and older JSON files containing only the character sheet are supported. Import files only from trusted sources.

## Rolling and the Duality/Reaction Switch

Switch to Dice Mode, select a trait, a weapon damage die, or a saved custom roll, and press **Roll**. Select a trait using its selection control; for damage, select the weapon's damage die. For a custom roll, select a saved custom notation or use the additional dice notation field. The selected roll is sent to Dice+.

The switch toggles between **Duality** and **Reaction**. In **Duality**, a trait roll uses two d12s—one Hope die and one Fear die—in addition to the trait value and any modifiers. In **Reaction**, no Hope/Fear pair is rolled; instead, the trait value is combined with the applicable reaction notation. General and damage rolls use their specified dice notation; the switch does not determine their dice.

# Dice Notation

## Custom Rolls

To create a custom roll, enter a notation in square brackets in the custom roll's notation field. Select it in Dice Mode to use it. The custom roll's optional title is its default label; for `trait` notation, you can specify a custom label inline.

## Inline Dice Notation in Text Fields

Inline dice notation can be used in description fields displayed as formatted text: domain cards, character and class features, and ability or equipment descriptions when rendered through the relevant description field. Write the notation in square brackets directly in the text. The supported inline types are `[trait:...]`, `[reaction:...]`, and `[damage:...]`; they appear as clickable roll buttons. `[general:...]` is not interpreted as a roll button in inline text. Titles, number fields, and simple name fields do not support inline notation.

## Notation Formats

| Type | Syntax | Effect |
|---|---|---|
| General roll | `[general:DICE_NOTATION]` | Sends the dice notation to Dice+ unchanged. |
| Trait roll | `[trait:TRAIT]` or `[trait:TRAIT:EXTRA]` | Uses the current trait value and, when enabled, the Duality dice. The extra notation is appended to the roll. |
| Trait roll with custom label | `[trait:TRAIT:EXTRA\|LABEL]` | Same as a trait roll, but uses a custom label for the roll. |
| Reaction roll | `[reaction:TRAIT:DICE_NOTATION]` | Uses the current value of the specified trait plus the given dice notation; no Duality dice are rolled. |
| Damage roll | `[damage:DICE_NOTATION]` | Sends the notation as a damage roll. For a matching weapon notation, Proficiency scales the number of damage dice. |

`TRAIT` can be one of these keys: `agility`, `strength`, `finesse`, `instinct`, `presence`, `knowledge`, or `evasion`. Matching is case-insensitive. Trait and reaction rolls also accept the localized trait name.

## Examples

- `[general:1d20+3]` — a d20 roll with +3.
- `[general:2d6+1]` — two d6s plus 1.
- `[trait:agility]` — a trait roll using the current Agility value.
- `[trait:strength:+1d6]` — a trait roll with an extra d6 and +1.
- `[trait:instinct|Perception]` — a trait roll labeled “Perception” in the list.
- `[reaction:evasion:1d6]` — a reaction roll using the current Evasion value plus 1d6.
- `[damage:2d8+2]` — a damage roll with 2d8+2.

## Additional Dice Notation and Advantage/Disadvantage

In Dice Mode, select **special dice notations** to show the additional dice notation field. Enter Dice+ notation, such as `+1d6` or `+2`, then make the selected roll. The extra notation is appended to the selected trait or damage roll; for weapon damage, it is added after the normal or critical damage notation. After the roll, the field is cleared and hidden. Press **Esc** to discard it before rolling.

With a trait selected, activate its selection control repeatedly to cycle between no modifier, **Advantage**, and **Disadvantage**. The selected state is applied to the trait roll and is separate from additional dice notation. You can cycle the same states for a custom trait roll using its selection control. Dice+ handles the actual dice evaluation.

## Proficiency on Damage Rolls

For a roll using the selected weapon damage die, the number of dice is multiplied by the current Proficiency value. For a weapon with `d8+2` and Proficiency 3, the roll is `3d8+2`. With `2d6+1` and Proficiency 3, it becomes `6d6+1`; the modifier remains unchanged. If Proficiency is below 1 or the notation does not match `dDIE` or `NUMBERdDIE`, this automatic scaling is not applied.

A custom `[damage:...]` roll is sent as free-form damage notation and is not automatically scaled by Proficiency.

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

## JSON-Dateien exportieren und importieren

Öffne in den Einstellungen den Bereich **JSON Import / Export**. Mit **Export JSON** lädst du eine Sicherung als `daggerheart-dashboard.json` herunter. Sie enthält den Charakterbogen, Domain-Karten und Charakter- sowie Klassenmerkmale; Charakterbilder sind nicht enthalten.

Mit **Import JSON** wählst du eine zuvor exportierte `.json`-Datei aus. Nach erfolgreicher Prüfung werden die enthaltenen Daten geladen und ersetzen die entsprechenden aktuellen Daten. Unterstützt werden vollständige Sicherungen sowie ältere JSON-Dateien, die nur den Charakterbogen enthalten. Importiere nur Dateien aus vertrauenswürdiger Quelle.

## Würfe auslösen und Duality/Reaction

Wechsle in den Dice Mode, wähle einen Trait, einen Waffen-Schadenswürfel oder einen gespeicherten Custom Roll aus und drücke **Roll**. Ein Trait lässt sich über seine Auswahl aktivieren; für Schaden wählst du den Schadenswürfel der Waffe. Für einen eigenen Wurf kannst du eine Custom-Notation auswählen oder das Feld für zusätzliche Würfelnotation verwenden. Der ausgewählte Wurf wird an Dice+ gesendet.

Der Schalter wechselt zwischen **Duality** und **Reaction**. Bei **Duality** wird ein Trait-Wurf mit zwei W12 ausgeführt, einem Hope- und einem Fear-Würfel, zusätzlich zum Trait-Wert und möglichen Modifikatoren. Bei **Reaction** wird kein Hope/Fear-Würfelpaar geworfen; stattdessen wird der Trait-Wert mit der jeweiligen Reaktionsnotation kombiniert. Allgemeine und Schadenswürfe verwenden ihre angegebene Würfelnotation; der Schalter bestimmt hier nicht selbst die Würfel.

# Dice Notation

## Eigene Custom Rolls

Für eigene Würfe im Charakterbogen werden Notationen in eckigen Klammern verwendet. Lege einen Custom Roll an, trage die Notation in das Notationsfeld ein und wähle ihn im Dice Mode aus. Der optionale Titel des Custom Rolls ist die Standard-Beschriftung; bei `trait` kann eine eigene Beschriftung direkt in der Notation angegeben werden.

## Inline Dice Notation in Textfeldern

Inline Dice Notation ist in Beschreibungsfeldern möglich, die als formatierter Beschreibungstext angezeigt werden: bei Domain-Karten, Charakter- und Klassenmerkmalen sowie Beschreibungen von Fähigkeiten und Ausrüstung, sofern diese über den entsprechenden Beschreibungstext gerendert werden. Schreibe die Notation direkt in eckigen Klammern in den Text. Gültige Inline-Typen sind `[trait:...]`, `[reaction:...]` und `[damage:...]`; sie werden in der Anzeige zu anklickbaren Wurf-Schaltflächen. `[general:...]` wird in Inline-Text nicht als Wurf-Schaltfläche interpretiert. Titel-, Zahlen- und einfache Namensfelder sind keine Inline-Notationsfelder.

## Notationsformate

| Typ | Syntax | Wirkung |
|---|---|---|
| Allgemeiner Wurf | `[general:WÜRFELNOTATION]` | Sendet die Würfelnotation unverändert an Dice+. |
| Trait-Wurf | `[trait:TRAIT]` oder `[trait:TRAIT:ZUSATZ]` | Verwendet den aktuellen Trait-Wert und – sofern aktiviert – die Dualitätswürfel. Der Zusatz wird an den Wurf angehängt. |
| Trait-Wurf mit eigener Beschriftung | `[trait:TRAIT:ZUSATZ\|BESCHRIFTUNG]` | Wie ein Trait-Wurf, aber mit eigener Beschriftung im Wurf. |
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

Bei einem ausgewählten Trait kannst du den Auswahlknopf wiederholt betätigen, um zwischen keinem Modifikator, **Advantage** (Vorteil) und **Disadvantage** (Nachteil) zu wechseln. Der gewählte Zustand wird beim Trait-Wurf berücksichtigt und ist kein Ersatz für die zusätzliche Würfelnotation. Für Custom Trait Rolls lässt sich der Zustand ebenso über die Auswahl des Custom Rolls durchschalten. Die konkrete Auswertung der Würfel übernimmt Dice+.

## Waffenkunde bei Schadenswürfen

Bei einem Schadenswurf über den ausgewählten Waffen-Schadenswürfel wird die Würfelanzahl mit dem aktuellen Waffenkunde-Wert multipliziert. Bei einer Waffe mit `d8+2` und Waffenkunde 3 wird `3d8+2` gewürfelt. Bei `2d6+1` und Waffenkunde 3 ergibt sich `6d6+1`; der Zusatz bleibt unverändert. Ist die Waffenkunde kleiner als 1 oder passt die Notation nicht zum Format `dWÜRFEL` beziehungsweise `ANZAHLdWÜRFEL`, wird dieser Effekt nicht angewendet.

Ein benutzerdefinierter `[damage:...]`-Wurf wird als freie Schadensnotation übermittelt und nicht automatisch anhand der Waffenkunde skaliert.

## Normaler und kritischer Schadenswurf

Beim ausgewählten Waffen-Schadenswürfel durchläuft die Auswahl drei Zustände: nicht ausgewählt, normal und kritisch. Ein normaler Wurf verwendet die durch Waffenkunde skalierte Würfelanzahl samt eingetragenem Zusatz. Beim kritischen Wurf werden dieselben Schadenswürfel geworfen und zusätzlich ein fixer Bonus in Höhe ihrer maximalen Augensumme addiert. Beispiel: Bei `d8+2` und Waffenkunde 3 ist der normale Wurf `3d8+2`; kritisch `3d8+2+24` (drei W8 mit maximal 24). Eine zusätzlich eingegebene Würfelnotation wird bei beiden Varianten angehängt. Klicke den ausgewählten Schadenswürfel erneut, um zwischen normal und kritisch zu wechseln; ein weiterer Klick hebt die Auswahl auf.

Alle Notationen werden an Dice+ übermittelt; die genaue Auswertung der Würfelnotation hängt von Dice+ ab.
