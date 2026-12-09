import OBR from "@owlbear-rodeo/sdk";
import { t } from "./localization.js";

const SOURCE = "daggerheart-dashboard";
const READY_CHANNEL = "dice-plus/isReady";
const ROLL_CHANNEL = "dice-plus/roll-request";
const status = document.getElementById("dice-plus-status");
const sheetRollDescription = document.getElementById("sheet-roll-description");
const checkButton = document.getElementById("dice-plus-check");
const rollButton = document.getElementById("dice-plus-test-roll");
const result = document.getElementById("dice-plus-result");
const pendingRolls = new Map();
let traitRollQueue = Promise.resolve();
let player;
let dicePlusReady = false;
let checkingDicePlus = false;
let rollOutcomeTimeoutId;
let rollOutcomeFadeTimeoutId;

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function getDualityOutcome(result) {
  const groups = Array.isArray(result?.groups) ? result.groups : [];
  const getValue = (name) => {
    const group = groups.find((entry) => entry.diceModel?.trim().toLowerCase() === name);
    if (!group) return null;
    const die = group.dice?.find((entry) => entry.kept !== false) ?? group.dice?.[0];
    const value = die?.value ?? group.total;
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };
  const hope = getValue("hope");
  const fear = getValue("fear");
  if (hope === null || fear === null) return "";
  if (hope > fear) return t("roll.withHope");
  if (hope < fear) return t("roll.withFear");
  return t("roll.criticalSuccess");
}

function setSheetStatusTone(outcome) {
  clearTimeout(rollOutcomeTimeoutId);
  clearTimeout(rollOutcomeFadeTimeoutId);
  const root = document.documentElement;
  root.classList.remove("roll-outcome-fading");
  if (outcome === "neutral") {
    delete root.dataset.rollOutcome;
    return;
  }

  root.dataset.rollOutcome = outcome;
  rollOutcomeTimeoutId = setTimeout(() => {
    root.classList.add("roll-outcome-fading");
    rollOutcomeFadeTimeoutId = setTimeout(() => {
      delete root.dataset.rollOutcome;
      root.classList.remove("roll-outcome-fading");
    }, 8000);
  }, 12000);
}

function setDicePlusReady(ready) {
  dicePlusReady = ready;
  rollButton.disabled = !ready;
  status.textContent = ready
    ? "Dice+ ist im selben Owlbear-Rodeo-Raum bereit."
    : "Dice+ wurde nicht gefunden. Aktiviere Dice+ im selben Raum und prüfe erneut.";
}

function checkDicePlus(timeoutMs = 1500) {
  const requestId = crypto.randomUUID();

  return new Promise((resolve, reject) => {
    let finished = false;
    let unsubscribe = () => {};
    const finish = (ready) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeoutId);
      unsubscribe();
      resolve(ready);
    };
    const timeoutId = setTimeout(() => finish(false), timeoutMs);

    unsubscribe = OBR.broadcast.onMessage(READY_CHANNEL, (event) => {
      if (event.data?.requestId === requestId && event.data.ready === true) finish(true);
    });

    OBR.broadcast.sendMessage(READY_CHANNEL, { requestId, timestamp: Date.now() }, { destination: "ALL" })
      .catch((error) => {
        if (finished) return;
        finished = true;
        clearTimeout(timeoutId);
        unsubscribe();
        reject(error);
      });
  });
}

