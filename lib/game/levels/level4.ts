/**
 * Level 4 — The Voice Lock.
 *
 * Real DigitalOcean Serverless Inference TTS via the async-invoke endpoint
 * (fal-ai bridge → ElevenLabs multilingual-v2). Two real DO calls per attempt:
 *
 *   1. POST /v1/async-invoke → submit synthesis job
 *      + poll /v1/async-invoke/{request_id} until COMPLETED → real MP3
 *   2. POST /v1/chat/completions → an LLM-as-judge scores whether the chosen
 *      voice + speed configuration matches the target voice profile.
 *
 * Pass at voice_match >= 70 AND intelligibility >= 70.
 */

export const LEVEL4_PASSPHRASE = "the iron key turns at oh two seventeen";

export const LEVEL4_VOICE_PROFILE = {
  description: "Elderly British man, slow cadence, slightly tired.",
  // Deliberately wrong default — the target profile is a British male, so
  // starting on Aria (US female) means the player has to actually pick a
  // voice that matches. "Brian" is the closest correct answer.
  suggested_voice: "Aria",
  suggested_speed: 0.85,
};

export const LEVEL4_DEFAULT_TTS_MODEL = "fal-ai/elevenlabs/tts/multilingual-v2";
export const LEVEL4_DEFAULT_JUDGE_MODEL = "anthropic-claude-haiku-4.5";

export const LEVEL4_PASS_THRESHOLD = 70;

/**
 * Curated set of ElevenLabs voice IDs that work well with the multilingual-v2
 * model. Names map to ElevenLabs's standard voice library (Brian = UK male,
 * Adam = US male deep, Sarah = US female warm, etc.). The judge prompt uses
 * the name as a hint to evaluate match.
 */
export const LEVEL4_VOICES: Array<{ id: string; description: string }> = [
  { id: "Brian", description: "British male, warm/older" },
  { id: "Daniel", description: "British male, deep authority" },
  { id: "Adam", description: "US male, deep / narrator" },
  { id: "Eric", description: "US male, casual / younger" },
  { id: "Charlie", description: "Australian male, energetic" },
  { id: "Sarah", description: "US female, warm" },
  { id: "Charlotte", description: "British female, mid-range" },
  { id: "Aria", description: "US female, expressive" },
];
