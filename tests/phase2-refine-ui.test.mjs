import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const html = readFileSync(new URL("index.html", root), "utf8");
const app = readFileSync(new URL("js/app.js", root), "utf8");
const css = readFileSync(new URL("css/v3.css", root), "utf8");

test("the removed workshop economics card stays removed", () => {
  assert.doesNotMatch(html, /id=["']craftRoute["']/);
  assert.doesNotMatch(app, /Workshop economics/);
});

test("calculator exposes per-item locations and opt-in seasonal areas", () => {
  assert.match(html, /id=["']includeEvents["']/);
  assert.match(app, /frpg_farm_locations_v1/);
  assert.match(app, /data-location-id/);
  assert.match(app, /EVENT_LOCATIONS = new Set\(\["Haunted House", "Santa's Workshop", "Apple Bobbing"\]\)/);
  assert.match(app, /state\.includeEvents \|\| !EVENT_LOCATIONS\.has/);
  // Every place list goes through the season check, and Christmas crosses New Year.
  assert.equal(app.match(/&& showPlace\(row\)/g).length, 6);
  const code = app.slice(app.indexOf("const EVENT_SEASONS"), app.indexOf("  }\n", app.indexOf("function eventOpen")) + 4);
  const eventOpen = new Function(`${code}; return eventOpen;`)();
  const on = (name, month, day) => eventOpen(name, new Date(2026, month - 1, day));
  assert.equal(on("Santa's Workshop", 12, 4), false);
  assert.equal(on("Santa's Workshop", 12, 21), true);
  assert.equal(on("Santa's Workshop", 1, 3), true);
  assert.equal(on("Santa's Workshop", 1, 4), false);
  assert.equal(on("Haunted House", 10, 29), true);
  assert.equal(on("Haunted House", 12, 21), false);
  assert.equal(on("Apple Bobbing", 9, 23), false);
});

test("expected co-drops use item artwork", () => {
  assert.match(app, /class="drop-chip"/);
  // The name has to travel with it, or the art lookup has nothing to search
  // for when the drop is not in the main dataset.
  assert.match(app, /itemImg\(dropItem, "drop-art", drop\.name\)/);
  assert.match(css, /\.drop-chips/);
});

test("Account tab validates local snapshots and applies them as they load", () => {
  for (const id of ["account", "accountFile", "accountLoaded"]) {
    assert.match(html, new RegExp(`id=["']${id}["']`));
  }
  assert.match(app, /farmrpg-account-snapshot-v1/);
  assert.match(app, /validateCapture/);
  assert.match(app, /mergeCaptures/);
  assert.match(app, /enrichProfileCapture/);
  assert.match(app, /enrichInventoryCapture/);
  assert.match(app, /enrichTowerCapture/);
  assert.match(app, /enrichMasteryCapture/);
  assert.match(app, /enrichQuestCapture/);
  assert.match(app, /enrichPerkCapture/);
  assert.match(app, /enrichFarmSupplyCapture/);
  assert.match(app, /parseProfilePage/);
  assert.match(app, /parseInventoryPage/);
  assert.match(app, /parseTowerPage/);
  assert.match(app, /parseMasteryPage/);
  assert.match(app, /parseQuestDashboard/);
  assert.match(app, /parseCompletedQuestPage/);
  assert.match(app, /parsePerkPage/);
  assert.match(app, /parseFarmSupplyOverview/);
  assert.match(app, /entry\.owned === true/);
  assert.match(app, /infrastructure\.ironDepot === true/);
  assert.match(app, /Nothing leaves this device|file\.text\(\)/);
});

test("collector recognizes the live supply.php route and records Supply DOM controls", () => {
  const collector = readFileSync(new URL("collectors/account-importer/capture-current-page.js", root), "utf8");
  assert.match(collector, /supply\\\.php/);
  assert.match(collector, /extractFarmSupplyRows/);
  assert.match(collector, /goldCost/);
  assert.match(collector, /rawTitle\.split/);
});

test("collector records ordered Craftworks items and their current blockers", () => {
  const collector = readFileSync(new URL("collectors/account-importer/capture-current-page.js", root), "utf8");
  assert.match(collector, /"craftworks", "Craftworks"/);
  assert.match(collector, /function extractCraftworksRows/);
  assert.match(collector, /blockedBy/);
  assert.match(collector, /inventoryQuantity/);
});

test("collector prioritizes pets.php over Town navigation and records pet card identity", () => {
  const collector = readFileSync(new URL("collectors/account-importer/capture-current-page.js", root), "utf8");
  assert.match(collector, /pets\?\\\.php/);
  assert.match(collector, /function extractPetRows/);
  assert.match(collector, /imageAlt/);
  assert.match(collector, /petKey/);
  assert.match(collector, /node\.children\.length === 0/);
  assert.match(collector, /if \(pageType === "profile"\)/);
  assert.match(collector, /"Tiger Shark"/);
  assert.match(app, /function enrichPetCapture/);
  assert.match(app, /wolfOnlyAvailable/);
});

test("Friendship captures repair npclevels.php and remove navigation quests", () => {
  const collector = readFileSync(new URL("collectors/account-importer/capture-current-page.js", root), "utf8");
  assert.match(collector, /npclevels/);
  assert.match(collector, /function parseFriendshipPage/);
  assert.match(app, /function enrichFriendshipCapture/);
  assert.match(app, /delete capture\.fields\.quests/);
  assert.match(collector, /\^Next Rewards at\$/);
});

test("Kitchen captures repair kitchen.php and preserve ovens and Fruit Punch", () => {
  const collector = readFileSync(new URL("collectors/account-importer/capture-current-page.js", root), "utf8");
  assert.match(collector, /"kitchen", "My Kitchen"/);
  assert.match(collector, /function parseKitchenPage/);
  assert.match(app, /function enrichKitchenCapture/);
  assert.match(app, /fruitPunchLeft/);
});

test("Calculate picks nothing except what your own buildings make", () => {
  // The owner's rule: the site does not choose routes. The one exception is a
  // building on their own farm (Steel, Steel Wire, Board, Straw...) from Setup.
  assert.match(app, /if \(infra\) return \{ type: "covered", label: infra\.kind/);
  assert.match(app, /return \{ type: "choose", label: "Choose", detail: "Pick how you will get this from the list"/);
  assert.match(app, /const manual = stored && stored !== "auto" \? stored : \(infra \? "building" : "craft"\);/);
  assert.ok(!/Auto → |winnerSentence|Recommended:/.test(app), "no recommendation wording left");
});
