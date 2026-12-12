let translations = {};
export async function initializeLocalization() {
  let storedLanguage;
  try {
    storedLanguage = localStorage.getItem("daggerheart-dashboard-language");
  } catch (error) {
    console.warn("Could not read the saved language preference.", error);
  }
  const language = storedLanguage === "de" || storedLanguage === "en"
    ? storedLanguage
    : (navigator.language?.toLowerCase().startsWith("de") ? "de" : "en");
  await loadLocaleWithFallback(language);
  const selector = document.getElementById("language-select");
  if (selector) {
    selector.value = document.documentElement.lang;
    selector.addEventListener("change", async () => {
      const selected = selector.value === "de" ? "de" : "en";
      try {
        localStorage.setItem("daggerheart-dashboard-language", selected);
      } catch (error) {
        console.warn("Could not save the language preference.", error);
      }
      try {
        const language = await loadLocaleWithFallback(selected);
        selector.value = language;
        window.dispatchEvent(new CustomEvent("locale-changed", { detail: { language } }));
      } catch (error) {
        console.error("Could not load the selected or fallback translations.", error);
        selector.value = document.documentElement.lang;
        const status = document.getElementById("settings-status");
        if (status) status.textContent = "Translations could not be loaded. The app will continue with the current language.";
      }
    });
  }
  return translations;
}

async function loadLocaleWithFallback(language) {
  try {
    await loadLocale(language);
    return language;
  } catch (error) {
    if (language === "en") throw error;
    console.warn(`Could not load ${language} translations; falling back to English.`, error);
    await loadLocale("en");
    const status = document.getElementById("settings-status");
    if (status) status.textContent = `Could not load ${language} translations. English is being used instead.`;
    return "en";
  }
}

async function loadLocale(language) {
  const response = await fetch(`locales/${language}.json`);
  if (!response.ok) throw new Error(`Could not load ${language} translations.`);
  const loadedTranslations = await response.json();
  translations = loadedTranslations;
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
  root.querySelectorAll("[data-i18n-alt]").forEach((element) => {
    element.alt = t(element.dataset.i18nAlt);
  });
  root.querySelectorAll("[data-i18n-tooltip]").forEach((element) => {
    element.dataset.tooltip = t(element.dataset.i18nTooltip);
  });
}
