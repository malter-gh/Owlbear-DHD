import { initializeLocalization, t } from "./localization.js";

// Tab-Navigation
const tabs = document.querySelectorAll(".tab");
const pages = document.querySelectorAll(".page");

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((t) => t.classList.toggle("active", t === tab));
    pages.forEach((p) => p.classList.toggle("active", p.id === tab.dataset.tab));
    if (!lastRollSummary) updateRollDescription();
    window.scrollTo(0, 0);
  });
});

await initializeLocalization();
window.addEventListener("locale-changed", updateInventoryMode);

document.getElementById("settings-tab").addEventListener("click", () => {
  tabs.forEach((tab) => tab.classList.remove("active"));
  pages.forEach((page) => page.classList.toggle("active", page.id === "settings"));
  if (!lastRollSummary) updateRollDescription();
  window.scrollTo(0, 0);
});

const inventoryModeButton = document.getElementById("inventory-mode");
const traitRollButton = document.getElementById("trait-roll");
const sheetRollDescription = document.getElementById("sheet-roll-description");
let lastRollSummary = "";

function setSheetStatusTone(outcome) {
  document.documentElement.dataset.rollOutcome = outcome;
}
const fieldTooltip = document.createElement("div");
fieldTooltip.className = "field-tooltip";
fieldTooltip.setAttribute("role", "tooltip");
document.body.appendChild(fieldTooltip);
let fieldTooltipTimeout;
let activeTooltipTrigger = null;

function showFieldTooltip(trigger, text) {
  clearTimeout(fieldTooltipTimeout);
  activeTooltipTrigger = trigger;
  fieldTooltip.textContent = text;
  fieldTooltip.classList.add("visible");
  const bounds = trigger.getBoundingClientRect();
  const tooltipBounds = fieldTooltip.getBoundingClientRect();
  fieldTooltip.style.left = `${Math.max(8, Math.min(bounds.left, window.innerWidth - tooltipBounds.width - 8))}px`;
  fieldTooltip.style.top = `${Math.max(8, bounds.top - tooltipBounds.height - 6)}px`;
}

function hideFieldTooltip() {
  clearTimeout(fieldTooltipTimeout);
  fieldTooltip.classList.remove("visible");
  activeTooltipTrigger = null;
}

function getSelectedTrait() {
  return document.querySelector('.trait-toggle[aria-pressed="true"]')?.closest(".trait") ?? null;
}

function clearSelectedTrait(traitKey) {
  const trait = document.querySelector(`.trait h3[data-i18n="trait.${traitKey}"]`)?.closest(".trait");
  const toggle = trait?.querySelector(".trait-toggle");
  if (!toggle || toggle.getAttribute("aria-pressed") !== "true") return;
  toggle.setAttribute("aria-pressed", "false");
  toggle.setAttribute("data-roll-adjustment", "none");
  updateInventoryMode();
  saveSheet();
}

function updateTraitRollButton() {
  if (!traitRollButton) return;
  traitRollButton.disabled = inventoryModeButton.dataset.mode !== "active" || !getSelectedTrait();
}

function updateRollDescription() {
  if (!lastRollSummary) setSheetStatusTone("neutral");
  if (lastRollSummary) {
    sheetRollDescription.textContent = lastRollSummary;
    return;
  }
  if (inventoryModeButton.dataset.mode !== "active") {
    sheetRollDescription.textContent = "";
    return;
  }
  const trait = getSelectedTrait();
  if (!trait) {
    sheetRollDescription.textContent = "";
    return;
  }

  const traitKey = trait.querySelector("h3").dataset.i18n?.replace("trait.", "") || "evasion";
  const traitName = t(`traits.${traitKey}`);
  const traitValue = trait.querySelector('.trait-value input[type="number"]').value;
  const adjustment = trait.querySelector(".trait-toggle").getAttribute("data-roll-adjustment") || "none";
  const activeExperiences = Array.from(document.querySelectorAll('.experience-toggle[aria-pressed="true"]'))
    .map((toggle) => toggle.closest(".experience"));
  const experienceLabels = activeExperiences.map((row) => {
    const name = row.querySelector('input[type="text"]').value.trim() || t("fields.experience");
    const value = row.querySelector('input[type="number"]').value;
    return t("traits.experienceEntry", { name, value });
  });
  const variant = `${adjustment === "bonus" ? "Adv" : adjustment === "penalty" ? "Dis" : ""}${experienceLabels.length ? "Experience" : ""}`;
  const descKey = `traits.rollDescription${variant}`;
  sheetRollDescription.textContent = t(descKey, {
    name: traitName,
    value: traitValue,
    experiences: experienceLabels.join(t("traits.separator")),
  });
}

