import { initializeLocalization, t } from "./localization.js";
import OBR from "@owlbear-rodeo/sdk";

const isLocalTest = window.self === window.top;
const roomId = isLocalTest
  ? "local-test"
  : await new Promise((resolve) => OBR.onReady(() => resolve(OBR.room.id)));
const characterImageStorageKey = roomStorageKey("daggerheart-dashboard-character-image-v1");
const notesStorageKey = roomStorageKey("daggerheart-dashboard-notes-v1");
const extensionStoragePrefix = "daggerheart-dashboard";
function roomStorageKey(key) {
  if (typeof roomId !== "string" || !roomId.trim()) {
    throw new Error("Owlbear room ID is unavailable; room-specific data was not saved.");
  }
  return `${key}:${encodeURIComponent(roomId.trim())}`;
}

function createLocalizedError(key, values = {}) {
  const error = new Error(key);
  error.localizationKey = key;
  error.localizationValues = values;
  return error;
}

function getLocalizedErrorMessage(error, fallbackKey) {
  if (!error?.localizationKey) return error?.message || t(fallbackKey);
  const values = { ...error.localizationValues };
  Object.entries(values).forEach(([name, value]) => {
    if (!name.endsWith("Key")) return;
    values[name.slice(0, -3)] = t(value);
    delete values[name];
  });
  return t(error.localizationKey, values);
}

// Tab-Navigation
const tabs = document.querySelectorAll(".tab");
const pages = document.querySelectorAll(".page");
const sidebarTraits = document.getElementById("sidebar-traits");
const sidebarRollButton = document.getElementById("sidebar-roll");
const sidebarDualityToggle = document.getElementById("sidebar-roll-duality-toggle");
const dualityToggle = document.getElementById("roll-duality-toggle");
const expandButton = document.getElementById("sidebar-expand");
const collapseButton = document.getElementById("sidebar-collapse");
let sidebarSelectedTrait = null;
let isObrReady = false;
let currentObrRole = null;
let isSheetRestored = false;
let summarySyncTimer = null;
let summarySyncGeneration = 0;
let lastQueuedSummaryFingerprint = null;
let summarySyncQueue = Promise.resolve();
let gmDashboardGeneration = 0;
let partyChangeSubscribed = false;
let extensionVersion = null;
const characterSummaryMetadataKey = "com.malter-gh.owlbear-dhd/character-summary";
const gmDashboardTab = document.getElementById("gm-dashboard-tab");
const gmDashboardPage = document.getElementById("gm-dashboard");
const gmDashboardPlayers = document.getElementById("gm-dashboard-players");
const gmDashboardStatus = document.getElementById("gm-dashboard-status");

function getCharacterSummary() {
  const countTrack = (trackName) => {
    const track = document.querySelector(`.pips[data-track="${trackName}"]`);
    return { marked: track?.querySelectorAll(".pip.on").length || 0, maximum: track?.children.length || 0 };
  };
  return {
    schemaVersion: 1,
    updatedAt: Date.now(),
    characterName: document.querySelector('[data-character-field="name"]')?.value.trim().slice(0, 200) || "",
    hope: countTrack("hope"),
    armor: countTrack("armor"),
    hp: countTrack("hp"),
    stress: countTrack("stress"),
  };
}

function queueCharacterSummarySync() {
  if (isLocalTest || !isSheetRestored || currentObrRole !== "PLAYER") return;
  clearTimeout(summarySyncTimer);
  summarySyncTimer = setTimeout(() => {
    const summary = getCharacterSummary();
    const fingerprint = JSON.stringify({
      characterName: summary.characterName,
      hope: summary.hope,
      armor: summary.armor,
      hp: summary.hp,
      stress: summary.stress,
    });
    if (fingerprint === lastQueuedSummaryFingerprint) return;
    lastQueuedSummaryFingerprint = fingerprint;
    summarySyncGeneration += 1;
    const generation = summarySyncGeneration;
    summarySyncQueue = summarySyncQueue.then(async () => {
      if (generation !== summarySyncGeneration) return;
      if (!summary.characterName) summary.characterName = await OBR.player.getName() || "";
      if (generation !== summarySyncGeneration) return;
      await OBR.player.setMetadata({ [characterSummaryMetadataKey]: summary });
    }).catch((error) => {
      if (generation === summarySyncGeneration) lastQueuedSummaryFingerprint = null;
      console.warn("Could not sync the character summary to Owlbear Rodeo.", error);
    });
  }, 150);
}

function renderGmDashboard(players) {
  const uniquePlayers = new Map();
  (Array.isArray(players) ? players : []).forEach((player) => {
    if (player?.role === "PLAYER" && player.id && !uniquePlayers.has(player.id)) uniquePlayers.set(player.id, player);
  });
  const connectedPlayers = Array.from(uniquePlayers.values());
  gmDashboardPlayers.replaceChildren();
  gmDashboardStatus.hidden = connectedPlayers.length > 0;
  gmDashboardStatus.textContent = connectedPlayers.length ? "" : t("gmDashboard.empty");

  connectedPlayers.forEach((player) => {
    const summary = player.metadata?.[characterSummaryMetadataKey];
    const validSummary = summary && typeof summary === "object" && !Array.isArray(summary)
      && summary.schemaVersion === 1
      && typeof summary.characterName === "string"
      && Number.isSafeInteger(summary.updatedAt)
      && ["hope", "armor", "hp", "stress"].every((key) => {
        const track = summary[key];
        const maximumAllowed = 12;
        const minimumAllowed = ["hp", "stress"].includes(key) ? 1 : 0;
        return track && Number.isSafeInteger(track.marked) && Number.isSafeInteger(track.maximum)
          && track.maximum >= minimumAllowed && track.maximum <= maximumAllowed
          && track.marked >= 0 && track.marked <= track.maximum;
      });
    const row = document.createElement("tr");
    const characterName = validSummary ? summary.characterName.trim() || "—" : t("gmDashboard.waiting");
    const nameCell = document.createElement("td");
    nameCell.textContent = characterName;
    row.append(nameCell);
    ["hope", "armor", "hp", "stress"].forEach((key) => {
      const cell = document.createElement("td");
      cell.className = "gm-summary-track";
      cell.textContent = validSummary ? `${summary[key].marked} / ${summary[key].maximum}` : t("gmDashboard.waiting");
      row.append(cell);
    });
    gmDashboardPlayers.append(row);
  });
}

async function refreshGmDashboard() {
  if (isLocalTest || currentObrRole !== "GM") return;
  const generation = ++gmDashboardGeneration;
  try {
    const players = await OBR.party.getPlayers();
    if (generation === gmDashboardGeneration) renderGmDashboard(players);
  } catch (error) {
    if (generation !== gmDashboardGeneration) return;
    console.warn("Could not load the Owlbear Rodeo party for the GM dashboard.", error);
    gmDashboardPlayers.replaceChildren();
    gmDashboardStatus.textContent = t("gmDashboard.error");
    gmDashboardStatus.hidden = false;
  }
}

async function updateExtensionVersion() {
  const versionElement = document.querySelector(".extension-version");
  if (!versionElement) return;
  try {
    const response = await fetch(new URL("manifest.json", import.meta.url));
    if (!response.ok) throw new Error("Could not load the extension manifest.");
    const manifest = await response.json();
    if (typeof manifest.version !== "string" && typeof manifest.version !== "number") {
      throw new Error("The extension manifest has no valid version.");
    }
    extensionVersion = String(manifest.version);
    versionElement.textContent = t("app.version", { version: extensionVersion });
  } catch (error) {
    console.warn("Could not read the extension version from manifest.json.", error);
  }
}

async function initializeSharedCharacterDashboard() {
  if (isLocalTest) return;
  try {
    currentObrRole = await OBR.player.getRole();
    if (currentObrRole === "GM") {
      gmDashboardTab.hidden = false;
      gmDashboardPage.hidden = false;
      setFullExtensionOpen(true);
      gmDashboardTab.click();
      if (!partyChangeSubscribed) {
        partyChangeSubscribed = true;
        OBR.party.onChange((players) => {
          gmDashboardGeneration += 1;
          renderGmDashboard(players);
        });
      }
      await refreshGmDashboard();
    } else if (currentObrRole === "PLAYER") {
      queueCharacterSummarySync();
    }
  } catch (error) {
    console.warn("Could not initialize the shared character dashboard.", error);
  }
}

function syncSidebarTraits() {
  if (sidebarTraits.dataset.syncing === "true") return;
  sidebarTraits.dataset.syncing = "true";
  const traits = Array.from(document.querySelectorAll(".trait:not(.evasion-trait)"));
  sidebarSelectedTrait = getSelectedTrait()?.querySelector("h3").dataset.i18n?.replace("trait.", "") || null;
  const selectedDamage = Boolean(document.querySelector('.weapon-dice .weapon-roll-toggle[aria-pressed="true"]'));
  const cards = traits.map((trait) => {
    const key = trait.querySelector("h3").dataset.i18n.replace("trait.", "");
    const sourceInput = trait.querySelector('.trait-value input[type="number"]');
    const sourceToggle = trait.querySelector(".trait-toggle");
    const adjustment = sourceToggle.dataset.rollAdjustment || "none";
    const card = document.createElement("div");
    card.className = "sidebar-trait";
    card.dataset.trait = key;
    const heading = document.createElement("h3");
    heading.textContent = t(`trait.${key}`);
    const valueRow = document.createElement("div");
    valueRow.className = "sidebar-trait-value";
    const value = document.createElement("span");
    value.textContent = sourceInput.value;
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = `sidebar-trait-toggle${adjustment === "bonus" ? " roll-bonus" : ""}${adjustment === "penalty" ? " roll-penalty" : ""}`;
    toggle.setAttribute("aria-pressed", sourceToggle.getAttribute("aria-pressed"));
    toggle.setAttribute("aria-label", sourceToggle.getAttribute("aria-label"));
    toggle.removeAttribute("title");
    toggle.disabled = sourceToggle.disabled || selectedDamage;
    toggle.addEventListener("click", () => sourceToggle.click());
    valueRow.append(value, toggle);
    card.append(heading, valueRow);
    return card;
  });
  const knowledgeCard = cards.find((card) => card.dataset.trait === "knowledge");
  if (knowledgeCard) knowledgeCard.classList.add("sidebar-trait-last");
  sidebarTraits.replaceChildren(...cards);
  syncSidebarHope();
  sidebarRollButton.disabled = !sidebarSelectedTrait || !isObrReady || traitRollButton.disabled;
  sidebarTraits.querySelectorAll(".sidebar-trait-toggle").forEach((button) => { button.disabled = selectedDamage; });
  sidebarTraits.dataset.syncing = "false";
}

const sidebarResources = [
  { key: "hope", label: "labels.hope", getTrack: () => document.querySelector('.hope-pips') },
  { key: "hp", label: "labels.hp", getTrack: () => document.querySelector('.status-indicators-track [data-track="hp"]') },
  { key: "armor", label: "labels.armor", getTrack: () => document.querySelector('.armor-pips') },
  { key: "stress", label: "labels.stress", getTrack: () => document.querySelector('[data-track="stress"]') },
];
let sidebarResourceIndex = 0;

function syncSidebarHope() {
  const resource = sidebarResources[sidebarResourceIndex];
  const track = resource.getTrack();
  const countInput = document.getElementById("sidebar-hope-count");
  const heading = document.getElementById("sidebar-resource-label");
  const marked = track.querySelectorAll(".pip.on").length;
  const max = track.children.length;
  const isRemainingTrack = ["hp", "armor", "stress"].includes(resource.key);
  const displayedCount = isRemainingTrack ? max - marked : marked;
  countInput.min = "0";
  countInput.max = String(max);
  countInput.setAttribute("aria-label", t(`labels.${resource.key}`));
  heading.textContent = t(resource.label);
  countInput.value = String(displayedCount);
  countInput.classList.toggle("is-zero", displayedCount === 0);
}

function selectSidebarResource(index) {
  sidebarResourceIndex = (index + sidebarResources.length) % sidebarResources.length;
  syncSidebarHope();
}

document.getElementById("sidebar-resource-next").addEventListener("click", () => selectSidebarResource(sidebarResourceIndex + 1));
document.getElementById("sidebar-hope-count").addEventListener("change", (event) => {
  const resource = sidebarResources[sidebarResourceIndex];
  const track = resource.getTrack();
  const max = track.children.length;
  const minimum = 0;
  const requested = Number(event.target.value);
  const displayedCount = Math.max(minimum, Math.min(max, Math.floor(Number.isFinite(requested) ? requested : minimum)));
  const isRemainingTrack = ["hp", "armor", "stress"].includes(resource.key);
  const markedCount = isRemainingTrack ? max - displayedCount : displayedCount;
  Array.from(track.children).forEach((pip, index) => {
    const marked = index < markedCount;
    pip.classList.toggle("on", marked);
    pip.setAttribute("aria-pressed", String(marked));
  });
  syncSidebarHope();
  updateExperienceToggles();
  saveSheet();
});

function setFullExtensionOpen(open) {
  document.body.classList.toggle("full-extension-open", open);
  if (!isObrReady) return;
  OBR.action.setWidth(open ? 720 : 84).catch(() => {});
  OBR.action.setHeight(600).catch(() => {});
}

expandButton.addEventListener("click", () => setFullExtensionOpen(true));
collapseButton.addEventListener("click", () => setFullExtensionOpen(false));
function syncRollModeToggle(source, target) {
  target.checked = source.checked;
  saveSheet();
}
sidebarDualityToggle.addEventListener("change", () => {
  syncRollModeToggle(sidebarDualityToggle, dualityToggle);
});
dualityToggle.addEventListener("change", () => {
  syncRollModeToggle(dualityToggle, sidebarDualityToggle);
});

sidebarRollButton.addEventListener("click", () => {
  if (!sidebarSelectedTrait || traitRollButton.disabled) return;
  traitRollButton.click();
});

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((t) => {
      const active = t === tab;
      t.classList.toggle("active", active);
      t.setAttribute("aria-selected", String(active));
    });
    pages.forEach((page) => page.classList.toggle("active", page.id === tab.dataset.tab));
    if (!lastRollSummary) updateRollDescription();
    window.scrollTo(0, 0);
  });
});

try {
  await initializeLocalization();
} catch (error) {
  console.error("Could not load translations; continuing with default labels.", error);
  const status = document.getElementById("settings-status");
  if (status) status.textContent = "Translations could not be loaded. The app will continue with default labels.";
}
updateExtensionVersion();
document.getElementById("clear-extension-storage").addEventListener("click", () => {
  if (!confirm(t("confirm.clearExtensionStorage"))) return;
  const extensionKeys = Object.keys(localStorage).filter((key) => key.startsWith(extensionStoragePrefix));
  for (const key of extensionKeys) localStorage.removeItem(key);
  document.getElementById("storage-clear-status").textContent = t("status.extensionStorageCleared");
});
if (isLocalTest) {
  isObrReady = true;
  sidebarDualityToggle.checked = dualityToggle.checked;
  syncSidebarTraits();
} else {
  OBR.onReady(() => {
    isObrReady = true;
    sidebarDualityToggle.checked = dualityToggle.checked;
    OBR.action.setWidth(84).catch(() => {});
    OBR.action.setHeight(600).catch(() => {});
    syncSidebarTraits();
    initializeSharedCharacterDashboard();
  });
}
window.addEventListener("locale-changed", () => {
  syncSidebarTraits();
  updateModeToggle();
  if (typeof renderDomainCards === "function") renderDomainCards();
  const selectedSubClass = subClassSelect.value;
  updateSubClassOptions(selectedSubClass);
  syncCharacterIdentity();
  if (extensionVersion !== null) {
    document.getElementById("extension-version").textContent = t("app.version", { version: extensionVersion });
  }
  if (currentObrRole === "GM") refreshGmDashboard();
});

document.querySelectorAll("[data-equipment-tab]").forEach((tab) => {
  tab.addEventListener("click", () => {
    const selected = tab.dataset.equipmentTab;
    document.querySelectorAll("[data-equipment-tab]").forEach((item) => {
      const active = item === tab;
      item.classList.toggle("active", active);
      item.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-equipment-panel]").forEach((panel) => {
      const active = panel.dataset.equipmentPanel === selected;
      panel.classList.toggle("active", active);
      panel.hidden = !active;
    });
  });
});

document.getElementById("settings-tab").addEventListener("click", () => {
  tabs.forEach((tab) => {
    tab.classList.remove("active");
    tab.setAttribute("aria-selected", "false");
  });
  pages.forEach((page) => page.classList.toggle("active", page.id === "settings"));
  if (!lastRollSummary) updateRollDescription();
  window.scrollTo(0, 0);
});

