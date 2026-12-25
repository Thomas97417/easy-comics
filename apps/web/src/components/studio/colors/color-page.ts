import { createContext } from "react";
import type { ComicPage } from "@/lib/comic/model";

export const ColorPageContext = createContext<ComicPage | null>(null);
