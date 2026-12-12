/**
 * Subscription plans and app-wide settings.
 * Free = a 10-day trial with 3 presentations. Paid plans run for a fixed term (1, 2 or 3 months, or 1 year) from
 * the day the admin activated them, with a number of presentations for the whole term. There is no payment integration: the client sends a
 * plan request and the admin activates the plan in Admin → Clients.
 */
import { SettingsModel, PLAN_IDS } from '../db/models.js';

export type PlanId = (typeof PLAN_IDS)[number];
export interface Plan {
  id: PlanId; label: string; description: string;
  /** Price in Indian rupees for the whole term (0 = free). */
  price: number;
  /** Presentations (AI-generated decks) allowed in the whole term. */
  decks: number;
  /** 'trial' = the free trial; 'term' = a paid plan that runs for `days` days from activation. */
  period: 'trial' | 'term';
  days: number;
  /** Human label for the term, e.g. "10 days", "1 month", "3 months", "1 year". */
  term: string;
  /** Most slides allowed in one AI presentation on this plan. */
  maxSlides: number;
  /** Short per-plan perks shown on the plan cards. */
  perks: string[];
  highlight?: boolean;
  /** Hidden plans exist only for older accounts / admins and are not offered on the website. */
  hidden?: boolean;
  /** The 'Premium' category of advanced templates (Business plan). */
  advancedTemplates?: boolean;
  /** Kept for older screens: plans have no daily AI request cap (the admin can still set one per user). */
  dailyAiRequests: null;
}

/**
 * Pricing: Free trial (3 presentations, 10 days) · Go ₹99 / 1 month (30) · Plus ₹199 / 2 months (60) ·
 * Pro ₹299 / 3 months (100) · Business ₹599 / 1 year (200, advanced premium templates).
 * The ids stay the same as before so existing accounts keep working.
 */
export const PLANS: Record<PlanId, Plan> = {
  free: { id: 'free', label: 'Free Trial', description: 'Try PPTStudio free for 10 days', price: 0, decks: 3, period: 'trial', days: 10, term: '10 days', maxSlides: 10,
    perks: ['Up to 10 slides per presentation', '10 basic templates', 'PowerPoint & PDF export'], dailyAiRequests: null },
  go: { id: 'go', label: 'Go', description: 'For students and occasional presenters', price: 99, decks: 30, period: 'term', days: 30, term: '1 month', maxSlides: 15,
    perks: ['Up to 15 slides per presentation', 'Premium templates', 'PowerPoint, PDF & PNG export', 'Share links & present mode'], dailyAiRequests: null },
  plus: { id: 'plus', label: 'Plus', description: 'For regular presenters', price: 199, decks: 60, period: 'term', days: 60, term: '2 months', maxSlides: 25,
    perks: ['Up to 25 slides per presentation', 'AI slide editing & chat', 'Upload your own PowerPoint format', 'Brand kit: logo & colours'], dailyAiRequests: null },
  pro: { id: 'pro', label: 'Pro', description: 'For power users', price: 299, decks: 100, period: 'term', days: 90, term: '3 months', maxSlides: 30, highlight: true,
    perks: ['Up to 30 slides per presentation', 'Everything in Plus', 'Priority generation'], dailyAiRequests: null },
  business: { id: 'business', label: 'Business', description: 'Advanced premium templates', price: 599, decks: 200, period: 'term', days: 365, term: '1 year', maxSlides: 40, advancedTemplates: true,
    perks: ['Up to 40 slides per presentation', '👑 Advanced premium templates', 'Everything in Pro + priority support'], dailyAiRequests: null },
};
/** Plans offered on the website and in the upgrade dialog. */
export const planList = () => PLAN_IDS.map((id) => PLANS[id]).filter((p) => !p.hidden);
export const planPriceLabel = (p: Plan) => (p.price ? `₹${p.price} for ${p.term}` : `Free for ${p.days} days`);

export interface AppSettings { routingStrategy: 'balanced' | 'priority'; allowSignup: boolean; defaultPlan: PlanId }
let cached: AppSettings | null = null;

export async function getSettings(): Promise<AppSettings> {
  if (cached) return cached;
  const d = await SettingsModel.findById('global').lean();
  const def = (d?.defaultPlan as PlanId) ?? 'free';
  cached = {
    routingStrategy: (d?.routingStrategy as AppSettings['routingStrategy']) ?? 'balanced',
    allowSignup: d?.allowSignup ?? true,
    defaultPlan: (PLAN_IDS as readonly string[]).includes(def) ? def : 'free',
  };
  return cached;
}

export async function saveSettings(patch: Partial<AppSettings>) {
  await SettingsModel.updateOne({ _id: 'global' }, { $set: patch }, { upsert: true });
  cached = null;
  return getSettings();
}
