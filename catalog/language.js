const PublicToolsLanguage = (() => {
  "use strict";

  const key = "PublicTools.language.v1";
  const supported = value => value === "ko" || value === "en";
  function readPreference(fallback = null) {
    try {
      const value = localStorage.getItem(key);
      return supported(value) ? value : null;
    } catch { return fallback; }
  }
  let preference = readPreference();

  function resolveLanguage() {
    if (preference) return preference;
    const list = navigator.languages?.length ? navigator.languages : [navigator.language];
    return list.map(tag => (tag || "").toLowerCase().split("-")[0]).find(supported) || "en";
  }

  function translations(root) {
    const bindings = [];
    for (const [marker, attribute] of Object.entries({
      "data-en": "", "data-en-label": "aria-label", "data-en-title": "title",
      "data-en-placeholder": "placeholder", "data-en-content": "content", "data-en-href": "href"
    })) {
      for (const element of root.querySelectorAll("[" + marker + "]")) {
        bindings.push({ element, attribute, en: element.getAttribute(marker),
          ko: attribute ? element.getAttribute(attribute) : element.textContent });
      }
    }
    return bindings;
  }

  function apply(bindings, language) {
    for (const binding of bindings) {
      const { element, attribute } = binding;
      const value = binding[language];
      if (attribute) {
        if (element.getAttribute(attribute) !== value) element.setAttribute(attribute, value);
      } else if (element.textContent !== value) element.textContent = value;
    }
  }

  const head = translations(document.head);
  function updateHead(language) {
    document.documentElement.lang = language;
    apply(head, language);
  }
  updateHead(resolveLanguage());

  function connect(picker, onChange) {
    const body = translations(document.body);
    let previous;
    function refresh() {
      const language = resolveLanguage();
      picker.value = language;
      if (language === previous) return;
      previous = language;
      updateHead(language);
      apply(body, language);
      onChange(language);
    }
    picker.addEventListener("change", () => {
      preference = supported(picker.value) ? picker.value : null;
      try {
        if (preference) localStorage.setItem(key, preference);
        else localStorage.removeItem(key);
      } catch { /* File URLs and private browsing can still switch in memory. */ }
      refresh();
    });
    function sync() { preference = readPreference(preference); refresh(); }
    window.addEventListener("storage", event => { if (event.key === key || event.key === null) sync(); });
    window.addEventListener("pageshow", event => { if (event.persisted) sync(); });
    window.addEventListener("languagechange", refresh);
    refresh();
  }

  return { connect, text: (ko, en) => document.documentElement.lang === "ko" ? ko : en };
})();
