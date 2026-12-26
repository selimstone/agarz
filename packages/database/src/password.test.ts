import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "./password.js";

test("scrypt password hash verifies only the original password", async () => {
  const encoded = await hashPassword("Correct horse battery 2026!");
  assert.equal(
    await verifyPassword("Correct horse battery 2026!", encoded),
    true,
  );
  assert.equal(await verifyPassword("different password", encoded), false);
  assert.equal(encoded.startsWith("scrypt$32768$8$1$"), true);
});

test("password verifier rejects malformed hash formats", async () => {
  assert.equal(await verifyPassword("password", "not-a-password-hash"), false);
});
