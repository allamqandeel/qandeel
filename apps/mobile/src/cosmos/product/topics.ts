/**
 * R3 WP2 (AM-06; the contract's Q2) — finding a topic by its name, on the phone, from what the map already holds: no
 * request and no model. Pure. A name is compared as it is read: without Arabic diacritics or elongation, with the forms of
 * one letter taken as that letter, and without regard to capitals. What is SHOWN is always the served name itself.
 */

/** One topic of the world as the map can go to it: its mark, its served name (null: unnamed) and its place (FAR points). */
export interface CosmosTopic { readonly id: string; readonly name: string | null; readonly x: number; readonly y: number }

export function foldName(name: string): string {
  return name.normalize('NFKD').replace(/[\u0300-\u036f\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '')
    .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627').replace(/\u0649/g, '\u064a').replace(/\u0629/g, '\u0647')
    .replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u064a').toLowerCase().replace(/\s+/g, ' ').trim();
}

export interface TopicIndex { readonly find: (asked: string) => readonly CosmosTopic[] }

/** Every topic, by name; the unnamed ones last. An empty question finds them all, so every topic can be reached. */
export function topicIndexOf(topics: readonly CosmosTopic[]): TopicIndex {
  const rows = topics.map((topic) => ({ topic, key: topic.name === null ? '' : foldName(topic.name) }));
  rows.sort((a, b) => (a.key === '' ? 1 : 0) - (b.key === '' ? 1 : 0) || (a.key < b.key ? -1 : a.key > b.key ? 1 : a.topic.id < b.topic.id ? -1 : a.topic.id > b.topic.id ? 1 : 0));
  const all = rows.map((row) => row.topic);
  return {
    find(asked) {
      const words = foldName(asked).split(' ').filter((word) => word !== '');
      if (words.length === 0) return all;
      const whole = words.join(' ');
      const starts: CosmosTopic[] = []; const wordStarts: CosmosTopic[] = []; const holds: CosmosTopic[] = [];
      for (const { topic, key } of rows) {
        if (key === '' || !words.every((word) => key.includes(word))) continue;
        if (key.startsWith(whole)) starts.push(topic);
        else if (` ${key}`.includes(` ${words[0]}`)) wordStarts.push(topic);
        else holds.push(topic);
      }
      return [...starts, ...wordStarts, ...holds];
    },
  };
}