const modeToggleButton = document.getElementById("mode-toggle");
const traitRollButton = document.getElementById("trait-roll");
const extraDiceNotationInput = document.getElementById("extra-dice-notation");
const extraDiceNotationToggle = document.getElementById("extra-dice-notation-toggle");
const sheetRollDescription = document.getElementById("sheet-roll-description");
extraDiceNotationToggle.addEventListener("click", () => {
  extraDiceNotationInput.hidden = false;
  document.querySelector(".status-bar").classList.add("has-extra-dice-notation");
  extraDiceNotationInput.focus();
});
extraDiceNotationInput.addEventListener("input", () => {
  document.querySelector(".status-bar").classList.toggle("has-extra-dice-notation", !extraDiceNotationInput.hidden);
  const debugKeywordEntered = extraDiceNotationInput.value.trim().toLowerCase() === "hidden";
  document.getElementById("settings").classList.toggle("show-dice-plus", debugKeywordEntered);
  document.getElementById("settings").classList.toggle("show-debug-tools", debugKeywordEntered);
  updateTraitRollButton();
});
let clearExtraNotationAfterRoll = false;
document.addEventListener("daggerheart:trait-roll-finished", () => {
  if (!clearExtraNotationAfterRoll) return;
  extraDiceNotationInput.value = "";
  clearExtraNotationAfterRoll = false;
  extraDiceNotationInput.hidden = true;
  updateTraitRollButton();
  document.querySelector(".status-bar").classList.remove("has-extra-dice-notation");
});
extraDiceNotationInput.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  extraDiceNotationInput.value = "";
  extraDiceNotationInput.hidden = true;
  document.querySelector(".status-bar").classList.remove("has-extra-dice-notation");
  updateTraitRollButton();
  extraDiceNotationToggle.focus();
});
let lastRollSummary = "";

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

