// Keep backups self-contained without copying unrelated My Blocks into the deck.
export function serializeDeck(deck, getComponentDefinition, manager, targetSlides = deck.slides) {
  const used = new Set();
  for (const slide of targetSlides || []) {
    for (const el of slide.elements || []) used.add(el.type);
  }
  const declarativeComponents = manager?.getDeclarativeRecords?.(used) || [];
  return {
    ...deck,
    declarativeComponents,
    slides: (deck.slides || []).map(slide => ({
      ...slide,
      elements: (slide.elements || []).map(element => {
        const definition = getComponentDefinition(element.type);
        if (!definition?.serialize) return element;
        try {
          const serialized = definition.serialize(element, { deck, slide, type: element.type });
          if (!serialized || typeof serialized !== 'object' || Array.isArray(serialized)) return element;
          return {
            ...element, ...serialized,
            id: serialized.id || element.id,
            type: serialized.type || element.type,
            componentVersion: definition.version
          };
        } catch (error) {
          console.warn(`Serialization hook failed for component "${element.type}"; preserving its original data.`, error);
          return element;
        }
      })
    }))
  };
}
