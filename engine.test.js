const assert = require("node:assert/strict");
const { profiles, migrate, advance, decide, fiscal } = require("./engine");
function create(country = "United Kingdom") {
  return {
    ...migrate({ country, history: [], date: "2024-01-31T00:00:00.000Z" }),
    seed: 123,
  };
}
let s = create(),
  other = create();
advance(s, 0, 6);
for (let i = 0; i < 26; i++) advance(other, 7, 0);
assert.deepEqual(s.series, other.series);
assert.deepEqual(s.events, other.events);
s = create();
advance(s, 0, 1);
assert.equal(s.date.slice(0, 10), "2024-02-29");
assert.equal(s.days, 1);
const before = fiscal(s);
decide(s, "Tax", 0, 1);
assert.ok(fiscal(s).revenue > before.revenue);
decide(s, "Budget", 0, 10);
assert.ok(decide(s, "Summit", "China"));
advance(s, 7, 0);
assert.ok(s.quality[0] > 76);
assert.equal(decide(s, "Trade pact", "Canada"), "");
advance(s, 7, 0);
decide(s, "Sanctions", "Canada");
assert.equal(s.partners.Canada.status, "Sanctioned");
for (const c of Object.keys(profiles)) {
  const game = create(c);
  for (let i = 0; i < 40; i++) advance(game, 0, 6);
  assert.equal(
    game.events.filter((e) => e.message.startsWith("Election")).length,
    5,
  );
  assert.ok(game.debt / game.gdp < 4, c + " baseline debt spiral");
  assert.ok(game.gdp > 0 && game.debt >= 0 && game.pop > 0);
  assert.deepEqual(JSON.parse(JSON.stringify(game)), game);
  console.log(c, game.gdp.toFixed(), (game.debt / game.gdp).toFixed(2));
}
const { districts, respond, places } = require("./engine");
for (const name of Object.keys(profiles)) {
  const s = create(name);
  assert.equal(places[name].length, 4);
  const a = districts(s),
    c = a.cities[a.index],
    cash = s.cash;
  assert.ok(respond(s, true));
  assert.ok(s.cash < cash);
  assert.ok(!respond(s, false));
  advance(s, 7 * 6, 0);
  assert.equal(c.projects, 1);
  assert.equal(c.work, null);
  advance(s, 14, 0);
  assert.ok(a.deadline);
  assert.ok(respond(s, true));
  advance(s, 7 * 8, 0);
  assert.ok(a.deadline);
  advance(s, 28, 0);
  assert.ok(s.events.some((e) => e.message.includes("went unresolved")));
}