function updateExperienceToggles(isDiceMode = inventoryModeButton.dataset.mode === "active") {
  document.querySelectorAll(".experience-toggle").forEach((toggle) => {
    const row = toggle.closest(".experience");
    const selected = toggle.getAttribute("aria-pressed") === "true";
    const name = row.querySelector('input[type="text"]').value.trim() || t("fields.experience");
    toggle.disabled = !isDiceMode;
    toggle.classList.toggle("dicemode", isDiceMode);
    toggle.setAttribute("aria-label", t(selected ? "traits.experienceActive" : "traits.experiencePassive", { name }));
    toggle.title = t(selected ? "traits.experienceToggleDeactivate" : "traits.experienceToggleActivate", { name });
  });
}

function updateInventoryMode() {
  const isActive = inventoryModeButton.dataset.mode === "active";
  const modeKey = isActive ? "active" : "passive";
  inventoryModeButton.setAttribute("aria-pressed", String(isActive));
  inventoryModeButton.setAttribute("aria-label", t("mode.ariaLabel", { mode: t(`mode.${modeKey}`) }));
  inventoryModeButton.title = t("mode.title", { mode: t(`mode.${modeKey}`) });
  if (traitRollButton) traitRollButton.hidden = !isActive;
  document.getElementById("add-experience").hidden = isActive;
  document.querySelectorAll('input[type="number"]').forEach((input) => {
    input.readOnly = isActive;
    input.disabled = false;
    input.classList.toggle("dicemode", isActive);
    input.dataset.tooltip ||= "Test";
    input.removeAttribute("title");
    if (input.matches('[data-track-size="armor"], [data-track-size="hp"], [data-track-size="stress"]')) {
      input.min = input.dataset.trackSize === "armor" ? "0" : "1";
      input.max = "12";
      const fieldKey = `${input.dataset.trackSize}Maximum`;
      input.setAttribute("aria-label", t(`fields.${fieldKey}`));
      if (input.value !== "") {
        const value = Number(input.value);
        if (Number.isFinite(value)) {
          input.value = String(Math.min(12, Math.max(Number(input.min), value)));
        }
      }
    }
  });
  document.querySelectorAll('input[type="text"], .delete-experience, #add-experience').forEach((control) => {
    control.disabled = isActive;
    control.classList.toggle("dicemode", isActive);
  });
  document.querySelectorAll(".delete-experience").forEach((button) => {
    button.hidden = isActive;
  });
  document.querySelectorAll(".experience").forEach((row) => {
    row.classList.toggle("dicemode", isActive);
  });
  updateExperienceToggles(isActive);
  document.querySelectorAll(".track").forEach((track) => {
    track.classList.toggle("dicemode", isActive);
    const label = track.querySelector(":scope > span");
    if (!label) return;
    if (track.classList.contains("condition-section-track")) {
      label.textContent = t(isActive ? "labels.hpDice" : "labels.hp");
    } else {
      const trackName = track.querySelector(".track-size")?.dataset.trackSize;
      if (trackName === "hope") label.textContent = t("labels.count");
      else if (["armor", "hp", "stress"].includes(trackName)) label.textContent = t(`labels.${trackName}`);
    }
  });
  document.querySelectorAll(".trait").forEach((trait) => {
    const traitKey = trait.querySelector("h3").dataset.i18n?.replace("trait.", "") || "evasion";
    const traitName = t(`trait.${traitKey}`);
    const input = trait.querySelector(".trait-value input[type=\"number\"]") || trait.querySelector(':scope > input[type="number"]');
    if (input) {
      input.setAttribute("aria-label", t(isActive ? "traits.roll" : "traits.value", { name: traitName }));
      input.dataset.tooltip ||= "Test";
      input.title = input.dataset.tooltip;
    }

    const toggle = trait.querySelector(".trait-toggle");
    if (!toggle) return;
    const selected = toggle.getAttribute("aria-pressed") === "true";
    const adjustment = toggle.getAttribute("data-roll-adjustment") || "none";
    toggle.disabled = !isActive;
    toggle.classList.toggle("dicemode", isActive);
    toggle.classList.toggle("roll-bonus", isActive && selected && adjustment === "bonus");
    toggle.classList.toggle("roll-penalty", isActive && selected && adjustment === "penalty");
    const adjustmentLabel = adjustment === "bonus" ? t("traits.adjustmentBonus") : adjustment === "penalty" ? t("traits.adjustmentPenalty") : "";
    toggle.setAttribute("aria-label", selected
      ? t("traits.selected", { name: traitName, adjustment: adjustmentLabel })
      : t("traits.inactive", { name: traitName }));
    toggle.title = selected
      ? t("traits.selectWithAdjustment", { name: traitName, adjustment: adjustmentLabel })
      : t("traits.activate", { name: traitName });
  });
  updateTraitRollButton();
  updateRollDescription();
}

