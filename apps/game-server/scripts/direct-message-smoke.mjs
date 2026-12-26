import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import {
  createAccount,
  closeDatabase,
  createSession,
  db,
} from "@agarz/database";
import {
  directMessages,
  friendRequests,
  playerProfiles,
  userNotifications,
  users,
} from "@agarz/database/schema";

const webBase = process.env.WEB_APP_URL ?? "http://127.0.0.1:3000";
const password = "ci-direct-message-password-2026";
const suffix = randomBytes(5).toString("hex");
const createdUsers = [];

async function createVerifiedAccount(label) {
  const account = await createAccount({
    email: "dm-" + label.toLowerCase() + "-" + suffix + "@example.test",
    password,
    publicName: ("Dm" + label + suffix).slice(0, 24),
    markEmailVerified: true,
  });
  createdUsers.push(account.id);
  const session = await createSession(account.id, "AGARZ CI direct-message smoke");
  const [profile] = await db
    .select({
      membershipNumber: playerProfiles.membershipNumber,
      publicName: playerProfiles.publicName,
    })
    .from(playerProfiles)
    .where(eq(playerProfiles.userId, account.id))
    .limit(1);
  assert.ok(profile?.membershipNumber, "Created account must have a membership number.");
  return {
    ...account,
    ...profile,
    sessionToken: session.token,
  };
}

async function api(path, account, init = {}) {
  return fetch(new URL(path, webBase), {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      ...(account ? { cookie: "agarz_session=" + account.sessionToken } : {}),
      origin: webBase,
    },
  });
}