function listenForRolls() {
  OBR.broadcast.onMessage(`${SOURCE}/roll-result`, (event) => {
    const roll = event.data;
    const pending = pendingRolls.get(roll?.rollId);
    if (!pending) return;

    clearTimeout(pending.timeoutId);
    pendingRolls.delete(roll.rollId);
    rollButton.disabled = !dicePlusReady || pendingRolls.size > 0;
    result.textContent = roll.result?.totalValue == null
      ? "Wurf empfangen, aber ohne Ergebniswert."
      : `Ergebnis: ${roll.result.totalValue}`;
    status.textContent = pending.label
      ? `${pending.label}: ${roll.result?.rollSummary || roll.result?.totalValue || "Wurf abgeschlossen."}`
      : roll.result?.rollSummary || "Dice+ hat den Testwurf abgeschlossen.";
    const outcome = getDualityOutcome(roll.result);
    const rollSummary = roll.result?.totalValue == null
      ? "Ergebnis empfangen"
      : pending.damageSummary
        ? pending.damageSummary(roll.result)
        : `${roll.result.totalValue}${outcome}`;
    sheetRollDescription.textContent = rollSummary;
    sheetRollDescription.title = rollSummary;
    setSheetStatusTone(outcome.includes("HOPE") ? "hope" : outcome.includes("FEAR") ? "fear" : outcome.includes("CRITICAL") ? "critical" : "neutral");
    document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", {
      detail: { trait: pending.trait, summary: rollSummary },
    }));
  });

  OBR.broadcast.onMessage(`${SOURCE}/roll-error`, (event) => {
    const error = event.data;
    const pending = pendingRolls.get(error?.rollId);
    if (!pending) return;

    result.textContent = error.error || "Dice+ meldete einen unbekannten Fehler.";
    if (error.warning) return;

    clearTimeout(pending.timeoutId);
    pendingRolls.delete(error.rollId);
    rollButton.disabled = !dicePlusReady || pendingRolls.size > 0;
    status.textContent = pending.label
      ? `${pending.label}: Dice+ konnte den Wurf nicht ausführen.`
      : "Dice+ konnte den Testwurf nicht ausführen.";
    const errorSummary = error.error || "Wurf fehlgeschlagen";
    setSheetStatusTone("neutral");
    sheetRollDescription.textContent = errorSummary;
    sheetRollDescription.title = errorSummary;
    document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", {
      detail: { trait: pending.trait, summary: errorSummary },
    }));
  });
}

async function updateDicePlusStatus({ retryUntilReady = false } = {}) {
  if (!player || checkingDicePlus) return;
  checkingDicePlus = true;
  checkButton.disabled = true;
  rollButton.disabled = true;
  status.textContent = retryUntilReady
    ? "Warte auf Dice+ im Raum …"
    : "Prüfe, ob Dice+ im Raum bereit ist …";

  const attempts = retryUntilReady ? 8 : 1;
  try {
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        if (await checkDicePlus(2000)) {
          setDicePlusReady(true);
          return;
        }
      } catch (error) {
        if (attempt === attempts - 1) throw error;
        console.warn("Dice+ ist noch nicht bereit; versuche die Verbindung erneut.", error);
      }

      if (attempt < attempts - 1) {
        status.textContent = `Warte auf Dice+ im Raum … (${attempt + 1}/${attempts})`;
        await new Promise((resolve) => setTimeout(resolve, 750));
      }
    }

    setDicePlusReady(false);
  } catch (error) {
    setDicePlusReady(false);
    status.textContent = `Dice+-Verbindung fehlgeschlagen: ${errorMessage(error)}`;
    console.error("Dice+-Bereitschaft konnte nicht geprüft werden:", error);
  } finally {
    checkingDicePlus = false;
    checkButton.disabled = false;
  }
}

async function sendRoll(diceNotation, label, showResults = false, description = label, trait = null, damageSummary = null) {
  if (!player || !dicePlusReady) return false;

  rollButton.disabled = true;
  const rollId = `sheet-${crypto.randomUUID()}`;
  const timeoutId = setTimeout(() => {
    const pending = pendingRolls.get(rollId);
    if (!pendingRolls.delete(rollId)) return;
    rollButton.disabled = !dicePlusReady || pendingRolls.size > 0;
    status.textContent = `${pending.label || "Dice+-Wurf"}: Zeitüberschreitung. Prüfe die Verbindung und versuche es erneut.`;
    sheetRollDescription.textContent = pending.description || pending.label || "";
    sheetRollDescription.title = status.textContent;
  }, 30000);
  pendingRolls.set(rollId, { timeoutId, label, description: description || label, trait, damageSummary });
  status.textContent = `${label} wird über Dice+ gewürfelt …`;

  try {
    await OBR.broadcast.sendMessage(ROLL_CHANNEL, {
      rollId,
      playerId: player.id,
      playerName: player.name,
      rollTarget: "everyone",
      diceNotation,
      showResults,
      timestamp: Date.now(),
      source: SOURCE,
    }, { destination: "ALL" });
    return true;
  } catch (error) {
    clearTimeout(timeoutId);
    pendingRolls.delete(rollId);
    rollButton.disabled = !dicePlusReady || pendingRolls.size > 0;
    status.textContent = `${label}: Der Würfelwurf konnte nicht an Dice+ gesendet werden: ${errorMessage(error)}`;
    sheetRollDescription.textContent = description || label;
    sheetRollDescription.title = status.textContent;
    console.error("Dice+-Wurfanfrage fehlgeschlagen:", error);
    return false;
  }
}