const customRolls = document.getElementById("custom-rolls");
const addCustomRollButton = document.getElementById("add-custom-roll");
function updateCustomRollMode() {
  const isActive = modeToggleButton.dataset.mode === "active";
  customRolls.querySelectorAll(".custom-roll-row").forEach((row) => {
    row.classList.toggle("dicemode", isActive);
    row.querySelectorAll("input:not([type=radio]), textarea, .custom-roll-controls button").forEach((control) => { control.disabled = isActive; });
    const selector = row.querySelector(".custom-roll-select");
    selector.disabled = !isActive;
    const isTraitRoll = /^\[trait\s*:/i.test(row.querySelector('[data-field="notation"]').value.trim());
    selector.classList.toggle("trait-roll-selector", isTraitRoll);
    const adjustment = selector.dataset.adjustment || "none";
    const isSelected = selector.getAttribute("aria-pressed") === "true";
    selector.checked = isSelected;
    selector.classList.toggle("roll-bonus", isActive && isSelected && isTraitRoll && adjustment === "bonus");
    selector.classList.toggle("roll-penalty", isActive && isSelected && isTraitRoll && adjustment === "penalty");
    const title = row.querySelector('[data-field="title"]').value.trim();
    selector.setAttribute("aria-label", t(adjustment === "bonus" ? "traits.advantage" : adjustment === "penalty" ? "traits.disadvantage" : "customRolls.selected", { name: title }));
    row.querySelector(".custom-roll-display-title").textContent = title;
    row.querySelector(".custom-roll-display-description").textContent = row.querySelector('[data-field="description"]').value;
    const notation = row.querySelector('[data-field="notation"]').value.trim();
    const notationMatch = notation.match(/^\[(trait|damage|reaction|general):([^\]]+)\]$/i);
    const inlineLabel = notationMatch?.[2].split("|", 2)[1]?.trim();
    row.querySelector(".custom-roll-display-notation").textContent = inlineLabel || notation;
  });
  addCustomRollButton.hidden = isActive;
}
function bindCustomRollRow(row) {
  row.querySelectorAll('[data-field]').forEach((field) => field.addEventListener("input", () => { updateCustomRollMode(); saveSheet(); }));
  const selector = row.querySelector(".custom-roll-select");
  selector.addEventListener("click", (event) => {
    const isTraitRoll = /^\[trait\s*:/i.test(row.querySelector('[data-field="notation"]').value.trim());
    const wasSelected = selector.getAttribute("aria-pressed") === "true";
    const adjustment = selector.dataset.adjustment || "none";

    if (isTraitRoll) {
      if (!wasSelected) {
        customRolls.querySelectorAll('.custom-roll-select[aria-pressed="true"]').forEach((other) => {
          other.setAttribute("aria-pressed", "false");
          other.checked = false;
          other.dataset.adjustment = "none";
        });
        selector.setAttribute("aria-pressed", "true");
        selector.dataset.adjustment = "none";
      } else if (adjustment === "none") selector.dataset.adjustment = "bonus";
      else if (adjustment === "bonus") selector.dataset.adjustment = "penalty";
      else {
        selector.setAttribute("aria-pressed", "false");
        selector.checked = false;
        selector.dataset.adjustment = "none";
      }
    } else {
      selector.setAttribute("aria-pressed", String(!wasSelected));
      selector.dataset.adjustment = "none";
      if (!wasSelected) {
        customRolls.querySelectorAll('.custom-roll-select[aria-pressed="true"]').forEach((other) => { if (other !== selector) { other.setAttribute("aria-pressed", "false"); other.checked = false; other.dataset.adjustment = "none"; } });
      }
    }
    selector.checked = selector.getAttribute("aria-pressed") === "true";
    updateCustomRollMode(); updateTraitRollButton(); updateRollDescription(); saveSheet();
  });
  row.querySelectorAll("[data-move]").forEach((button) => button.addEventListener("click", () => {
    const sibling = button.dataset.move === "up" ? row.previousElementSibling : row.nextElementSibling;
    if (sibling) customRolls.insertBefore(button.dataset.move === "up" ? row : sibling, button.dataset.move === "up" ? sibling : row);
    saveSheet();
  }));
  row.querySelector("[data-delete]").addEventListener("click", () => {
    const name = row.querySelector('[data-field="title"]').value.trim() || t("customRolls.title");
    if (!confirm(t("customRolls.confirmDelete", { name }))) return;
    row.remove(); updateTraitRollButton(); saveSheet();
  });
}
function createCustomRollRow(values = {}) {
  const row = document.createElement("div");
  row.className = "custom-roll-row";
  row.innerHTML = `<div class="custom-roll-content"><div class="custom-roll-edit-fields"><input data-field="title" type="text" placeholder="${t("customRolls.titlePlaceholder")}"><input data-field="description" type="text" placeholder="${t("customRolls.descriptionPlaceholder")}"><input data-field="notation" type="text" placeholder="${t("customRolls.notationPlaceholder")}"></div><input class="custom-roll-select" type="radio" name="custom-roll-selection" aria-label="${t("customRolls.selected", { name: "" })}"><div class="custom-roll-display-text"><div class="custom-roll-display-title"></div><div class="custom-roll-display-description"></div></div><div class="custom-roll-display-notation"></div></div><div class="custom-roll-controls"><button type="button" data-move="up" aria-label="${t("customRolls.moveUp")}">↑</button><button type="button" data-delete aria-label="${t("customRolls.delete")}">✕</button><button type="button" data-move="down" aria-label="${t("customRolls.moveDown")}">↓</button></div>`;
  row.querySelector('[data-field="title"]').value = values.title || "";
  row.querySelector('[data-field="description"]').value = values.description || "";
  row.querySelector('[data-field="notation"]').value = values.notation || "";
  customRolls.append(row); bindCustomRollRow(row); return row;
}
addCustomRollButton.addEventListener("click", () => { createCustomRollRow(); updateCustomRollMode(); saveSheet(); });

function updateTraitRollButton() {
  if (!traitRollButton) return;
  const hasDamageSelection = Boolean(document.querySelector('.weapon-dice .weapon-roll-toggle[aria-pressed="true"]'));
  const hasExtraNotation = Boolean(extraDiceNotationInput?.value.trim());
  const hasCustomRoll = Boolean(customRolls?.querySelector('.custom-roll-select[aria-pressed="true"]'));
  traitRollButton.disabled = modeToggleButton.dataset.mode !== "active" || (!getSelectedTrait() && !hasDamageSelection && !hasExtraNotation && !hasCustomRoll);
  if (typeof syncSidebarTraits === "function") syncSidebarTraits();
}

function updateRollDescription() {
  const customSelection = customRolls?.querySelector('.custom-roll-select[aria-pressed="true"]')?.closest(".custom-roll-row");
  if (customSelection && modeToggleButton.dataset.mode === "active") {
    sheetRollDescription.textContent = customSelection.querySelector('[data-field="title"]').value.trim() || customSelection.querySelector('[data-field="notation"]').value.trim();
    return;
  }
  if (lastRollSummary) {
    sheetRollDescription.textContent = lastRollSummary;
    return;
  }
  if (modeToggleButton.dataset.mode !== "active") {
    sheetRollDescription.textContent = "";
    return;
  }
  const activeDamageButton = document.querySelector('.weapon-dice .weapon-roll-toggle[aria-pressed="true"]');
  if (activeDamageButton) {
    const weaponSlot = activeDamageButton.closest(".weapon-slot");
    const notation = weaponSlot.querySelector('input[data-equipment-field$="damage-dice"]')?.value.trim() || "";
    const proficiency = document.querySelectorAll(".proficiency-pips .pip.on").length;
    const notationMatch = notation.match(/^(\d*)d(\d+)(.*)$/i);
    const displayedDiceCount = notationMatch ? Number(notationMatch[1] || 1) * proficiency : 0;
    const criticalBonus = activeDamageButton.dataset.selection === "critical" && notationMatch
      ? displayedDiceCount * Number(notationMatch[2])
      : 0;
    sheetRollDescription.textContent = notationMatch && proficiency > 0
      ? `${displayedDiceCount}d${notationMatch[2]}${notationMatch[3]}${criticalBonus ? `+${criticalBonus}` : ""}`
      : notation;
    return;
  }
  const trait = getSelectedTrait();
  if (!trait) {
    sheetRollDescription.textContent = "";
    return;
  }

  const traitKey = trait.querySelector("h3").dataset.i18n?.replace("trait.", "") || "evasion";
  const traitName = t(`trait.${traitKey}`);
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

function getAvailableHope() {
  return document.querySelectorAll('.hope-pips .pip.on').length;
}

function syncAfterExperienceHopeSpend() {
  syncSidebarHope();
  saveSheet();
  updateExperienceToggles();
  updateRollDescription();
}

function updateExperienceToggles(isDiceMode = modeToggleButton.dataset.mode === "active") {
  const availableHope = getAvailableHope();
  const selectedCount = document.querySelectorAll('.experience-toggle[aria-pressed="true"]').length;
  document.querySelectorAll(".experience-toggle").forEach((toggle) => {
    const row = toggle.closest(".experience");
    const selected = toggle.getAttribute("aria-pressed") === "true";
    const name = row.querySelector('input[type="text"]').value.trim() || t("fields.experience");
    const blockedByHope = !selected && availableHope < selectedCount + 1;
    toggle.disabled = !isDiceMode || blockedByHope;
    toggle.classList.toggle("blocked-by-hope", isDiceMode && blockedByHope);
    toggle.classList.toggle("dicemode", isDiceMode);
    toggle.setAttribute("aria-label", t(selected ? "traits.experienceActive" : "traits.experiencePassive", { name }));
    toggle.title = t(selected ? "traits.experienceToggleDeactivate" : "traits.experienceToggleActivate", { name });
  });
}

function updateModeToggle() {
  const isActive = modeToggleButton.dataset.mode === "active";
  refreshInlineResourceActions();
  const modeKey = isActive ? "active" : "passive";
  modeToggleButton.setAttribute("aria-pressed", String(isActive));
  const mode = t(`mode.${modeKey}`);
  modeToggleButton.setAttribute("aria-label", t("mode.ariaLabel", { mode }));
  modeToggleButton.title = t("mode.activeTitle", { mode });
  if (traitRollButton) traitRollButton.hidden = !isActive;
  document.getElementById("add-experience").hidden = isActive;
  const addWeaponButton = document.getElementById("add-weapon");
  if (addWeaponButton) addWeaponButton.hidden = isActive;
  const addArmorButton = document.getElementById("add-armor");
  if (addArmorButton) addArmorButton.hidden = isActive;
  const selectedTraitKey = getSelectedTrait()?.querySelector("h3").dataset.i18n?.replace("trait.", "");
  const damageDiceSelected = document.querySelector('.weapon-dice .weapon-roll-toggle[aria-pressed="true"]');
  const selectedWeaponTraitButton = Array.from(document.querySelectorAll(".weapon-trait .weapon-roll-toggle"))
    .find((button) => button.getAttribute("aria-pressed") === "true");
  document.querySelectorAll(".weapon-trait").forEach((field) => {
    const button = field.querySelector(".weapon-roll-toggle");
    const traitKey = field.querySelector("select")?.value;
    if (button) {
      const isPressed = !damageDiceSelected && (button === selectedWeaponTraitButton
        || (!selectedWeaponTraitButton && Boolean(traitKey) && traitKey === selectedTraitKey));
      button.disabled = !isActive || !traitKey || (Boolean(damageDiceSelected) && !button.matches('[aria-pressed="true"]'));
      button.setAttribute("aria-pressed", String(isPressed));
    }
  });
  const selectedWeaponTrait = document.querySelector('.weapon-trait .weapon-roll-toggle[aria-pressed="true"]');
  const selectedExperiences = document.querySelectorAll('.experience-toggle[aria-pressed="true"]').length;
  document.querySelectorAll(".weapon-dice .weapon-roll-toggle, .weapon-trait .weapon-roll-toggle").forEach((button) => {
    button.disabled = !isActive || (selectedExperiences > 0)
      || (Boolean(selectedWeaponTrait) && !button.matches('[aria-pressed="true"]'));
  });
  document.querySelectorAll('input[type="number"]').forEach((input) => {
    if (input.id !== "sidebar-hope-count") {
      input.readOnly = isActive;
      input.classList.toggle("dicemode", isActive);
    }
    input.disabled = false;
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
  document.querySelectorAll('input[type="text"]:not(#extra-dice-notation), #add-experience, [data-equipment-field]')
    .forEach((control) => {
      control.disabled = isActive;
      control.classList.toggle("dicemode", isActive);
    });
  document.querySelectorAll(".experience").forEach((row) => {
    row.classList.toggle("dicemode", isActive);
    setExperienceRowMode(row, isActive);
  });
  updateExperienceToggles(isActive);
  document.querySelectorAll(".proficiency-pips .pip").forEach((control) => {
    control.disabled = isActive;
    control.setAttribute("aria-disabled", String(isActive));
  });
  document.querySelectorAll(".track").forEach((track) => {
    track.classList.toggle("dicemode", isActive);
    const label = track.querySelector(":scope > span");
    if (!label) return;
    if (track.classList.contains("status-indicators-track")) {
      label.textContent = t("labels.hp");
    } else {
      const trackName = track.querySelector(".track-size")?.dataset.trackSize;
      if (trackName === "hope") label.textContent = t("labels.count");
      else if (["armor", "hp", "stress"].includes(trackName)) label.textContent = t(`labels.${trackName}`);
    }
  });
  document.querySelectorAll(".weapon-trait").forEach((field) => {
    const traitKey = field.querySelector("select")?.value;
    const selectedTrait = getSelectedTrait();
    const selectedTraitKey = selectedTrait?.querySelector("h3").dataset.i18n?.replace("trait.", "");
    const sourceToggle = selectedTrait?.querySelector(".trait-toggle");
    const button = field.querySelector(".weapon-roll-toggle");
    const isSelected = Boolean(traitKey) && traitKey === selectedTraitKey;
    if (button) {
      button.setAttribute("aria-pressed", String(isSelected));
      button.classList.toggle("roll-bonus", isSelected && sourceToggle?.dataset.rollAdjustment === "bonus");
      button.classList.toggle("roll-penalty", isSelected && sourceToggle?.dataset.rollAdjustment === "penalty");
    }
  });
  document.querySelectorAll(".trait").forEach((trait) => {
    const traitKey = trait.querySelector("h3").dataset.i18n?.replace("trait.", "") || "evasion";
    const traitName = t(`trait.${traitKey}`);
    const input = trait.querySelector(".trait-value input[type=\"number\"]") || trait.querySelector(':scope > input[type="number"]');
    if (input) {
      input.setAttribute("aria-label", t(isActive ? "traits.roll" : "traits.value", { name: traitName }));
      input.removeAttribute("title");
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
  syncSidebarTraits();
}

modeToggleButton.addEventListener("click", () => {
  modeToggleButton.dataset.mode = modeToggleButton.dataset.mode === "active" ? "passive" : "active";
  renderNotesForMode();
  document.body.classList.toggle("edit-mode", modeToggleButton.dataset.mode === "passive");
  addDomainCardCard.hidden = modeToggleButton.dataset.mode !== "passive";
  syncCharacterIdentity();
  updateModeToggle();
  updateCustomRollMode();
  refreshInlineResourceActions();
  saveSheet();
});

updateModeToggle();
updateCustomRollMode();
document.body.classList.toggle("edit-mode", modeToggleButton.dataset.mode === "passive");

const domainCardList = document.querySelector(".domain-card-list");
const domainCardsStorageKey = roomStorageKey("daggerheart-dashboard-domain-cards-v1");
const addDomainCardCard = document.createElement("button");
addDomainCardCard.type = "button";
addDomainCardCard.id = "add-domain-card";
addDomainCardCard.className = "domain-card domain-card-add";
addDomainCardCard.dataset.i18n = "domainCards.add";
addDomainCardCard.textContent = t("domainCards.add");
addDomainCardCard.hidden = modeToggleButton.dataset.mode !== "passive";
domainCardList.after(addDomainCardCard);
const escapeHtml = (value) => String(value).replace(/[&<>\"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
const domainKeys = ["arcana", "blade", "bone", "codex", "dread", "grace", "midnight", "sage", "splendor", "valor"];
const domainTypeKeys = ["ability", "spell", "grimoire"];
function domainTypeKey(value) {
  return domainTypeKeys.find((key) => key === value || t(`domainCards.types.${key}`) === value) || "";
}
function domainTypeLabel(value) {
  const key = domainTypeKey(value);
  return key ? t(`domainCards.types.${key}`) : value;
}
function domainKey(value) {
  return domainKeys.find((key) => key === value || t(`domainCards.domains.${key}`) === value) || "";
}
function domainLabel(value) {
  const key = domainKey(value);
  return key ? t(`domainCards.domains.${key}`) : value;
}

const actionTraitKeys = ["agility", "strength", "finesse", "instinct", "presence", "knowledge"];
const dicePoolStorageKey = roomStorageKey("daggerheart-dashboard-dice-pools-v1");
function readDicePoolValues() {
  try { return JSON.parse(localStorage.getItem(dicePoolStorageKey) || "{}"); }
  catch { return {}; }
}
function dicePoolKey(label, sign, die, modifier) {
  return `${label}:${sign}d${die}${modifier}`;
}
function updateDicePoolDisplay(pool) {
  const count = Number(pool.dataset.count);
  const notation = `${pool.dataset.sign}${count}d${pool.dataset.die}${pool.dataset.modifier}`;
  const rollButton = pool.querySelector(".inline-dice-pool-notation");
  rollButton.textContent = `${pool.dataset.sign}${count}${pool.dataset.label === "Pool" ? `d${pool.dataset.die}` : pool.dataset.label}`;
  rollButton.dataset.actionRollNotation = notation;
  rollButton.setAttribute("aria-label", `${pool.dataset.label}: roll ${notation}`);
  pool.querySelector("[data-pool-change='-1']").disabled = count <= 1;
  pool.dataset.notation = notation;
  pool.querySelectorAll(".inline-dice-pool-control").forEach((control) => {
    control.dataset.poolKey = dicePoolKey(pool.dataset.label, pool.dataset.sign, pool.dataset.die, pool.dataset.modifier);
  });
}
function renderActionInline(container, text) {
  container.replaceChildren();
  const pattern = /\[(token):(\d+):(\d+)(?:\|([^\]]*))?\]|\[(hope|stress):([+-]\d+)(?:\|([^\]]*))?\]|\[(pool):([+-]?\d*d\d+(?:[+-]\d+)?)(?:\|([^\]]*))?\]|\[(trait|reaction|damage|general):([^\]|]+)(?:\|([^\]]*))?\]/gi;
  let cursor = 0;
  let match;
  while ((match = pattern.exec(text))) {
    container.append(document.createTextNode(text.slice(cursor, match.index)));
    const [rawTag, tokenKind, rawMaximum, rawCurrent, tokenLabel, resourceKind, resourceAmount, resourceLabel, poolKind, poolValue, poolLabel, actionKind, rawValue, rawLabel] = match;
    if (poolKind) {
      const poolMatch = poolValue.match(/^([+-]?)(\d*)d(\d+)((?:[+-]\d+)?)$/i);
      if (!poolMatch || Number(poolMatch[2] || 1) < 1) {
        container.append(document.createTextNode(rawTag));
      } else if (modeToggleButton.dataset.mode !== "active") {
        container.append(document.createTextNode(rawTag));
      } else {
        const pool = document.createElement("span");
        pool.className = "inline-dice-pool";
        pool.dataset.sign = poolMatch[1];
        pool.dataset.count = poolMatch[2] || "1";
        pool.dataset.die = poolMatch[3];
        pool.dataset.modifier = poolMatch[4];
        pool.dataset.label = poolLabel?.trim() || "Pool";
        const storedCount = readDicePoolValues()[dicePoolKey(pool.dataset.label, pool.dataset.sign, pool.dataset.die, pool.dataset.modifier)];
        if (Number.isInteger(storedCount) && storedCount >= 1) pool.dataset.count = String(storedCount);
        pool.dataset.sourceTag = rawTag;
        pool.dataset.sourceContainer = container.closest(".domain-card-content") ? "domain" : container.closest('[data-character-feature-description]') ? "sheet-feature" : container.closest(".character-feature-description") ? "class-feature" : "inline";
        const decrease = document.createElement("button");
        decrease.type = "button";
        decrease.className = "inline-dice-pool-control";
        decrease.textContent = "↤";
        decrease.setAttribute("aria-label", `${pool.dataset.label}: decrease dice`);
        decrease.dataset.poolChange = "-1";
        const notation = document.createElement("button");
        notation.type = "button";
        notation.className = "inline-dice-pool-notation action-roll-tag";
        notation.dataset.actionRollKind = "general";
        notation.dataset.actionRollLabel = pool.dataset.label;
        const increase = document.createElement("button");
        increase.type = "button";
        increase.className = "inline-dice-pool-control";
        increase.textContent = "↦";
        increase.setAttribute("aria-label", `${pool.dataset.label}: increase dice`);
        increase.dataset.poolChange = "1";
        pool.append(decrease, notation, increase);
        updateDicePoolDisplay(pool);
        container.append(pool);
      }
      cursor = match.index + rawTag.length;
      continue;
    }
    if (resourceKind) {
      const amount = Number(resourceAmount);
      const label = resourceLabel?.trim();
      if (!amount || Math.abs(amount) > 100) {
        container.append(document.createTextNode(rawTag));
      } else {
        const action = document.createElement("button");
        action.type = "button";
        action.className = "inline-resource-action";
        action.dataset.resource = resourceKind.toLowerCase();
        action.dataset.amount = String(amount);
        action.dataset.label = label || `${amount < 0 ? (resourceKind.toLowerCase() === "hope" ? "Spend" : "Clear") : (resourceKind.toLowerCase() === "hope" ? "Gain" : "Mark")} ${Math.abs(amount)} ${resourceKind}`;
        action.dataset.sourceTag = rawTag;
        action.textContent = action.dataset.label;
        if (modeToggleButton.dataset.mode === "active") {
          const track = document.querySelector(`.pips[data-track="${resourceKind.toLowerCase()}"]`);
          const marked = track?.querySelectorAll(".pip.on").length || 0;
          const maximum = track?.children.length || 0;
          const available = resourceKind.toLowerCase() === "hope" ? marked : maximum - marked;
          const resulting = marked + amount;
          const valid = resulting >= 0 && resulting <= maximum;
          action.textContent = `${action.dataset.label} (${available})`;
          action.disabled = !valid;
          action.setAttribute("aria-label", `${action.dataset.label} (${available})`);
        } else {
          action.hidden = true;
        }
        container.append(action);
      }
      cursor = match.index + rawTag.length;
      continue;
    }
    if (tokenKind) {
      const maximum = Number(rawMaximum);
      const current = Number(rawCurrent);
      if (maximum < 1 || maximum > 20 || current > maximum) {
        container.append(document.createTextNode(rawTag));
      } else {
        const tracker = document.createElement("span");
        tracker.className = "inline-token-tracker";
        tracker.dataset.maximum = String(maximum);
        tracker.dataset.current = String(current);
        tracker.dataset.label = tokenLabel?.trim() || "Token";
        tracker.dataset.tokenLabel = tokenLabel?.trim() || "";
        tracker.dataset.sourceTag = rawTag;
        tracker.setAttribute("role", "group");
        tracker.setAttribute("aria-label", tracker.dataset.label);
        const label = document.createElement("span");
        label.className = "inline-token-label";
        label.textContent = `${tracker.dataset.label}:`;
        tracker.append(label);
        for (let value = 1; value <= maximum; value += 1) {
          const pip = document.createElement("button");
          pip.type = "button";
          pip.className = `inline-token-pip${value <= current ? " on" : ""}`;
          pip.dataset.value = String(value);
          pip.setAttribute("aria-label", `${tracker.dataset.label}: ${value}`);
          pip.setAttribute("aria-pressed", String(value <= current));
          tracker.append(pip);
        }
        container.append(tracker);
      }
      cursor = match.index + rawTag.length;
      continue;
    }
    const kind = actionKind.toLowerCase();
    let trait = null;
    let notation = "";
    if (kind === "damage" || kind === "general") {
      notation = rawValue.trim();
    } else {
      const separator = rawValue.indexOf(":");
      const traitText = (separator < 0 ? rawValue : rawValue.slice(0, separator)).trim().toLowerCase();
      trait = actionTraitKeys.find((key) => key === traitText || t(`trait.${key}`).toLowerCase() === traitText);
      notation = separator < 0 ? "" : rawValue.slice(separator + 1).trim();
    }
    const actionLabel = rawLabel?.trim() || `${trait ? t(`trait.${trait}`) : kind}: ${notation || "Roll"}`;
    const valid = kind === "damage" || kind === "general" ? Boolean(notation) : Boolean(trait);
    if (!valid) {
      container.append(document.createTextNode(rawTag));
    } else {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "action-roll-tag";
      button.textContent = actionLabel;
      button.setAttribute("aria-label", `Roll ${actionLabel}`);
      button.title = rawTag;
      button.dataset.actionRollKind = kind;
      if (trait) button.dataset.actionRollTrait = trait;
      button.dataset.actionRollNotation = notation;
      container.append(button);
    }
    cursor = match.index + rawTag.length;
  }
  container.append(document.createTextNode(text.slice(cursor)));
}
function renderActionText(container, text) {
  renderActionInline(container, text);
  refreshInlineResourceActions();
}
function renderActionDescription(container, description) {
  container.dataset.sourceDescription = String(description || "");
  container.replaceChildren();
  container.dataset.sourceDescription = String(description || "");
  String(description || "").split(/\n\s*\n/).forEach((blockText) => {
    const lines = blockText.split("\n");
    const listLines = [];
    let textLines = [];
    const flushText = () => {
      if (!textLines.length) return;
      const paragraph = document.createElement("p");
      renderActionInline(paragraph, textLines.join(" "));
      container.append(paragraph);
      textLines = [];
    };
    const flushList = () => {
      if (!listLines.length) return;
      const list = document.createElement("ul");
      list.className = "domain-card-description-list";
      listLines.splice(0).forEach((line) => {
        const item = document.createElement("li");
        renderActionInline(item, line);
        list.append(item);
      });
      container.append(list);
    };
    lines.forEach((line) => {
      const listItem = line.match(/^\s*[•*-]\s+(.+)/);
      if (listItem) {
        flushText();
        listLines.push(listItem[1]);
      } else {
        flushList();
        textLines.push(line);
      }
    });
    flushText();
    flushList();
  });
  refreshInlineResourceActions();
}

function refreshInlineResourceActions() {
  document.querySelectorAll(".inline-resource-action").forEach((action) => {
    const isDiceMode = modeToggleButton.dataset.mode === "active";
    action.hidden = !isDiceMode;
    if (!isDiceMode) return;
    const resource = action.dataset.resource;
    const track = document.querySelector(`.pips[data-track="${resource}"]`);
    const marked = track?.querySelectorAll(".pip.on").length || 0;
    const maximum = track?.children.length || 0;
    const available = resource === "hope" ? marked : maximum - marked;
    const amount = Number(action.dataset.amount);
    const resulting = marked + amount;
    action.disabled = !track || resulting < 0 || resulting > maximum;
    action.textContent = `${action.dataset.label} (${available})`;
    action.setAttribute("aria-label", action.textContent);
  });
}

document.addEventListener("click", (event) => { 
  const pip = event.target.closest(".inline-token-pip");
  if (pip) {
    const tracker = pip.closest(".inline-token-tracker");
    const value = Number(pip.dataset.value);
    const current = Number(tracker.dataset.current);
    const next = value === current && current === 1 ? 0 : value;
    tracker.dataset.current = String(next);
    tracker.querySelectorAll(".inline-token-pip").forEach((item) => {
      const active = Number(item.dataset.value) <= next;
      item.classList.toggle("on", active);
      item.setAttribute("aria-pressed", String(active));
    });
    const card = tracker.closest(".domain-card");
    if (card) {
      const index = Array.from(domainCardList.children).indexOf(card);
      if (domainCards[index]) {
        const textarea = card.querySelector('[data-field="description"]');
        const label = tracker.dataset.tokenLabel ? `|${tracker.dataset.tokenLabel}` : "";
        const replacement = `[token:${tracker.dataset.maximum}:${next}${label}]`;
        const source = domainCards[index].description;
        domainCards[index].description = source.replace(tracker.dataset.sourceTag, replacement);
        tracker.dataset.sourceTag = replacement;
        if (textarea) textarea.value = domainCards[index].description;
        saveDomainCards();
      }
    } else if (notesEditor.contains(tracker)) {
      const previousTag = tracker.dataset.sourceTag;
      const label = tracker.dataset.tokenLabel ? `|${tracker.dataset.tokenLabel}` : "";
      const replacement = `[token:${tracker.dataset.maximum}:${next}${label}]`;
      tracker.dataset.sourceTag = replacement;
      notesSourceHtml = notesSourceHtml.replace(previousTag, replacement);
      try { localStorage.setItem(notesStorageKey, notesSourceHtml); }
      catch (error) { console.warn("Could not save room-specific notes.", error); }
    }
    return;
  }
  const poolControl = event.target.closest(".inline-dice-pool-control");
  if (poolControl) {
    const pool = poolControl.closest(".inline-dice-pool");
    const next = Math.max(1, Number(pool.dataset.count) + Number(poolControl.dataset.poolChange));
    pool.dataset.count = String(next);
    updateDicePoolDisplay(pool);
    const values = readDicePoolValues();
    values[dicePoolKey(pool.dataset.label, pool.dataset.sign, pool.dataset.die, pool.dataset.modifier)] = next;
    try { localStorage.setItem(dicePoolStorageKey, JSON.stringify(values)); }
    catch (error) { console.warn("Could not save inline dice pool values.", error); }
    const container = pool.closest(".domain-card-content, .character-feature-description");
    if (pool.dataset.sourceContainer === "domain" && container) {
      const card = container.closest(".domain-card");
      const index = Array.from(domainCardList.children).indexOf(card);
      if (domainCards[index]) {
        const originalTag = pool.dataset.sourceTag;
        const replacement = `[pool:${pool.dataset.sign}${next}d${pool.dataset.die}${pool.dataset.modifier}${pool.dataset.label === "Pool" ? "" : `|${pool.dataset.label}`}]`;
        values[dicePoolKey(pool.dataset.label, pool.dataset.sign, pool.dataset.die, pool.dataset.modifier)] = next;
        try { localStorage.setItem(dicePoolStorageKey, JSON.stringify(values)); } catch (error) { console.warn("Could not save inline dice pool values.", error); }
        domainCards[index].description = domainCards[index].description.replace(originalTag, replacement);
        card.querySelector('[data-field="description"]').value = domainCards[index].description;
        pool.dataset.sourceTag = replacement;
        saveDomainCards();
      }
    } else if (pool.dataset.sourceContainer === "class-feature" && container) {
      const displayCard = container.closest(".character-feature-entry");
      const index = Array.from(displayCard.parentElement.children).indexOf(displayCard);
      const originalTag = pool.dataset.sourceTag;
      const replacement = `[pool:${pool.dataset.sign}${next}d${pool.dataset.die}${pool.dataset.modifier}${pool.dataset.label === "Pool" ? "" : `|${pool.dataset.label}`}]`;
      values[dicePoolKey(pool.dataset.label, pool.dataset.sign, pool.dataset.die, pool.dataset.modifier)] = next;
      try { localStorage.setItem(dicePoolStorageKey, JSON.stringify(values)); } catch (error) { console.warn("Could not save inline dice pool values.", error); }
      classFeatures[index].description = classFeatures[index].description.replace(originalTag, replacement);
      pool.dataset.sourceTag = replacement;
      saveClassFeatures();
    } else if (pool.dataset.sourceContainer === "sheet-feature" && container) {
      const card = container.closest("[data-character-feature-description]");
      const field = card?.dataset.characterFeatureDescription;
      const fieldKeyMap = { "ancestry-1": "ancestry-description-1", "ancestry-2": "ancestry-description-2", community: "community-description", hope: "hope-description", "transformation-1": "transformation-description-1", "transformation-2": "transformation-description-2", "sub-class-foundation": "sub-class-foundation-description", "sub-class-specialization": "sub-class-specialization-description", "sub-class-mastery": "sub-class-mastery-description" };
      const key = fieldKeyMap[field];
      const characterValues = JSON.parse(localStorage.getItem(featureStorageKey) || "{}");
      if (key && typeof characterValues[key] === "string") {
        const originalTag = pool.dataset.sourceTag;
        const replacement = `[pool:${pool.dataset.sign}${next}d${pool.dataset.die}${pool.dataset.modifier}${pool.dataset.label === "Pool" ? "" : `|${pool.dataset.label}`}]`;
        characterValues[key] = characterValues[key].replace(originalTag, replacement);
        localStorage.setItem(featureStorageKey, JSON.stringify(characterValues));
        pool.dataset.sourceTag = replacement;
      }
    } else if (notesEditor.contains(pool)) {
      const originalTag = pool.dataset.sourceTag;
      const replacement = `[pool:${pool.dataset.sign}${next}d${pool.dataset.die}${pool.dataset.modifier}${pool.dataset.label === "Pool" ? "" : `|${pool.dataset.label}`}]`;
      notesSourceHtml = notesSourceHtml.replace(originalTag, replacement);
      pool.dataset.sourceTag = replacement;
      try { localStorage.setItem(notesStorageKey, notesSourceHtml); }
      catch (error) { console.warn("Could not save room-specific notes.", error); }
    }
    return;
  }
  const resourceAction = event.target.closest(".inline-resource-action");
  if (resourceAction && !resourceAction.disabled) {
    const resource = resourceAction.dataset.resource;
    const amount = Number(resourceAction.dataset.amount);
    const track = document.querySelector(`.pips[data-track="${resource}"]`);
    const marked = track.querySelectorAll(".pip.on").length;
    const nextMarked = marked + amount;
    Array.from(track.children).forEach((pip, index) => {
      const active = index < nextMarked;
      pip.classList.toggle("on", active);
      pip.setAttribute("aria-pressed", String(active));
    });
    syncSidebarHope();
    saveSheet();
    refreshInlineResourceActions();
    return;
  }
  const button = event.target.closest(".action-roll-tag");
  if (!button) return;
  const kind = button.dataset.actionRollKind;
  const trait = button.dataset.actionRollTrait;
  let notation = button.dataset.actionRollNotation;
  if (kind === "general") {
    document.dispatchEvent(new CustomEvent("daggerheart:custom-roll", {
      detail: { notation, label: button.dataset.actionRollLabel || button.textContent },
    }));
    return;
  }
  if (kind === "damage") {
    const match = notation.match(/^(\d*)d(\d+)(.*)$/i);
    const proficiency = document.querySelectorAll(".proficiency-pips .pip.on").length;
    if (match && proficiency > 0) {
      const diceCount = Number(match[1] || 1) * proficiency;
      notation = `${diceCount}d${match[2]}${match[3]}`;
    }
  }
  document.dispatchEvent(new CustomEvent("daggerheart:action-roll", {
    detail: { kind, trait, notation, label: button.textContent, duality: dualityToggle.checked },
  }));
});

const notesEditor = document.getElementById("notes-editor");
let notesSourceHtml = "";
let renderingNotes = false;
const notesHeadingFormat = document.getElementById("notes-heading-format");
const notesToolbar = document.querySelector(".notes-toolbar");
let notesSelection = null;
function saveNotesSelection() {
  const selection = window.getSelection();
  if (selection?.rangeCount && notesEditor.contains(selection.anchorNode) && notesEditor.contains(selection.focusNode)) {
    notesSelection = selection.getRangeAt(0).cloneRange();
  }
}
function restoreNotesSelection() {
  if (!notesSelection) return;
  notesEditor.focus();
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(notesSelection);
}
function syncNotesBlockFormat() {
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  const block = node && (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest("p,h2,h3,blockquote");
  notesHeadingFormat.value = block?.tagName === "H2" ? "h2" : block?.tagName === "H3" ? "h3" : "p";
}
notesEditor.addEventListener("keyup", syncNotesBlockFormat);
notesEditor.addEventListener("mouseup", syncNotesBlockFormat);
notesEditor.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
  const selection = window.getSelection();
  const node = selection?.anchorNode;
  const block = node && (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement)?.closest("blockquote");
  if (!block) return;
  event.preventDefault();
  const range = selection.getRangeAt(0);
  const trailingContent = document.createRange();
  trailingContent.setStart(range.endContainer, range.endOffset);
  trailingContent.setEndAfter(block.lastChild || block);
  const remainder = trailingContent.extractContents();
  const paragraph = document.createElement("p");
  if (remainder.childNodes.length) paragraph.append(remainder);
  else paragraph.append(document.createElement("br"));
  block.after(paragraph);
  selection.removeAllRanges();
  const paragraphRange = document.createRange();
  paragraphRange.selectNodeContents(paragraph);
  paragraphRange.collapse(false);
  selection.addRange(paragraphRange);
  syncNotesBlockFormat();
  notesEditor.dispatchEvent(new Event("input", { bubbles: true }));
});
document.addEventListener("selectionchange", saveNotesSelection);
const allowedNoteTags = new Set(["P", "BR", "STRONG", "B", "EM", "I", "UL", "OL", "LI", "H2", "H3", "BLOCKQUOTE", "S"]);
function sanitizeNotes(html) {
  const documentFragment = new DOMParser().parseFromString(html, "text/html");
  const cleanNode = (node) => {
    for (const child of Array.from(node.children)) {
      cleanNode(child);
      if (child.tagName === "DIV") {
        const paragraph = document.createElement("p");
        paragraph.append(...child.childNodes);
        child.replaceWith(paragraph);
      } else if (!allowedNoteTags.has(child.tagName)) child.replaceWith(...child.childNodes);
      else Array.from(child.attributes).forEach((attribute) => child.removeAttribute(attribute.name));
    }
  };
  cleanNode(documentFragment.body);
  return documentFragment.body.innerHTML;
}
function loadNotes(html) {
  notesSourceHtml = sanitizeNotes(html);
  renderNotesForMode();
}
function renderNotesForMode() {
  if (!notesEditor) return;
  const safeHtml = sanitizeNotes(notesSourceHtml);
  const fragment = new DOMParser().parseFromString(safeHtml, "text/html");
  const isDiceMode = modeToggleButton.dataset.mode === "active";
  const visit = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!isDiceMode || !/\[(?:token|hope|stress|trait|reaction|damage|general|pool):[^\]]+\]/i.test(node.textContent)) return;
      const span = document.createElement("span");
      renderActionInline(span, node.textContent);
      node.replaceWith(...span.childNodes);
      return;
    }
    Array.from(node.childNodes).forEach(visit);
  };
  visit(fragment.body);
  renderingNotes = true;
  notesEditor.replaceChildren(...fragment.body.childNodes);
  renderingNotes = false;
  refreshInlineResourceActions();
}
try {
  const savedNotes = localStorage.getItem(notesStorageKey);
  if (savedNotes) loadNotes(savedNotes);
} catch (error) {
  console.warn("Could not read room-specific notes.", error);
}
function serializeNotesEditor() {
  const copy = notesEditor.cloneNode(true);
  copy.querySelectorAll(".inline-token-tracker, .inline-resource-action, .inline-dice-pool").forEach((element) => {
    element.replaceWith(document.createTextNode(element.dataset.sourceTag || element.textContent));
  });
  copy.querySelectorAll(".action-roll-tag").forEach((element) => {
    element.replaceWith(document.createTextNode(element.title || element.textContent));
  });
  return sanitizeNotes(copy.innerHTML);
}
notesEditor.addEventListener("input", () => {
  try {
    if (renderingNotes) return;
    notesSourceHtml = serializeNotesEditor();
    localStorage.setItem(notesStorageKey, notesSourceHtml);
  } catch (error) {
    console.warn("Could not save room-specific notes.", error);
  }
});
notesToolbar.addEventListener("mousedown", (event) => {
  if (event.target.closest("button, select")) {
    saveNotesSelection();
    if (event.target.closest("button")) event.preventDefault();
  }
});
notesToolbar.addEventListener("click", (event) => {
  const button = event.target.closest("[data-note-command]");
  if (!button) return;
  restoreNotesSelection();
  const command = button.dataset.noteCommand;
  document.execCommand(command, false, button.dataset.noteValue || null);
  notesEditor.dispatchEvent(new Event("input", { bubbles: true }));
});
notesHeadingFormat.addEventListener("change", () => {
  restoreNotesSelection();
  document.execCommand("formatBlock", false, notesHeadingFormat.value);
  saveNotesSelection();
  syncNotesBlockFormat();
  notesEditor.dispatchEvent(new Event("input", { bubbles: true }));
});

