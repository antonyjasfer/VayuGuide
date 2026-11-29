import { describe, expect, it } from "vitest";
import { aqiSnapshotSchema, geocodeResponseSchema } from "@/lib/client/responseSchemas";
import { sampleSnapshot } from "../../fixtures";

describe("client response schemas", () => {
  it("accept a real snapshot and reject a tampered one", () => {
    expect(aqiSnapshotSchema.safeParse(sampleSnapshot).success).toBe(true);
    expect(aqiSnapshotSchema.safeParse({ ...sampleSnapshot, cpcbAqi: "318" }).success).toBe(false);
    expect(aqiSnapshotSchema.safeParse({ ...sampleSnapshot, hourly: [{}] }).success).toBe(false);
  });

  it("accept geocode results", () => {
    const result = geocodeResponseSchema.safeParse({
      results: [
        {
          id: 1,
          name: "Pune",
          state: "Maharashtra",
          country: "India",
          latitude: 18.5,
          longitude: 73.8,
          displayName: "Pune, Maharashtra",
        },
      ],
    });
    expect(result.success).toBe(true);
    expect(geocodeResponseSchema.safeParse({ results: [{ id: "x" }] }).success).toBe(false);
  });
});
