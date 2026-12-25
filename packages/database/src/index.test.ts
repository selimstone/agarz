import test from "node:test";
import assert from "node:assert/strict";
import { adminRoleEnum, walletCurrencyEnum } from "./schema.js";

test("database schema declares bounded admin roles and wallet currencies", () => {
  assert.ok(adminRoleEnum.enumValues.includes("owner"));
  assert.ok(adminRoleEnum.enumValues.includes("auditor"));
  assert.deepEqual(walletCurrencyEnum.enumValues, ["gold", "bonus_gold"]);
});
