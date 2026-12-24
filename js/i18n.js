// Loads one of the 12 locale files and fills [data-i18n] and [data-i18n-aria-label].
class I18n {
  constructor() {
    this.supportedLanguages = ["ko", "en", "zh", "hi", "ru", "ja", "es", "pt", "id", "tr", "de", "fr"];
    this.translations = {};
    this.currentLang = this.detectLanguage();
  }
  detectLanguage() {
    const wanted = [new URLSearchParams(location.search).get("lang")];
    try { wanted.push(localStorage.getItem("app_language")); } catch (_) { /* storage is off */ }
    wanted.push((navigator.language || "en").split("-")[0], "en");
    return wanted.find(lang => this.supportedLanguages.includes(lang));
  }
  async load(lang) {
    if (this.translations[lang]) return;
    const response = await fetch(`js/locales/${lang}.json?v=20261225`);
    if (!response.ok) throw new Error(`locale ${lang}`);
    this.translations[lang] = await response.json();
  }
  t(key) {
    const value = key.split(".").reduce((part, name) => part?.[name], this.translations[this.currentLang]);
    return value === undefined ? key : value;
  }
  async init() {
    try { await this.load(this.currentLang); } catch (error) { console.warn("i18n", error); this.currentLang = "en"; await this.load("en"); }
    this.updateUI();
  }
  async setLanguage(lang) {
    await this.load(lang);
    this.currentLang = lang;
    try { localStorage.setItem("app_language", lang); } catch (_) { /* storage is off */ }
    this.updateUI();
  }
  updateUI() {
    document.documentElement.lang = this.currentLang;
    document.querySelectorAll("[data-i18n]").forEach(element => { element.textContent = this.t(element.dataset.i18n); });
    document.querySelectorAll("[data-i18n-aria-label]").forEach(element => element.setAttribute("aria-label", this.t(element.dataset.i18nAriaLabel)));
    document.title = this.t("meta.title");
    document.querySelector('meta[name="description"]').content = this.t("meta.description");
  }
  getCurrentLanguage() { return this.currentLang; }
}
window.i18n = new I18n();
