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
window.addEventListener("locale-changed", () => {
  updateInventoryMode();
  if (typeof renderDomainCards === "function") renderDomainCards();
  const selectedSubClass = subClassSelect.value;
  updateSubClassOptions(selectedSubClass);
  syncCharacterIdentity();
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
  tabs.forEach((tab) => tab.classList.remove("active"));
  pages.forEach((page) => page.classList.toggle("active", page.id === "settings"));
  if (!lastRollSummary) updateRollDescription();
  window.scrollTo(0, 0);
});

const inventoryModeButton = document.getElementById("inventory-mode");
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

function updateTraitRollButton() {
  if (!traitRollButton) return;
  const hasDamageSelection = Boolean(document.querySelector('.weapon-dice .weapon-roll-toggle[aria-pressed="true"]'));
  const hasExtraNotation = Boolean(extraDiceNotationInput?.value.trim());
  traitRollButton.disabled = inventoryModeButton.dataset.mode !== "active" || (!getSelectedTrait() && !hasDamageSelection && !hasExtraNotation);
}

function updateRollDescription() {
  if (lastRollSummary) {
    sheetRollDescription.textContent = lastRollSummary;
    return;
  }
  if (inventoryModeButton.dataset.mode !== "active") {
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
  const selectedExperience = document.querySelector('.experience-toggle[aria-pressed="true"]');
  document.querySelectorAll(".weapon-dice .weapon-roll-toggle, .weapon-trait .weapon-roll-toggle").forEach((button) => {
    button.disabled = !isActive || (Boolean(selectedExperience) && !button.matches('[aria-pressed="true"]'))
      || (Boolean(selectedWeaponTrait) && !button.matches('[aria-pressed="true"]'));
  });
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
    if (track.classList.contains("condition-section-track")) {
      label.textContent = t(isActive ? "labels.hpDice" : "labels.hp");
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
  document.body.classList.toggle("edit-mode", inventoryModeButton.dataset.mode === "passive");
  addDomainCardCard.hidden = inventoryModeButton.dataset.mode !== "passive";
  updateInventoryMode();
  saveSheet();
});

updateInventoryMode();
document.body.classList.toggle("edit-mode", inventoryModeButton.dataset.mode === "passive");

const domainCardList = document.querySelector(".domain-card-list");
const domainCardsStorageKey = "daggerheart-domain-cards-v1";
const addDomainCardCard = document.createElement("button");
addDomainCardCard.type = "button";
addDomainCardCard.id = "add-domain-card";
addDomainCardCard.className = "domain-card domain-card-add";
addDomainCardCard.dataset.i18n = "domainCards.add";
addDomainCardCard.textContent = t("domainCards.add");
addDomainCardCard.hidden = inventoryModeButton.dataset.mode !== "passive";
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


document.querySelectorAll(".character-feature-block .character-card-header").forEach((header) => {
  const feature = header.closest(".character-card");
  const toggleDescription = () => {
    const collapsed = feature.classList.toggle("collapsed");
    header.setAttribute("aria-expanded", String(!collapsed));
  };
  header.addEventListener("click", toggleDescription);
  header.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    toggleDescription();
  });
});