function readDomainCards() {
  let stored;
  try {
    const saved = localStorage.getItem(domainCardsStorageKey);
    if (saved !== null) stored = JSON.parse(saved);
  } catch (error) {
    console.warn("Could not read the locally saved domain cards.", error);
    return [];
  }
  if (stored !== undefined && stored !== null) {
    const isValid = Array.isArray(stored) && stored.every((card) =>
      card && typeof card === "object" && !Array.isArray(card)
      && ["name", "level", "domain", "property", "cost", "description"].every((field) => typeof card[field] === "string"));
    if (isValid) return stored;
    console.warn("The locally saved domain cards have an invalid format.");
    return [];
  }
  return Array.from(domainCardList.querySelectorAll(".domain-card")).map((card) => ({
    collapsed: card.classList.contains("collapsed"),
    name: card.querySelector(".domain-card-title").textContent,
    level: card.querySelector(".domain-card-level").textContent.match(/\d+/)?.[0] || "1",
    domain: domainKey(card.querySelector(".domain-card-meta-left").textContent),
    property: domainTypeKey(card.querySelector(".domain-card-meta-center").textContent),
    cost: card.querySelector(".domain-card-cost").textContent.trim().split(/\s+/)[0],
    description: Array.from(card.querySelectorAll(".domain-card-content p")).map((paragraph) => paragraph.textContent).join("\n\n"),
  }));
}
let domainCards = readDomainCards();
function saveDomainCards() {
  try {
    localStorage.setItem(domainCardsStorageKey, JSON.stringify(domainCards));
  } catch (error) {
    console.warn("Could not save the domain cards locally.", error);
  }
}
function renderDomainCards() {
  domainCardList.replaceChildren();
  domainCards.forEach((card, index) => {
    const article = document.createElement("article");
    const cardDomainKey = domainKey(card.domain);
    article.className = `domain-card${cardDomainKey ? ` domain-${cardDomainKey}` : ""}`;
    article.classList.toggle("collapsed", card.collapsed !== false);
    article.innerHTML = `
      <header class="domain-card-header" role="button" tabindex="0" aria-expanded="false">
        <div class="domain-card-title-row"><h3 class="domain-card-title">${escapeHtml(card.name)}</h3><span class="domain-card-level">${t("domainCards.levelLabel", { level: escapeHtml(card.level) })}</span></div>
        <div class="domain-card-meta"><span class="domain-card-meta-left">${escapeHtml(domainLabel(card.domain))}</span><span class="domain-card-separator" aria-hidden="true">◆</span><span class="domain-card-meta-center">${escapeHtml(domainTypeLabel(card.property))}</span><span class="domain-card-separator" aria-hidden="true">◆</span><span class="domain-card-cost">${escapeHtml(card.cost)} <span class="domain-card-lightning" aria-label="${t("domainCards.recallCost")}" title="${t("domainCards.recallCost")}">ϟ</span></span></div>
      </header>
      <div class="domain-card-content"></div>
      <div class="domain-card-edit-fields">
        <div class="domain-card-edit-title-row">
          <label>${t("domainCards.name")}<input data-field="name" aria-label="${t("domainCards.name")}" value="${escapeHtml(card.name)}"></label>
          <label>${t("domainCards.level")}<input type="number" data-field="level" aria-label="${t("domainCards.level")}" value="${escapeHtml(card.level)}"></label>
        </div>
        <div class="domain-card-edit-row">
          <label>${t("domainCards.domain")}<select data-field="domain" aria-label="${t("domainCards.domain")}"><option value="">—</option>${domainKeys.map((key) => `<option value="${key}"${domainKey(card.domain) === key ? " selected" : ""}>${escapeHtml(t(`domainCards.domains.${key}`))}</option>`).join("")}</select></label>
          <label>${t("domainCards.type")}<select data-field="property" aria-label="${t("domainCards.type")}">${domainTypeKeys.map((key) => `<option value="${key}"${domainTypeKey(card.property) === key ? " selected" : ""}>${escapeHtml(t(`domainCards.types.${key}`))}</option>`).join("")}</select></label>
          <label class="domain-card-cost-label"><span><span class="domain-card-lightning" aria-hidden="true">ϟ</span> ${t("domainCards.cost")}</span><input type="number" data-field="cost" aria-label="${t("domainCards.cost")}" value="${escapeHtml(card.cost)}"></label>
        </div>
        <div class="domain-card-description-row">
          <label class="domain-card-description-label">${t("domainCards.description")}<textarea data-field="description" aria-label="${t("domainCards.description")}">${escapeHtml(card.description)}</textarea></label>
          <div class="domain-card-edit-controls"><button type="button" data-move="up" aria-label="${t("domainCards.moveUp")}" title="${t("domainCards.moveUp")}">↑</button><button type="button" class="domain-card-delete delete-experience" aria-label="${t("domainCards.delete")}" title="${t("domainCards.delete")}">✕</button><button type="button" data-move="down" aria-label="${t("domainCards.moveDown")}" title="${t("domainCards.moveDown")}">↓</button></div>
        </div>
      </div>`;
    renderActionDescription(article.querySelector(".domain-card-content"), card.description);
    const cardHeader = article.querySelector(".domain-card-header");
    cardHeader.setAttribute("aria-expanded", String(!article.classList.contains("collapsed")));
    const toggleDescription = () => {
      if (document.body.classList.contains("edit-mode")) return;
      const collapsed = article.classList.toggle("collapsed");
      domainCards[index].collapsed = collapsed;
      cardHeader.setAttribute("aria-expanded", String(!collapsed));
      saveDomainCards();
    }; 
    cardHeader.addEventListener("click", toggleDescription);
    cardHeader.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      toggleDescription();
    });
    article.querySelectorAll("[data-field]").forEach((input) => {
      const updateCardField = () => {
        domainCards[index][input.dataset.field] = input.value;
        saveDomainCards();
        renderDomainCardView(article, domainCards[index]);
      };
      input.addEventListener("input", updateCardField);
      input.addEventListener("change", updateCardField);
    });
    article.querySelector(".domain-card-delete").addEventListener("click", () => {
      if (!confirm(t("domainCards.confirmDelete", { name: domainCards[index].name }))) return;
      domainCards.splice(index, 1); saveDomainCards(); renderDomainCards();
    });
    article.querySelectorAll("[data-move]").forEach((button) => button.addEventListener("click", () => {
      const target = index + (button.dataset.move === "up" ? -1 : 1);
      if (target < 0 || target >= domainCards.length) return;
      [domainCards[index], domainCards[target]] = [domainCards[target], domainCards[index]];
      saveDomainCards(); renderDomainCards();
    }));
    domainCardList.append(article);
  });
  addDomainCardCard.hidden = modeToggleButton.dataset.mode !== "passive";
  addDomainCardCard.textContent = `+ ${t("domainCards.add")}`;
  domainCardList.append(addDomainCardCard);
}
function renderDomainCardView(article, card) {
  article.querySelector(".domain-card-title").textContent = card.name;
  article.querySelector(".domain-card-level").textContent = t("domainCards.levelLabel", { level: card.level });
  const cardDomainKey = domainKey(card.domain);
  article.className = `domain-card${cardDomainKey ? ` domain-${cardDomainKey}` : ""}`;
  article.classList.toggle("collapsed", card.collapsed !== false);
  article.querySelector(".domain-card-header").setAttribute("aria-expanded", String(card.collapsed === false));
  article.querySelector(".domain-card-meta-left").textContent = domainLabel(card.domain);
  article.querySelector(".domain-card-meta-center").textContent = domainTypeLabel(card.property);
  article.querySelector(".domain-card-cost").firstChild.textContent = `${card.cost} `;
  article.querySelector(".domain-card-header").setAttribute("aria-label", card.name);
  renderActionDescription(article.querySelector(".domain-card-content"), card.description);
}
addDomainCardCard.addEventListener("click", () => {
  domainCards.push({ name: t("domainCards.newCard"), level: "1", domain: "", property: "", cost: "0", description: "" });
  saveDomainCards(); renderDomainCards();
});
renderDomainCards();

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

