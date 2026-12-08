// Načtení data.json a indexy položek a karet.
export const store = { builtAt: '', version: '', lessons: [], items: new Map(), cards: [], cardById: new Map(), lessonById: new Map() };

export async function loadStore() {
  const res = await fetch('data.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`data.json: ${res.status}`);
  const data = await res.json();
  store.builtAt = data.builtAt;
  store.version = data.version || '';
  store.lessons = [...data.lessons].sort((a, b) => a.order - b.order);
  store.items.clear(); store.cards = []; store.cardById.clear(); store.lessonById.clear();
  store.lessons.forEach((l, li) => {
    store.lessonById.set(l.id, l);
    l.items.forEach((it, ii) => {
      store.items.set(it.id, { ...it, lessonId: l.id });
      for (const dir of ['it-cs', 'cs-it']) { // nejdřív it→cs, potom cs→it
        const c = { id: `${it.id}:${dir}`, itemId: it.id, dir, lessonId: l.id, lessonOrder: li, itemIndex: ii };
        store.cards.push(c);
        store.cardById.set(c.id, c);
      }
    });
  });
  return store;
}

export const allTags = () => [...new Set(store.lessons.flatMap((l) => l.tags))].sort();
