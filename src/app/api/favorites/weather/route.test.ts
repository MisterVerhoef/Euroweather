import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "./route";

describe("GET /api/favorites/weather", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it("returns 400 when coords parameter is missing or malformed", async () => {
    const res = await GET(new Request("http://localhost/api/favorites/weather"));
    expect(res.status).toBe(400);
  });

  it("returns batched favorite temperatures with browser and CDN Cache-Control headers", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => [
        {
          current: {
            temperature_2m: 10.4,
            apparent_temperature: 7.9,
            weather_code: 2,
            is_day: 1,
          },
        },
        {
          current: {
            temperature_2m: 9.1,
            apparent_temperature: 6.5,
            weather_code: 61,
            is_day: 1,
          },
        },
      ],
    });

    const res = await GET(
      new Request("http://localhost/api/favorites/weather?coords=51.92,4.48;52.37,4.90"),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("max-age=300");
    expect(res.headers.get("cache-control")).toContain("s-maxage=600");

    const body = (await res.json()) as {
      items: { key: string; temperature2m: number; weatherCode: number }[];
    };
    expect(body.items).toHaveLength(2);
    expect(body.items[0]).toMatchObject({
      key: "51.92,4.48",
      temperature2m: 10.4,
      weatherCode: 2,
    });
  });
});
