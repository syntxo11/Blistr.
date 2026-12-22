export function translations(currentLanguage, tr) {
  const translationSources = new WeakMap();
  const originalAttrs = new WeakMap();
  const noTranslate =
    'script,style,[data-no-i18n],.medicine-chip-text,.med-list-text strong,.pack-card-top h2';
  const translationObserverOptions = {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['aria-label', 'title', 'placeholder'],
  };
  let lastLocalizedLanguage = 'en';
  function localizeUI(roots = [document.body]) {
    const language = currentLanguage();
    // English is authored directly into the markup. Avoid a full startup
    // TreeWalker pass until a real language change requires restoration.
    if (language === 'en' && lastLocalizedLanguage === 'en') {
      document.documentElement.lang = 'en';
      return;
    }
    // Updating translated text produces DOM mutations. Avoid observing our own
    // writes and rescanning the entire app twice after each small UI update.
    translationObserver.disconnect();
    try {
      document.documentElement.lang = language;
      for (const root of roots) {
        if (!root?.isConnected) continue;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.parentElement || node.parentElement.closest(noTranslate)) continue;
          let entry = translationSources.get(node);
          if (!entry || node.nodeValue !== entry.rendered) {
            entry = { source: node.nodeValue, rendered: node.nodeValue };
            translationSources.set(node, entry);
          }
          const rendered = tr(entry.source);
          if (node.nodeValue !== rendered) node.nodeValue = rendered;
          entry.rendered = rendered;
        }
        const nodes = [
          ...(root.matches?.('[placeholder],[title],[aria-label]') ? [root] : []),
          ...root.querySelectorAll('[placeholder],[title],[aria-label]'),
        ];
        for (const el of nodes) {
          if (el.closest(noTranslate)) continue;
          let attrs = originalAttrs.get(el);
          if (!attrs) {
            attrs = {};
            originalAttrs.set(el, attrs);
          }
          for (const attr of ['placeholder', 'title', 'aria-label']) {
            if (!el.hasAttribute(attr)) continue;
            const value = el.getAttribute(attr);
            if (!attrs[attr] || value !== attrs[attr].rendered)
              attrs[attr] = { source: value, rendered: value };
            const rendered = tr(attrs[attr].source);
            if (el.getAttribute(attr) !== rendered) el.setAttribute(attr, rendered);
            attrs[attr].rendered = rendered;
          }
        }
      }
      lastLocalizedLanguage = language;
    } finally {
      translationObserver.observe(document.body, translationObserverOptions);
    }
  }
  let localizationQueued = false;
  const pendingLocalizationRoots = new Set();
  const translationObserver = new MutationObserver((records) => {
    // Dynamic content is authored in English. On the default language there
    // is nothing to translate after every pill press or pocket replacement.
    if (currentLanguage() === 'en') return;
    for (const record of records) {
      const root = record.type === 'characterData' ? record.target.parentElement : record.target;
      if (root?.nodeType === Node.ELEMENT_NODE) pendingLocalizationRoots.add(root);
    }
    if (localizationQueued) return;
    localizationQueued = true;
    requestAnimationFrame(() => {
      localizationQueued = false;
      const targets = [...pendingLocalizationRoots].filter((root) => root.isConnected);
      pendingLocalizationRoots.clear();
      // Translating a single pocket or schedule row must not traverse every
      // hidden calendar/history node in the app.
      const roots =
        targets.length > 35
          ? [document.body]
          : targets.filter((root, i) => !targets.some((other, j) => i !== j && other.contains(root)));
      if (roots.length) localizeUI(roots);
    });
  });
  translationObserver.observe(document.body, translationObserverOptions);

  return localizeUI;
}
