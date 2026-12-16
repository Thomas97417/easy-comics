import { createContext, useContext } from "react";

export const StudioIdContext = createContext("");

export function useStudioIds() {
  const prefix = useContext(StudioIdContext);
  return {
    left: `${prefix}studio-layers`,
    right: `${prefix}studio-properties`,
    pages: `${prefix}pages-title`,
    layers: `${prefix}layers-title`,
  };
}