async function rollTestDie() {
  if (!player || !dicePlusReady || pendingRolls.size > 0) return;

  rollButton.disabled = true;
  result.textContent = "";
  await sendRoll("1d12", "1d12-Testwurf");
}

async function rollTrait({ trait, value, adjustment = "none", experienceEntries = [], duality = true, extraNotation = "", description = trait }) {
  if (!player || !dicePlusReady) {
    const message = `${trait}: Dice+ ist nicht bereit. Öffne Settings und prüfe die Verbindung.`;
    status.textContent = message;
    sheetRollDescription.title = message;
    try {
      await OBR.notification.show(message, "WARNING");
    } finally {
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { trait } }));
    }
    return;
  }
  if (pendingRolls.size > 0) {
    status.textContent = "Bitte warte, bis der aktuelle Dice+-Wurf abgeschlossen ist.";
    sheetRollDescription.title = status.textContent;
    try {
      await OBR.notification.show(status.textContent, "WARNING");
    } finally {
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { trait } }));
    }
    return;
  }

  const modifier = Number(value);
  const experienceModifiers = experienceEntries.map((experience) => Number(experience.value));
  if (!Number.isSafeInteger(modifier) || experienceModifiers.some((experienceValue) => !Number.isSafeInteger(experienceValue))) {
    status.textContent = `${trait}: Trait- oder Experience-Wert ist keine gültige Zahl.`;
    sheetRollDescription.title = status.textContent;
    document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { trait } }));
    return;
  }

  try {
    if (!["none", "bonus", "penalty"].includes(adjustment)) adjustment = "none";
    const adjustmentNotation = adjustment === "bonus" ? "+1d6" : adjustment === "penalty" ? "-1d6" : "";
    const experienceNotation = experienceModifiers.map((experienceValue) => `${experienceValue >= 0 ? "+" : ""}${experienceValue}`).join("");
    const experienceNames = experienceEntries.map((experience) => experience.name).filter(Boolean);
    const rollLabel = experienceNames.length ? `${trait} · ${experienceNames.join(", ")}` : trait;
    result.textContent = "";
    const baseNotation = duality ? `1d12{Hope}+1d12{Fear}+${modifier}${experienceNotation}${adjustmentNotation}` : `2d12+${modifier}${experienceNotation}${adjustmentNotation}`;
    const diceNotation = extraNotation ? `${baseNotation}+${extraNotation}` : baseNotation;
    const rollSent = await sendRoll(diceNotation, rollLabel, true, description, trait);
    if (!rollSent) {
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", {
        detail: { trait, summary: status.textContent },
      }));
    }
  } finally {
    document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { trait } }));
  }
}

document.addEventListener("daggerheart:action-roll", (event) => {
  const { kind, trait, notation, label, duality = true, adjustment } = event.detail || {};
  traitRollQueue = traitRollQueue.then(async () => {
    if (!player || !dicePlusReady || pendingRolls.size > 0) {
      const message = !dicePlusReady ? "Dice+ ist nicht bereit." : "Bitte warte, bis der aktuelle Wurf abgeschlossen ist.";
      status.textContent = message;
      sheetRollDescription.title = message;
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { summary: message } }));
      return;
    }
    let diceNotation = notation;
    let rollTraitName = null;
    if (kind === "trait") {
      const traitLabel = t(`trait.${trait}`);
      const traitBlock = document.querySelector(`.trait h3[data-i18n="trait.${trait}"]`)?.closest(".trait");
      const input = traitBlock?.querySelector('input[type="number"]');
      if (!input) throw new Error(`Trait value not found: ${trait}`);
      const traitAdjustment = adjustment ?? traitBlock?.querySelector(".trait-toggle")?.dataset.rollAdjustment ?? "none";
      const adjustmentNotation = traitAdjustment === "bonus" ? "+1d6" : traitAdjustment === "penalty" ? "-1d6" : "";
      const activeExperiences = Array.from(document.querySelectorAll('.experience-toggle[aria-pressed="true"]'))
        .map((toggle) => toggle.closest(".experience"))
        .filter(Boolean)
        .map((row) => Number(row.querySelector('input[type="number"]')?.value || 0));
      const experienceNotation = activeExperiences.map((value) => `${value >= 0 ? "+" : ""}${value}`).join("");
      const baseRoll = duality ? `1d12{Hope}+1d12{Fear}` : "2d12";
      diceNotation = `${baseRoll}+${input.value}${experienceNotation}${adjustmentNotation}${notation ? (/^[+-]/.test(notation) ? "" : "+") + notation : ""}`;
      rollTraitName = traitLabel;
    } else if (kind === "reaction") {
      const traitBlock = document.querySelector(`.trait h3[data-i18n="trait.${trait}"]`)?.closest(".trait");
      const input = traitBlock?.querySelector('input[type="number"]');
      if (!input) throw new Error(`Trait value not found: ${trait}`);
      diceNotation = `${input.value}${notation ? (/^[+-]/.test(notation) ? "" : "+") + notation : ""}`;
      rollTraitName = t(`trait.${trait}`);
    }
    result.textContent = "";
    const sent = await sendRoll(diceNotation, label || (kind === "damage" ? "Damage" : kind === "reaction" ? "Reaction" : rollTraitName), true, label || diceNotation, rollTraitName);
    if (!sent) console.warn("Aktionswurf konnte nicht gesendet werden:", status.textContent);
  }).catch((error) => {
    status.textContent = `Wurf fehlgeschlagen: ${errorMessage(error)}`;
    sheetRollDescription.title = status.textContent;
    console.error("Wurf fehlgeschlagen:", error);
  });
});

