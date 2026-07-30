import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateCreditBalance,
  creditPackProvider,
  getCreditPack,
  packIdFromProvider
} from "./credit-policy";

test("starter wallet exposes 30 lifetime smart creation credits", () => {
  assert.deepEqual(
    calculateCreditBalance({ purchasedCredits: 0, usedCredits: 0 }),
    {
      starterCredits: 30,
      purchasedCredits: 0,
      usedCredits: 0,
      reservedCredits: 0,
      remainingCredits: 30
    }
  );
});

test("purchases, successful usage and reservations affect the available balance", () => {
  assert.deepEqual(
    calculateCreditBalance({
      purchasedCredits: 100,
      usedCredits: 12,
      reservedCredits: 2
    }),
    {
      starterCredits: 30,
      purchasedCredits: 100,
      usedCredits: 12,
      reservedCredits: 2,
      remainingCredits: 116
    }
  );
});

test("credit packs have stable ids, prices and provider metadata", () => {
  assert.equal(getCreditPack("credits_100")?.priceCents, 2990);
  assert.equal(getCreditPack("credits_500")?.credits, 500);
  assert.equal(getCreditPack("unknown"), null);
  assert.equal(creditPackProvider("credits_100"), "credit-pack:credits_100");
  assert.equal(packIdFromProvider("credit-pack:credits_500"), "credits_500");
  assert.equal(packIdFromProvider("wechat"), null);
});
