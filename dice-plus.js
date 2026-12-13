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

function getAvailableHope() {
  return document.querySelectorAll('.hope-pips .pip.on').length;
}

function markHopeSpent(count) {
  if (!count) return;
  const track = document.querySelector(".hope-pips");
  const remaining = Math.max(0, getAvailableHope() - count);
  Array.from(track?.children || []).forEach((pip, index) => {
    const marked = index < remaining;
    pip.classList.toggle("on", marked);
    pip.setAttribute("aria-pressed", String(marked));
  });
  document.dispatchEvent(new CustomEvent("daggerheart:experience-hope-spent", { detail: { count } }));
}

let currentStatusMessage = null;
let currentStatusTitle = null;
let currentResultMessage = null;
function translateStatus(key, values = {}) {
  const translatedValues = { ...values };
  ["label", "result"].forEach((field) => {
    if (translatedValues[`${field}Key`]) translatedValues[field] = t(translatedValues[`${field}Key`]);
    delete translatedValues[`${field}Key`];
  });
  return t(`status.${key}`, translatedValues);
}
function setStatus(key, values = {}) {
  currentStatusMessage = () => translateStatus(key, values);
  status.textContent = currentStatusMessage();
  return status.textContent;
}
function setStatusTitle(key, values = {}) {
  currentStatusTitle = () => translateStatus(key, values);
  sheetRollDescription.title = currentStatusTitle();
}
function setExternalStatusTitle(message) {
  currentStatusTitle = typeof message === "function" ? message : () => message;
  sheetRollDescription.title = currentStatusTitle();
}
function setResult(key, values = {}) {
  currentResultMessage = () => translateStatus(key, values);
  result.textContent = currentResultMessage();
}
function clearResult() {
  currentResultMessage = null;
  result.textContent = "";
}
window.addEventListener("locale-changed", () => {
  if (currentStatusMessage) status.textContent = currentStatusMessage();
  if (currentStatusTitle) sheetRollDescription.title = currentStatusTitle();
  if (currentResultMessage) result.textContent = currentResultMessage();
});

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
    delete document.getElementById("sidebar").dataset.rollOutcome;
    return;
  }

  root.dataset.rollOutcome = outcome;
  if (outcome === "hope" || outcome === "fear" || outcome === "critical") {
    document.getElementById("sidebar").dataset.rollOutcome = outcome;
  } else {
    delete document.getElementById("sidebar").dataset.rollOutcome;
  }
  rollOutcomeTimeoutId = setTimeout(() => {
    root.classList.add("roll-outcome-fading");
    rollOutcomeFadeTimeoutId = setTimeout(() => {
      delete root.dataset.rollOutcome;
      delete document.getElementById("sidebar").dataset.rollOutcome;
      root.classList.remove("roll-outcome-fading");
    }, 8000);
  }, 12000);
}

