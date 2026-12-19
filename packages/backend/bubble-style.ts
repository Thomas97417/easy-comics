// Shape data shared by the canvas and the agent's editable bubble presets.
type Point = { x: number; y: number };
type Lobe = Point & { width: number; height: number };
export type Lobes = [Lobe, Lobe];
export const maxMangaPoints = 48;
export type MangaPoint = Point & { corner?: boolean };

export type BubbleShape = "rounded" | "oval" | "rectangle" | "cloud" | "burst" | "manga" | "double";
export type BubbleOutline = "solid" | "dashed" | "dotted" | "pencil";
export type BubbleTailShape = "pointed" | "curved" | "lightning" | "dots" | "none";
export type BubbleTailSide = "bottom" | "left" | "top" | "right";

export type BubbleStyle = {
  shape: BubbleShape;
  outline: BubbleOutline;
  cornerRadius: number;
  relief: number;
  // Clockwise control points relative to the body, excluding the tail.
  mangaPoints?: MangaPoint[];
  // Fractional curve index, so even a recessed edge can hold the tail.
  mangaTail?: number;
  firstLobe?: "right" | "left";
  // In dialogue order, as fractions of the body (excluding the tail).
  lobes?: Lobes;
  tailShape: BubbleTailShape;
  tailSide: BubbleTailSide;
  tailPosition: number;
  tailTip: number;
  tailWidth: number;
  // Keep the original strip and width reference fixed as the tail travels around the body.
  tailInsetSide?: BubbleTailSide;
  // The original tail strip still determines the body bounds of saved bubbles.
  tailLength?: number;
  // Signed distance from the body's edge, as a percentage of the perpendicular dimension.
  tailReach?: number;
};

// Drafts created before style controls use the original silhouette and tail proportions.
export const classicBubbleStyle: BubbleStyle = {
  shape: "rounded",
  outline: "solid",
  cornerRadius: 30,
  relief: 50,
  tailShape: "pointed",
  tailSide: "bottom",
  tailPosition: 29.5,
  tailTip: 22,
  tailWidth: 11,
};
