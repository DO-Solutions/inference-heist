/**
 * Password-gate helpers. The cookie stores SHA-256(SITE_PASSWORD + salt) so
 * the raw passphrase never lives in the browser cookie jar. Both middleware
 * (Edge runtime) and the unlock API route (Node runtime) compute the token
 * with Web Crypto so the logic stays in one place.
 */

export const COOKIE_NAME = "heist_unlock";
const SALT = "heist-unlock-v1";

export async function computeToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`${SALT}:${password}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
