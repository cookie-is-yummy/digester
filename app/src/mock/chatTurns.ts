import type { StoredTurn } from '../chat/messages';

/*
 * Stand-in turns for a seeded chat (mock/workspace.ts), so opening it shows a
 * conversation kept from before. Invented, in the first and second person.
 */

const at = (daysAgo: number, minutes = 0) => new Date(Date.now() - daysAgo * 86_400_000 + minutes * 60_000).toISOString();
const para = (text: string) => ({ inlines: [{ type: 'text' as const, text }] });

export const CHAT_TURNS_SEED: Record<string, StoredTurn[]> = {
  k2: [
    {
      id: 'turn_seed_k2_1',
      prompt: 'Plan a week of dinners from the recipes I saved',
      status: 'done',
      at: at(10),
      blocks: [
        { type: 'status', id: 'k2-saved', label: 'Looking through your saved recipes', done: true, seconds: 1.8 },
        para('You saved fourteen recipes this month. Five of them share ingredients, so a week built around them means one shop and very little waste.'),
        para('Monday and Tuesday: the lemony mushroom pasta, then a mushroom risotto with what’s left. Wednesday: the crispy chickpea bowls. Thursday: the miso salmon traybake. Friday: the quick tomato and white bean soup.'),
        para('Want me to put these on your calendar, or add the ingredients to a shopping list?'),
      ],
    },
    {
      id: 'turn_seed_k2_2',
      prompt: 'Swap Thursday for something vegetarian',
      status: 'done',
      at: at(10, 3),
      blocks: [para('Thursday is now the roasted aubergine with tahini from the reel you saved last week. It uses the chickpeas left over from Wednesday.')],
    },
  ],
};
