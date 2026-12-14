import { expect, test } from "bun:test";
import { renderAuthEmail } from "./auth-email";

const site = "https://trame.example/";
const cases = [
  { kind: "verify", path: "verify-email?token=abc&callbackURL=%2Fsign-in", action: "Vérifier mon adresse" },
  { kind: "reset", path: "reset-password/abc?callbackURL=%2Freset-password", action: "Changer mon mot de passe" },
];

for (const { kind, path, action } of cases) {
  test(`l’e-mail « ${action} » conserve le lien Better Auth en HTML et en texte brut`, async () => {
    const url = `https://auth.example/api/auth/${path}`;
    const { html, subject, text } = await renderAuthEmail(kind, url, site);

    expect(subject).toContain("Trame");
    expect(html).toContain('lang="fr"');
    expect(html).toContain(action);
    expect(html).toContain(`href="${url.replaceAll("&", "&amp;")}"`);
    expect(text).toContain(action);
    expect(text).toContain(url);

    const banner = html.match(/<img [^>]*src="([^"]+)"/)?.[1];
    expect(banner).toStartWith(`${site}email/`);
    const asset = new URL(`../../../apps/web/public${new URL(banner).pathname}`, import.meta.url);
    expect(await Bun.file(asset).exists()).toBe(true);
  });
}
