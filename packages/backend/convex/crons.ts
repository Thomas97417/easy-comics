import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("clear expired chapter views", { hours: 1 }, internal.comicViews.clearExpired);

export default crons;
