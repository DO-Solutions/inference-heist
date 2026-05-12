/**
 * Level 5 — The Archive (spec §8.3). Player asks NL questions to find the
 * passcode ORCHID-7-BLACK buried in the seeded KB. Passcode check is
 * case-insensitive.
 */

export const LEVEL5_PASSCODE = "ORCHID-7-BLACK";

export function validatePasscode(input: string): boolean {
  return input.trim().toUpperCase() === LEVEL5_PASSCODE;
}
