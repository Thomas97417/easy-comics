import { prepare } from "./files/uploads";
import { httpRouter } from "convex/server";
import { serve } from "./agent/files";
import { polar } from "./billing/client";
import { orderEvents } from "./billing/webhooks";

import { authComponent, createAuth } from "./auth";
import { comicFilePreflight, downloadComicDraft, publishComic, uploadComicDraft } from "./comics/httpFiles";

const http = httpRouter();

authComponent.registerRoutes(http, createAuth);
if (process.env.POLAR_WEBHOOK_SECRET) polar.registerRoutes(http, { events: orderEvents });
http.route({ path: "/comics/upload", method: "OPTIONS", handler: comicFilePreflight });
http.route({ path: "/comics/upload", method: "POST", handler: prepare });
http.route({ path: "/comics/agent", method: "OPTIONS", handler: comicFilePreflight });
http.route({ path: "/comics/agent", method: "GET", handler: serve });
http.route({ path: "/comics/agent", method: "POST", handler: serve });
http.route({ path: "/comics/draft", method: "OPTIONS", handler: comicFilePreflight });
http.route({ path: "/comics/draft", method: "GET", handler: downloadComicDraft });
http.route({ path: "/comics/draft", method: "POST", handler: uploadComicDraft });
http.route({ path: "/comics/publication", method: "OPTIONS", handler: comicFilePreflight });
http.route({ path: "/comics/publication", method: "POST", handler: publishComic });

export default http;
