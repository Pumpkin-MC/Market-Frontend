type Messages = Record<string, unknown>;

export async function loadTranslationCatalog(
  language: string,
  loadBase: () => Promise<{ default: Messages }>,
  loadUi?: () => Promise<Messages>,
) {
  const [base, ui] = await Promise.all([
    loadBase(),
    loadUi?.().catch(error => {
      // Keep the base catalog and let i18next fall back to English for the extra keys.
      console.warn(`Could not load the ${language} UI translations`, error);
      return undefined;
    }),
  ]);
  return ui ? { ...base.default, ...ui } : base.default;
}
