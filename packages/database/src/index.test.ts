import test from "node:test";
import assert from "node:assert/strict";
import { adminRoleEnum, walletCurrencyEnum } from "./schema.js";

test("database schema contains only supported admin roles and wallet currencies", () => {
  assert.deepEqual(adminRoleEnum.enumValues, [
    "owner",
    "administrator",
    "moderator",
    "support",
  ]);
  assert.ok(!adminRoleEnum.enumValues.includes("auditor" as never));
  assert.deepEqual(walletCurrencyEnum.enumValues, ["gold", "bonus_gold"]);
});
