export type PageMetadata = {
  path: string;
  title: string;
  description: string;
  image?: string | null;
  imageAlt?: string;
  type?: "website" | "article" | "profile";
  schema?: Record<string, unknown>;
};

function excerpt(value: string) {
  const text = value.trim().replace(/\s+/gu, " ");
  const characters = Array.from(text);
  if (characters.length <= 165) return text;
  const start = characters.slice(0, 164).join("");
  const space = start.lastIndexOf(" ");
  return (space > 115 ? start.slice(0, space) : start.trimEnd()) + "…";
}

type PageMatch = { context: { siteOrigin: string; unmatchedPath: boolean }; status: string };

export function publicHead({ context, status }: PageMatch, page: PageMetadata) {
  if (context.unmatchedPath || status === "error" || status === "notFound") return {};
  const origin = context.siteOrigin;
  const url = new URL(page.path, origin).href;
  const title = page.title.replace(/\s+/gu, " ").trim();
  const description = excerpt(page.description);
  const image = new URL(page.image || "/comic/plume.webp", origin).href;
  const alt = page.image && page.imageAlt ? page.imageAlt : "Trame, atelier de bande dessinée";
  const meta = [
    { title },
    { name: "description", content: description },
    { name: "robots", content: "index, follow, max-image-preview:large" },
    { property: "og:site_name", content: "Trame" },
    { property: "og:locale", content: "fr_FR" },
    { property: "og:type", content: page.type ?? "website" },
    { property: "og:url", content: url },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:image", content: image },
    { property: "og:image:alt", content: alt },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: image },
    { name: "twitter:image:alt", content: alt },
  ];

  // Les titres, biographies et résumés peuvent contenir une balise de fin de script.
  const scripts = page.schema ? [{
    type: "application/ld+json",
    children: JSON.stringify({
      "@context": "https://schema.org", url, description,
      ...(page.image && { image }),
      ...page.schema,
    }).replace(/</g, "\\u003c"),
  }] : [];
  return { meta, links: [{ rel: "canonical", href: url }], scripts };
}