document.addEventListener("daggerheart:custom-roll", (event) => {
  const { notation, label } = event.detail || {};
  traitRollQueue = traitRollQueue.then(async () => {
    if (!player || !dicePlusReady || pendingRolls.size > 0) {
      const message = !dicePlusReady ? "Dice+ ist nicht bereit." : "Bitte warte, bis der aktuelle Wurf abgeschlossen ist.";
      status.textContent = message;
      sheetRollDescription.title = message;
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { summary: message } }));
      return;
    }
    const sent = await sendRoll(notation, label, true, label);
    if (!sent) document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { summary: status.textContent } }));
  }).catch((error) => {
    status.textContent = `Wurf fehlgeschlagen: ${errorMessage(error)}`;
    document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { summary: status.textContent } }));
    console.error("Wurf fehlgeschlagen:", error);
  });
});

document.addEventListener("daggerheart:damage-roll", (event) => {
  const { notation, label, weaponName, damageTypeLabel, critical } = event.detail || {};
  const damageSummary = rollResult => t("equipment.damageResult", {
    weapon: weaponName,
    result: rollResult.totalValue,
    type: damageTypeLabel,
    critical: critical ? t("equipment.criticalDamage") : "",
  });
  traitRollQueue = traitRollQueue.then(async () => {
    if (!player || !dicePlusReady || pendingRolls.size > 0) {
      const message = !dicePlusReady ? "Dice+ ist nicht bereit." : "Bitte warte, bis der aktuelle Wurf abgeschlossen ist.";
      status.textContent = message;
      sheetRollDescription.title = message;
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { summary: message } }));
      return;
    }
    const sent = await sendRoll(notation, label, true, label, null, damageSummary);
    if (!sent) {
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { summary: status.textContent } }));
    }
  }).catch((error) => {
    status.textContent = `Schadenswurf fehlgeschlagen: ${errorMessage(error)}`;
    console.error("Schadenswurf fehlgeschlagen:", error);
  });
});

document.addEventListener("daggerheart:trait-roll", (event) => {
  traitRollQueue = traitRollQueue.then(() => rollTrait(event.detail)).catch((error) => {
    status.textContent = `Trait-Wurf fehlgeschlagen: ${errorMessage(error)}`;
    sheetRollDescription.title = status.textContent;
    console.error("Trait-Wurf fehlgeschlagen:", error);
  });
});

checkButton.addEventListener("click", updateDicePlusStatus);
rollButton.addEventListener("click", rollTestDie);

status.textContent = "Verbinde mit Owlbear Rodeo …";
sheetRollDescription.title = "Dice+ wird verbunden …";

OBR.onReady(async () => {
  status.textContent = "OBR verbunden. Lese Spielerinformationen …";
  sheetRollDescription.title = "OBR verbunden; Dice+ wird geprüft …";
  listenForRolls();

  try {
    const [playerId, playerName] = await Promise.all([
      OBR.player.getId(),
      OBR.player.getName(),
    ]);
    player = { id: playerId, name: playerName };
    checkButton.disabled = false;
    await updateDicePlusStatus({ retryUntilReady: true });
  } catch (error) {
    status.textContent = `OBR-Spielerdaten konnten nicht gelesen werden: ${errorMessage(error)}`;
    console.error("OBR-Spielerdaten konnten nicht gelesen werden:", error);
  }
});