function readDomainCards() {
  const stored = JSON.parse(localStorage.getItem(domainCardsStorageKey) || "null");
  if (Array.isArray(stored)) return stored;
  return Array.from(domainCardList.querySelectorAll(".domain-card")).map((card) => ({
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
  localStorage.setItem(domainCardsStorageKey, JSON.stringify(domainCards));
}
function renderDomainCards() {
  domainCardList.replaceChildren();
  domainCards.forEach((card, index) => {
    const article = document.createElement("article");
    const cardDomainKey = domainKey(card.domain);
    article.className = `domain-card${cardDomainKey ? ` domain-${cardDomainKey}` : ""}`;
    article.classList.add("collapsed");
    article.innerHTML = `
      <header class="domain-card-header" role="button" tabindex="0" aria-expanded="false">
        <div class="domain-card-title-row"><h3 class="domain-card-title">${escapeHtml(card.name)}</h3><span class="domain-card-level">${t("domainCards.levelLabel", { level: escapeHtml(card.level) })}</span></div>
        <div class="domain-card-meta"><span class="domain-card-meta-left">${escapeHtml(domainLabel(card.domain))}</span><span class="domain-card-separator" aria-hidden="true">◆</span><span class="domain-card-meta-center">${escapeHtml(domainTypeLabel(card.property))}</span><span class="domain-card-separator" aria-hidden="true">◆</span><span class="domain-card-cost">${escapeHtml(card.cost)} <span class="domain-card-lightning" aria-label="${t("domainCards.recallCost")}" title="${t("domainCards.recallCost")}">ϟ</span></span></div>
      </header>
      <div class="domain-card-content">${String(card.description).split(/\n\s*\n/).map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("")}</div>
      <div class="domain-card-edit-fields">
        <div class="domain-card-edit-title-row">
          <label>${t("domainCards.name")}<input data-field="name" aria-label="${t("domainCards.name")}" value="${escapeHtml(card.name)}"></label>
          <label>${t("domainCards.level")}<input type="number" data-field="level" aria-label="${t("domainCards.level")}" value="${escapeHtml(card.level)}"></label>
        </div>
        <div class="domain-card-edit-row">
          <label>${t("domainCards.domain")}<select data-field="domain" aria-label="${t("domainCards.domain")}">${domainKeys.map((key) => `<option value="${key}"${domainKey(card.domain) === key ? " selected" : ""}>${escapeHtml(t(`domainCards.domains.${key}`))}</option>`).join("")}</select></label>
          <label>${t("domainCards.type")}<select data-field="property" aria-label="${t("domainCards.type")}">${domainTypeKeys.map((key) => `<option value="${key}"${domainTypeKey(card.property) === key ? " selected" : ""}>${escapeHtml(t(`domainCards.types.${key}`))}</option>`).join("")}</select></label>
          <label class="domain-card-cost-label"><span><span class="domain-card-lightning" aria-hidden="true">ϟ</span> ${t("domainCards.cost")}</span><input type="number" data-field="cost" aria-label="${t("domainCards.cost")}" value="${escapeHtml(card.cost)}"></label>
        </div>
        <div class="domain-card-description-row">
          <label class="domain-card-description-label">${t("domainCards.description")}<textarea data-field="description" aria-label="${t("domainCards.description")}">${escapeHtml(card.description)}</textarea></label>
          <div class="domain-card-edit-controls"><button type="button" data-move="up" aria-label="${t("domainCards.moveUp")}" title="${t("domainCards.moveUp")}">↑</button><button type="button" class="domain-card-delete delete-experience" aria-label="${t("domainCards.delete")}" title="${t("domainCards.delete")}">✕</button><button type="button" data-move="down" aria-label="${t("domainCards.moveDown")}" title="${t("domainCards.moveDown")}">↓</button></div>
        </div>
      </div>`;
    const cardHeader = article.querySelector(".domain-card-header");
    const toggleDescription = () => {
      if (document.body.classList.contains("edit-mode")) return;
      const expanded = article.classList.toggle("collapsed");
      cardHeader.setAttribute("aria-expanded", String(!expanded));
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
  addDomainCardCard.hidden = inventoryModeButton.dataset.mode !== "passive";
  addDomainCardCard.textContent = `+ ${t("domainCards.add")}`;
  domainCardList.append(addDomainCardCard);
}
function renderDomainCardView(article, card) {
  article.querySelector(".domain-card-title").textContent = card.name;
  article.querySelector(".domain-card-level").textContent = t("domainCards.levelLabel", { level: card.level });
  const cardDomainKey = domainKey(card.domain);
  article.className = `domain-card${cardDomainKey ? ` domain-${cardDomainKey}` : ""}`;
  article.querySelector(".domain-card-meta-left").textContent = domainLabel(card.domain);
  article.querySelector(".domain-card-meta-center").textContent = domainTypeLabel(card.property);
  article.querySelector(".domain-card-cost").firstChild.textContent = `${card.cost} `;
  article.querySelector(".domain-card-header").setAttribute("aria-label", card.name);
  article.querySelector(".domain-card-content").replaceChildren(...String(card.description).split(/\n\s*\n/).map((text) => {
    const paragraph = document.createElement("p"); paragraph.textContent = text; return paragraph;
  }));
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

const storageKey = "daggerheart-sheet-v1";
let restoringSheet = false;
const experiences = document.getElementById("experiences");
const featureStorageKey = "daggerheart-character-features-v1";
const featureFieldNames = ["ancestry-title-1", "ancestry-description-1", "ancestry-title-2", "ancestry-description-2", "community-title", "community-description", "sub-class-foundation-title", "sub-class-foundation-description", "sub-class-specialization-title", "sub-class-specialization-description", "sub-class-mastery-title", "sub-class-mastery-description"];
const subClassFeatureTiers = ["foundation", "specialization", "mastery"];
function syncSubClassFeatures(values) {
  subClassFeatureTiers.forEach((tier) => {
    document.querySelector(`[data-character-feature-title="sub-class-${tier}"]`).textContent = values[`sub-class-${tier}-title`] || t(`character.${tier}Feature`).toUpperCase();
    document.querySelector(`[data-character-feature-description="sub-class-${tier}"]`).textContent = values[`sub-class-${tier}-description`] || "—";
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
    const description = document.createElement("p"); description.textContent = feature.description || "—";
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
    const descriptionInput = document.createElement("textarea"); descriptionInput.value = feature.description; descriptionInput.addEventListener("input", () => { feature.description = descriptionInput.value; description.textContent = feature.description || "—"; saveClassFeatures(); });
    descriptionLabel.append(descriptionInput);
    const titleRow = document.createElement("div"); titleRow.className = "character-feature-title-row-edit";
    titleRow.append(titleLabel, deleteButton);
    editCard.append(titleRow, descriptionLabel); editList.append(editCard);
  });
}
function syncCharacterFeatures() {
  const values = Object.fromEntries(featureFieldNames.map((field) => [field, document.querySelector(`[data-character-feature-field="${field}"]`).value]));
  document.querySelector('[data-character-feature-heading="ancestry"]').textContent = t("character.ancestryFeatures");
  document.querySelector('[data-character-feature-heading="community"]').textContent = t("character.communityFeatures");
  document.querySelector('[data-i18n="character.communityFeatureTitle"]').textContent = t("character.communityFeatureTitle");
  document.querySelector('[data-i18n="character.communityFeatureDescription"]').textContent = t("character.communityFeatureDescription");
  [1, 2].forEach((index) => {
    document.querySelector(`[data-character-feature-title="ancestry-${index}"]`).textContent = values[`ancestry-title-${index}`] || "—";
    document.querySelector(`[data-character-feature-description="ancestry-${index}"]`).textContent = values[`ancestry-description-${index}`] || "—";
  });
  document.querySelector('[data-character-feature-title="community"]').textContent = values["community-title"] || "—";
  document.querySelector('[data-character-feature-description="community"]').textContent = values["community-description"] || "—";
  syncSubClassFeatures(values);
  try { localStorage.setItem(featureStorageKey, JSON.stringify(values)); } catch (error) { console.warn("Could not save character features locally.", error); }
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
  document.querySelector(".character-origins")?.classList.toggle("has-one-ancestry", selectedAncestries === 1);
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

function getSheetData() {
  const fields = Array.from(document.querySelectorAll("main input:not(#experiences input):not([type=\"file\"]):not([data-character-field]), main textarea")).map((field) => ({
    value: field.value,
    checked: field.checked,
  }));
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
    if (saved.character && typeof saved.character === "object") {
      document.querySelectorAll("[data-character-field]").forEach((input) => {
        const value = saved.character[input.dataset.characterField];
        if (value !== undefined && value !== null) input.value = String(value);
      });
      if (saved.character.level === undefined && saved.fields?.length) {
        document.getElementById("character-name-input").value = String(saved.fields[0]?.value ?? saved.fields[0] ?? "");
      }
      updateSubClassOptions(saved.character["sub-class"] || "");
      syncCharacterIdentity();
    }
    if (Array.isArray(saved.fields)) {
      const fields = document.querySelectorAll("main input:not(#experiences input):not(#import-json-file):not([data-character-field]), main textarea");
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

    if (saved.equipmentFields && typeof saved.equipmentFields === "object") {
      document.querySelectorAll("[data-equipment-field]").forEach((field) => {
        const value = saved.equipmentFields[field.dataset.equipmentField];
        if (typeof value === "string") field.value = value;
      });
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

    document.querySelectorAll(".trait-toggle").forEach((toggle) => {
      toggle.setAttribute("aria-pressed", "false");
      toggle.setAttribute("data-roll-adjustment", "none");
    });
    if (saved.mode === "active" || saved.mode === "passive") {
      inventoryModeButton.dataset.mode = saved.mode;
    }
    updateInventoryMode();
    document.body.classList.toggle("edit-mode", inventoryModeButton.dataset.mode === "passive");
    addDomainCardCard.hidden = inventoryModeButton.dataset.mode !== "passive";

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
  if (extraNotation && !trait) {
    const notation = extraNotation;
    clearExtraNotationAfterRoll = true;
    document.dispatchEvent(new CustomEvent("daggerheart:custom-roll", { detail: { notation, label: notation } }));
    return;
  }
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
    extraNotation ? `+ ${extraNotation}` : "",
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
      duality: document.getElementById("roll-duality-toggle").checked,
      extraNotation,
      description: rollDescription,
    },
  }));
  traitRollButton.focus();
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
  clearSelectedExperience();
  updateInventoryMode();
  saveSheet();
}

function clearSelectedExperience() {
  document.querySelectorAll('.experience-toggle[aria-pressed="true"]').forEach((toggle) => {
    toggle.setAttribute("aria-pressed", "false");
  });
  updateExperienceToggles();
  saveSheet();
}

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
    updateInventoryMode();
    updateRollDescription();
    saveSheet();
    if (!selected && input) input.focus();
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
    updateInventoryMode();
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
      document.querySelectorAll(".weapon-dice .weapon-roll-toggle").forEach((button) => {
        button.setAttribute("aria-pressed", "false");
      });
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
  setExperienceRowMode(row);
  return row;
}

function setExperienceRowMode(row, isActive = inventoryModeButton.dataset.mode === "active") {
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
  if (inventoryModeButton.dataset.mode === "active") return;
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
  sizeInput?.addEventListener("input", () => renderTrack(container, sizeInput.value));
});

restoreSheet();
document.addEventListener("input", (event) => {
  if (event.target.matches("[data-character-field]")) return;
  if (event.target.matches('#experiences input[type="text"]')) updateExperienceToggles();
  saveSheet();
});
document.addEventListener("change", (event) => {
  if (event.target.matches("[data-character-field]")) return;
  if (event.target.matches(".weapon-trait select")) updateInventoryMode();
  saveSheet();
});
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
