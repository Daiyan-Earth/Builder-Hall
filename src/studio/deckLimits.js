// Editing and portable JSON must agree. Existing local decks can predate
// these limits and must never be shortened during restore.
export const IMPORT_LIMITS = Object.freeze({
  bytes: 40 * 1024 * 1024,
  slides: 500,
  elementsPerSlide: 2000,
  actionsPerElement: 20,
  components: 100,
});

export function deckLimitError(deck) {
  if (!Array.isArray(deck?.slides)) return '';
  if (deck.slides.length > IMPORT_LIMITS.slides) return 'Maximum 500 slides per deck.';
  if (deck.declarativeComponents?.length > IMPORT_LIMITS.components) return 'Maximum 100 custom block definitions.';
  for (const slide of deck.slides) {
    if (!Array.isArray(slide?.elements)) continue;
    if (slide.elements.length > IMPORT_LIMITS.elementsPerSlide) return 'Maximum 2,000 elements per slide.';
    if (slide.elements.some(el => el?.actions?.length > IMPORT_LIMITS.actionsPerElement)) {
      return 'Maximum 20 actions per element.';
    }
  }
  return '';
}

export function createJsonBackup(deck) {
  const error = deckLimitError(deck);
  if (error) return { error };
  const blob = new Blob([JSON.stringify(deck)], { type: 'application/json' });
  if (blob.size > IMPORT_LIMITS.bytes) return { error: 'JSON exceeds the 40 MiB import limit.' };
  return { blob };
}
