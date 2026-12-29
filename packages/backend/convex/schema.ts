import { fileId, r2Files } from "./files/model";
import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { seriesTags } from "../series-tags";
import { agentTables } from "./agent/tables";
import { billingTables } from "./billing/tables";
import { releaseInfo, seriesStatus } from "./comics/seriesInfo";
import { libraryTables } from "./comics/library";
import { readingTables } from "./comics/reading";

const notificationFields = { recipientId: v.string(), publishedAt: v.number(), read: v.boolean() };
const seriesTagList = v.array(v.union(...seriesTags.map((tag) => v.literal(tag))));

export default defineSchema({
  r2Files,
  ...agentTables,
  ...billingTables,
  ...readingTables,
  ...libraryTables,
  comicCreationCounts: defineTable({
    ownerId: v.string(),
    projects: v.number(),
    published: v.number(),
    series: v.number(),
    pending: v.boolean(),
  }).index("by_owner", ["ownerId"]),
  comicVersions: defineTable({
    projectId: v.id("comicProjects"),
    at: v.number(),
    title: v.string(),
    // Renseigner seulement si le nom du brouillon diffère du titre publié.
    draftTitle: v.optional(v.string()),
    pageCount: v.number(),
    // Sans numéro, il s’agit d’une sauvegarde avant remplacement du brouillon.
    number: v.optional(v.number()),
    slices: v.optional(v.array(v.number())),
    targetSeries: v.optional(v.string()),
    original: v.optional(fileId),
    pages: v.optional(v.array(fileId)),
    cover: v.optional(fileId),
    description: v.optional(v.string()),
  })
    .index("by_project", ["projectId", "at"])
    .index("by_original", ["original"]),
  comicProjects: defineTable({
    folder: v.optional(v.union(v.literal("archive"), v.literal("trash"))),
    webtoon: v.optional(v.literal(true)),
    ownerId: v.string(),
    counted: v.optional(v.literal(true)),
    thumbnail: v.optional(fileId),
    draftKey: v.string(),
    title: v.string(),
    pageCount: v.number(),
    slices: v.optional(v.array(v.number())),
    targetSeries: v.optional(v.string()),
    scheduled: v.optional(v.object({
      job: v.id("_scheduled_functions"), at: v.number(), seriesId: v.id("series"),
      title: v.string(), draftTitle: v.optional(v.string()), description: v.string(), revision: v.number(),
      pages: v.array(fileId), cover: fileId, slices: v.array(v.number()),
      original: v.optional(fileId), pageCount: v.optional(v.number()),
      season: v.optional(v.number()),
    })),
    original: fileId,
    revision: v.number(),
    // Première révision de l’archive lorsque seules les métadonnées ont changé depuis.
    archiveRevision: v.optional(v.number()),
    updatedAt: v.number(),
    publicationId: v.optional(v.id("publications")),
    publicationVersion: v.optional(v.number()),
    publishedRevision: v.optional(v.number()),
    draftDescription: v.optional(v.string()),
    publicationIsPrivate: v.optional(v.literal(true)),
  })
    .index("by_owner_and_schedule", ["ownerId", "scheduled.at"])
    .index("by_owner_and_publication", ["ownerId", "publicationId"])
    .index("by_series_drafts", ["ownerId", "targetSeries", "publicationId", "scheduled.at", "updatedAt"])
    .index("by_owner_and_draft", ["ownerId", "draftKey"])
    .index("by_owner_and_counted", ["ownerId", "counted"])
    .index("by_owner_and_update", ["ownerId", "updatedAt"]),
  creators: defineTable({
    analyticsSince: v.optional(v.number()),
    userId: v.string(),
    name: v.string(),
    searchText: v.optional(v.string()),
    isSearchable: v.optional(v.boolean()),
    latestPublicChapterTitle: v.optional(v.string()),
    // null indique un profil sans photo, undefined une miniature à préparer.
    searchAvatar: v.optional(v.union(fileId, v.null())),
    bio: v.optional(v.string()),
  })
    .index("by_user", ["userId"])
    .searchIndex("search_text", { searchField: "searchText", filterFields: ["isSearchable"] }),
  // Les numéros de travail sont indépendants du contenu et des révisions de la trame.
  seriesDraftNumbers: defineTable({
    ownerId: v.string(), seriesId: v.id("series"), draftKey: v.string(), number: v.number(),
  }).index("by_series", ["seriesId"]).index("by_draft", ["ownerId", "draftKey"]),
  seriesPlots: defineTable({
    seriesId: v.id("series"),
    ownerId: v.string(),
    sourceDraft: v.optional(v.string()),
    draftNumbers: v.optional(v.array(v.object({ draftKey: v.string(), number: v.number() }))),
    revision: v.number(),
    data: v.string(),
  }).index("by_series", ["seriesId"]).index("by_owner", ["ownerId"])
    .index("by_owner_and_source", ["ownerId", "sourceDraft"]),
  seriesNotes: defineTable({
    seriesId: v.id("series"),
    ownerId: v.string(),
    text: v.string(),
    mergedCardIds: v.optional(v.array(v.id("agentCards"))),
  }).index("by_series", ["seriesId"]).index("by_owner", ["ownerId"]),
  series: defineTable({
    customCover: v.optional(v.literal(true)),
    releaseInfo: v.optional(releaseInfo),
    webtoon: v.optional(v.literal(true)),
    ownerId: v.string(),
    counted: v.optional(v.literal(true)),
    slug: v.optional(v.string()),
    genre: v.optional(v.string()),
    tags: v.optional(seriesTagList),
    // Absent avant la reprise, null pour une série sans contribution aux compteurs.
    tagCombination: v.optional(v.union(v.id("seriesTagCombinations"), v.null())),
    title: v.string(),
    searchText: v.optional(v.string()),
    isSearchable: v.optional(v.boolean()),
    description: v.string(),
    chapterCount: v.number(),
    privateChapterCount: v.optional(v.number()),
    publicPageCount: v.optional(v.number()),
    likeCount: v.number(),
    // Avant la séparation des actions, les deux compteurs étaient identiques.
    followCount: v.optional(v.number()),
    cover: v.optional(fileId),
    cardThumbnail: v.optional(fileId),
    searchThumbnail: v.optional(fileId),
    coverIsPrivate: v.optional(v.literal(true)),
    creatorId: v.optional(v.id("creators")),
    lastPublishedAt: v.optional(v.number()),
  })
    .index("by_owner", ["ownerId"])
    .index("by_owner_and_counted", ["ownerId", "counted"])
    .index("by_owner_and_format", ["ownerId", "webtoon"])
    .index("by_card_thumbnail", ["cardThumbnail"])
    .index("by_search_thumbnail", ["searchThumbnail"])
    .index("by_slug", ["slug"])
    .index("by_last_publication", ["lastPublishedAt"])
    .index("by_combination_and_publication", ["tagCombination", "lastPublishedAt"])
    .index("by_creator_and_last_publication", ["creatorId", "lastPublishedAt"])
    .searchIndex("search_text", { searchField: "searchText", filterFields: ["isSearchable"] }),
  weeklyTagCache: defineTable({
    totals: v.bytes(),
    expiresAt: v.number(),
    refreshingSince: v.optional(v.number()),
  }),
  tagTotals: defineTable({
    bucket: v.number(),
    totals: v.bytes(),
  }).index("by_bucket", ["bucket"]),
  seriesTagCombinations: defineTable({
    summed: v.optional(v.literal(true)),
    tags: seriesTagList,
    webtoon: v.optional(v.literal(true)),
    releaseStatus: v.optional(seriesStatus),
    publicPageCount: v.optional(v.number()),
    chapterCount: v.optional(v.number()),
    count: v.number(),
  }).index("by_summed", ["summed"]).index("by_details_pages", ["chapterCount", "releaseStatus", "webtoon", "tags", "publicPageCount"]),
  seriesCatalog: defineTable({
    webtoon: v.optional(v.literal(true)),
    releaseStatus: v.optional(seriesStatus),
    publicPageCount: v.optional(v.number()),
    seriesId: v.id("series"),
    tagKey: v.optional(v.string()),
    lastPublishedAt: v.number(),
    seriesCreatedAt: v.number(),
    viewCount: v.number(),
    // Clé historique du tri « Plus suivies ». Les cœurs affichés viennent de series.
    likeCount: v.number(),
    chapterCount: v.number(),
    titleKey: v.string(),
    titleTieBreak: v.array(v.number()),
  })
    .index("by_series", ["seriesId"])
    .index("by_tags_and_pages", ["tagKey", "publicPageCount", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_status_pages", ["releaseStatus", "tagKey", "publicPageCount", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_status_publication", ["releaseStatus", "tagKey", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_status_chapters", ["releaseStatus", "tagKey", "chapterCount", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_tags_and_publication", ["tagKey", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_tags_and_views", ["tagKey", "viewCount", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_tags_and_follows", ["tagKey", "likeCount", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_tags_and_chapters", ["tagKey", "chapterCount", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_tags_and_title", ["tagKey", "titleKey", "titleTieBreak"])
    .index("by_format_publication", ["webtoon", "tagKey", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_format_views", ["webtoon", "tagKey", "viewCount", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_format_follows", ["webtoon", "tagKey", "likeCount", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_format_chapters", ["webtoon", "tagKey", "chapterCount", "lastPublishedAt", "seriesCreatedAt"])
    .index("by_format_title", ["webtoon", "tagKey", "titleKey", "titleTieBreak"]),
  publications: defineTable({
    readingDirection: v.optional(v.union(v.literal("ltr"), v.literal("rtl"))),
    firstPageAlone: v.optional(v.boolean()),
    webtoon: v.optional(v.literal(true)),
    creatorId: v.id("creators"),
    slug: v.optional(v.string()),
    genre: v.optional(v.string()),
    title: v.string(),
    searchText: v.optional(v.string()),
    description: v.string(),
    catalogIndexed: v.optional(v.literal(true)),
    // Les déploiements existants peuvent encore contenir des chapitres à rattacher.
    seriesId: v.optional(v.id("series")),
    chapter: v.optional(v.number()),
    season: v.optional(v.number()),
    isPrivate: v.optional(v.literal(true)),
    pages: v.array(fileId),
    cover: v.optional(fileId),
    cardThumbnail: v.optional(fileId),
    searchThumbnail: v.optional(fileId),
    pageInfo: v.optional(v.array(v.object({ alt: v.string(), width: v.number(), height: v.number() }))),
    likeCount: v.number(),
    commentCount: v.number(),
  })
    .index("by_format", ["webtoon", "isPrivate"])
    .index("by_card_thumbnail", ["cardThumbnail"])
    .index("by_search_thumbnail", ["searchThumbnail"])
    .index("by_visibility", ["isPrivate"])
    .index("by_creator_and_visibility", ["creatorId", "isPrivate"])
    .index("by_slug", ["slug"])
    .index("by_series_and_chapter", ["seriesId", "chapter"])
    .index("by_series_and_visibility", ["seriesId", "isPrivate"])
    .index("by_series_and_visibility_and_chapter", ["seriesId", "isPrivate", "chapter"])
    .searchIndex("search_text", { searchField: "searchText", filterFields: ["isPrivate"] }),
  comicViewCounts: defineTable({
    targetId: v.union(v.id("publications"), v.id("series")),
    count: v.number(),
    weeklyCount: v.optional(v.number()),
    weeklyTags: v.optional(seriesTagList),
    // Ancien format, jusqu’au changement de tags ou à l’expiration de la dernière vue.
    countedTags: v.optional(seriesTagList),
  }).index("by_target", ["targetId"]).index("by_weekly_series", ["weeklyTags", "countedTags"]),
  creatorViewCounts: defineTable({
    creatorId: v.id("creators"),
    count: v.number(),
    weeklyCount: v.number(),
  })
    .index("by_creator", ["creatorId"])
    .index("by_count", ["count"])
    .index("by_weekly_count", ["weeklyCount"]),
  // Compteurs par jour UTC du début de la lecture, sans identifiant de visiteur.
  chapterDays: defineTable({
    publicationId: v.id("publications"),
    day: v.number(),
    views: v.number(),
    started: v.number(),
    finished: v.number(),
    eligible: v.number(),
    continued: v.number(),
    stops: v.array(v.number()),
  }).index("by_chapter_day", ["publicationId", "day"]).index("by_day", ["day"]),
  recentChapterViews: defineTable({
    // Les champs de progression disparaissent avec la clé de déduplication après 24 h.
    page: v.optional(v.number()),
    finished: v.optional(v.literal(true)),
    nextId: v.optional(v.id("publications")),
    continued: v.optional(v.literal(true)),
    publicationId: v.id("publications"),
    visitorKey: v.string(),
  }).index("by_publication_and_visitor", ["publicationId", "visitorKey"]),
  publicationLikes: defineTable({
    publicationId: v.id("publications"),
    userId: v.string(),
  }).index("by_publication_and_user", ["publicationId", "userId"]),
  seriesHearts: defineTable({
    seriesId: v.id("series"),
    userId: v.string(),
  }).index("by_series_and_user", ["seriesId", "userId"])
    .index("by_user", ["userId"]),
  // Conserver les suivis à leur emplacement d'origine pour préserver dates et alertes.
  // Les anciens suivis valent aussi un cœur jusqu'au premier changement du lecteur.
  seriesLikes: defineTable({
    seriesId: v.id("series"),
    userId: v.string(),
    separateLike: v.optional(v.literal(true)),
    chapterEmail: v.optional(v.object({ since: v.number(), token: v.string() })),
  }).index("by_series_and_user", ["seriesId", "userId"])
    .index("by_user", ["userId"])
    .index("by_email_token", ["chapterEmail.token"])
    .index("by_user_and_email", ["userId", "chapterEmail.since"])
    .index("by_series", ["seriesId"]),
  chapterEmailPreferences: defineTable({
    userId: v.string(),
    enabled: v.boolean(),
    changedAt: v.number(),
  }).index("by_user", ["userId"]),
  emailUsage: defineTable({
    day: v.number(),
    count: v.number(),
  }).index("by_day", ["day"]),
  creatorFollows: defineTable({
    creatorId: v.id("creators"),
    userId: v.string(),
  }).index("by_creator_and_user", ["creatorId", "userId"])
    .index("by_creator", ["creatorId"]),
  closureChoices: defineTable({
    userId: v.string(), projects: v.boolean(), publications: v.boolean(), comments: v.boolean(),
    expires: v.number(),
  }).index("by_user", ["userId"]),
  blockedAuthors: defineTable({
    userId: v.string(), authorId: v.string(), name: v.string(),
  }).index("by_user", ["userId", "authorId"]).index("by_author", ["authorId"]),
  commentReports: defineTable({
    commentId: v.id("comments"), publicationId: v.id("publications"),
    reporterId: v.string(), reason: v.string(), body: v.string(), ownerId: v.string(),
  }).index("by_comment", ["commentId", "reporterId"]).index("by_reporter", ["reporterId"])
    .index("by_owner", ["ownerId"]),
  comments: defineTable({
    authorId: v.optional(v.string()),
    editedAt: v.optional(v.number()),
    publicationId: v.id("publications"),
    authorName: v.string(),
    body: v.string(),
  }).index("by_publication", ["publicationId"]).index("by_author", ["authorId"]),
  comicNotifications: defineTable(v.union(
    v.object({
      ...notificationFields, publicationId: v.id("publications"), updated: v.optional(v.literal(true)),
      emailQueued: v.optional(v.literal(true)),
    }),
    v.object({
      ...notificationFields,
      agent: v.object({
        draftKey: v.string(),
        conversationKey: v.optional(v.string()),
        status: v.union(v.literal("approval"), v.literal("ready")),
        title: v.string(),
      }),
    }),
  ))
    .index("by_publication", ["publicationId"])
    .index("by_agent_draft", ["recipientId", "agent.draftKey"])
    .index("by_recipient_and_publication", ["recipientId", "publicationId"])
    .index("by_recipient_and_date", ["recipientId", "publishedAt"])
    .index("by_recipient_and_read", ["recipientId", "read"]),
});
