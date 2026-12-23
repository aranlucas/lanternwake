import { expect, test } from "@playwright/test";
import vercel from "../../vercel.json" with { type: "json" };

test("the local game serves the security headers configured for Vercel", async ({ request }) => {
  const response = await request.get("/");
  expect(response.status()).toBe(200);

  const headers = vercel.headers.find(({ source }) => source === "/(.*)")?.headers;

  for (const name of ["Content-Security-Policy", "X-Content-Type-Options"]) {
    const expected = headers?.find(({ key }) => key.toLowerCase() === name.toLowerCase());
    expect(expected, name).toBeDefined();
    expect(response.headers()[name.toLowerCase()], name).toBe(expected?.value);
  }
});
