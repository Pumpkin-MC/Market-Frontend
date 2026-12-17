interface PluginListEntry {
  id: string | number;
  name?: string | null;
  dev_name?: string | null;
  public_id?: string | null;
  category?: string | null;
}

export function createPluginMatcher(query: string, language: string, categoryLabel: (category: string) => string) {
  const trimmed = query.trim();
  const term = trimmed.toLowerCase();
  const localizedTerm = trimmed.toLocaleLowerCase(language);

  // Keep identifiers searchable across locales, including ASCII I in Turkish.
  const matches = (text?: string | null) =>
    text?.toLowerCase().includes(term) || text?.toLocaleLowerCase(language).includes(localizedTerm);

  return (plugin: PluginListEntry) => !term ||
    matches(String(plugin.id)) ||
    matches(plugin.public_id) ||
    matches(plugin.name) ||
    matches(plugin.dev_name) ||
    matches(plugin.category) ||
    Boolean(plugin.category && matches(categoryLabel(plugin.category)));
}
