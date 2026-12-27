/* ReadFlow — idiomas. As chaves são os textos em português; as outras línguas vêm de i18n-data.js. */
(function (root) {
  'use strict';
  const RF = (root.RF = root.RF || {});

  const LANGS = [
    { id: 'pt', name: 'Português (Portugal)', locale: 'pt-PT' },
    { id: 'en', name: 'English', locale: 'en-GB' }
  ];
  const dict = { en: {} };
  let lang = 'pt';

  /** rows: [chave PT, EN] */
  function add(rows) {
    for (const [k, en] of rows) dict.en[k] = en;
  }
  function fill(str, p) {
    return p ? str.replace(/\{(\w+)\}/g, (m, n) => (p[n] !== undefined ? p[n] : m)) : str;
  }
  function t(key, params) {
    const d = dict[lang];
    return fill((d && d[key]) || key, params);
  }
  /** Plural: forms = { pt:{one,other}, en:{one,other} } */
  function tn(forms, n, params) {
    const f = forms[lang] || forms.pt;
    const cat = new Intl.PluralRules(locale()).select(n);
    return fill(f[cat] || f.other, { n, ...(params || {}) });
  }
  /** Só há português e inglês: qualquer outro idioma guardado (ex.: as versões antigas tinham russo e alemão) passa a inglês. */
  const normalize = (id) => (LANGS.some((l) => l.id === id) ? id : 'en');
  function setLang(id) { lang = normalize(id); if (typeof document !== 'undefined') document.documentElement.lang = locale(); }
  const getLang = () => lang;
  const locale = () => (LANGS.find((l) => l.id === lang) || LANGS[0]).locale;
  const missing = (id) => Object.keys(dict.en).length === 0 ? [] : [];

  RF.i18n = { LANGS, add, t, tn, setLang, getLang, normalize, locale, dict, missing };
  if (typeof module !== 'undefined' && module.exports) module.exports = RF.i18n;
})(typeof window !== 'undefined' ? window : globalThis);