const storageKey = roomStorageKey("daggerheart-dashboard-sheet-v1");
let restoringSheet = false;
const experiences = document.getElementById("experiences");
const featureStorageKey = roomStorageKey("daggerheart-dashboard-character-features-v1");
const characterFeatureStatesKey = `${featureStorageKey}-accordion-states`;
let characterFeatureStates = {};
try {
  characterFeatureStates = JSON.parse(localStorage.getItem(characterFeatureStatesKey) || "{}") || {};
} catch (error) {
  console.warn("Could not restore character feature accordion states.", error);
}
document.querySelectorAll(".character-feature-block").forEach((feature, index) => {
  const header = feature.querySelector(".character-card-header");
  const stateKey = feature.dataset.characterFeatureAccordion || `section-${index}`;
  const isExpanded = characterFeatureStates[stateKey] === true;
  feature.classList.toggle("collapsed", !isExpanded);
  header.setAttribute("aria-expanded", String(isExpanded));
  const toggleDescription = () => {
    const collapsed = feature.classList.toggle("collapsed");
    const expanded = !collapsed;
    header.setAttribute("aria-expanded", String(expanded));
    characterFeatureStates[stateKey] = expanded;
    try {
      localStorage.setItem(characterFeatureStatesKey, JSON.stringify(characterFeatureStates));
    } catch (error) {
      console.warn("Could not save character feature accordion states.", error);
    }
  };
  header.addEventListener("click", toggleDescription);
  header.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    toggleDescription();
  });
});
const featureFieldNames = ["ancestry-title-1", "ancestry-description-1", "ancestry-title-2", "ancestry-description-2", "community-title", "community-description", "hope-title", "hope-description", "transformation-title-1", "transformation-description-1", "transformation-title-2", "transformation-description-2", "sub-class-foundation-title", "sub-class-foundation-description", "sub-class-specialization-title", "sub-class-specialization-description", "sub-class-mastery-title", "sub-class-mastery-description"];
const subClassFeatureTiers = ["foundation", "specialization", "mastery"];
function syncSubClassFeatures(values) {
  subClassFeatureTiers.forEach((tier) => {
    document.querySelector(`[data-character-feature-title="sub-class-${tier}"]`).textContent = values[`sub-class-${tier}-title`] || t(`character.${tier}Feature`).toUpperCase();
    renderActionDescription(document.querySelector(`[data-character-feature-description="sub-class-${tier}"]`), values[`sub-class-${tier}-description`] || "—");
  });
}
function readClassFeatures() {
  try { return JSON.parse(localStorage.getItem(`${featureStorageKey}-class-list`) || "null") || [{ title: "", description: "" }]; }
  catch { return [{ title: "", description: "" }]; }
}
let classFeatures = readClassFeatures();
function saveClassFeatures() {
  try { localStorage.setItem(`${featureStorageKey}-class-list`, JSON.stringify(classFeatures)); }
  catch (error) { console.warn("Could not save class features locally.", error); }
}
function renderClassFeatures() {
  const displayList = document.querySelector('[data-character-features="class"]');
  const editList = document.querySelector('[data-character-feature-edit-list="class"]');
  displayList.replaceChildren();
  editList.replaceChildren();
  classFeatures.forEach((feature, index) => {
    const displayCard = document.createElement("article");
    displayCard.className = "character-feature-entry";
    const title = document.createElement("h4"); title.textContent = feature.title || "—";
    const description = document.createElement("div"); description.className = "character-feature-description"; renderActionDescription(description, feature.description || "—");
    displayCard.append(title, description); displayList.append(displayCard);
    const editCard = document.createElement("div"); editCard.className = "character-feature-edit-card";
    const deleteButton = document.createElement("button"); deleteButton.type = "button"; deleteButton.className = "character-feature-delete"; deleteButton.textContent = "✕"; deleteButton.setAttribute("aria-label", t("character.deleteFeature")); deleteButton.title = t("character.deleteFeature");
    deleteButton.addEventListener("click", () => {
      if (!confirm(t("character.confirmDeleteFeature"))) return;
      classFeatures.splice(index, 1); saveClassFeatures(); renderClassFeatures();
    });
    const titleLabel = document.createElement("label"); titleLabel.className = "character-feature-edit-field"; titleLabel.textContent = t("character.classFeatureTitle");
    const titleInput = document.createElement("input"); titleInput.type = "text"; titleInput.value = feature.title; titleInput.addEventListener("input", () => { feature.title = titleInput.value; title.textContent = feature.title || "—"; saveClassFeatures(); });
    titleLabel.append(titleInput);
    const descriptionLabel = document.createElement("label"); descriptionLabel.className = "character-feature-edit-field"; descriptionLabel.textContent = t("character.classFeatureDescription");
    const descriptionInput = document.createElement("textarea"); descriptionInput.value = feature.description; descriptionInput.addEventListener("input", () => { feature.description = descriptionInput.value; renderActionDescription(description, feature.description || "—"); saveClassFeatures(); });
    descriptionLabel.append(descriptionInput);
    const titleRow = document.createElement("div"); titleRow.className = "character-feature-title-row-edit";
    titleRow.append(titleLabel, deleteButton);
    editCard.append(titleRow, descriptionLabel); editList.append(editCard);
  });
}
function syncCharacterFeatures(persist = true) {
  const values = Object.fromEntries(featureFieldNames.map((field) => [field, document.querySelector(`[data-character-feature-field="${field}"]`).value]));
  document.querySelector('[data-character-feature-heading="community"]').textContent = t("character.communityFeaturesPlural");
  document.querySelector('[data-i18n="character.communityFeatureTitle"]').textContent = t("character.communityFeatureTitle");
  document.querySelector('[data-i18n="character.communityFeatureDescription"]').textContent = t("character.communityFeatureDescription");
  [1, 2].forEach((index) => {
    document.querySelector(`[data-character-feature-title="ancestry-${index}"]`).textContent = values[`ancestry-title-${index}`] || "—";
    renderActionDescription(document.querySelector(`[data-character-feature-description="ancestry-${index}"]`), values[`ancestry-description-${index}`] || "—");
  });
  document.querySelector('[data-character-feature-title="community"]').textContent = values["community-title"] || "—";
  renderActionDescription(document.querySelector('[data-character-feature-description="community"]'), values["community-description"] || "—");
  document.querySelector('[data-character-feature-title="hope"]').textContent = values["hope-title"] || "—";
  renderActionDescription(document.querySelector('[data-character-feature-description="hope"]'), values["hope-description"] || "—");
  [1, 2].forEach((index) => {
    document.querySelector(`[data-character-feature-title="transformation-${index}"]`).textContent = values[`transformation-title-${index}`] || "—";
    renderActionDescription(document.querySelector(`[data-character-feature-description="transformation-${index}"]`), values[`transformation-description-${index}`] || "—");
  });
  const transformationSelected = Boolean(document.querySelector('[data-character-field="transformation"]').value);
  document.querySelector("[data-transformation-features]").hidden = !transformationSelected;
  const origins = document.querySelector(".character-origins");
  origins.classList.toggle("has-transformation", transformationSelected);
  const visibleFields = Array.from(origins.children).filter((field) => field !== document.querySelector(".transformation-field") || transformationSelected).length;
  origins.style.setProperty("--origin-column-count", String(visibleFields));
  syncSubClassFeatures(values);
  if (persist) {
    try { localStorage.setItem(featureStorageKey, JSON.stringify(values)); } catch (error) { console.warn("Could not save character features locally.", error); }
  }
}
renderClassFeatures();
document.querySelector('[data-character-feature-add="class"]').addEventListener("click", () => {
  classFeatures.push({ title: "", description: "" });
  saveClassFeatures();
  renderClassFeatures();
});
try {
  const savedFeatures = JSON.parse(localStorage.getItem(featureStorageKey) || "{}");
  featureFieldNames.forEach((field) => {
    const input = document.querySelector(`[data-character-feature-field="${field}"]`);
    if (typeof savedFeatures[field] === "string") input.value = savedFeatures[field];
    input.addEventListener("input", syncCharacterFeatures);
  });
} catch (error) { console.warn("Could not restore character features locally.", error); }
syncCharacterFeatures();
window.addEventListener("locale-changed", () => {
  syncCharacterFeatures();
  renderClassFeatures();
});

const classDomainsByClass = {
  assassin: ["blade", "midnight"], bard: ["codex", "grace"], brawler: ["bone", "valor"],
  druid: ["arcana", "sage"], guardian: ["blade", "valor"], ranger: ["bone", "sage"],
  rogue: ["grace", "midnight"], seraph: ["splendor", "valor"], sorcerer: ["arcana", "midnight"],
  warlock: ["dread", "grace"], warrior: ["blade", "bone"], witch: ["dread", "sage"],
  wizard: ["codex", "splendor"],
};
const subClassesByClass = {
  assassin: ["executionersGuild", "poisonersGuild"], bard: ["troubadour", "wordsmith"],
  brawler: ["juggernaut", "martialArtist"], druid: ["wardenOfRenewal", "wardenOfTheElements"],
  guardian: ["stalwart", "vengeance"], ranger: ["beastbound", "wayfinder"],
  rogue: ["nightwalker", "syndicate"], seraph: ["divineWielder", "wingedSentinel"],
  sorcerer: ["elementalOrigin", "primalOrigin"], warlock: ["pactOfTheEndless", "pactOfTheWrathful"],
  warrior: ["callOfTheBrave", "callOfTheSlayer"], witch: ["hedge", "moon"],
  wizard: ["schoolOfKnowledge", "schoolOfWar"],
};
const subClassSelect = document.getElementById("character-sub-class-input");
function updateClassDomains() {
  const classKey = document.getElementById("character-class-input").value;
  const domains = classDomainsByClass[classKey] || [];
  domains.forEach((domain, index) => {
    const output = document.querySelector(`[data-character="domain-${index + 1}"]`);
    if (output) {
      output.textContent = t(`domainCards.domains.${domain}`);
      output.className = `domain-chip domain-${domain}`;
      document.documentElement.style.setProperty(`--character-domain-${index + 1}`, `var(--domain-${domain})`);
    }
  });
  for (let index = domains.length; index < 2; index += 1) {
    const output = document.querySelector(`[data-character="domain-${index + 1}"]`);
    if (output) {
      output.textContent = "—";
      output.className = "domain-chip";
      document.documentElement.style.removeProperty(`--character-domain-${index + 1}`);
    }
  }
  const [firstDomain, secondDomain] = domains;
  if (firstDomain && secondDomain) {
    const firstColor = getComputedStyle(document.documentElement).getPropertyValue(`--domain-${firstDomain}`).trim();
    const secondColor = getComputedStyle(document.documentElement).getPropertyValue(`--domain-${secondDomain}`).trim();
    document.documentElement.style.setProperty("--character-image-domain-glow", `linear-gradient(135deg, ${firstColor}, ${secondColor})`);
  } else {
    document.documentElement.style.removeProperty("--character-image-domain-glow");
  }
}
function updateSubClassOptions(selectedValue = subClassSelect.value) {
  const classKey = document.getElementById("character-class-input").value;
  const subClassKeys = subClassesByClass[classKey] || [];
  subClassSelect.replaceChildren(new Option("—", ""), ...subClassKeys.map((key) => new Option(t(`character.subClasses.${key}`), key)));
  subClassSelect.value = subClassKeys.includes(selectedValue) ? selectedValue : "";
}
document.getElementById("character-class-input").addEventListener("change", () => {
  updateSubClassOptions("");
  syncCharacterIdentity();
});
updateClassDomains();

