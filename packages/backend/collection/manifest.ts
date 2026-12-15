import type { SeriesTag } from "../series-tags";

type Story = {
  title: string;
  transcript: string;
};

type CollectionSeries = {
  slug: string;
  tags: [SeriesTag, ...SeriesTag[]];
};

type Album = CollectionSeries & {
  title: string;
  description: string;
  chapters: Story[];
};

const albums: Album[] = [
  {
    slug: "neon-rush",
    title: "Néon Rush",
    tags: ["Science-fiction", "Action", "Aventure"],
    description: "À minuit, toutes les lumières de la ville s’éteignent. Sur sa moto, Nao transporte le seul colis qui brille encore.",
    chapters: [
      {
        title: "Panne générale",
        transcript: "Nao file à moto sous les néons. Tout s’éteint. « Panne générale ? » Elle ouvre sa mallette. Un éclair bleu crépite à l’intérieur. « Ma livraison… »",
      },
      {
        title: "Livraison éclair",
        transcript: "Nao fonce au sommet de la tour et lance l’éclair vers l’antenne. « Attrape ! » La ville se rallume à ses pieds. « Livré à temps. »",
      },
    ],
  },
  {
    slug: "dernier-dragon",
    title: "Le Dernier Dragon",
    tags: ["Fantasy", "Aventure", "Humour"],
    description: "Après des semaines à gravir les montagnes de braise, Théo rencontre le dernier des dragons rouges. Un bruit sous leurs pieds interrompt les présentations.",
    chapters: [
      {
        title: "Le sommet des cendres",
        transcript: "Sur une crête au soleil couchant, un immense dragon rouge se penche vers Théo. « Je suis le dernier. » Théo s’accroupit près d’une coquille. « Alors… qui frappe ? »",
      },
      {
        title: "Sous la coquille",
        transcript: "Un œuf se fend dans les rochers. Un dragon miniature en sort. « Papa ? » Théo le tend au grand dragon, qui verse une larme. « L’avant-dernier, donc. »",
      },
    ],
  },
  {
    slug: "cosmo-chat",
    title: "Cosmo Chat",
    tags: ["Humour", "Science-fiction", "Jeunesse"],
    description: "Le capitaine Moka a une mission très simple. Observer les planètes sans jamais y toucher. Même quand un fil dépasse.",
    chapters: [
      {
        title: "Un point sur le radar",
        transcript: "Une lumière clignote sur le radar de Moka, un chat astronaute. « Une planète inconnue ! » Il s’approche du hublot et découvre une pelote rouge géante. « De la laine ? »",
      },
      {
        title: "Le fil rouge",
        transcript: "Moka flotte jusqu’au bout du fil. « Juste un petit coup… » La pelote se dévide et emmêle le chat et sa fusée. « Houston, on a un nœud. »",
      },
    ],
  },
  {
    slug: "ronin-zero",
    title: "Rōnin Zéro",
    tags: ["Fantastique", "Enquête", "Aventure"],
    description: "Au village du soleil rouge, les rues sont désertes. Pourtant, à chaque pas du voyageur, des dizaines de silhouettes le suivent sur les murs.",
    chapters: [
      {
        title: "Le village des ombres",
        transcript: "Un voyageur au chapeau de paille traverse une rue déserte. « Où sont les habitants ? » Des silhouettes sur le mur lui répondent. « Ici. »",
      },
      {
        title: "La lanterne rouge",
        transcript: "Le voyageur trouve la lanterne rouge qui projette les ombres. « Assez de cette nuit. » Il souffle la flamme. Les habitants réapparaissent au matin. « Qui nous a libérés ? » Il est déjà loin.",
      },
    ],
  },
  {
    slug: "iles-perdues",
    title: "Les Îles perdues",
    tags: ["Aventure", "Fantasy", "Jeunesse"],
    description: "La capitaine Inès a la carte la plus précise de l’archipel. Alors pourquoi son île change-t-elle de place à chaque marée ?",
    chapters: [
      {
        title: "Une drôle de carte",
        transcript: "Inès tient la barre sous des îles flottantes. Elle déplie une carte. « L’île devrait être ici. » Le dessin de l’île s’éloigne de la croix. « Elle bouge ! »",
      },
      {
        title: "À dos d’île",
        transcript: "Inès repère les palmiers à la longue-vue. « Oh ! » Une tête de tortue émerge. L’île est posée sur le dos de l’animal géant. « On te suit ! »",
      },
    ],
  },
];

const shorts: (CollectionSeries & Story)[] = [
  {
    slug: "graine-de-mars",
    title: "La graine de Mars",
    tags: ["Science-fiction", "Tranche de vie", "Fantasy"],
    transcript: "Sur Mars, un robot protège une pousse de la tempête avec sa cloche de verre. « Tiens bon. » Des années après, le cerisier en fleurs abrite le robot endormi. « À mon tour. »",
  },
  {
    slug: "cafe-de-minuit",
    title: "Le café de minuit",
    tags: ["Fantastique", "Tranche de vie", "Humour"],
    transcript: "Un fantôme contemple son café sans y toucher. La serveuse s’inquiète. « Il est froid ? » Il sourit en respirant la vapeur en forme de cœur. « Non. Je prends juste le parfum. »",
  },
  {
    slug: "taxi-du-ciel",
    title: "Taxi du ciel",
    tags: ["Humour", "Jeunesse", "Aventure"],
    transcript: "Une oie en écharpe s’approche d’un lapin aux commandes d’un biplan. « Tu vas au sud ? » Tout le vol d’oies se pose sur les ailes. « Je fais taxi, maintenant ? »",
  },
  {
    slug: "inspecteur-renard",
    title: "L’affaire des miettes",
    tags: ["Enquête", "Humour", "Jeunesse"],
    transcript: "L’inspecteur Renard examine une assiette vide à la loupe. « Le voleur de biscuits est tout près. » Une souris lui tend un miroir. Il a des miettes plein le museau. « Un indice, inspecteur ? »",
  },
];

export const pageSize = { width: 768, height: 1024 };

// Le catalogue affiche en premier les dernières parutions.
export const series = [...albums].reverse().map(({ chapters, ...album }) => ({
  ...album,
  genre: album.tags[0],
  chapters: chapters.map((story, index) => ({
    ...story,
    slug: `${album.slug}-${index + 1}`,
    genre: album.tags[0],
    chapter: index + 1,
    seriesSlug: album.slug,
  })),
}));

export const publications = [
  ...series.flatMap((album) => album.chapters),
  ...[...shorts].reverse().map((story) => ({
    ...story, genre: story.tags[0], chapter: undefined, seriesSlug: undefined,
  })),
];

export const filenames = [
  ...series.map(({ slug }) => `${slug}.webp`),
  ...publications.flatMap(({ slug }) => [`${slug}.webp`, `${slug}-apercu.webp`, `${slug}.comic`]),
];
