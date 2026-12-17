import { useState } from 'react';

// Keep keystrokes synchronous while the router transitions. Only reset a draft
// when its own URL parameter changes, including on back/forward navigation.
export function useSearchDraft(value: string) {
  const [previous, setPrevious] = useState(value);
  const [draft, setDraft] = useState(value);

  if (value !== previous) {
    setPrevious(value);
    setDraft(value);
  }

  return [draft, setDraft] as const;
}
