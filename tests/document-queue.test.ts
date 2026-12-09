import { describe, expect, it } from "vitest";
import { createSequentialQueue } from "../src/lib/document-queue";

describe("document processing queue", () => {
  it("runs queued work one at a time in enqueue order", async () => {
    const enqueue = createSequentialQueue();
    const events: string[] = [];
    let active = 0;
    let maxActive = 0;

    const run = (name: string) => enqueue(async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      events.push(`${name}:start`);
      await new Promise((resolve) => setTimeout(resolve, 2));
      events.push(`${name}:end`);
      active -= 1;
    });

    await Promise.all([run("first"), run("second"), run("third")]);
    expect(maxActive).toBe(1);
    expect(events).toEqual([
      "first:start", "first:end",
      "second:start", "second:end",
      "third:start", "third:end",
    ]);
  });

  it("continues draining after a queued operation fails", async () => {
    const enqueue = createSequentialQueue();
    const finished = enqueue(async () => {
      throw new Error("failed work");
    });
    const next = enqueue(async () => "completed");

    await expect(finished).rejects.toThrow("failed work");
    await expect(next).resolves.toBe("completed");
  });
});
