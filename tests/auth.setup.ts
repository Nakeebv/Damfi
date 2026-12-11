import { test as setup, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const STATE = resolve("tests/.auth/ada.json");
const EMAIL = process.env.TEST_EMAIL || "ada@damfi.test";
const PASSWORD = process.env.TEST_PASSWORD || "Password123!";

setup("authenticate a test customer", async ({ request, baseURL }) => {
  // Signup is attempted first so the suite works on a clean database; an
  // existing account returns 409 and is then logged into.
  await request.post("/api/auth/signup", {
    data: { fullName: "Ada Nwosu", email: EMAIL, password: PASSWORD, country: "NG" },
    headers: { Origin: baseURL! },
  });

  const login = await request.post("/api/auth/login", {
    data: { email: EMAIL, password: PASSWORD },
    headers: { Origin: baseURL! },
  });
  expect(login.ok(), "test customer can sign in").toBeTruthy();

  mkdirSync(dirname(STATE), { recursive: true });
  await request.storageState({ path: STATE });
});
