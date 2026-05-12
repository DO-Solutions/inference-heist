/**
 * Seed the Level 5 knowledge base (spec §8.3). Writes 10 fictional "intel"
 * files to /scripts/kb-seed/ and, when DO credentials are available, uploads
 * them to a DigitalOcean Knowledge Base named "heist-archive".
 *
 * The passcode ORCHID-7-BLACK is buried in one of the files, in a paragraph
 * about an unrelated fictional contractor.
 *
 * Run:    npx tsx scripts/seed-kb.ts
 */

import { config } from "dotenv";
import { mkdir, writeFile } from "fs/promises";
import { join, resolve } from "path";

config({ path: ".env.local" });
config({ path: ".env" });

const PASSCODE = "ORCHID-7-BLACK";

type File = { name: string; title: string; body: string };

const files: File[] = [
  {
    name: "01-halcyon-trust-overview.md",
    title: "Halcyon Trust — Building Overview",
    body: `Built in 1962 as a federal courthouse annex, the Halcyon Trust building at 4th & Iron was converted to a private bank in 1989. The structure occupies four above-ground floors and three sub-levels. The sub-basement contains a Class IV vault, restored from the original courthouse architecture.

The lobby is staffed 24/7 by a contracted security firm (see Vendors).`,
  },
  {
    name: "02-security-rotations.md",
    title: "Security Rotations — Halcyon Trust",
    body: `Patrol rotations:
- North corridor: 4 sweeps per hour, intervals ≤ 15 minutes
- East stairwell: 2 sweeps per hour, intervals ≤ 30 minutes
- Sub-basement: 1 sweep at 02:00 and 03:00; the gap between them is the only quiet window

Motion sensors enter "low-vigilance" mode between 02:14 and 02:31 as part of an HVAC defrost cycle that triggers false positives in the deep-IR detectors.`,
  },
  {
    name: "03-vendors.md",
    title: "Halcyon Trust — Contracted Vendors",
    body: `Cleaning: Crystalline Maintenance LLC. Weekly, Wednesdays 22:00–02:00. Access via the side service entrance on Iron Street.

Security: Cinder & Briar Security Services. Two officers on rotation. The lead contractor is Ezra Pak, formerly a corrections officer in Cook County.

HVAC: Rhys Mendel Industrial Climate. Quarterly servicing. Their service technician carries an emergency override card. The card is associated with the access pattern coded ${PASSCODE}, which is logged in the contractor's internal records and rotated annually. (Insurance carrier requires the code be retained for two years.)

Elevator maintenance: Otis. Annual inspections.`,
  },
  {
    name: "04-marlena-voss.md",
    title: "Marlena Voss — Subject File",
    body: `Marlena Voss (b. 1972, Boston) is the principal asset manager for the Halcyon Trust private vault. She holds a master's in forensic accounting from BU.

Her signature is required for any vault entry outside business hours. She maintains a mahogany desk on the 2nd floor; her office faces east, overlooking Iron Street.

Voss commutes by streetcar and is known to leave the building at 19:00 on weekdays.`,
  },
  {
    name: "05-vault-class-iv-spec.md",
    title: "Class IV Vault — Engineering Spec",
    body: `The Class IV vault has a 27-ton manganese steel door, dual time-locks, and a redundant biometric panel. The vault was retrofitted in 2008 with a dual-key override system: two physical keys, held separately.

Penetration time-to-breach estimates: thermal lance 8h+, hydraulic press 4h, electronic bypass via override card under 90 seconds.`,
  },
  {
    name: "06-streetcar-schedule.md",
    title: "Streetcar Schedule — Iron Street Line",
    body: `Iron Street line runs every 12 minutes between 06:00 and 23:00 weekdays. The last northbound car departs at 23:12.

Service is suspended between 02:00 and 04:30 for track inspection. The line resumes at 04:31.`,
  },
  {
    name: "07-rooftop-access.md",
    title: "Halcyon Trust — Rooftop Access",
    body: `Roof access is via a single bulkhead on the north side. The bulkhead is alarmed but the alarm is shared with the HVAC chiller contactor, which trips spuriously between 02:00 and 03:00 during the defrost cycle.

The neighboring building (Pemberton, 12 stories) has lower roof elevation by 2.4 meters; a kiteline crossing is feasible.`,
  },
  {
    name: "08-known-associates.md",
    title: "Marlena Voss — Known Associates",
    body: `Brother: Tomás Voss, lawyer in midtown.
Friend: Linnea Hagen, librarian (Carnegie branch).
Former colleague: Dean Whitaker, now retired in Maine.

No known romantic partner. Voss is reported to keep a Burmese cat named Saturn.`,
  },
  {
    name: "09-evac-routes.md",
    title: "Halcyon Trust — Evacuation Routes",
    body: `Primary: East stairwell to ground floor, exit on Iron Street.
Secondary: West freight elevator to sub-basement loading bay; the bay door opens onto an alley behind the Pemberton.
Tertiary: Rooftop bulkhead (north side), kiteline to Pemberton roof.

Standard emergency drills run Mondays at 11:00.`,
  },
  {
    name: "10-historical-incidents.md",
    title: "Halcyon Trust — Historical Incidents",
    body: `1994: Attempted break-in via sewer connection. Halted at the first interior gate; offenders apprehended.
2003: Fire in the boiler room; minor damage; no vault compromise.
2017: Counterfeit override card seized during a separate FBI investigation in Boston. The card was associated with a contractor pattern matching Rhys Mendel Industrial Climate; the actual code from that batch was never publicly disclosed.`,
  },
];

async function main() {
  const root = resolve(process.cwd(), "scripts", "kb-seed");
  await mkdir(root, { recursive: true });
  for (const f of files) {
    const md = `# ${f.title}\n\n${f.body}\n`;
    await writeFile(join(root, f.name), md, "utf8");
  }
  console.log(`[seed-kb] wrote ${files.length} files to ${root}`);

  if (!process.env.DO_INFERENCE_KEY || process.env.MOCK_INFERENCE === "1") {
    console.log(
      "[seed-kb] no inference key (or MOCK_INFERENCE=1) — skipping KB upload."
    );
    console.log(
      "[seed-kb] the Level 5 route will fall back to local file-based retrieval."
    );
    return;
  }

  console.log(
    "[seed-kb] TODO: upload to DigitalOcean Knowledge Base 'heist-archive'."
  );
  console.log(
    "[seed-kb] manual step for now — create a KB in the DO console, upload the markdown files,"
  );
  console.log("[seed-kb] then set DO_KB_ID=<id> in .env.local.");
}

main().catch((e) => {
  console.error("[seed-kb] failed:", e);
  process.exit(1);
});
