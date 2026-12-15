import { expect, test } from "bun:test";
import { compactNumber, fullNumber } from "./format-count";

test("les compteurs français utilisent une décimale au maximum et passent à l’unité supérieure après arrondi", () => {
  for (const [value, expected] of [
    [0, "0"], [1, "1"], [999, "999"],
    [1_000, "1\u00a0k"], [1_250, "1,3\u00a0k"], [950_000, "950\u00a0k"],
    [999_949, "999,9\u00a0k"], [999_950, "1\u00a0M"],
    [1_240_000, "1,2\u00a0M"], [2_500_000_000, "2,5\u00a0Md"],
  ]) {
    expect(compactNumber.format(value)).toBe(expected);
  }
  expect(fullNumber.format(1_249_901)).toBe("1\u202f249\u202f901");
});