inventoryModeButton.addEventListener("click", () => {
  inventoryModeButton.dataset.mode = inventoryModeButton.dataset.mode === "active" ? "passive" : "active";
  updateInventoryMode();
  saveSheet();
});

updateInventoryMode();

document.addEventListener("click", (event) => {
  const trigger = event.target.closest("[data-tooltip]");
  if (!trigger) {
    if (activeTooltipTrigger) {
      activeTooltipTrigger.setAttribute("aria-expanded", "false");
      hideFieldTooltip();
    }
    return;
  }
  if (trigger instanceof HTMLInputElement && (!trigger.matches('input[type="number"]') || !trigger.classList.contains("dicemode"))) return;

  const isOpen = trigger.getAttribute("aria-expanded") === "true";
  document.querySelectorAll('[data-tooltip][aria-expanded="true"]').forEach((openTrigger) => {
    openTrigger.setAttribute("aria-expanded", "false");
  });
  if (isOpen) {
    hideFieldTooltip();
    return;
  }

  trigger.setAttribute("aria-expanded", "true");
  showFieldTooltip(trigger, trigger.dataset.tooltip);
});

window.addEventListener("scroll", () => {
  if (activeTooltipTrigger?.classList.contains("tooltip-trigger")) {
    activeTooltipTrigger.setAttribute("aria-expanded", "false");
  }
  hideFieldTooltip();
}, true);

const storageKey = "daggerheart-sheet-v1";
let restoringSheet = false;
const experiences = document.getElementById("experiences");

function getSheetData() {
  const fields = Array.from(document.querySelectorAll("main input:not(#experiences input):not([type=\"file\"]), main textarea")).map((field) => ({
    value: field.value,
    checked: field.checked,
  }));
  const tracks = Array.from(document.querySelectorAll(".pips")).map((track) => ({
    id: track.dataset.track || null,
    marked: Array.from(track.children).map((pip) => pip.classList.contains("on")),
  }));
  const traits = Array.from(document.querySelectorAll(".trait-toggle")).map((toggle) => ({
    id: toggle.closest(".trait").querySelector("h3").dataset.i18n?.replace("trait.", "") || null,
    selected: toggle.getAttribute("aria-pressed") === "true",
    adjustment: toggle.getAttribute("data-roll-adjustment") || "none",
  }));
  const experienceRows = Array.from(document.querySelectorAll("#experiences .experience")).map((row) => ({
    name: row.querySelector('input[type="text"]').value,
    value: row.querySelector('input[type="number"]').value,
  }));

  return {
    version: 1,
    fields,
    tracks,
    traits,
    experienceRows,
    mode: inventoryModeButton.dataset.mode,
  };
}

function saveSheet() {
  if (restoringSheet) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(getSheetData()));
  } catch (error) {
    console.warn("Could not save the character sheet locally.", error);
  }
}

