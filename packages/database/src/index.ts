export { closeDatabase, db, sql } from "./connection.js";
export type { Database } from "./connection.js";
export * from "./schema.js";
export { creditGold, debitGold } from "./wallet.js";
export {
  authenticateAccount,
  changeAccountPassword,
  createAccount,
  createSession,
  getSession,
  revokeSession,
  createAuthToken,
  verifyEmailWithToken,
  resetPasswordWithToken,
} from "./auth.js";
export { consumeApiRateLimit } from "./rate-limit.js";
export { isAccountAllowedToPlay } from "./auth.js";