function setDicePlusReady(ready) {
  dicePlusReady = ready;
  rollButton.disabled = !ready;
  setStatus(ready ? "dicePlusReady" : "dicePlusUnavailable");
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
    if (roll.result?.totalValue == null) {
      setResult("rollWithoutResult");
    } else {
      setResult("resultValue", { value: roll.result.totalValue });
    }
    const statusValues = {
      label: pending.label || "",
      labelKey: pending.label ? "" : "status.dicePlusTestRollLabel",
      summary: roll.result?.rollSummary || "",
      result: roll.result?.totalValue ?? "",
    };
    const resultStatusKey = roll.result?.rollSummary
      ? pending.label ? "rollSummaryWithLabel" : "rollSummary"
      : roll.result?.totalValue != null
        ? pending.label ? "dicePlusRollResult" : "rollResult"
        : pending.label ? "dicePlusRollComplete" : "dicePlusTestRollComplete";
    setStatus(resultStatusKey, statusValues);
    const outcome = getDualityOutcome(roll.result);
    const rollSummary = roll.result?.totalValue == null
      ? t("status.resultReceived")
      : pending.damageSummary
        ? pending.damageSummary(roll.result)
        : `${roll.result.totalValue}${outcome}`;
    sheetRollDescription.textContent = rollSummary;
    if (roll.result?.totalValue == null) setExternalStatusTitle(() => t("status.resultReceived"));
    else if (pending.damageSummary) setExternalStatusTitle(() => pending.damageSummary(roll.result));
    else setStatusTitle("rollDescriptionSummary", {
      result: roll.result.totalValue,
      outcome: getDualityOutcome(roll.result),
    });
    setSheetStatusTone(outcome.includes("HOPE") ? "hope" : outcome.includes("FEAR") ? "fear" : outcome.includes("CRITICAL") ? "critical" : "neutral");
    if (roll.result?.totalValue != null && pending.hopeCost > 0) markHopeSpent(pending.hopeCost);
    document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", {
      detail: { trait: pending.trait, summary: rollSummary },
    }));
  });

  OBR.broadcast.onMessage(`${SOURCE}/roll-error`, (event) => {
    const error = event.data;
    const pending = pendingRolls.get(error?.rollId);
    if (!pending) return;

    if (error.error) {
      currentResultMessage = null;
      result.textContent = error.error;
    } else {
      setResult("dicePlusUnknownError");
    }
    if (error.warning) return;

    clearTimeout(pending.timeoutId);
    pendingRolls.delete(error.rollId);
    rollButton.disabled = !dicePlusReady || pendingRolls.size > 0;
    if (pending.label) setStatus("dicePlusRollFailedWithLabel", { label: pending.label });
    else setStatus("dicePlusTestRollFailed");
    const errorSummary = error.error || t(pending.label ? "status.dicePlusRollFailed" : "status.dicePlusTestRollFailed");
    setSheetStatusTone("neutral");
    sheetRollDescription.textContent = errorSummary;
    setExternalStatusTitle(errorSummary);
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
  setStatus(retryUntilReady ? "dicePlusWaiting" : "dicePlusChecking");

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
        console.warn("Dice+ is not ready yet; retrying the connection.", error);
      }

      if (attempt < attempts - 1) {
        setStatus("dicePlusWaitingAttempt", { attempt: attempt + 1, attempts });
        await new Promise((resolve) => setTimeout(resolve, 750));
      }
    }

    setDicePlusReady(false);
  } catch (error) {
    setDicePlusReady(false);
    setStatus("connectionFailed", { error: errorMessage(error) });
    console.error("Could not check Dice+ readiness:", error);
  } finally {
    checkingDicePlus = false;
    checkButton.disabled = false;
  }
}

async function sendRoll(diceNotation, label, showResults = false, description = label, trait = null, damageSummary = null, hopeCost = 0) {
  if (!player || !dicePlusReady) return false;

  rollButton.disabled = true;
  const rollId = `sheet-${crypto.randomUUID()}`;
  const timeoutId = setTimeout(() => {
    const pending = pendingRolls.get(rollId);
    if (!pendingRolls.delete(rollId)) return;
    rollButton.disabled = !dicePlusReady || pendingRolls.size > 0;
    setStatus(pending.label ? "rollTimedOut" : "rollTimedOutFallback", { label: pending.label || "" });
    sheetRollDescription.textContent = pending.description || pending.label || "";
    setStatusTitle(pending.label ? "rollTimedOut" : "rollTimedOutFallback", { label: pending.label || "" });
  }, 30000);
  pendingRolls.set(rollId, { timeoutId, label, description: description || label, trait, damageSummary, hopeCost });
  setStatus("rollInProgress", { label });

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
    setStatus("rollSendFailed", { error: errorMessage(error), label });
    sheetRollDescription.textContent = description || label;
    setStatusTitle("rollSendFailed", { error: errorMessage(error), label });
    console.error("Dice+ roll request failed:", error);
    return false;
  }
}

async function rollTestDie() {
  if (!player || !dicePlusReady || pendingRolls.size > 0) return;

  rollButton.disabled = true;
  clearResult();
  await sendRoll("1d12", "1d12 test roll");
}