function restoreSheet(data = null) {
  let saved = data;
  if (!saved) {
    try {
      saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    } catch (error) {
      console.warn("Could not read the locally saved character sheet.", error);
      return;
    }
  }
  if (!saved || typeof saved !== "object") return;

  restoringSheet = true;
  try {
    if (Array.isArray(saved.fields)) {
      const fields = document.querySelectorAll("main input:not(#experiences input):not(#import-json-file), main textarea");
      const firstField = fields[0];
      const isLegacyFieldArray = typeof saved.fields[0] === "string" || typeof saved.fields[0] === "number";
      if (isLegacyFieldArray && firstField) {
        firstField.value = saved.fields[0];
      } else {
        fields.forEach((field, index) => {
          const stored = saved.fields[index];
          if (!stored) return;
          if (field.type === "checkbox") {
            field.checked = Boolean(stored.checked);
          } else if (field.type !== "file") {
            field.value = typeof stored === "object" ? stored.value ?? field.value : stored;
          }
        });
      }
    }

    if (Array.isArray(saved.experienceRows)) {
      experiences.replaceChildren();
      saved.experienceRows.forEach(({ name = "", value = "0" }) => {
        const row = createExperienceRow();
        row.querySelector('input[type="text"]').value = name;
        row.querySelector('input[type="number"]').value = value;
        experiences.appendChild(row);
        bindExperienceRow(row);
      });
      updateExperienceToggles();
    }

    const traitsById = new Map((Array.isArray(saved.traits) ? saved.traits : [])
      .filter((trait) => trait && typeof trait.id === "string")
      .map((trait) => [trait.id, trait]));
    document.querySelectorAll(".trait-toggle").forEach((toggle, index) => {
      const traitId = toggle.closest(".trait").querySelector("h3").dataset.i18n?.replace("trait.", "");
      const savedTrait = traitsById.get(traitId) ?? saved.traits?.[index];
      toggle.setAttribute("aria-pressed", String(savedTrait?.selected === true));
      const adjustment = ["none", "bonus", "penalty"].includes(savedTrait?.adjustment)
        ? savedTrait.adjustment
        : "none";
      toggle.setAttribute("data-roll-adjustment", adjustment);
    });
    if (saved.mode === "active" || saved.mode === "passive") {
      inventoryModeButton.dataset.mode = saved.mode;
    }
    updateInventoryMode();

    if (Array.isArray(saved.tracks)) {
      const legacyTracks = saved.tracks.every((entry) => Array.isArray(entry));
      const legacyTrackCounts = legacyTracks ? saved.tracks : null;
      const savedTrackById = saved.tracks.filter((entry) => entry && typeof entry === "object" && !Array.isArray(entry) && entry.id).reduce((tracks, entry) => {
        tracks[entry.id] = entry;
        return tracks;
      }, {});
      document.querySelectorAll(".pips").forEach((track, index) => {
        const savedTrack = savedTrackById[track.dataset.track] ?? legacyTrackCounts?.[index] ?? saved.tracks[index];
        const marks = Array.isArray(savedTrack) ? savedTrack : savedTrack?.marked;
        if (!Array.isArray(marks)) return;
        Array.from(track.children).forEach((pip, pipIndex) => {
          pip.classList.toggle("on", Boolean(marks[pipIndex]));
          pip.setAttribute("aria-pressed", String(Boolean(marks[pipIndex])));
        });
      });
    }
  } finally {
    restoringSheet = false;
  }
}

traitRollButton?.addEventListener("click", () => {
  const trait = getSelectedTrait();
  if (!trait) return;
  const traitKey = trait.querySelector("h3").dataset.i18n?.replace("trait.", "") || "evasion";
  const traitName = t(`traits.${traitKey}`);
  const adjustment = trait.querySelector(".trait-toggle").getAttribute("data-roll-adjustment") || "none";
  const activeExperiences = Array.from(document.querySelectorAll('.experience-toggle[aria-pressed="true"]'))
    .map((toggle) => toggle.closest(".experience"));
  const experienceEntries = activeExperiences.map((row) => ({
    name: row.querySelector('input[type="text"]').value.trim() || t("fields.experience"),
    value: row.querySelector('input[type="number"]').value || "0",
  }));
  lastRollSummary = "";
  const rollDescription = [
    t("traits.selectWithValue", { name: traitName, value: trait.querySelector('.trait-value input[type="number"]').value }),
    adjustment === "bonus" ? t("traits.advantage") : adjustment === "penalty" ? t("traits.disadvantage") : "",
    ...experienceEntries.map((experience) => t("traits.experienceBonus", experience)),
  ].filter(Boolean).join(" ");
  traitRollButton.disabled = true;
  sheetRollDescription.textContent = rollDescription;
  document.dispatchEvent(new CustomEvent("daggerheart:trait-roll", {
    detail: {
      trait: traitKey,
      traitLabel: traitName,
      value: trait.querySelector('.trait-value input[type="number"]').value,
      adjustment,
      experienceEntries,
      description: rollDescription,
    },
  }));
  traitRollButton.focus();
});

