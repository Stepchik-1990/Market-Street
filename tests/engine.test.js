const test = require("node:test"),
  assert = require("node:assert/strict"),
  M = require("../engine.js");
test("закупка, продажа, сверка денег и запаса", () => {
  let s = M.create();
  M.buy(s, "kiosk", "bread", 10);
  M.sell(s, "kiosk", "bread", 3);
  assert.equal(s.cash, 2200 - 260 + 135);
  assert.equal(s.stores[0].inventory.bread, 7);
  assert.equal(M.reconcile(s).ok, true);
});
test("нет товара, нет денег, некорректное количество — без изменения", () => {
  let s = M.create(),
    before = JSON.stringify(s);
  assert.throws(() => M.sell(s, "kiosk", "apple", 1));
  assert.throws(() => M.buy(s, "kiosk", "coffee", 100));
  assert.throws(() => M.buy(s, "kiosk", "apple", 0));
  assert.throws(() => M.buy(s, "kiosk", "apple", 1.5));
  assert.equal(JSON.stringify(s), before);
});
test("изъятые деньги отдельно и не считаются расходами", () => {
  let s = M.create();
  M.buy(s, "kiosk", "bread", 10);
  M.sell(s, "kiosk", "bread", 10);
  M.withdraw(s, 100);
  let t = M.totals(s.ledger);
  assert.equal(t.net, 190);
  assert.equal(t.owner, 100);
  assert.equal(s.owner, 100);
  assert(M.reconcile(s).ok);
});
test("правило срабатывает на пороге, пропускает нехватку средств", () => {
  let s = M.create();
  M.setRule(s, "kiosk", "bread", 5, 10, true);
  assert(M.automate(s, "kiosk").auto);
  assert.equal(s.stores[0].inventory.bread, 10);
  assert.equal(M.automate(s, "kiosk"), null);
  M.setRule(s, "kiosk", "coffee", 5, 1000, true);
  assert.equal(M.automate(s, "kiosk"), null);
  assert.equal(s.events.at(-1).kind, "skip");
  assert(M.reconcile(s).ok);
});
test("расширение разблокируется выручкой, отдельный запас и баланс", () => {
  let s = M.create();
  assert.throws(() => M.expand(s));
  M.buy(s, "kiosk", "bread", 40);
  M.sell(s, "kiosk", "bread", 40);
  M.expand(s);
  assert.equal(s.stage, 1);
  assert.equal(s.stores.length, 2);
  assert.equal(s.stores[1].inventory.bread, 0);
  M.buy(s, "shop1", "apple", 60);
  M.sell(s, "shop1", "apple", 60);
  M.expand(s);
  assert.equal(s.stage, 2);
  assert.equal(s.stores.length, 3);
  assert(M.reconcile(s).ok);
});
test("30 дней, накопленные продажи изменяют прогноз, сброс не меняет историю", () => {
  let s = M.create(13);
  M.setRule(s, "kiosk", "bread", 12, 20, true);
  M.setRule(s, "kiosk", "bread", 12, 20, true);
  M.bulk(s, 30);
  assert.equal(s.day, 31);
  assert(s.ledger.length > 70);
  assert(s.adaptation.length === 150);
  const old = JSON.stringify(s.ledger);
  assert.notEqual(
    s.stores[0].forecast.milk,
    M.GOODS.find((p) => p.id === "milk").base,
  );
  M.resetAdaptation(s, "kiosk");
  assert.equal(s.stores[0].forecast.milk, 3);
  assert.equal(JSON.stringify(s.ledger), old);
  assert(M.reconcile(s).ok);
});
test("сохранение и восстановление идентичны; повреждение выявляется", () => {
  let s = M.create();
  M.buy(s, "kiosk", "juice", 5);
  M.bulk(s, 2);
  assert.deepEqual(M.load(JSON.stringify(s)), s);
  s.cash++;
  assert.throws(() => M.load(JSON.stringify(s)));
});
test("суммы по фильтру сверяемы с записями", () => {
  let s = M.create();
  M.buy(s, "kiosk", "apple", 20);
  M.sell(s, "kiosk", "apple", 10);
  M.withdraw(s, 50);
  let selected = s.ledger.filter((r) => r.product === "apple");
  assert.equal(M.totals(selected).delta, 320 - 360);
  assert.equal(
    selected.reduce((sum, r) => sum + r.cashDelta, 0),
    -40,
  );
});
test("10 000 операций, сверка и повторная загрузка", () => {
  const s = M.create();
  for (let i = 0; i < 5000; i++) {
    M.buy(s, "kiosk", "bread", 1);
    M.sell(s, "kiosk", "bread", 1);
  }
  assert.equal(s.cash, 97200);
  assert.equal(s.ledger.length, 10000);
  assert(M.reconcile(M.load(JSON.stringify(s))).ok);
});
test("отклонение искаженных записей и параметров", () => {
  const s = M.create();
  M.buy(s, "kiosk", "apple", 5);
  for (const change of [
    (x) => x.ledger[0].cashAfter++,
    (x) => x.ledger[0].unit++,
    (x) => x.stage++,
    (x) => (x.stores[0].rule.quantity = 0),
    (x) => (x.stores[0].forecast.apple = 99),
  ]) {
    const x = structuredClone(s);
    change(x);
    assert.throws(() => M.load(JSON.stringify(x)));
  }
});
test("одинаковый случайный поток, разный прогноз и продажи", () => {
  const a = M.create(),
    b = M.create();
  for (const s of [a, b]) {
    M.buy(s, "kiosk", "bread", 80);
    M.sell(s, "kiosk", "bread", 30);
    M.simulateDay(s);
  }
  M.resetAdaptation(b, "kiosk");
  assert.equal(a.stores[0].forecast.bread, 14);
  assert(M.simulateDay(a) > M.simulateDay(b));
});
test("деньги после вывода не позволяют расшириться при достаточной выручке", () => {
  const s = M.create();
  M.buy(s, "kiosk", "bread", 30);
  M.sell(s, "kiosk", "bread", 30);
  M.withdraw(s, s.cash - 599);
  const before = structuredClone(s);
  assert.throws(() => M.expand(s));
  assert.throws(() => M.withdraw(s, 600));
  assert.deepEqual(s, before);
});