async function rollTrait({ trait, value, adjustment = "none", experienceEntries = [], hopeCost = experienceEntries.length, duality = true, extraNotation = "", description = trait }) {
  if (!player || !dicePlusReady) {
    const message = setStatus("dicePlusNotReady");
    setStatusTitle("dicePlusNotReady");
    try {
      await OBR.notification.show(message, "WARNING");
    } finally {
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { trait } }));
    }
    return;
  }
  if (hopeCost > getAvailableHope()) {
    setStatus("notEnoughHopeForExperiences");
    setStatusTitle("notEnoughHopeForExperiences");
    document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { trait } }));
    return;
  }
  if (pendingRolls.size > 0) {
    setStatus("waitForCurrentRoll");
    setStatusTitle("waitForCurrentRoll");
    try {
      await OBR.notification.show(t("status.waitForCurrentRoll"), "WARNING");
    } finally {
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { trait } }));
    }
    return;
  }

  const modifier = Number(value);
  const experienceModifiers = experienceEntries.map((experience) => Number(experience.value));
  if (!Number.isSafeInteger(modifier) || experienceModifiers.some((experienceValue) => !Number.isSafeInteger(experienceValue))) {
    setStatus("invalidRollValues", { trait });
    setStatusTitle("invalidRollValues", { trait });
    document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { trait } }));
    return;
  }

  try {
    if (!["none", "bonus", "penalty"].includes(adjustment)) adjustment = "none";
    const adjustmentNotation = adjustment === "bonus" ? "+1d6" : adjustment === "penalty" ? "-1d6" : "";
    const experienceNotation = experienceModifiers.map((experienceValue) => `${experienceValue >= 0 ? "+" : ""}${experienceValue}`).join("");
    const experienceNames = experienceEntries.map((experience) => experience.name).filter(Boolean);
    const rollLabel = experienceNames.length ? `${trait} · ${experienceNames.join(", ")}` : trait;
    clearResult();
    const baseNotation = duality ? `1d12{Hope}+1d12{Fear}+${modifier}${experienceNotation}${adjustmentNotation}` : `2d12+${modifier}${experienceNotation}${adjustmentNotation}`;
    const diceNotation = extraNotation ? `${baseNotation}+${extraNotation}` : baseNotation;
    if (hopeCost > getAvailableHope()) {
      setStatus("notEnoughHopeForExperiences");
      setStatusTitle("notEnoughHopeForExperiences");
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { trait } }));
      return;
    }
    const rollSent = await sendRoll(diceNotation, rollLabel, true, description, trait, null, hopeCost);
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
      const message = setStatus(!dicePlusReady ? "dicePlusNotReady" : "waitForCurrentRoll");
      setStatusTitle(!dicePlusReady ? "dicePlusNotReady" : "waitForCurrentRoll");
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
      const traitValue = Number(input.value);
      diceNotation = `2d12${traitValue >= 0 ? "+" : ""}${traitValue}${notation ? (/^[+-]/.test(notation) ? "" : "+") + notation : ""}`;
      rollTraitName = t(`trait.${trait}`);
    }
    clearResult();
    const sent = await sendRoll(diceNotation, label || (kind === "damage" ? "Damage" : kind === "reaction" ? "Reaction" : rollTraitName), true, label || diceNotation, rollTraitName);
    if (!sent) console.warn("Could not send action roll:", status.textContent);
  }).catch((error) => {
    setStatus("rollFailedWithError", { error: errorMessage(error) });
    setStatusTitle("rollFailedWithError", { error: errorMessage(error) });
    console.error("Roll failed:", error);
  });
});

document.addEventListener("daggerheart:custom-roll", (event) => {
  const { notation, label } = event.detail || {};
  traitRollQueue = traitRollQueue.then(async () => {
    if (!player || !dicePlusReady || pendingRolls.size > 0) {
      const message = setStatus(!dicePlusReady ? "dicePlusNotReady" : "waitForCurrentRoll");
      setStatusTitle(!dicePlusReady ? "dicePlusNotReady" : "waitForCurrentRoll");
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { summary: message } }));
      return;
    }
    const sent = await sendRoll(notation, label, true, label);
    if (!sent) document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { summary: status.textContent } }));
  }).catch((error) => {
    setStatus("rollFailedWithError", { error: errorMessage(error) });
    document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { summary: status.textContent } }));
    console.error("Roll failed:", error);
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
      const message = setStatus(!dicePlusReady ? "dicePlusNotReady" : "waitForCurrentRoll");
      setStatusTitle(!dicePlusReady ? "dicePlusNotReady" : "waitForCurrentRoll");
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { summary: message } }));
      return;
    }
    const sent = await sendRoll(notation, label, true, label, null, damageSummary);
    if (!sent) {
      document.dispatchEvent(new CustomEvent("daggerheart:trait-roll-finished", { detail: { summary: status.textContent } }));
    }
  }).catch((error) => {
    setStatus("damageRollFailed", { error: errorMessage(error) });
    console.error("Damage roll failed:", error);
  });
});

document.addEventListener("daggerheart:trait-roll", (event) => {
  traitRollQueue = traitRollQueue.then(() => rollTrait(event.detail)).catch((error) => {
    setStatus("traitRollFailed", { error: errorMessage(error) });
    setStatusTitle("traitRollFailed", { error: errorMessage(error) });
    console.error("Trait-Roll failed:", error);
  });
});

checkButton.addEventListener("click", updateDicePlusStatus);
rollButton.addEventListener("click", rollTestDie);

setStatus("obrConnecting");
setStatusTitle("dicePlusConnecting");

OBR.onReady(async () => {
  setStatus("obrReadingPlayer");
  setStatusTitle("dicePlusChecking");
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
    setStatus("obrPlayerFailed", { error: errorMessage(error) });
    console.error("Could not read OBR player information:", error);
  }
});