function clearSelectedExperience() {
  document.querySelectorAll('.experience-toggle[aria-pressed="true"]').forEach((toggle) => {
    toggle.setAttribute("aria-pressed", "false");
  });
  updateExperienceToggles();
  saveSheet();
}

document.addEventListener("daggerheart:trait-roll-finished", (event) => {
  clearSelectedTrait(event.detail?.traitLabel || event.detail?.trait);
  clearSelectedExperience();
  if (event.detail?.summary) {
    lastRollSummary = event.detail.summary;
    sheetRollDescription.textContent = lastRollSummary;
    sheetRollDescription.title = lastRollSummary;
  } else {
    lastRollSummary = "";
    updateRollDescription();
  }
});

document.addEventListener("click", (event) => {
  const experienceToggle = event.target.closest(".experience-toggle");
  if (experienceToggle && !experienceToggle.disabled) {
    const isSelected = experienceToggle.getAttribute("aria-pressed") === "true";
    experienceToggle.setAttribute("aria-pressed", String(!isSelected));
    updateExperienceToggles();
    updateRollDescription();
    saveSheet();
    return;
  }

  const traitToggleToActivate = event.target.closest(".trait-toggle");
  if (traitToggleToActivate && !traitToggleToActivate.disabled) {
    const traitToggle = traitToggleToActivate;
    const traitName = traitToggle.closest(".trait").querySelector("h3").textContent;
    const isSelected = traitToggle.getAttribute("aria-pressed") === "true";
    let adjustment = traitToggle.getAttribute("data-roll-adjustment") || "none";

    if (!traitToggle.classList.contains("dicemode")) {
      traitToggle.setAttribute("aria-pressed", String(!isSelected));
      traitToggle.setAttribute("data-roll-adjustment", "none");
      updateInventoryMode();
      updateRollDescription();
      saveSheet();
      return;
    }

    if (!isSelected) {
      document.querySelectorAll('.trait-toggle[aria-pressed="true"]').forEach((selectedToggle) => {
        selectedToggle.setAttribute("aria-pressed", "false");
        selectedToggle.setAttribute("data-roll-adjustment", "none");
      });
      traitToggle.setAttribute("aria-pressed", "true");
      adjustment = "none";
    } else if (adjustment === "none") {
      adjustment = "bonus";
      traitToggle.setAttribute("aria-pressed", "true");
    } else if (adjustment === "bonus") {
      adjustment = "penalty";
      traitToggle.setAttribute("aria-pressed", "true");
    } else {
      adjustment = "none";
      traitToggle.setAttribute("aria-pressed", "false");
    }

    traitToggle.setAttribute("data-roll-adjustment", adjustment);
    updateInventoryMode();
    updateRollDescription();
    saveSheet();
  }
});

// Experiences: hinzufügen und löschen (mit Bestätigung)
function createExperienceRow() {
  const row = document.createElement("div");
  row.className = "experience";
  row.innerHTML = `
    <input type="text" placeholder="Experience" />
    <div class="experience-value">
      <input type="number" value="0" data-tooltip="Test" title="Test" />
      <button type="button" class="experience-toggle" aria-label="Experience passiv" aria-pressed="false" title="Experience aktivieren"></button>
    </div>
    <button type="button" class="delete-experience" title="Delete experience" aria-label="Delete experience">✕</button>
  `;
  const isActive = inventoryModeButton.dataset.mode === "active";
  row.querySelector(".delete-experience").hidden = isActive;
  row.querySelectorAll('input[type="text"], input[type="number"], .delete-experience').forEach((control) => {
    control.classList.toggle("dicemode", isActive);
    if (control.type === "number") {
      control.readOnly = isActive;
      control.disabled = false;
    } else {
      control.disabled = isActive;
    }
  });
  return row;
}

function bindExperienceRow(row) {
  row.querySelector(".delete-experience").addEventListener("click", () => {
    if (confirm("Delete this experience?")) {
      row.remove();
      saveSheet();
    }
  });
}