const MAX_CHARACTER_IMAGE_SIZE = 2 * 1024 * 1024;
const characterImageInput = document.getElementById("character-image-input");
const characterImageButton = document.getElementById("character-image-button");
const characterImagePreview = document.getElementById("character-image-preview");
try {
  const savedImage = JSON.parse(localStorage.getItem(characterImageStorageKey) || "null");
  if (savedImage && typeof savedImage.name === "string" && typeof savedImage.dataUrl === "string"
      && savedImage.dataUrl.startsWith("data:image/")) {
    characterImageButton.textContent = savedImage.name;
    characterImagePreview.src = savedImage.dataUrl;
    characterImagePreview.hidden = false;
    characterImagePreview.tabIndex = 0;
    characterImagePreview.setAttribute("role", "button");
    characterImagePreview.setAttribute("aria-label", "Enlarge character portrait");
  }
} catch (error) {
  console.warn("Could not read the room-specific character image.", error);
}
characterImagePreview.tabIndex = 0;
characterImagePreview.setAttribute("role", "button");
characterImagePreview.setAttribute("aria-label", "Enlarge character portrait");
const toggleCharacterImageSize = () => {
  const from = characterImagePreview.getBoundingClientRect();
  characterImagePreview.classList.toggle("enlarged");
  const to = characterImagePreview.getBoundingClientRect();
  const scaleX = from.width / to.width;
  const scaleY = from.height / to.height;
  characterImagePreview.animate([
    { transformOrigin: "top left", transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${scaleX}, ${scaleY})` },
    { transformOrigin: "top left", transform: "none" },
  ], { duration: 200, easing: "ease", fill: "both" }).onfinish = (event) => event.currentTarget.cancel();
};
characterImagePreview.addEventListener("click", toggleCharacterImageSize);
characterImagePreview.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggleCharacterImageSize(); }
});
characterImageButton.addEventListener("click", () => characterImageInput.click());
characterImageInput.addEventListener("change", () => {
  const [file] = characterImageInput.files;
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    window.alert(t("errors.invalidCharacterImage"));
    characterImageInput.value = "";
    return;
  }
  if (file.size > MAX_CHARACTER_IMAGE_SIZE) {
    window.alert(t("errors.characterImageTooLarge", { limit: MAX_CHARACTER_IMAGE_SIZE / (1024 * 1024) }));
    characterImageInput.value = "";
    return;
  }
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      const dataUrl = reader.result;
      if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
        throw createLocalizedError("errors.invalidCharacterImage");
      }
      localStorage.setItem(characterImageStorageKey, JSON.stringify({ name: file.name, dataUrl }));
      characterImageButton.textContent = file.name;
      characterImagePreview.src = dataUrl;
      characterImagePreview.hidden = false;
    } catch (error) {
      console.warn("Could not save the room-specific character image.", error);
      window.alert(getLocalizedErrorMessage(error, "errors.characterImageSaveFailed"));
    }
  });
  reader.addEventListener("error", () => window.alert(t("errors.invalidCharacterImage")));
  reader.readAsDataURL(file);
});

function syncCharacterIdentity() {
  let selectedAncestries = 0;
  document.querySelectorAll("[data-character-field]").forEach((input) => {
    const output = document.querySelector(`[data-character="${input.dataset.characterField}"]`);
    const displayValue = input instanceof HTMLSelectElement ? input.selectedOptions[0]?.textContent : input.value.trim();
    if (output) output.textContent = displayValue || (input.dataset.characterField === "level" ? "1" : "—");
    if (input.matches('[data-character-field^="ancestry-"]')) {
      const isSelected = Boolean(input.value);
      if (isSelected) selectedAncestries += 1;
      input.closest(".character-ancestry-item")?.classList.toggle("is-empty", !isSelected);
    }
  });
  updateClassDomains();
  const origins = document.querySelector(".character-origins");
  origins.classList.toggle("has-one-ancestry", selectedAncestries === 1);
  const transformationField = origins.querySelector(".transformation-field");
  const transformationSelected = Boolean(transformationField.querySelector("select").value);
  transformationField.hidden = !transformationSelected && !document.body.classList.contains("edit-mode");
  document.querySelector("[data-transformation-features]").hidden = !transformationSelected;
  origins.classList.toggle("has-transformation", transformationSelected);
  const visibleFieldCount = Array.from(origins.children).filter((field) => getComputedStyle(field).display !== "none").length;
  origins.style.setProperty("--origin-column-count", String(visibleFieldCount));
  const featureColumns = document.querySelector(".character-feature-columns");
  featureColumns.classList.toggle("has-transformation-features", transformationSelected);
}
document.querySelectorAll("[data-character-field]").forEach((input) => {
  input.addEventListener("input", () => {
    syncCharacterIdentity();
    saveSheet();
  });
  input.addEventListener("change", () => {
    if (input.dataset.characterField === "level" && input.value !== "") {
      input.value = String(Math.min(10, Math.max(1, Number(input.value))));
    }
    syncCharacterIdentity();
    saveSheet();
  });
});

function getStableFormControls() {
  const fields = Array.from(document.querySelectorAll(
    'main input:not(#experiences input):not(#import-json-file):not([data-character-field]):not([data-character-feature-field]):not([data-equipment-field]), main textarea:not([data-character-feature-field]):not([data-equipment-field]), #roll-duality-toggle',
  )).filter((field) => !field.closest(".domain-card, .character-feature-edit-list, #custom-rolls"));
  const entries = fields.map((field) => {
    const key = field.dataset.saveKey || field.id || field.name || field.dataset.trackSize;
    if (!key) throw new Error("A form field is missing a stable save key.");
    return [key, field];
  });
  const keys = entries.map(([key]) => key);
  if (new Set(keys).size !== keys.length) throw new Error("Form field save keys must be unique.");
  return entries;
}

const HOPE_MAX = Number(document.querySelector('[data-track-size="hope"]').max);
function clampHopeValue(value) {
  const requested = Number(value);
  return String(Math.max(0, Math.min(HOPE_MAX, Math.floor(Number.isFinite(requested) ? requested : 0))));
}

function clampHopeBackup(sheet) {
  if (!sheet || typeof sheet !== "object" || Array.isArray(sheet)) return;
  const fields = sheet.fields;
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return;
  const hopeField = fields["track-hope-size"];
  if (!hopeField || typeof hopeField !== "object" || Array.isArray(hopeField)) return;
  if (typeof hopeField.value === "string" || typeof hopeField.value === "number") {
    hopeField.value = clampHopeValue(hopeField.value);
  }
}

function getStableFormFieldEntries() {
  return Object.fromEntries(getStableFormControls().map(([key, field]) => {
    if (key === "track-hope-size") {
      const clampedValue = clampHopeValue(field.value);
      if (field.value !== clampedValue) {
        field.value = clampedValue;
        renderTrack(document.querySelector(".hope-pips"), clampedValue);
        syncSidebarHope();
      }
    }
    return [key, field.type === "checkbox" ? { checked: field.checked } : { value: field.value }];
  }));
}

function validateStableFormValues(values) {
  if (!values || typeof values !== "object" || Array.isArray(values)) return false;
  let controls;
  try {
    controls = getStableFormControls();
  } catch {
    return false;
  }
  const keys = controls.map(([key]) => key);
  const savedKeys = Object.keys(values);
  if (savedKeys.length !== keys.length || keys.some((key) => !Object.hasOwn(values, key))) return false;
  return controls.every(([key, field]) => {
    const value = values[key];
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    if (field.type === "checkbox") return typeof value.checked === "boolean" && Object.keys(value).length === 1;
    return typeof value.value === "string" && Object.keys(value).length === 1;
  });
}

function getSheetData() {
  const weaponSlots = Array.from(document.querySelectorAll(".weapon-slot")).map((slot) =>
    Object.fromEntries(Array.from(slot.querySelectorAll("[data-equipment-field]")).map((field) => [field.dataset.equipmentField, field.value])),
  );
  const armorSlots = Array.from(document.querySelectorAll(".armor-slot")).map((slot) =>
    Object.fromEntries(Array.from(slot.querySelectorAll("[data-equipment-field]")).map((field) => [field.dataset.equipmentField, field.value])),
  );
  const fields = getStableFormFieldEntries();
  const tracks = Array.from(document.querySelectorAll(".pips")).map((track) => ({
    id: track.dataset.track || null,
    marked: Array.from(track.children).map((pip) => pip.classList.contains("on")),
  }));
  const traits = Array.from(document.querySelectorAll(".trait-toggle")).map((toggle) => ({
    id: toggle.closest(".trait").querySelector("h3").dataset.i18n?.replace("trait.", "") || null,
  }));
  const equipmentFields = Object.fromEntries(
    Array.from(document.querySelectorAll("[data-equipment-field]"))
      .map((field) => [field.dataset.equipmentField, field.value]),
  );
  const experienceRows = Array.from(document.querySelectorAll("#experiences .experience")).map((row) => ({
    name: row.querySelector('input[type="text"]').value,
    value: row.querySelector('input[type="number"]').value,
  }));

  return {
    version: 1,
    fields,
    character: Object.fromEntries(Array.from(document.querySelectorAll("[data-character-field]")).map((input) => [input.dataset.characterField, input.value])),
    equipmentFields,
    weaponSlots,
    armorSlots,
    tracks,
    traits,
    experienceRows,
    customRollRows: Array.from(customRolls.querySelectorAll(".custom-roll-row")).map((row) => ({
      title: row.querySelector('[data-field="title"]').value,
      description: row.querySelector('[data-field="description"]').value,
      notation: row.querySelector('[data-field="notation"]').value,
      selected: row.querySelector(".custom-roll-select").getAttribute("aria-pressed") === "true",
      adjustment: row.querySelector(".custom-roll-select").dataset.adjustment || "none",
    })),
    mode: modeToggleButton.dataset.mode,
    notes: serializeNotesEditor(),
  };
}

function saveSheet() {
  if (restoringSheet) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(getSheetData()));
  } catch (error) {
    console.warn("Could not save the character sheet locally.", error);
  }
  queueCharacterSummarySync();
}

function discardSavedSheet() {
  try {
    localStorage.removeItem(storageKey);
  } catch (error) {
    console.warn("Could not clear the invalid locally saved character sheet.", error);
  }
}

function restoreSheet(data = null) {
  let saved = data;
  if (!saved) {
    try {
      saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    } catch (error) {
      console.warn("Could not read the locally saved character sheet.", error);
      discardSavedSheet();
      return;
    }
  }
  clampHopeBackup(saved);
  if (!saved || typeof saved !== "object" || Array.isArray(saved) || !validateSheetBackup(saved)) {
    if (data === null) {
      console.warn("The locally saved character sheet has an invalid format; starting with default values.");
      discardSavedSheet();
      return;
    }
    throw createLocalizedError("errors.invalidCharacterSheet");
  }

  restoringSheet = true;
  try {
    if (saved.character && typeof saved.character === "object") {
      document.querySelectorAll("[data-character-field]").forEach((input) => {
        const value = saved.character[input.dataset.characterField];
        if (value !== undefined && value !== null) input.value = String(value);
      });
      updateSubClassOptions(saved.character["sub-class"] || "");
      syncCharacterIdentity();
    }
    if (!validateStableFormValues(saved.fields)) throw createLocalizedError("errors.invalidFormValues");
    getStableFormControls().forEach(([key, field]) => {
      const stored = saved.fields[key];
      if (field.type === "checkbox") field.checked = stored.checked;
      else field.value = key === "track-hope-size" ? clampHopeValue(stored.value) : stored.value;
    });

    if (Array.isArray(saved.weaponSlots) && saved.weaponSlots.length) {
      const slots = document.querySelector(".weapon-slots");
      const templates = Array.from(slots.querySelectorAll(".weapon-slot"));
      const template = templates[0];
      while (slots.querySelectorAll(".weapon-slot").length > saved.weaponSlots.length) {
        slots.lastElementChild.remove();
      }
      while (slots.querySelectorAll(".weapon-slot").length < saved.weaponSlots.length) {
        const clone = template.cloneNode(true);
        slots.append(clone);
        bindWeaponSlotControls(clone);
      }
      Array.from(slots.querySelectorAll(".weapon-slot")).forEach((slot, index) => {
        Object.entries(saved.weaponSlots[index] || {}).forEach(([key, value]) => {
          const field = slot.querySelector(`[data-equipment-field="${key}"]`);
          if (field) field.value = String(value ?? "");
        });
      });
    }

    if (Array.isArray(saved.armorSlots) && saved.armorSlots.length) {
      const slots = document.querySelector(".armor-slots");
      const template = slots.querySelector(".armor-slot");
      while (slots.querySelectorAll(".armor-slot").length > saved.armorSlots.length) slots.lastElementChild.remove();
      while (slots.querySelectorAll(".armor-slot").length < saved.armorSlots.length) {
        const clone = template.cloneNode(true);
        slots.append(clone);
        bindArmorSlotControls(clone);
      }
      Array.from(slots.querySelectorAll(".armor-slot")).forEach((slot, index) => {
        Object.entries(saved.armorSlots[index] || {}).forEach(([key, value]) => {
          const field = slot.querySelector(`[data-equipment-field="${key}"]`);
          if (field) field.value = String(value ?? "");
        });
      });
    }

    if (saved.equipmentFields && typeof saved.equipmentFields === "object") {
      document.querySelectorAll("[data-equipment-field]").forEach((field) => {
        const value = saved.equipmentFields[field.dataset.equipmentField];
        if (typeof value === "string") field.value = value;
      });
    }

    customRolls.replaceChildren();
    (saved.customRollRows || []).forEach((values) => {
      const row = createCustomRollRow(values);
      row.querySelector(".custom-roll-select").checked = values.selected === true;
      row.querySelector(".custom-roll-select").setAttribute("aria-pressed", String(values.selected === true));
      row.querySelector(".custom-roll-select").dataset.adjustment = values.adjustment || "none";
    });
    updateCustomRollMode();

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

    document.querySelectorAll(".trait-toggle").forEach((toggle) => {
      toggle.setAttribute("aria-pressed", "false");
      toggle.setAttribute("data-roll-adjustment", "none");
    });
    modeToggleButton.dataset.mode = saved.mode === "passive" ? "passive" : "active";
    document.body.classList.toggle("edit-mode", modeToggleButton.dataset.mode === "passive");
    renderNotesForMode();
    updateModeToggle();
    updateCustomRollMode();
    addDomainCardCard.hidden = modeToggleButton.dataset.mode !== "passive";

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
    refreshTrackSizes();
    if (typeof saved.notes === "string") loadNotes(saved.notes);
  } catch (error) {
    if (data !== null) throw error;
    console.warn("Could not restore the locally saved character sheet.", error);
  } finally {
    restoringSheet = false;
  }
}

traitRollButton?.addEventListener("click", () => {
  const extraNotation = extraDiceNotationInput.value.trim();
  const activeDamageButton = document.querySelector('.weapon-dice .weapon-roll-toggle[aria-pressed="true"]');
  if (activeDamageButton) {
    const weaponSlot = activeDamageButton.closest(".weapon-slot");
    const notationInput = weaponSlot.querySelector('input[data-equipment-field$="damage-dice"]');
    const notation = notationInput?.value.trim() || "";
    const proficiency = document.querySelectorAll(".proficiency-pips .pip.on").length;
    const match = notation.match(/^([0-9]*)d([0-9]+)(.*)$/i);
    if (!match || proficiency < 1) {
      sheetRollDescription.textContent = "Damage Dice notation or Proficiency is invalid.";
      return;
    }
    const diceCount = Number(match[1] || 1) * proficiency;
    const baseNotation = `${diceCount}d${match[2]}${match[3]}`;
    const critical = activeDamageButton.dataset.selection === "critical";
    const criticalBonus = critical ? diceCount * Number(match[2]) : 0;
    const expandedNotation = critical ? `${baseNotation}+${criticalBonus}` : baseNotation;
    const finalNotation = extraNotation ? `${expandedNotation}+${extraNotation}` : expandedNotation;
    const damageType = weaponSlot.querySelector('[data-equipment-field$="damage-type"]')?.value;
    const label = `${finalNotation}${critical ? " (Critical)" : ""}`;
    traitRollButton.disabled = true;
    clearExtraNotationAfterRoll = Boolean(extraNotation);
    document.querySelectorAll(".weapon-roll-toggle, .proficiency-pips .pip").forEach((button) => {
      button.disabled = true;
    });
    sheetRollDescription.textContent = label;
    document.dispatchEvent(new CustomEvent("daggerheart:damage-roll", {
      detail: {
        notation: finalNotation,
        label,
        critical,
        damageType,
        weaponName: weaponSlot.querySelector('[data-equipment-field$="-name"]')?.value.trim() || "Weapon",
        damageTypeLabel: t(`equipment.${damageType === "physical" ? "physical" : "magic"}`),
      },
    }));
    return;
  }
  const trait = getSelectedTrait();
  const selectedCustomRoll = customRolls.querySelector('.custom-roll-select[aria-pressed="true"]')?.closest(".custom-roll-row");
  if (extraNotation && !trait && !selectedCustomRoll) {
    const notation = extraNotation;
    clearExtraNotationAfterRoll = true;
    document.dispatchEvent(new CustomEvent("daggerheart:custom-roll", { detail: { notation, label: notation } }));
    return;
  }
  if (!trait) {
    if (selectedCustomRoll) {
      const notation = selectedCustomRoll.querySelector('[data-field="notation"]').value.trim();
      const match = notation.match(/^\[(trait|damage|reaction|general):([^\]]+)\]$/i);
      if (!match) { sheetRollDescription.textContent = "Invalid custom roll syntax."; return; }
      const kind = match[1].toLowerCase();
      const [rollValue, inlineLabel] = match[2].trim().split("|", 2);
      const label = inlineLabel?.trim() || selectedCustomRoll.querySelector('[data-field="title"]').value.trim() || rollValue;
      if (kind === "general" || kind === "damage") {
        document.dispatchEvent(new CustomEvent("daggerheart:custom-roll", { detail: { notation: rollValue.trim(), label } }));
      } else if (kind === "trait") {
        const traitAndNotation = rollValue.trim();
        const separator = traitAndNotation.indexOf(":");
        const traitValue = (separator < 0 ? traitAndNotation : traitAndNotation.slice(0, separator)).trim();
        const traitKey = actionTraitKeys.find((key) => key === traitValue.toLowerCase() || t(`trait.${key}`).toLowerCase() === traitValue.toLowerCase());
        if (!traitKey) { sheetRollDescription.textContent = "Invalid trait in custom roll."; return; }
        const toggle = document.querySelector(`.trait h3[data-i18n="trait.${traitKey}"]`)?.closest(".trait")?.querySelector(".trait-toggle");
        const adjustment = selectedCustomRoll.querySelector(".custom-roll-select").dataset.adjustment || "none";
        document.dispatchEvent(new CustomEvent("daggerheart:action-roll", { detail: { kind, trait: traitKey, notation: separator < 0 ? "" : traitAndNotation.slice(separator + 1).trim(), label, adjustment, duality: dualityToggle.checked } }));
      } else {
        const value = rollValue.trim();
        const separator = value.indexOf(":");
        const traitValue = kind === "damage" ? "" : separator < 0 ? value : value.slice(0, separator).trim();
        const diceValue = kind === "damage" ? value : separator < 0 ? "" : value.slice(separator + 1).trim();
        const traitKey = actionTraitKeys.find((key) => key === traitValue.toLowerCase() || t(`trait.${key}`).toLowerCase() === traitValue.toLowerCase());
        if ((kind === "trait" || kind === "reaction") && !traitKey) { sheetRollDescription.textContent = "Invalid trait in custom roll."; return; }
        if (kind !== "damage" && !traitKey) { sheetRollDescription.textContent = "Invalid custom roll syntax."; return; }
        const adjustment = kind === "trait" ? selectedCustomRoll.querySelector(".custom-roll-select").dataset.adjustment || "none" : undefined;
        document.dispatchEvent(new CustomEvent("daggerheart:action-roll", { detail: { kind, trait: traitKey, notation: diceValue, label, duality: dualityToggle.checked, adjustment } }));
      }
      traitRollButton.disabled = true;
      return;
    }
    return;
  }
  let combinedCustomNotation = "";
  let combinedCustomLabel = "";
  if (selectedCustomRoll) {
    const notation = selectedCustomRoll.querySelector('[data-field="notation"]').value.trim();
    const match = notation.match(/^\[(trait|damage|reaction|general):([^\]]+)\]$/i);
    if (!match) { sheetRollDescription.textContent = "Invalid custom roll syntax."; return; }
    const kind = match[1].toLowerCase();
    const [value, inlineLabel] = match[2].trim().split("|", 2);
    if (kind !== "general" && kind !== "damage") {
      sheetRollDescription.textContent = "Only general or damage custom rolls can be combined with a selected trait.";
      return;
    }
    combinedCustomNotation = value.trim();
    combinedCustomLabel = inlineLabel?.trim() || selectedCustomRoll.querySelector('[data-field="title"]').value.trim();
  }
  const traitKey = trait.querySelector("h3").dataset.i18n?.replace("trait.", "") || "evasion";
  const traitName = t(`trait.${traitKey}`);
  const adjustment = trait.querySelector(".trait-toggle").getAttribute("data-roll-adjustment") || "none";
  const activeExperiences = Array.from(document.querySelectorAll('.experience-toggle[aria-pressed="true"]'))
    .map((toggle) => toggle.closest(".experience"));
  const experienceEntries = activeExperiences.map((row) => ({
    name: row.querySelector('input[type="text"]').value.trim() || t("fields.experience"),
    value: row.querySelector('input[type="number"]').value || "0",
  }));
  if (experienceEntries.length > getAvailableHope()) {
    sheetRollDescription.textContent = t("status.notEnoughHopeForExperiences");
    return;
  }
  if (experienceEntries.length && selectedCustomRoll) {
    sheetRollDescription.textContent = t("status.experiencesTraitRollOnly");
    return;
  }
  lastRollSummary = "";
  const rollDescription = [
    t("traits.selectWithValue", { name: traitName, value: trait.querySelector('.trait-value input[type="number"]').value }),
    adjustment === "bonus" ? t("traits.advantage") : adjustment === "penalty" ? t("traits.disadvantage") : "",
    ...experienceEntries.map((experience) => t("traits.experienceBonus", experience)),
    extraNotation ? `+ ${extraNotation}` : "",
    combinedCustomLabel || (combinedCustomNotation ? `+ ${combinedCustomNotation}` : ""),
  ].filter(Boolean).join(" ");
  traitRollButton.disabled = true;
  if (extraNotation) clearExtraNotationAfterRoll = true;
  sheetRollDescription.textContent = rollDescription;
  document.dispatchEvent(new CustomEvent("daggerheart:trait-roll", {
    detail: {
      trait: traitKey,
      traitLabel: traitName,
      value: trait.querySelector('.trait-value input[type="number"]').value,
      adjustment,
      experienceEntries,
      hopeCost: experienceEntries.length,
      duality: dualityToggle.checked,
      extraNotation: `${extraNotation}${extraNotation && combinedCustomNotation && !/^[+-]/.test(combinedCustomNotation) ? "+" : ""}${combinedCustomNotation}`,
      description: rollDescription,
    },
  }));
  traitRollButton.focus();
});

function createWeaponSlot(index) {
  const template = document.querySelector(".weapon-slot");
  const slot = template.cloneNode(true);
  slot.querySelector(".weapon-edit-controls")?.remove();
  const prefix = `weapon-${Date.now()}-${index}`;
  slot.querySelectorAll("[data-equipment-field]").forEach((field) => {
    const old = field.dataset.equipmentField;
    const suffix = old.replace(/^(primary|secondary)-/, "");
    field.dataset.equipmentField = `${prefix}-${suffix}`;
    if (field.matches("input, textarea")) field.value = "";
    if (field instanceof HTMLSelectElement) field.selectedIndex = 0;
  });
  slot.querySelectorAll(".weapon-roll-toggle").forEach((button) => {
    button.setAttribute("aria-pressed", "false");
    button.disabled = true;
  });
  const controls = document.createElement("div");
  controls.className = "domain-card-edit-controls weapon-edit-controls";
  controls.innerHTML = `<button type="button" data-move="up" aria-label="${t("domainCards.moveUp")}" title="${t("domainCards.moveUp")}">↑</button><button type="button" class="domain-card-delete" aria-label="${t("domainCards.delete")}" title="${t("domainCards.delete")}">✕</button><button type="button" data-move="down" aria-label="${t("domainCards.moveDown")}" title="${t("domainCards.moveDown")}">↓</button>`;
  slot.append(controls);
  const nameField = slot.querySelector(".weapon-name span");
  nameField.textContent = t("equipment.weaponName");
  return slot;
}

document.getElementById("add-weapon")?.addEventListener("click", () => {
  const slots = document.querySelector(".weapon-slots");
  const slot = createWeaponSlot(slots.querySelectorAll(".weapon-slot").length);
  slots.append(slot);
  bindWeaponSlotControls(slot);
  saveSheet();
});

function bindWeaponSlotControls(slot) {
  slot.querySelector(".domain-card-delete")?.addEventListener("click", () => {
    const name = slot.querySelector('.weapon-name input')?.value.trim() || t("equipment.weaponName");
    if (!confirm(t("equipment.confirmDeleteWeapon", { name }))) return;
    slot.remove();
    saveSheet();
  });
  slot.querySelectorAll("[data-move]").forEach((button) => button.addEventListener("click", () => {
    const slots = Array.from(document.querySelectorAll(".weapon-slot"));
    const index = slots.indexOf(slot);
    const target = index + (button.dataset.move === "up" ? -1 : 1);
    if (target < 0 || target >= slots.length) return;
    if (button.dataset.move === "up") slot.previousElementSibling.before(slot);
    else slot.nextElementSibling.after(slot);
    saveSheet();
  }));
}

document.querySelectorAll(".weapon-slot").forEach((slot) => {
  const controls = document.createElement("div");
  controls.className = "domain-card-edit-controls weapon-edit-controls";
  controls.innerHTML = `<button type="button" data-move="up" aria-label="${t("domainCards.moveUp")}" title="${t("domainCards.moveUp")}">↑</button><button type="button" class="domain-card-delete" aria-label="${t("domainCards.delete")}" title="${t("domainCards.delete")}">✕</button><button type="button" data-move="down" aria-label="${t("domainCards.moveDown")}" title="${t("domainCards.moveDown")}">↓</button>`;
  slot.append(controls);
  bindWeaponSlotControls(slot);
});

function bindArmorSlotControls(slot) {
  if (!slot.querySelector(".armor-edit-controls")) {
    const controls = document.createElement("div");
    controls.className = "domain-card-edit-controls weapon-edit-controls armor-edit-controls";
    controls.innerHTML = `<button type="button" data-move="up" aria-label="${t("domainCards.moveUp")}" title="${t("domainCards.moveUp")}">↑</button><button type="button" class="domain-card-delete" aria-label="${t("domainCards.delete")}" title="${t("domainCards.delete")}">✕</button><button type="button" data-move="down" aria-label="${t("domainCards.moveDown")}" title="${t("domainCards.moveDown")}">↓</button>`;
    slot.append(controls);
  }
  slot.querySelector(".domain-card-delete").addEventListener("click", () => {
    const name = slot.querySelector('[data-equipment-field$="armor-name"]')?.value.trim() || t("equipment.armorName");
    if (!confirm(t("equipment.confirmDeleteArmor", { name }))) return;
    slot.remove();
    saveSheet();
  });
  slot.querySelectorAll("[data-move]").forEach((button) => button.addEventListener("click", () => {
    const slots = Array.from(document.querySelectorAll(".armor-slot"));
    const index = slots.indexOf(slot);
    const target = index + (button.dataset.move === "up" ? -1 : 1);
    if (target < 0 || target >= slots.length) return;
    if (button.dataset.move === "up") slot.previousElementSibling.before(slot);
    else slot.nextElementSibling.after(slot);
    saveSheet();
  }));
}

document.querySelectorAll(".armor-slot").forEach(bindArmorSlotControls);
document.getElementById("add-armor")?.addEventListener("click", () => {
  const slots = document.querySelector(".armor-slots");
  const slot = slots.querySelector(".armor-slot").cloneNode(true);
  slot.querySelector(".armor-edit-controls")?.remove();
  const prefix = `armor-${Date.now()}-${slots.querySelectorAll(".armor-slot").length}`;
  slot.querySelectorAll("[data-equipment-field]").forEach((field) => {
    field.dataset.equipmentField = `${prefix}-${field.dataset.equipmentField.replace(/^armor-/, "")}`;
    if (field.matches("input, textarea")) field.value = "";
  });
  slot.querySelectorAll('input[type="number"]').forEach((field) => { field.value = ""; });
  slot.querySelectorAll("textarea").forEach((field) => { field.value = ""; });
  slots.append(slot);
  bindArmorSlotControls(slot);
  saveSheet();
});

function clearAllRollSelections() {
  document.querySelectorAll(".weapon-roll-toggle").forEach((button) => {
    button.setAttribute("aria-pressed", "false");
    button.dataset.selection = "none";
    button.classList.remove("roll-critical", "roll-bonus", "roll-penalty");
  });
  document.querySelectorAll('.trait-toggle[aria-pressed="true"]').forEach((toggle) => {
    toggle.setAttribute("aria-pressed", "false");
    toggle.setAttribute("data-roll-adjustment", "none");
  });
  document.querySelectorAll('.custom-roll-select[aria-pressed="true"]').forEach((selector) => {
    selector.setAttribute("aria-pressed", "false");
    selector.checked = false;
    selector.dataset.adjustment = "none";
  });
  clearSelectedExperience();
  updateModeToggle();
  saveSheet();
}

function clearSelectedExperience() {
  document.querySelectorAll('.experience-toggle[aria-pressed="true"]').forEach((toggle) => {
    toggle.setAttribute("aria-pressed", "false");
  });
  updateExperienceToggles();
  saveSheet();
}

document.addEventListener("daggerheart:experience-hope-spent", () => {
  syncAfterExperienceHopeSpend();
});

document.addEventListener("daggerheart:trait-roll-finished", (event) => {
  if (event.detail?.summary) {
    lastRollSummary = event.detail.summary;
    sheetRollDescription.textContent = lastRollSummary;
    sheetRollDescription.title = lastRollSummary;
  } else {
    lastRollSummary = "";
  }
  clearAllRollSelections();
  if (!lastRollSummary) updateRollDescription();
});

document.addEventListener("click", (event) => {
  const experienceToggle = event.target.closest(".experience-toggle");
  if (experienceToggle && !experienceToggle.disabled) {
    const isSelected = experienceToggle.getAttribute("aria-pressed") === "true";
    if (!isSelected && getAvailableHope() < 1) return;
    experienceToggle.setAttribute("aria-pressed", String(!isSelected));
    if (!isSelected) {
      document.querySelectorAll(".weapon-dice .weapon-roll-toggle").forEach((button) => {
        button.setAttribute("aria-pressed", "false");
      });
    }
    updateExperienceToggles();
    updateRollDescription();
    saveSheet();
    return;
  }

  const weaponDamageToggle = event.target.closest(".weapon-dice .weapon-roll-toggle");
  if (weaponDamageToggle && !weaponDamageToggle.disabled) {
    const wrapper = weaponDamageToggle.closest(".weapon-dice");
    const input = wrapper.querySelector('input[data-equipment-field$="damage-dice"]');
    const stage = weaponDamageToggle.dataset.selection || "none";
    const nextStage = stage === "none" ? "normal" : stage === "normal" ? "critical" : "none";
    if (nextStage !== "none") {
      document.querySelectorAll(".experience-toggle[aria-pressed=\"true\"]").forEach((toggle) => {
        toggle.setAttribute("aria-pressed", "false");
      });
      updateExperienceToggles();
      document.querySelectorAll('.trait-toggle[aria-pressed="true"]').forEach((toggle) => {
        toggle.setAttribute("aria-pressed", "false");
        toggle.setAttribute("data-roll-adjustment", "none");
      });
      document.querySelectorAll(".weapon-trait .weapon-roll-toggle").forEach((button) => {
        button.setAttribute("aria-pressed", "false");
        button.classList.remove("roll-bonus", "roll-penalty");
      });
      document.querySelectorAll(".weapon-dice .weapon-roll-toggle").forEach((button) => {
        button.dataset.selection = button === weaponDamageToggle ? nextStage : "none";
        button.setAttribute("aria-pressed", String(button === weaponDamageToggle));
        button.classList.toggle("roll-critical", button === weaponDamageToggle && nextStage === "critical");
      });
    } else {
      weaponDamageToggle.dataset.selection = "none";
      weaponDamageToggle.setAttribute("aria-pressed", "false");
      weaponDamageToggle.classList.remove("roll-critical");
    }
    updateModeToggle();
    updateRollDescription();
    saveSheet();
    if (nextStage === "none" && input) input.focus();
    return;
  }

  const weaponTraitToggle = event.target.closest(".weapon-trait .weapon-roll-toggle");
  if (weaponTraitToggle && !weaponTraitToggle.disabled) {
    const key = weaponTraitToggle.closest(".weapon-trait").querySelector("select").value;
    const matchingTrait = key && document.querySelector(`.trait h3[data-i18n="trait.${key}"]`)?.closest(".trait")?.querySelector(".trait-toggle");
    if (!matchingTrait) return;

    const isAlreadySelected = weaponTraitToggle.getAttribute("aria-pressed") === "true";
    if (!isAlreadySelected) {
      document.querySelectorAll('.weapon-dice .weapon-roll-toggle[aria-pressed="true"]').forEach((button) => {
        button.setAttribute("aria-pressed", "false");
      });
      document.querySelectorAll(".weapon-trait .weapon-roll-toggle").forEach((button) => {
        button.setAttribute("aria-pressed", String(button === weaponTraitToggle));
        button.classList.remove("roll-bonus", "roll-penalty");
      });
      if (matchingTrait.getAttribute("aria-pressed") !== "true") matchingTrait.click();
    } else {
      matchingTrait.click();
    }
    updateModeToggle();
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
      updateModeToggle();
      updateRollDescription();
      saveSheet();
      return;
    }

    if (!isSelected) {
      document.querySelectorAll(".weapon-dice .weapon-roll-toggle").forEach((button) => {
        button.setAttribute("aria-pressed", "false");
      });
      document.querySelectorAll('.trait-toggle[aria-pressed="true"]').forEach((selectedToggle) => {
        selectedToggle.setAttribute("aria-pressed", "false");
        selectedToggle.setAttribute("data-roll-adjustment", "none");
      });
      document.querySelectorAll(".weapon-dice .weapon-roll-toggle").forEach((button) => button.setAttribute("aria-pressed", "false"));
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
    updateModeToggle();
    updateRollDescription();
    saveSheet();
  }
});

// Experiences: add and delete with confirmation
function createExperienceRow() {
  const row = document.createElement("div");
  row.className = "experience";
  row.innerHTML = `
    <input type="text" placeholder="Experience" />
    <div class="experience-value">
      <input type="number" value="0" />
      <button type="button" class="experience-toggle" aria-label="Experience inactive" aria-pressed="false" title="Activate experience"></button>
    </div>
    <button type="button" class="delete-experience" title="Delete experience" aria-label="Delete experience">✕</button>
  `;
  setExperienceRowMode(row);
  return row;
}

function setExperienceRowMode(row, isActive = modeToggleButton.dataset.mode === "active") {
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
  if (modeToggleButton.dataset.mode === "active") return;
  const row = createExperienceRow();
  experiences.appendChild(row);
  bindExperienceRow(row);
  row.querySelector('input[type="text"]').focus();
});

experiences.querySelectorAll(".experience").forEach((row) => {
  bindExperienceRow(row);
  setExperienceRowMode(row);
});
updateExperienceToggles();

// Leisten: Kreisanzahl folgt dem eingetragenen Maximum; Kreise lassen sich abtragen.
function renderTrack(container, count) {
  const previousMarks = Array.from(container.children).map((pip) => pip.classList.contains("on"));
  const max = container.dataset.track === "hope" ? HOPE_MAX : 100;
  const safeCount = Math.max(0, Math.min(max, Math.floor(Number(count) || 0)));
  container.dataset.count = String(safeCount);
  container.style.setProperty("--hope-pip-count", safeCount);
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
      syncSidebarHope();
      updateExperienceToggles();
      queueCharacterSummarySync();
      saveSheet();
      refreshInlineResourceActions();
    });
    container.appendChild(pip);
  }
}

function refreshTrackSizes() {
  document.querySelectorAll(".pips").forEach((container) => {
    const track = container.dataset.track;
    const sizeInput = track && document.querySelector(`[data-track-size="${track}"]`);
    renderTrack(container, sizeInput ? sizeInput.value : container.dataset.count);
  });
}

document.querySelectorAll(".pips").forEach((container) => {
  const track = container.dataset.track;
  const sizeInput = track && document.querySelector(`[data-track-size="${track}"]`);
  renderTrack(container, sizeInput ? sizeInput.value : container.dataset.count);
  sizeInput?.addEventListener("input", () => {
    renderTrack(container, sizeInput.value);
    syncSidebarHope();
    saveSheet();
  });
});

restoreSheet();
isSheetRestored = true;
queueCharacterSummarySync();
sidebarDualityToggle.checked = dualityToggle.checked;
syncSidebarTraits();
syncSidebarHope();
document.addEventListener("input", (event) => {
  if (event.target.matches("[data-character-field]")) return;
  if (event.target.matches('[data-track-size="hope"]')) updateExperienceToggles();
  refreshInlineResourceActions();
  if (event.target.matches('#experiences input[type="text"]')) updateExperienceToggles();
  if (event.target.matches('.trait-value input[type="number"], .evasion-trait input[type="number"]')) syncSidebarTraits();
  saveSheet();
});
document.addEventListener("change", (event) => {
  if (event.target.matches("[data-character-field]")) return;
  if (event.target.matches(".weapon-trait select")) updateModeToggle();
  saveSheet();
});
document.addEventListener("click", (event) => {
  if (event.target.closest(".pip, #add-experience")) saveSheet();
});
window.addEventListener("beforeunload", saveSheet);

function validateSheetBackup(sheet) {
  const hopeValue = sheet?.fields?.["track-hope-size"]?.value;
  const validHopeValue = hopeValue === undefined || (
    (typeof hopeValue === "string" || typeof hopeValue === "number")
    && Number.isFinite(Number(hopeValue))
    && Number(hopeValue) >= 0
    && Number(hopeValue) <= HOPE_MAX
    && Number.isInteger(Number(hopeValue))
  );
  return sheet && typeof sheet === "object" && !Array.isArray(sheet)
    && sheet.version === 1
    && validateStableFormValues(sheet.fields)
    && validHopeValue
    && (sheet.character === undefined || (sheet.character && typeof sheet.character === "object" && !Array.isArray(sheet.character)
      && Object.values(sheet.character).every((value) => typeof value === "string" || typeof value === "number")))
    && (sheet.equipmentFields === undefined || (sheet.equipmentFields && typeof sheet.equipmentFields === "object" && !Array.isArray(sheet.equipmentFields)
      && Object.values(sheet.equipmentFields).every((value) => typeof value === "string")))
    && (sheet.weaponSlots === undefined || (Array.isArray(sheet.weaponSlots) && sheet.weaponSlots.every((slot) => slot && typeof slot === "object" && !Array.isArray(slot)
      && Object.values(slot).every((value) => typeof value === "string"))))
    && (sheet.armorSlots === undefined || (Array.isArray(sheet.armorSlots) && sheet.armorSlots.every((slot) => slot && typeof slot === "object" && !Array.isArray(slot)
      && Object.values(slot).every((value) => typeof value === "string"))))
    && Array.isArray(sheet.tracks) && sheet.tracks.every((track) => Array.isArray(track)
      ? track.every((marked) => typeof marked === "boolean")
      : track && typeof track === "object" && !Array.isArray(track)
        && (track.id === undefined || track.id === null || typeof track.id === "string")
        && (track.marked === undefined || (Array.isArray(track.marked) && track.marked.every((marked) => typeof marked === "boolean"))))
    && Array.isArray(sheet.traits) && sheet.traits.every((trait) => trait && typeof trait === "object" && !Array.isArray(trait)
      && (trait.id === undefined || trait.id === null || typeof trait.id === "string"))
    && (sheet.customRollRows === undefined || (Array.isArray(sheet.customRollRows) && sheet.customRollRows.every((row) => row && typeof row === "object" && !Array.isArray(row)
      && typeof row.title === "string" && typeof row.description === "string" && typeof row.notation === "string"
      && (row.selected === undefined || typeof row.selected === "boolean")
      && (row.adjustment === undefined || ["none", "bonus", "penalty"].includes(row.adjustment)))))
    && (sheet.notes === undefined || typeof sheet.notes === "string")
    && Array.isArray(sheet.experienceRows) && sheet.experienceRows.every((row) => row && typeof row === "object" && !Array.isArray(row)
      && (row.name === undefined || typeof row.name === "string")
      && (row.value === undefined || typeof row.value === "string" || typeof row.value === "number"))
    && (sheet.mode === undefined || ["active", "passive"].includes(sheet.mode));
}

function validateCharacterFeatures(features) {
  return features && typeof features === "object" && !Array.isArray(features)
    && Object.keys(features).every((key) => featureFieldNames.includes(key))
    && Object.values(features).every((value) => typeof value === "string")
    && featureFieldNames.every((key) => typeof features[key] === "string");
}

function validateClassFeatures(features) {
  return Array.isArray(features) && features.every((feature) => feature && typeof feature === "object" && !Array.isArray(feature)
    && typeof feature.title === "string" && typeof feature.description === "string");
}

function validateDomainCards(cards) {
  return Array.isArray(cards) && cards.every((card) => card && typeof card === "object" && !Array.isArray(card)
    && ["name", "level", "domain", "property", "cost", "description"].every((field) => typeof card[field] === "string"));
}

function readImportStorage(key) {
  const value = localStorage.getItem(key);
  return { exists: value !== null, value };
}

function writeImportStorage(key, value) {
  localStorage.setItem(key, value);
  if (localStorage.getItem(key) !== value) throw createLocalizedError("errors.dataSaveIncomplete");
}

document.getElementById("export-json").addEventListener("click", () => {
  const status = document.getElementById("settings-status");
  let url;
  try {
    const sheetData = getSheetData();
    const characterName = document.querySelector('[data-character-field="name"]')?.value.trim() || "Character";
    const safeCharacterName = characterName.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, "-");
    const timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
    const data = JSON.stringify({
      version: 1,
      sheet: sheetData,
      domainCards,
      characterFeatures: JSON.parse(localStorage.getItem(featureStorageKey) || "{}"),
      classFeatures: JSON.parse(localStorage.getItem(`${featureStorageKey}-class-list`) || "[]"),
    }, null, 2);
    writeImportStorage(storageKey, JSON.stringify(sheetData));
    url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `DHD-${safeCharacterName}-${timestamp}.json`;
    link.click();
    status.textContent = t("errors.jsonExportSuccess");
  } catch (error) {
    status.textContent = t("errors.jsonExportFailed", {
      error: getLocalizedErrorMessage(error, "errors.exportReadFailed"),
    });
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
});

document.getElementById("import-json").addEventListener("click", () => {
  document.getElementById("import-json-file").click();
});

const MAX_IMPORT_FILE_SIZE = 2 * 1024 * 1024;
const IMPORT_LIST_LIMITS = Object.freeze({
  domainCards: 100,
  characterFeatures: 18,
  classFeatures: 100,
  experienceRows: 100,
  customRollRows: 100,
  weaponSlots: 20,
  armorSlots: 20,
  tracks: 32,
  trackMarks: 100,
  traits: 32,
});
const IMPORT_TEXT_LIMITS = Object.freeze({
  name: 500,
  shortText: 500,
  description: 20_000,
  notation: 1_000,
  field: 20_000,
  notesHtml: 100_000,
});
function assertImportTextLength(value, maximum) {
  if (typeof value === "string" && value.length > maximum) {
    throw createLocalizedError("errors.importTextTooLong", { limit: maximum });
  }
}
function validateImportTextLimits(backup) {
  const sheet = backup.sheet && typeof backup.sheet === "object" ? backup.sheet : backup;
  assertImportTextLength(sheet.notes, IMPORT_TEXT_LIMITS.notesHtml);
  Object.values(sheet.character || {}).forEach((value) => assertImportTextLength(value, IMPORT_TEXT_LIMITS.name));
  Object.entries(sheet.fields || {}).forEach(([key, field]) => {
    const maximum = key.toLowerCase().includes("notation") ? IMPORT_TEXT_LIMITS.notation : IMPORT_TEXT_LIMITS.field;
    assertImportTextLength(field?.value, maximum);
  });
  Object.entries(sheet.equipmentFields || {}).forEach(([key, value]) => {
    const maximum = key.endsWith("feature") ? IMPORT_TEXT_LIMITS.description
      : key.endsWith("damage-dice") ? IMPORT_TEXT_LIMITS.notation : IMPORT_TEXT_LIMITS.shortText;
    assertImportTextLength(value, maximum);
  });
  [sheet.weaponSlots, sheet.armorSlots].filter(Array.isArray).flat().forEach((slot) => {
    Object.entries(slot || {}).forEach(([key, value]) => {
      const maximum = key.endsWith("feature") ? IMPORT_TEXT_LIMITS.description
        : key.endsWith("damage-dice") ? IMPORT_TEXT_LIMITS.notation : IMPORT_TEXT_LIMITS.shortText;
      assertImportTextLength(value, maximum);
    });
  });
  (Array.isArray(sheet.experienceRows) ? sheet.experienceRows : []).forEach((row) => {
    assertImportTextLength(row?.name, IMPORT_TEXT_LIMITS.name);
    assertImportTextLength(row?.value, IMPORT_TEXT_LIMITS.shortText);
  });
  (Array.isArray(sheet.customRollRows) ? sheet.customRollRows : []).forEach((row) => {
    assertImportTextLength(row?.title, IMPORT_TEXT_LIMITS.name);
    assertImportTextLength(row?.description, IMPORT_TEXT_LIMITS.description);
    assertImportTextLength(row?.notation, IMPORT_TEXT_LIMITS.notation);
  });
  (Array.isArray(backup.domainCards) ? backup.domainCards : []).forEach((entry) => {
    Object.entries(entry || {}).forEach(([key, value]) => assertImportTextLength(
      value,
      key === "description" ? IMPORT_TEXT_LIMITS.description : IMPORT_TEXT_LIMITS.shortText,
    ));
  });
  (Array.isArray(backup.classFeatures) ? backup.classFeatures : []).forEach((entry) => {
    assertImportTextLength(entry?.title, IMPORT_TEXT_LIMITS.name);
    assertImportTextLength(entry?.description, IMPORT_TEXT_LIMITS.description);
  });
  Object.entries(backup.characterFeatures || {}).forEach(([key, value]) => {
    const maximum = key.includes("description") ? IMPORT_TEXT_LIMITS.description : IMPORT_TEXT_LIMITS.name;
    assertImportTextLength(value, maximum);
  });
  (Array.isArray(sheet.traits) ? sheet.traits : []).forEach((trait) => {
    assertImportTextLength(trait?.id, IMPORT_TEXT_LIMITS.shortText);
  });
  (Array.isArray(sheet.tracks) ? sheet.tracks : []).forEach((track) => {
    assertImportTextLength(track?.id, IMPORT_TEXT_LIMITS.shortText);
  });
}
function validateImportListLimits(backup) {
  const sheet = backup.sheet && typeof backup.sheet === "object" ? backup.sheet : backup;
  const lists = [
    ["domainCards", backup.domainCards, IMPORT_LIST_LIMITS.domainCards],
    ["characterFeatures", backup.characterFeatures && Object.entries(backup.characterFeatures), IMPORT_LIST_LIMITS.characterFeatures],
    ["classFeatures", backup.classFeatures, IMPORT_LIST_LIMITS.classFeatures],
    ["weaponSlots", sheet.weaponSlots, IMPORT_LIST_LIMITS.weaponSlots],
    ["armorSlots", sheet.armorSlots, IMPORT_LIST_LIMITS.armorSlots],
    ["experienceRows", sheet.experienceRows, IMPORT_LIST_LIMITS.experienceRows],
    ["customRollRows", sheet.customRollRows, IMPORT_LIST_LIMITS.customRollRows],
    ["tracks", sheet.tracks, IMPORT_LIST_LIMITS.tracks],
    ["traits", sheet.traits, IMPORT_LIST_LIMITS.traits],
  ];
  lists.forEach(([name, list, maximum]) => {
    if (Array.isArray(list) && list.length > maximum) {
      throw createLocalizedError("errors.importTooManyEntries", {
        listKey: `errors.importLists.${name}`,
        limit: maximum,
      });
    }
  });
  if (Array.isArray(sheet.tracks)) {
    sheet.tracks.forEach((track) => {
      const marks = Array.isArray(track) ? track : track?.marked;
      if (Array.isArray(marks) && marks.length > IMPORT_LIST_LIMITS.trackMarks) {
        throw createLocalizedError("errors.importTooManyEntries", {
          listKey: "errors.importTrackMarks",
          limit: IMPORT_LIST_LIMITS.trackMarks,
        });
      }
    });
  }
}
document.getElementById("import-json-file").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  const status = document.getElementById("settings-status");
  try {
    if (file.size > MAX_IMPORT_FILE_SIZE) {
      throw createLocalizedError("errors.importFileTooLarge", { limit: MAX_IMPORT_FILE_SIZE / (1024 * 1024) });
    }
    let imported;
    try {
      imported = JSON.parse(await file.text());
    } catch {
      throw createLocalizedError("errors.invalidJsonFile");
    }
    if (!imported || typeof imported !== "object" || Array.isArray(imported)) throw createLocalizedError("errors.unsupportedJson");
    clampHopeBackup(imported.sheet && typeof imported.sheet === "object" ? imported.sheet : imported);
    validateImportListLimits(imported);
    validateImportTextLimits(imported);
    const isFullBackup = imported && typeof imported === "object" && !Array.isArray(imported)
      && imported.version === 1 && validateSheetBackup(imported.sheet)
      && validateDomainCards(imported.domainCards)
      && validateCharacterFeatures(imported.characterFeatures)
      && validateClassFeatures(imported.classFeatures);
    const hasBackupEnvelope = imported && typeof imported === "object" && !Array.isArray(imported)
      && ["sheet", "domainCards", "characterFeatures", "classFeatures"].some((key) => key in imported);
    const isLegacyBackup = !hasBackupEnvelope && validateSheetBackup(imported);
    if (!isFullBackup && !isLegacyBackup) throw createLocalizedError("errors.unsupportedJson");
    const sheetToStore = isFullBackup ? imported.sheet : imported;
    if (!validateSheetBackup(sheetToStore)) {
      throw createLocalizedError("errors.unsupportedSheetFormat");
    }
    const replacements = isFullBackup
      ? [
        { key: storageKey, value: JSON.stringify(imported.sheet) },
        { key: domainCardsStorageKey, value: JSON.stringify(imported.domainCards) },
        { key: featureStorageKey, value: JSON.stringify(imported.characterFeatures) },
        { key: `${featureStorageKey}-class-list`, value: JSON.stringify(imported.classFeatures) },
      ]
      : [{ key: storageKey, value: JSON.stringify(imported) }];
    if (typeof sheetToStore.notes === "string") {
      const safeNotes = sanitizeNotes(sheetToStore.notes);
      replacements.push({ key: notesStorageKey, value: safeNotes });
    }
    const previous = replacements.map(({ key }) => ({ key, ...readImportStorage(key) }));
    const previousSheet = getSheetData();
    const previousDomainCards = domainCards;
    const previousClassFeatures = classFeatures;
    const previousCharacterFeatures = Object.fromEntries(featureFieldNames.map((field) => [field,
      document.querySelector(`[data-character-feature-field="${field}"]`).value]));
    let storageAttempted = false;
    try {
      storageAttempted = true;
      replacements.forEach(({ key, value }) => writeImportStorage(key, value));
      restoreSheet(isFullBackup ? imported.sheet : imported);
      if (isFullBackup) {
        domainCards = imported.domainCards;
        classFeatures = imported.classFeatures;
        featureFieldNames.forEach((field) => {
          document.querySelector(`[data-character-feature-field="${field}"]`).value = imported.characterFeatures[field];
        });
        syncCharacterFeatures(false);
        renderDomainCards();
        renderClassFeatures();
      }
    } catch (error) {
      if (storageAttempted) {
        for (const item of previous.reverse()) {
          try {
            if (item.exists) localStorage.setItem(item.key, item.value);
            else localStorage.removeItem(item.key);
          } catch (rollbackError) {
            console.warn(`Could not restore local storage key ${item.key}.`, rollbackError);
          }
        }
      }
      domainCards = previousDomainCards;
      classFeatures = previousClassFeatures;
      featureFieldNames.forEach((field) => {
        document.querySelector(`[data-character-feature-field="${field}"]`).value = previousCharacterFeatures[field];
      });
      try {
        restoreSheet(previousSheet);
        syncCharacterFeatures(false);
        renderDomainCards();
        renderClassFeatures();
      } catch (rollbackError) {
        console.warn("Could not restore the previous interface state after import failed.", rollbackError);
      }
      throw error;
    }
    queueCharacterSummarySync();
    status.textContent = t("errors.jsonImportSuccess");
  } catch (error) {
    status.textContent = t("errors.jsonImportFailed", {
      error: getLocalizedErrorMessage(error, "errors.importReadFailed"),
    });
  } finally {
    event.target.value = "";
  }
});