try {
  const sender = await createVerifiedAccount("Sender");
  const recipient = await createVerifiedAccount("Recipient");
  const stranger = await createVerifiedAccount("Stranger");

  await db.insert(friendRequests).values({
    requesterUserId: sender.id,
    recipientUserId: recipient.id,
    status: "accepted",
    respondedAt: new Date(),
  });

  const text = "Private messages are limited to accepted AGARZ friends.";
  const sent = await api("/api/messages", sender, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipientMembershipNumber: recipient.membershipNumber,
      body: text,
    }),
  });
  const sentData = await sent.json().catch(() => null);
  assert.equal(sent.status, 201, "Accepted friends should be able to send a private message.");
  assert.equal(sentData?.message?.body, text);

  const conversationUrl =
    "/api/messages?with=" + encodeURIComponent(String(sender.membershipNumber));
  const markRead = await api(conversationUrl, recipient, { method: "PATCH" });
  assert.equal(markRead.status, 200, "Opening a conversation must use the same-origin read-state endpoint.");

  const recipientRead = await api(conversationUrl, recipient);
  const conversation = await recipientRead.json().catch(() => null);
  assert.equal(recipientRead.status, 200);
  assert.equal(conversation?.peer?.membershipNumber, sender.membershipNumber);
  assert.ok(
    conversation?.messages?.some(
      (message) => message.body === text && message.isOwn === false,
    ),
    "Recipient must see the sender's private message.",
  );

  const [storedMessage] = await db
    .select({
      id: directMessages.id,
      readAt: directMessages.readAt,
    })
    .from(directMessages)
    .where(and(
      eq(directMessages.senderUserId, sender.id),
      eq(directMessages.recipientUserId, recipient.id),
    ))
    .limit(1);
  assert.ok(storedMessage?.readAt, "Opening a conversation must mark the received message as read.");

  const [messageNotification] = await db
    .select({
      readAt: userNotifications.readAt,
      href: userNotifications.href,
    })
    .from(userNotifications)
    .where(and(
      eq(userNotifications.userId, recipient.id),
      eq(userNotifications.kind, "event"),
    ))
    .limit(1);
  assert.ok(messageNotification?.readAt, "Opening the conversation must mark its notification as read.");
  assert.ok(messageNotification.href?.includes("with=" + sender.membershipNumber));

  const preferenceUpdate = await api("/api/preferences", sender, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      preferences: { theme: "midnight", showNames: false },
    }),
  });
  assert.equal(preferenceUpdate.status, 200, "A user must be able to save validated account preferences.");
  const preferenceRead = await api("/api/preferences", sender);
  const preferenceData = await preferenceRead.json().catch(() => null);
  assert.equal(preferenceRead.status, 200);
  assert.equal(preferenceData?.preferences?.theme, "midnight");
  assert.equal(preferenceData?.preferences?.showNames, false);

  const invalidPreference = await api("/api/preferences", sender, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preferences: { theme: "solarized-neon" } }),
  });
  assert.equal(invalidPreference.status, 400, "Preferences API must reject unknown fields and themes.");

  const exportResponse = await api("/api/account/export", sender);
  assert.equal(exportResponse.status, 200, "A user must be able to download their own account data.");
  assert.match(exportResponse.headers.get("content-type") ?? "", /application\/json/i);
  const exportData = await exportResponse.json().catch(() => null);
  assert.equal(exportData?.format, "agarz-account-export");
  assert.ok(
    exportData?.privateMessages?.some((message) => message.body === text),
    "Personal data export must include the user's private message content.",
  );
  assert.equal(
    Object.hasOwn(exportData?.account ?? {}, "passwordHash"),
    false,
    "Personal data export must never include password hashes.",
  );

  const blocked = await api("/api/messages", stranger, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      recipientMembershipNumber: sender.membershipNumber,
      body: "This must not be delivered.",
    }),
  });
  const blockedData = await blocked.json().catch(() => null);
  assert.equal(blocked.status, 403, "A stranger must not be able to send a private message.");
  assert.match(String(blockedData?.error ?? ""), /arkadaş/i);

  const wrongPassword = await api("/api/auth/change-password", sender, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      currentPassword: "incorrect-current-password",
      newPassword: "ci-direct-message-password-rotated",
    }),
  });
  assert.equal(wrongPassword.status, 403, "An incorrect current password must not change the account password.");
  const stillAuthenticated = await api("/api/profile", sender);
  assert.equal(stillAuthenticated.status, 200, "A rejected password change must preserve the current session.");

  const changedPassword = "ci-direct-message-password-rotated";
  const passwordChange = await api("/api/auth/change-password", sender, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      currentPassword: password,
      newPassword: changedPassword,
    }),
  });
  assert.equal(passwordChange.status, 200, "The current password must allow a verified password change.");
  const expiredSession = await api("/api/profile", sender);
  assert.equal(expiredSession.status, 401, "Changing the password must revoke the old session.");

  const login = await api("/api/auth/login", null, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: sender.email,
      password: changedPassword,
    }),
  });
  const loginData = await login.json().catch(() => null);
  assert.equal(login.status, 200, "The new password must authenticate successfully.");
  const setCookie = login.headers.get("set-cookie") ?? "";
  const sessionMatch = setCookie.match(/agarz_session=([^;]+)/);
  assert.ok(sessionMatch?.[1], "Successful login must issue a fresh session cookie.");
  sender.sessionToken = sessionMatch[1];
  const newSessionProfile = await api("/api/profile", sender);
  assert.equal(newSessionProfile.status, 200, "The newly issued session must be valid.");

  const preferencesAfterRelogin = await api("/api/preferences", sender);
  const preferencesAfterReloginData = await preferencesAfterRelogin.json().catch(() => null);
  assert.equal(preferencesAfterRelogin.status, 200);
  assert.equal(
    preferencesAfterReloginData?.preferences?.theme,
    "midnight",
    "Account preferences must persist across password changes and fresh sessions.",
  );

  console.log("PASS: accepted friends can send and receive durable private messages.");
  console.log("PASS: opening a conversation marks both the message and its notification as read.");
  console.log("PASS: a non-friend cannot send a private message.");
  console.log("PASS: password change rejects a wrong current password, revokes old sessions and accepts the new password.");
} finally {
  if (createdUsers.length) {
    await db.delete(users).where(inArray(users.id, createdUsers)).catch((error) => {
      console.error("Direct-message smoke test cleanup failed", error);
      process.exitCode = 1;
    });
  }
  await closeDatabase().catch((error) => {
    console.error("Database connection cleanup failed", error);
    process.exitCode = 1;
  });
}