document.getElementById("add-experience").addEventListener("click", () => {
  if (inventoryModeButton.dataset.mode === "active") return;
  const row = createExperienceRow();
  experiences.appendChild(row);
  bindExperienceRow(row);
  row.querySelector('input[type="text"]').focus();
});

experiences.querySelectorAll(".experience").forEach((row) => {
  bindExperienceRow(row);
  const isActive = inventoryModeButton.dataset.mode === "active";
  row.querySelector(".delete-experience").hidden = isActive;
  row.querySelectorAll('input[type="text"], input[type="number"], .delete-experience').forEach((control) => {
    control.classList.toggle("dicemode", isActive);
    if (control.type === "number") {
      control.readOnly = isActive;
      control.disabled = false;
    } else {
      control.disabled = isActive;
    }
  });
});
updateExperienceToggles();

// Leisten: Kreisanzahl folgt dem eingetragenen Maximum; Kreise lassen sich abtragen.
function renderTrack(container, count) {
  const previousMarks = Array.from(container.children).map((pip) => pip.classList.contains("on"));
  const safeCount = Math.max(0, Math.min(100, Math.floor(Number(count) || 0)));
  container.replaceChildren();
  for (let i = 0; i < safeCount; i++) {
    const pip = document.createElement("button");
    pip.type = "button";
    pip.className = `pip${previousMarks[i] ? " on" : ""}`;
    pip.setAttribute("aria-label", `Mark ${i + 1}`);
    pip.setAttribute("aria-pressed", String(Boolean(previousMarks[i])));
    pip.addEventListener("click", () => {
      const markThrough = Array.from(container.children).indexOf(pip);
      const shouldMark = !pip.classList.contains("on");
      Array.from(container.children).forEach((trackPip, index) => {
        const isMarked = shouldMark ? index <= markThrough : index < markThrough;
        trackPip.classList.toggle("on", isMarked);
        trackPip.setAttribute("aria-pressed", String(isMarked));
      });
      saveSheet();
    });
    container.appendChild(pip);
  }
}

document.querySelectorAll(".pips").forEach((container) => {
  const track = container.dataset.track;
  const sizeInput = track && document.querySelector(`[data-track-size="${track}"]`);
  renderTrack(container, sizeInput ? sizeInput.value : container.dataset.count);
  sizeInput?.addEventListener("input", () => renderTrack(container, sizeInput.value));
});

restoreSheet();
document.addEventListener("input", (event) => {
  if (event.target.matches('#experiences input[type="text"]')) updateExperienceToggles();
  saveSheet();
});
document.addEventListener("change", saveSheet);
document.addEventListener("click", (event) => {
  if (event.target.closest(".pip, #add-experience")) saveSheet();
});
window.addEventListener("beforeunload", saveSheet);

document.getElementById("export-json").addEventListener("click", () => {
  saveSheet();
  const data = JSON.stringify(getSheetData(), null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "daggerheart-dashboard.json";
  link.click();
  URL.revokeObjectURL(url);
  document.getElementById("settings-status").textContent = "JSON export downloaded.";
});

document.getElementById("import-json").addEventListener("click", () => {
  document.getElementById("import-json-file").click();
});

document.getElementById("import-json-file").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  const status = document.getElementById("settings-status");
  try {
    const imported = JSON.parse(await file.text());
    const isCurrentFormat = imported && typeof imported === "object" && !Array.isArray(imported)
      && imported.version === 1
      && Array.isArray(imported.fields) && imported.fields.every((field) => field && typeof field === "object")
      && Array.isArray(imported.tracks) && imported.tracks.every((track) => track && typeof track === "object")
      && Array.isArray(imported.traits) && imported.traits.every((trait) => trait && typeof trait === "object")
      && Array.isArray(imported.experienceRows) && imported.experienceRows.every((row) => row && typeof row === "object")
      && ["active", "passive"].includes(imported.mode);
    if (!isCurrentFormat) throw new Error(t("errors.unsupportedJson"));
    restoreSheet(imported);
    saveSheet();
    status.textContent = "JSON imported successfully.";
  } catch (error) {
    status.textContent = `Import failed: ${error.message}`;
  } finally {
    event.target.value = "";
  }
});
