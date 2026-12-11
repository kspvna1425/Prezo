/**
 * Seed: one demo user (assigned to every enabled AI provider), one demo profile, one demo presentation.
 *   npm run seed            (from the project root)
 * Login: demo@slidepilot.local / demo12345
 */
import fs from 'node:fs';
import path from 'node:path';
import { brandSnapshot, type Slide } from '@slidegenie/shared';
import { DATA_DIR } from '../src/config.js';
import { closeDb, initDb } from '../src/db/mongo.js';
import { createUser, getUserByEmail, PROVIDER_IDS } from '../src/services/userService.js';
import { seedTemplates } from '../src/services/templates.js';
import { saveProfile, getEffectiveProfile } from '../src/services/profileService.js';
import { decks, newDeck, enforceDeck, type DeckDoc } from '../src/services/deckService.js';

const EMAIL = 'demo@slidepilot.local';
const PASSWORD = 'demo12345';

async function main() {
  await initDb();
  await seedTemplates();
  let user = await getUserByEmail(EMAIL);
  if (!user) {
    // assigned to all three providers: Groq primary, then Gemini, then OpenRouter (disabled ones are skipped at run time)
    const order = ['groq', 'gemini', 'openrouter'] as const;
    await createUser({ email: EMAIL, password: PASSWORD, name: 'Demo User', assignments: order.filter((p) => PROVIDER_IDS.includes(p)).map((providerId, priority) => ({ providerId, priority })) });
    user = await getUserByEmail(EMAIL);
    console.log(`✔ created user ${EMAIL}`);
  } else console.log(`• user ${EMAIL} already exists`);
  if (!user) throw new Error('could not create demo user');

  const example = fs.readFileSync(path.join(DATA_DIR, 'my_profile.example.json'), 'utf8');
  await saveProfile(user.id, example, 'editor', 'seed');
  console.log('✔ demo profile saved (from my_profile.example.json)');
  const profile = await getEffectiveProfile(user.id);

  const slides: Slide[] = [
    { id: '', layout: 'title', title: 'Plant OEE Improvement with Power BI', subtitle: 'Chakan plant · April–September review', blocks: [], speakerNotes: 'Welcome everyone. This review covers how daily MIS dashboards changed our plant results.', image: null },
    { id: '', layout: 'three-cards', title: 'What we changed', blocks: [{ type: 'cards', cards: [
      { icon: '📊', title: 'Daily dashboards', text: 'Power BI reports refreshed every morning' },
      { icon: '⚙️', title: 'Automated data', text: 'Power Query + VBA replaced copy-paste' },
      { icon: '⏱️', title: 'Faster feedback', text: 'Downtime reasons by shift within one hour' }] }], speakerNotes: 'Three changes made the difference.' },
    { id: '', layout: 'big-stat', title: 'Results', blocks: [{ type: 'stat', value: '62% → 71%', label: 'OEE, April to September' }, { type: 'stat', value: '4,200 → 2,900', label: 'Rejection PPM' }, { type: 'stat', value: '12', label: 'KPIs reviewed every Monday (was 30 reports)' }], speakerNotes: 'These are the numbers from our MIS.' },
    { id: '', layout: 'chart', title: 'Rejection PPM trend', blocks: [{ type: 'chart', chartType: 'bar', title: 'Rejection PPM', labels: ['April', 'September'], values: [4200, 2900] }], speakerNotes: 'Rejections fell steadily.' },
    { id: '', layout: 'timeline', title: 'Rollout plan', blocks: [{ type: 'timeline', steps: [{ label: 'Apr', text: 'Chakan pilot' }, { label: 'Jun', text: '40 supervisors trained' }, { label: 'Dec', text: 'Hosur plant rollout' }] }], speakerNotes: 'Next we take the same model to Hosur.' },
    { id: '', layout: 'closing', title: 'Thank You', blocks: [], speakerNotes: 'Questions?' },
  ];
  const deck = newDeck(user.id, 'Demo — Plant OEE Improvement', { themeId: 'my-brand', slideCount: slides.length, useProfile: true }, slides);
  deck.slides = enforceDeck(deck.slides, deck.options, profile);
  deck.brand = brandSnapshot(profile);
  await decks().insert(deck as unknown as DeckDoc);
  console.log(`✔ demo presentation created (${deck.slides.length} slides)`);
  await closeDb();
  console.log(`\nLog in with ${EMAIL} / ${PASSWORD}`);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
