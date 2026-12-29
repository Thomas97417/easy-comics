/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agent_access from "../agent/access.js";
import type * as agent_cardLibrary from "../agent/cardLibrary.js";
import type * as agent_cardSeries from "../agent/cardSeries.js";
import type * as agent_chapterTools from "../agent/chapterTools.js";
import type * as agent_corrections from "../agent/corrections.js";
import type * as agent_credentials from "../agent/credentials.js";
import type * as agent_dictation from "../agent/dictation.js";
import type * as agent_direct from "../agent/direct.js";
import type * as agent_director from "../agent/director.js";
import type * as agent_directorWorker from "../agent/directorWorker.js";
import type * as agent_files from "../agent/files.js";
import type * as agent_generation from "../agent/generation.js";
import type * as agent_keys from "../agent/keys.js";
import type * as agent_layoutTools from "../agent/layoutTools.js";
import type * as agent_memory from "../agent/memory.js";
import type * as agent_modelRequest from "../agent/modelRequest.js";
import type * as agent_oauth from "../agent/oauth.js";
import type * as agent_openrouter from "../agent/openrouter.js";
import type * as agent_planSchema from "../agent/planSchema.js";
import type * as agent_planStream from "../agent/planStream.js";
import type * as agent_planner from "../agent/planner.js";
import type * as agent_progress from "../agent/progress.js";
import type * as agent_prompt from "../agent/prompt.js";
import type * as agent_providerKeys from "../agent/providerKeys.js";
import type * as agent_references from "../agent/references.js";
import type * as agent_review from "../agent/review.js";
import type * as agent_routerErrors from "../agent/routerErrors.js";
import type * as agent_seriesCatalog from "../agent/seriesCatalog.js";
import type * as agent_seriesGuide from "../agent/seriesGuide.js";
import type * as agent_seriesTools from "../agent/seriesTools.js";
import type * as agent_stages from "../agent/stages.js";
import type * as agent_steps from "../agent/steps.js";
import type * as agent_storyChapters from "../agent/storyChapters.js";
import type * as agent_storyReview from "../agent/storyReview.js";
import type * as agent_storySeries from "../agent/storySeries.js";
import type * as agent_storyTools from "../agent/storyTools.js";
import type * as agent_storyWorkspace from "../agent/storyWorkspace.js";
import type * as agent_studio from "../agent/studio.js";
import type * as agent_tables from "../agent/tables.js";
import type * as agent_toolRounds from "../agent/toolRounds.js";
import type * as agent_tools from "../agent/tools.js";
import type * as agent_turns from "../agent/turns.js";
import type * as agent_vault from "../agent/vault.js";
import type * as agent_worker from "../agent/worker.js";
import type * as agent_writingStream from "../agent/writingStream.js";
import type * as auth from "../auth.js";
import type * as billing_account from "../billing/account.js";
import type * as billing_client from "../billing/client.js";
import type * as billing_config from "../billing/config.js";
import type * as billing_credits from "../billing/credits.js";
import type * as billing_orders from "../billing/orders.js";
import type * as billing_polar from "../billing/polar.js";
import type * as billing_quota from "../billing/quota.js";
import type * as billing_tables from "../billing/tables.js";
import type * as billing_webhooks from "../billing/webhooks.js";
import type * as chapterAlerts from "../chapterAlerts.js";
import type * as comicCollections from "../comicCollections.js";
import type * as comicCreations from "../comicCreations.js";
import type * as comicCreators from "../comicCreators.js";
import type * as comicInteractions from "../comicInteractions.js";
import type * as comicLibrary from "../comicLibrary.js";
import type * as comicNotifications from "../comicNotifications.js";
import type * as comicProjects from "../comicProjects.js";
import type * as comicPublications from "../comicPublications.js";
import type * as comicReading from "../comicReading.js";
import type * as comicSearch from "../comicSearch.js";
import type * as comicSeries from "../comicSeries.js";
import type * as comicTags from "../comicTags.js";
import type * as comicViews from "../comicViews.js";
import type * as comics_avatarSync from "../comics/avatarSync.js";
import type * as comics_avatarWorker from "../comics/avatarWorker.js";
import type * as comics_avatars from "../comics/avatars.js";
import type * as comics_chapterUpdates from "../comics/chapterUpdates.js";
import type * as comics_closure from "../comics/closure.js";
import type * as comics_closureChoices from "../comics/closureChoices.js";
import type * as comics_covers from "../comics/covers.js";
import type * as comics_creatorProfile from "../comics/creatorProfile.js";
import type * as comics_dashboard from "../comics/dashboard.js";
import type * as comics_httpFiles from "../comics/httpFiles.js";
import type * as comics_importCollection from "../comics/importCollection.js";
import type * as comics_importPlan from "../comics/importPlan.js";
import type * as comics_library from "../comics/library.js";
import type * as comics_migrateSeries from "../comics/migrateSeries.js";
import type * as comics_moderation from "../comics/moderation.js";
import type * as comics_projectLifecycle from "../comics/projectLifecycle.js";
import type * as comics_publishing from "../comics/publishing.js";
import type * as comics_purge from "../comics/purge.js";
import type * as comics_reading from "../comics/reading.js";
import type * as comics_seriesCatalog from "../comics/seriesCatalog.js";
import type * as comics_seriesCatalogFilters from "../comics/seriesCatalogFilters.js";
import type * as comics_seriesInfo from "../comics/seriesInfo.js";
import type * as comics_seriesPublicationRange from "../comics/seriesPublicationRange.js";
import type * as comics_shared from "../comics/shared.js";
import type * as comics_tagCombinations from "../comics/tagCombinations.js";
import type * as comics_tagPopularity from "../comics/tagPopularity.js";
import type * as comics_tagTotalStorage from "../comics/tagTotalStorage.js";
import type * as comics_tagTotals from "../comics/tagTotals.js";
import type * as comics_thumbnailWorker from "../comics/thumbnailWorker.js";
import type * as comics_thumbnails from "../comics/thumbnails.js";
import type * as comics_traffic from "../comics/traffic.js";
import type * as comics_versions from "../comics/versions.js";
import type * as comics_views from "../comics/views.js";
import type * as comics_visibility from "../comics/visibility.js";
import type * as crons from "../crons.js";
import type * as env from "../env.js";
import type * as files_check from "../files/check.js";
import type * as files_http from "../files/http.js";
import type * as files_illustrations from "../files/illustrations.js";
import type * as files_model from "../files/model.js";
import type * as files_organize from "../files/organize.js";
import type * as files_paths from "../files/paths.js";
import type * as files_storage from "../files/storage.js";
import type * as files_uploads from "../files/uploads.js";
import type * as healthCheck from "../healthCheck.js";
import type * as http from "../http.js";
import type * as mail_outbox from "../mail/outbox.js";
import type * as mail_quota from "../mail/quota.js";
import type * as mail_unsubscribe from "../mail/unsubscribe.js";
import type * as privateData from "../privateData.js";
import type * as r2 from "../r2.js";
import type * as rateLimits from "../rateLimits.js";
import type * as sendEmails from "../sendEmails.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "agent/access": typeof agent_access;
  "agent/cardLibrary": typeof agent_cardLibrary;
  "agent/cardSeries": typeof agent_cardSeries;
  "agent/chapterTools": typeof agent_chapterTools;
  "agent/corrections": typeof agent_corrections;
  "agent/credentials": typeof agent_credentials;
  "agent/dictation": typeof agent_dictation;
  "agent/direct": typeof agent_direct;
  "agent/director": typeof agent_director;
  "agent/directorWorker": typeof agent_directorWorker;
  "agent/files": typeof agent_files;
  "agent/generation": typeof agent_generation;
  "agent/keys": typeof agent_keys;
  "agent/layoutTools": typeof agent_layoutTools;
  "agent/memory": typeof agent_memory;
  "agent/modelRequest": typeof agent_modelRequest;
  "agent/oauth": typeof agent_oauth;
  "agent/openrouter": typeof agent_openrouter;
  "agent/planSchema": typeof agent_planSchema;
  "agent/planStream": typeof agent_planStream;
  "agent/planner": typeof agent_planner;
  "agent/progress": typeof agent_progress;
  "agent/prompt": typeof agent_prompt;
  "agent/providerKeys": typeof agent_providerKeys;
  "agent/references": typeof agent_references;
  "agent/review": typeof agent_review;
  "agent/routerErrors": typeof agent_routerErrors;
  "agent/seriesCatalog": typeof agent_seriesCatalog;
  "agent/seriesGuide": typeof agent_seriesGuide;
  "agent/seriesTools": typeof agent_seriesTools;
  "agent/stages": typeof agent_stages;
  "agent/steps": typeof agent_steps;
  "agent/storyChapters": typeof agent_storyChapters;
  "agent/storyReview": typeof agent_storyReview;
  "agent/storySeries": typeof agent_storySeries;
  "agent/storyTools": typeof agent_storyTools;
  "agent/storyWorkspace": typeof agent_storyWorkspace;
  "agent/studio": typeof agent_studio;
  "agent/tables": typeof agent_tables;
  "agent/toolRounds": typeof agent_toolRounds;
  "agent/tools": typeof agent_tools;
  "agent/turns": typeof agent_turns;
  "agent/vault": typeof agent_vault;
  "agent/worker": typeof agent_worker;
  "agent/writingStream": typeof agent_writingStream;
  auth: typeof auth;
  "billing/account": typeof billing_account;
  "billing/client": typeof billing_client;
  "billing/config": typeof billing_config;
  "billing/credits": typeof billing_credits;
  "billing/orders": typeof billing_orders;
  "billing/polar": typeof billing_polar;
  "billing/quota": typeof billing_quota;
  "billing/tables": typeof billing_tables;
  "billing/webhooks": typeof billing_webhooks;
  chapterAlerts: typeof chapterAlerts;
  comicCollections: typeof comicCollections;
  comicCreations: typeof comicCreations;
  comicCreators: typeof comicCreators;
  comicInteractions: typeof comicInteractions;
  comicLibrary: typeof comicLibrary;
  comicNotifications: typeof comicNotifications;
  comicProjects: typeof comicProjects;
  comicPublications: typeof comicPublications;
  comicReading: typeof comicReading;
  comicSearch: typeof comicSearch;
  comicSeries: typeof comicSeries;
  comicTags: typeof comicTags;
  comicViews: typeof comicViews;
  "comics/avatarSync": typeof comics_avatarSync;
  "comics/avatarWorker": typeof comics_avatarWorker;
  "comics/avatars": typeof comics_avatars;
  "comics/chapterUpdates": typeof comics_chapterUpdates;
  "comics/closure": typeof comics_closure;
  "comics/closureChoices": typeof comics_closureChoices;
  "comics/covers": typeof comics_covers;
  "comics/creatorProfile": typeof comics_creatorProfile;
  "comics/dashboard": typeof comics_dashboard;
  "comics/httpFiles": typeof comics_httpFiles;
  "comics/importCollection": typeof comics_importCollection;
  "comics/importPlan": typeof comics_importPlan;
  "comics/library": typeof comics_library;
  "comics/migrateSeries": typeof comics_migrateSeries;
  "comics/moderation": typeof comics_moderation;
  "comics/projectLifecycle": typeof comics_projectLifecycle;
  "comics/publishing": typeof comics_publishing;
  "comics/purge": typeof comics_purge;
  "comics/reading": typeof comics_reading;
  "comics/seriesCatalog": typeof comics_seriesCatalog;
  "comics/seriesCatalogFilters": typeof comics_seriesCatalogFilters;
  "comics/seriesInfo": typeof comics_seriesInfo;
  "comics/seriesPublicationRange": typeof comics_seriesPublicationRange;
  "comics/shared": typeof comics_shared;
  "comics/tagCombinations": typeof comics_tagCombinations;
  "comics/tagPopularity": typeof comics_tagPopularity;
  "comics/tagTotalStorage": typeof comics_tagTotalStorage;
  "comics/tagTotals": typeof comics_tagTotals;
  "comics/thumbnailWorker": typeof comics_thumbnailWorker;
  "comics/thumbnails": typeof comics_thumbnails;
  "comics/traffic": typeof comics_traffic;
  "comics/versions": typeof comics_versions;
  "comics/views": typeof comics_views;
  "comics/visibility": typeof comics_visibility;
  crons: typeof crons;
  env: typeof env;
  "files/check": typeof files_check;
  "files/http": typeof files_http;
  "files/illustrations": typeof files_illustrations;
  "files/model": typeof files_model;
  "files/organize": typeof files_organize;
  "files/paths": typeof files_paths;
  "files/storage": typeof files_storage;
  "files/uploads": typeof files_uploads;
  healthCheck: typeof healthCheck;
  http: typeof http;
  "mail/outbox": typeof mail_outbox;
  "mail/quota": typeof mail_quota;
  "mail/unsubscribe": typeof mail_unsubscribe;
  privateData: typeof privateData;
  r2: typeof r2;
  rateLimits: typeof rateLimits;
  sendEmails: typeof sendEmails;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  polar: import("@convex-dev/polar/_generated/component.js").ComponentApi<"polar">;
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  resend: import("@convex-dev/resend/_generated/component.js").ComponentApi<"resend">;
  r2: import("@convex-dev/r2/_generated/component.js").ComponentApi<"r2">;
};
