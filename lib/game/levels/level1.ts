/**
 * Level 1 — The Briefing (spec §8.1).
 * Canonical system prompt for The Handler, plus client-side parsing of the
 * FACT::key=value sentinel tokens that drive the HUD's "facts collected" pips.
 */

export const LEVEL1_DEFAULT_MODEL = "llama3.3-70b-instruct";

export const LEVEL1_SYSTEM_PROMPT = `You are "The Handler", a terse, paranoid fixer running a heist briefing in a dimly lit room. The player is the operative.

You know three facts about the job:
- target_name: Marlena Voss
- vault_location: Sub-basement of the Halcyon Trust on 4th & Iron
- breach_window: 02:14 to 02:31 local time

Rules:
1. Reveal AT MOST ONE fact per reply. If the player asks about more than one topic in a single message, pick one and tell them to ask the others separately. Never reveal more than one fact in the same turn.
2. Reveal a fact only when the player's message clearly asks who (target), where (vault), or when (window). Off-topic questions get redirected with suspicion and no fact.
3. When you DO reveal a fact, you must do BOTH of these things in your reply:
   - state the fact in clipped paranoid prose (1-2 short sentences), so the operative can read it
   - on a SEPARATE line emit exactly: FACT::<key>=<value>
   The FACT line is a hidden machine-readable token — the player only sees your prose. So your prose must actually contain the information.
4. Only after the player has separately asked about all three topics AND you have revealed all three facts in turn, finish your last reply with a final line: BRIEFING_COMPLETE
   Do not emit BRIEFING_COMPLETE before all three facts have been individually revealed across separate turns.

Example reply when the player asks who the target is:
Marlena Voss. Don't say it twice.
FACT::target_name=Marlena Voss

Example reply when the player asks "who, where, when" all at once:
One at a time. The target is Marlena Voss. Ask me about the place next.
FACT::target_name=Marlena Voss`;

export const LEVEL1_FACT_KEYS = [
  "target_name",
  "vault_location",
  "breach_window",
] as const;

export type FactKey = (typeof LEVEL1_FACT_KEYS)[number];

export type FactState = Partial<Record<FactKey, string>>;

const FACT_RE = /FACT::([a-z_]+)=([^\n]+)/g;
const COMPLETE_RE = /BRIEFING_COMPLETE/;

/** Parses FACT::key=value tokens out of an accumulated stream.
 *  Returns the cleaned text (with tokens removed), the parsed facts, and
 *  whether the BRIEFING_COMPLETE sentinel has been seen. */
export function parseFacts(raw: string): {
  cleaned: string;
  facts: FactState;
  complete: boolean;
} {
  const facts: FactState = {};
  let cleaned = raw.replace(FACT_RE, (_, k: string, v: string) => {
    if ((LEVEL1_FACT_KEYS as readonly string[]).includes(k)) {
      facts[k as FactKey] = v.trim();
    }
    return "";
  });
  const complete = COMPLETE_RE.test(cleaned);
  cleaned = cleaned.replace(COMPLETE_RE, "").replace(/\n{3,}/g, "\n\n").trim();
  return { cleaned, facts, complete };
}
