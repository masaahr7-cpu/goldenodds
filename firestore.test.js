const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_123";
const BOB_UID = "bob_456";
const ADMIN_EMAIL = "masaahr7@gmail.com";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  if (testEnv) await testEnv.clearFirestore();
});

test("Guest can read public slips, tipsters, fixtures, and nap_picks", async () => {
  const guest = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(guest.collection("slips").get());
  await assertSucceeds(guest.collection("tipsters").get());
  await assertSucceeds(guest.collection("cached_fixtures").get());
  await assertSucceeds(guest.collection("cached_live").get());
  await assertSucceeds(guest.collection("nap_picks").get());
});

test("Guest cannot read users or my_accas or write slips", async () => {
  const guest = testEnv.unauthenticatedContext().firestore();
  await assertFails(guest.collection("users").get());
  await assertFails(guest.collection("my_accas").get());
  await assertFails(
    guest.collection("slips").doc("slip_1").set({
      userId: ALICE_UID,
      tipsterId: ALICE_UID,
      tipsterName: "Guest",
      title: "Bad Slip",
      totalOdds: 2.5,
      status: "PENDING",
      isSlipOfDay: false,
      isAi: false,
      approved: true,
      createdAt: new Date(Date.now() - 1000),
    })
  );
});

test("User can create/update own profile but cannot self-assign admin role", async () => {
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  const created = new Date(Date.now() - 5000);
  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      name: "Alice TZ",
      email: "alice@example.com",
      role: "challenger",
      defaultBookie: "SportyBet TZ",
      is18: true,
      avatar: "AT",
      createdAt: created,
      updatedAt: created,
    })
  );
  await assertFails(
    alice.collection("users").doc(ALICE_UID).update({
      role: "admin",
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  const bob = testEnv.authenticatedContext(BOB_UID).firestore();
  await assertFails(bob.collection("users").doc(ALICE_UID).get());
});

test("User my_accas are isolated and require userId filter", async () => {
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  const created = new Date(Date.now() - 5000);
  await assertSucceeds(
    alice.collection("my_accas").doc("acca_1").set({
      userId: ALICE_UID,
      title: "Weekend 3-Fold",
      stakeTzs: 2000,
      totalOdds: 4.5,
      potentialReturnTzs: 9000,
      bookmaker: "1xBet TZ",
      legs: [{ matchLabel: "Simba SC vs Young Africans", selection: "Under 2.5", odds: 1.65 }],
      createdAt: created,
      updatedAt: created,
    })
  );
  await assertSucceeds(alice.collection("my_accas").where("userId", "==", ALICE_UID).get());
  await assertFails(alice.collection("my_accas").get());
  const bob = testEnv.authenticatedContext(BOB_UID).firestore();
  await assertFails(bob.collection("my_accas").doc("acca_1").get());
});

test("Only founder/admin can publish Slip of the Day or AI slip", async () => {
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  const admin = testEnv
    .authenticatedContext("admin_1", { email: ADMIN_EMAIL, email_verified: true })
    .firestore();
  const created = new Date(Date.now() - 5000);

  await assertFails(
    alice.collection("slips").doc("s_day").set({
      userId: ALICE_UID,
      tipsterId: ALICE_UID,
      tipsterName: "Alice",
      title: "Fake SOTD",
      totalOdds: 3.0,
      status: "PENDING",
      isSlipOfDay: true,
      isAi: false,
      approved: true,
      bookingCodes: { sportybet_code: "SB-GOLD1" },
      createdAt: created,
    })
  );

  await assertSucceeds(
    admin.collection("slips").doc("s_day").set({
      userId: "tipster_magazi",
      tipsterId: "tipster_magazi",
      tipsterName: "Coach Magazi Tipster",
      title: "GOLDENODDS Slip of the Day",
      totalOdds: 6.41,
      status: "PENDING",
      isSlipOfDay: true,
      isAi: false,
      approved: true,
      bookingCodes: { sportybet_code: "SB-GOLD1", onexbet_code: "1X-GOLD1" },
      createdAt: created,
    })
  );
});

test("Authenticated user can post comment; cannot spoof another userId", async () => {
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  const created = new Date(Date.now() - 5000);
  await assertSucceeds(
    alice.collection("comments").doc("c_1").set({
      slipId: "s_day",
      userId: ALICE_UID,
      authorName: "Alice TZ",
      body: "Simba under 2.5 looks solid!",
      createdAt: created,
    })
  );
  await assertFails(
    alice.collection("comments").doc("c_2").set({
      slipId: "s_day",
      userId: BOB_UID,
      authorName: "Bob",
      body: "Spoofed!",
      createdAt: created,
    })
  );
});

test("Rejected future timestamp and unverified admin email spoof", async () => {
  const spoofAdmin = testEnv
    .authenticatedContext("spoof_1", { email: ADMIN_EMAIL, email_verified: false })
    .firestore();
  await assertFails(
    spoofAdmin.collection("notifications").doc("n_1").set({
      title: "Spoof",
      body: "Fake alert",
      createdAt: new Date(Date.now() - 1000),
    })
  );
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  await assertFails(
    alice.collection("comments").doc("c_future").set({
      slipId: "s_day",
      userId: ALICE_UID,
      authorName: "Alice",
      body: "Future time",
      createdAt: new Date(Date.now() + 60000),
    })
  );
});

test("Bookie clicks can be logged by guests or owners; only admin can read", async () => {
  const guest = testEnv.unauthenticatedContext().firestore();
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  const admin = testEnv
    .authenticatedContext("admin_1", { email: ADMIN_EMAIL, email_verified: true })
    .firestore();
  const created = new Date(Date.now() - 2000);

  await assertSucceeds(
    guest.collection("bookie_clicks").doc("click_guest").set({
      userId: "guest",
      slipId: "my_acca",
      bookie: "SportyBet TZ",
      createdAt: created,
    })
  );
  await assertSucceeds(
    alice.collection("bookie_clicks").doc("click_alice").set({
      userId: ALICE_UID,
      slipId: "s_day",
      bookie: "1xBet TZ",
      createdAt: created,
    })
  );
  await assertFails(alice.collection("bookie_clicks").get());
  await assertSucceeds(admin.collection("bookie_clicks").get());
});

test("One Account sync subcollections are owner-isolated across devices", async () => {
  const alice = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bob = testEnv.authenticatedContext(BOB_UID).firestore();
  const now = new Date(Date.now() - 2000);

  // Active My Acca
  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).collection("active_acca").doc("current").set({
      userId: ALICE_UID,
      stakeTzs: 2000,
      totalOdds: 3.45,
      bookmaker: "SportyBet TZ",
      legs: [{ id: "m1_1X2_1", matchLabel: "Simba SC vs Yanga SC", selection: "1", odds: 2.05 }],
      updatedAt: now,
    })
  );
  await assertFails(
    bob.collection("users").doc(ALICE_UID).collection("active_acca").doc("current").get()
  );

  // Favourites
  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).collection("favourites").doc("fav_1").set({
      userId: ALICE_UID,
      favId: "fav_1",
      kind: "slip",
      title: "Weekend Slip",
      subtitle: "SportyBet TZ",
      createdAt: now,
    })
  );
  await assertFails(
    bob.collection("users").doc(ALICE_UID).collection("favourites").doc("fav_1").delete()
  );

  // Converted codes
  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).collection("converted_codes").doc("conv_1").set({
      userId: ALICE_UID,
      fromBookie: "SportyBet TZ",
      toBookie: "1xBet TZ",
      sourceCode: "5YDDMK",
      convertedCode: "1X99ZZ",
      totalOdds: 5.2,
      deepLink: "https://goldenodds.app/slip/1xbet/1X99ZZ",
      createdAt: now,
    })
  );

  // History (immutable update)
  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).collection("history").doc("hist_1").set({
      userId: ALICE_UID,
      action: "save_slip",
      title: "SportyBet TZ · 5YDDMK",
      code: "5YDDMK",
      bookmakerName: "SportyBet TZ",
      totalOdds: 5.2,
      createdAt: now,
    })
  );
  await assertFails(
    alice.collection("users").doc(ALICE_UID).collection("history").doc("hist_1").update({
      title: "Tampered",
    })
  );

  // Devices & remote logout revocation
  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).collection("devices").doc("dev_android").set({
      userId: ALICE_UID,
      deviceId: "dev_android",
      deviceName: "Pixel 8",
      platform: "android",
      appVersion: "1.0",
      revoked: false,
      createdAt: now,
      lastActiveAt: now,
    })
  );
  await assertSucceeds(
    alice.collection("users").doc(ALICE_UID).collection("devices").doc("dev_android").update({
      revoked: true,
      lastActiveAt: new Date(Date.now() - 1000),
    })
  );
  await assertFails(
    bob.collection("users").doc(ALICE_UID).collection("devices").doc("dev_android").update({
      revoked: true,
    })
  );
});


