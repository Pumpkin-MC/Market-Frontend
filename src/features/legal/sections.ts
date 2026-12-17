interface LegalSection {
  id: string;
  title: string;
  content: string;
}

// A missing namespace can return a translation key even with returnObjects.
export function readLegalSections(value: unknown): LegalSection[] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const sections: LegalSection[] = [];
  for (const [id, section] of Object.entries(value)) {
    if (typeof section?.title !== 'string' || !section.title.trim() ||
        typeof section.content !== 'string' || !section.content.trim()) return null;
    sections.push({ id, title: section.title, content: section.content });
  }
  return sections.length ? sections : null;
}
