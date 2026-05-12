import { getCatalog } from "@/lib/inference/models";
import { PlayShell } from "./PlayShell";

export const dynamic = "force-dynamic";

export default async function PlayPage() {
  const catalog = await getCatalog();
  return <PlayShell catalog={catalog} />;
}
