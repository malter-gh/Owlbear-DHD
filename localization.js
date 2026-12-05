let translations = {};
export async function initializeLocalization() {
  const storedLanguage = localStorage.getItem("daggerheart-dashboard-language");
  const language = storedLanguage === "de" || storedLanguage === "en"
    ? storedLanguage
    : (navigator.language?.toLowerCase().startsWith("de") ? "de" : "en");
  try {
    await loadLocale(language);
  } catch (error) {
    if (language === "en") throw error;
    await loadLocale("en");
  }
  const selector = document.getElementById("language-select");
  if (selector) {
    selector.value = document.documentElement.lang;
    selector.addEventListener("change", async () => {
      const selected = selector.value === "de" ? "de" : "en";
      localStorage.setItem("daggerheart-dashboard-language", selected);
      await loadLocale(selected);
      window.dispatchEvent(new CustomEvent("locale-changed", { detail: { language: selected } }));
    });
  }
  return translations;
}

async function loadLocale(language) {
  const response = await fetch(`locales/${language}.json`);
  if (!response.ok) throw new Error(`Could not load ${language} translations.`);
  translations = await response.json();
  document.documentElement.lang = language;
  applyTranslations(document);
}

export function t(key, values = {}) {
  const localized = key.split(".").reduce((value, part) => value?.[part], translations);
  const text = typeof localized === "string" ? localized : key;
  return text.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? `{${name}}`));
}

function applyTranslations(root) {
  root.querySelectorAll("[data-i18n]").forEach((element) => {
    element.textContent = t(element.dataset.i18n);
    if (element.tagName === "TITLE") document.title = element.textContent;
  });
  root.querySelectorAll("[data-i18n-aria-label]").forEach((element) => {
    element.setAttribute("aria-label", t(element.dataset.i18nAriaLabel));
  });
  root.querySelectorAll("[data-i18n-title]").forEach((element) => {
    element.title = t(element.dataset.i18nTitle);
  });
  root.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    element.placeholder = t(element.dataset.i18nPlaceholder);
  });
  root.querySelectorAll("[data-i18n-tooltip]").forEach((element) => {
    element.dataset.tooltip = t(element.dataset.i18nTooltip);
  });
}
