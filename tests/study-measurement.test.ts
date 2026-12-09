import { describe, expect, it } from "vitest";
import { formatStudyDuration } from "../src/lib/study-measurement";

describe("study measurement timer", () => {
  it("formats elapsed time as minutes and seconds", () => {
    expect(formatStudyDuration(0)).toBe("00:00");
    expect(formatStudyDuration(125)).toBe("02:05");
  });

  it("keeps hour-long sessions readable", () => {
    expect(formatStudyDuration(3661)).toBe("1:01:01");
  });
});
