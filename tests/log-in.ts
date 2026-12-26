import request from "supertest";
import { expect } from "vitest";
import type { createApp } from "../src/app.js";

export const credentials = { username: "olena.k", password: "correct horse battery" };

/** Logs in and returns the value for the Cookie header. */
export async function logIn(
  app: ReturnType<typeof createApp>,
  { username, password } = credentials,
): Promise<string> {
  const response = await request(app).post("/auth/login").send({ username, password });
  expect(response.status).toBe(200);
  return response.headers["set-cookie"][0].split(";")[0];
}
