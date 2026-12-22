/* Market Street — deterministic business simulation, free of external dependencies. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Market = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const GOODS = [
    { id: "bread", name: "Хлеб", icon: "🥖", cost: 26, price: 45, base: 4 },
    { id: "milk", name: "Молоко", icon: "🥛", cost: 53, price: 85, base: 3 },
    { id: "apple", name: "Яблоки", icon: "🍎", cost: 18, price: 32, base: 5 },
    { id: "coffee", name: "Кофе", icon: "☕", cost: 95, price: 150, base: 2 },
    { id: "juice", name: "Сок", icon: "🧃", cost: 40, price: 69, base: 3 },
  ];
  const LEVELS = [
    {
      name: "Ларёк",
      icon: "🏪",
      next: "Магазин у дома",
      target: 1200,
      cost: 600,
    },
    {
      name: "Магазин",
      icon: "🛒",
      next: "Супермаркет",
      target: 3500,
      cost: 1100,
    },
    { name: "Торговая сеть", icon: "🏬", next: null },
  ];
  const BASE_CASH = 2200,
    VERSION = 1;
  function product(id) {
    const p = GOODS.find((x) => x.id === id);
    if (!p) throw Error("Неизвестный товар");
    return p;
  }
  function store(id, name) {
    return {
      id,
      name,
      inventory: Object.fromEntries(GOODS.map((p) => [p.id, 0])),
      forecast: Object.fromEntries(GOODS.map((p) => [p.id, p.base])),
      rule: { enabled: false, product: "bread", threshold: 5, quantity: 10 },
      visitors: 0,
    };
  }
  function create(seed = 2026) {
    return {
      version: VERSION,
      openingCash: BASE_CASH,
      cash: BASE_CASH,
      owner: 0,
      day: 1,
      stage: 0,
      seed: seed >>> 0,
      nextId: 1,
      stores: [store("kiosk", "Ларёк · Улица Лесная")],
      ledger: [],
      adaptation: [],
      events: [],
    };
  }
  function current(s, id) {
    const st = s.stores.find((x) => x.id === id);
    if (!st) throw Error("Магазин не найден");
    return st;
  }
  function integer(q, min = 1, max = 100000) {
    if (!Number.isSafeInteger(q) || q < min || q > max)
      throw Error("Введите целое число от " + min + " до " + max);
    return q;
  }
  function append(s, entry) {
    const row = { id: s.nextId++, day: s.day, ...entry, cashAfter: s.cash };
    s.ledger.push(row);
    return row;
  }
  function buy(s, sid, pid, q, auto = false) {
    integer(q, 1, 1000);
    const st = current(s, sid),
      p = product(pid),
      amount = q * p.cost;
    if (s.cash < amount)
      throw Error("Недостаточно денег на закупку: нужно " + amount + " ₽");
    s.cash -= amount;
    st.inventory[pid] += q;
    return append(s, {
      type: "buy",
      store: sid,
      product: pid,
      qty: q,
      unit: p.cost,
      amount,
      cashDelta: -amount,
      stockAfter: st.inventory[pid],
      auto,
    });
  }
  function sell(s, sid, pid, q, auto = false) {
    integer(q, 1, 1000);
    const st = current(s, sid),
      p = product(pid);
    if (st.inventory[pid] < q)
      throw Error("На полке только " + st.inventory[pid] + " шт.");
    const amount = q * p.price;
    st.inventory[pid] -= q;
    s.cash += amount;
    st.visitors++;
    return append(s, {
      type: "sale",
      store: sid,
      product: pid,
      qty: q,
      unit: p.price,
      amount,
      cashDelta: amount,
      stockAfter: st.inventory[pid],
      auto,
    });
  }
  function withdraw(s, q) {
    integer(q);
    if (s.cash < q) throw Error("Недостаточно средств");
    s.cash -= q;
    s.owner += q;
    return append(s, {
      type: "withdraw",
      store: null,
      product: null,
      qty: 0,
      unit: 0,
      amount: q,
      cashDelta: -q,
      stockAfter: null,
    });
  }
  function totals(rows) {
    let revenue = 0,
      purchases = 0,
      expansion = 0,
      owner = 0,
      delta = 0;
    for (let r of rows) {
      delta += r.cashDelta;
      if (r.type === "sale") revenue += r.amount;
      else if (r.type === "buy") purchases += r.amount;
      else if (r.type === "expand") expansion += r.amount;
      else if (r.type === "withdraw") owner += r.amount;
    }
    return {
      revenue,
      purchases,
      expansion,
      owner,
      delta,
      net: revenue - purchases - expansion,
    };
  }
  function eligibility(s) {
    const l = LEVELS[s.stage],
      t = totals(s.ledger);
    return {
      level: l,
      eligible: !!l.next && s.cash >= l.cost && t.revenue >= l.target,
      revenue: t.revenue,
    };
  }
  function expand(s) {
    const a = eligibility(s);
    if (!a.level.next) throw Error("Торговая сеть уже открыта");
    if (!a.eligible)
      throw Error(
        "Для открытия нужны " +
          a.level.cost +
          " ₽ и выручка " +
          a.level.target +
          " ₽",
      );
    let sid = "shop" + (s.stage + 1);
    s.cash -= a.level.cost;
    s.stage++;
    s.stores.push(
      store(
        sid,
        a.level.next +
          " · " +
          (s.stage === 1 ? "Площадь Мира" : "Северный проспект"),
      ),
    );
    return append(s, {
      type: "expand",
      store: sid,
      product: null,
      qty: 0,
      unit: 0,
      amount: a.level.cost,
      cashDelta: -a.level.cost,
      stockAfter: null,
    });
  }
  function setRule(s, sid, pid, threshold, quantity, enabled) {
    product(pid);
    integer(threshold, 0, 1000);
    integer(quantity, 1, 1000);
    current(s, sid).rule = {
      enabled: !!enabled,
      product: pid,
      threshold,
      quantity,
    };
  }
  function automate(s, sid) {
    const st = current(s, sid),
      r = st.rule;
    if (!r.enabled) return null;
    if (st.inventory[r.product] > r.threshold) return null;
    try {
      const tx = buy(s, sid, r.product, r.quantity, true);
      s.events.push({
        day: s.day,
        store: sid,
        kind: "auto",
        text:
          "Автозаказ: " +
          product(r.product).name +
          " × " +
          r.quantity +
          ", " +
          tx.amount +
          " ₽",
      });
      return tx;
    } catch (e) {
      s.events.push({
        day: s.day,
        store: sid,
        kind: "skip",
        text: "Автозаказ пропущен: " + e.message,
      });
      return null;
    }
  }
  function rnd(s) {
    s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
    return s.seed / 4294967296;
  }
  function adapt(s, st, observed) {
    for (const p of GOODS) {
      const sold = observed[p.id] || 0,
        prev = st.forecast[p.id];
      const next =
        Math.round(
          Math.max(0.5, Math.min(14, 0.65 * prev + 0.35 * sold)) * 100,
        ) / 100;
      st.forecast[p.id] = next;
      s.adaptation.push({
        day: s.day,
        store: st.id,
        product: p.id,
        previous: prev,
        observed: sold,
        next,
      });
    }
  }
  function simulateDay(s) {
    const day = s.day;
    let sales = 0;
    for (const st of s.stores) {
      automate(s, st.id);
      for (const p of GOODS) {
        let visitors = Math.max(
          0,
          Math.round(st.forecast[p.id] + (rnd(s) - 0.5) * 3),
        );
        for (let i = 0; i < visitors; i++) {
          if (st.inventory[p.id] > 0) {
            sell(s, st.id, p.id, 1, true);
            sales++;
          } else if (i === 0) {
            s.events.push({
              day: s.day,
              store: st.id,
              kind: "stockout",
              text: "Нет товара: " + p.name,
            });
          }
        }
      }
      const observed = {};
      for (let i = s.ledger.length - 1; i >= 0; i--) {
        const r = s.ledger[i];
        if (r.day < day) break;
        if (r.day === day && r.store === st.id && r.type === "sale")
          observed[r.product] = (observed[r.product] || 0) + r.qty;
      }
      adapt(s, st, observed);
      automate(s, st.id);
    }
    s.day++;
    return sales;
  }
  function bulk(s, days) {
    integer(days, 1, 90);
    let count = 0;
    for (let i = 0; i < days; i++) count += simulateDay(s);
    return count;
  }
  function resetAdaptation(s, sid) {
    for (const st of s.stores.filter((x) => !sid || x.id === sid)) {
      st.forecast = Object.fromEntries(GOODS.map((p) => [p.id, p.base]));
      s.adaptation.push({ day: s.day, store: st.id, reset: true });
    }
  }
  function reconcile(s) {
    const t = totals(s.ledger);
    const expected = s.openingCash + t.delta,
      stock = {};
    for (let st of s.stores) {
      let balance = Object.fromEntries(GOODS.map((p) => [p.id, 0]));
      for (let r of s.ledger.filter((r) => r.store === st.id && r.product)) {
        balance[r.product] +=
          r.type === "buy" ? r.qty : r.type === "sale" ? -r.qty : 0;
      }
      stock[st.id] = GOODS.every((p) => balance[p.id] === st.inventory[p.id]);
    }
    return {
      ok:
        expected === s.cash &&
        t.owner === s.owner &&
        Object.values(stock).every(Boolean),
      expected,
      actual: s.cash,
      owner: s.owner,
      stock,
    };
  }
  // Replay cash and stock movements independently of saved totals.
  function load(raw) {
    const s = JSON.parse(raw),
      copy = create();
    function check(ok) {
      if (!ok) throw Error("Сохранение повреждено или несовместимо");
    }
    check(
      s.version === VERSION &&
        s.openingCash === BASE_CASH &&
        ["stores", "ledger", "adaptation", "events"].every((k) =>
          Array.isArray(s[k]),
        ),
    );
    integer(s.day, 1, Number.MAX_SAFE_INTEGER);
    integer(s.seed, 0, 4294967295);
    for (const r of s.ledger) {
      copy.day = integer(r.day, copy.day, s.day);
      let row;
      switch (r.type) {
        case "buy":
          row = buy(copy, r.store, r.product, r.qty, !!r.auto);
          break;
        case "sale":
          row = sell(copy, r.store, r.product, r.qty, !!r.auto);
          break;
        case "withdraw":
          row = withdraw(copy, r.amount);
          break;
        case "expand":
          row = expand(copy);
          break;
        default:
          check(false);
      }
      check(Object.keys(row).every((k) => r[k] === row[k]));
    }
    check(
      ["cash", "owner", "nextId", "stage"].every((k) => s[k] === copy[k]) &&
        s.stores.length === copy.stores.length,
    );
    for (const [i, st] of s.stores.entries()) {
      const orig = copy.stores[i],
        r = st.rule;
      check(
        st.id === orig.id &&
          st.name === orig.name &&
          st.visitors === orig.visitors &&
          typeof r.enabled === "boolean",
      );
      setRule(copy, st.id, r.product, r.threshold, r.quantity, r.enabled);
      check(Object.keys(st.inventory).length === GOODS.length);
      for (const { id } of GOODS)
        check(
          st.inventory[id] === orig.inventory[id] &&
            Number.isFinite(st.forecast[id]) &&
            st.forecast[id] >= 0.5 &&
            st.forecast[id] <= 14,
        );
    }
    for (const a of s.adaptation) {
      current(s, a.store);
      integer(a.day, 1, s.day);
      if (!a.reset) {
        product(a.product);
        check([a.previous, a.next, a.observed].every(Number.isFinite));
      }
    }
    for (const e of s.events) {
      current(s, e.store);
      integer(e.day, 1, s.day);
      check(typeof e.text === "string");
    }
    return s;
  }
  return {
    GOODS,
    LEVELS,
    VERSION,
    create,
    product,
    current,
    buy,
    sell,
    withdraw,
    totals,
    eligibility,
    expand,
    setRule,
    automate,
    simulateDay,
    bulk,
    resetAdaptation,
    reconcile,
    load,
  };
});
