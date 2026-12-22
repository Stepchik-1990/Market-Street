"use strict";
const M = window.Market,
  $ = (id) => document.getElementById(id),
  KEY = "market-street-v1",
  rub = (n) => new Intl.NumberFormat("ru-RU").format(n) + " ₽",
  fmt = (n) =>
    new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(n);
let s = M.create(),
  selected = "kiosk",
  toastTimer,
  loadError = null;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) s = M.load(raw);
} catch (e) {
  loadError = e.message;
}
function save() {
  if (loadError) {
    $("save").textContent = "⚠ Прогресс не сохраняется";
    return;
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    $("save").textContent = "● Сохранено на устройстве";
  } catch (e) {
    $("save").textContent = "⚠ Не удалось сохранить";
    notify("Не удалось сохранить данные: " + e.message, true);
  }
}
function notify(msg, error = false) {
  clearTimeout(toastTimer);
  const box = $("toast");
  box.className = "toast" + (error ? " error" : "");
  box.textContent = msg;
  toastTimer = setTimeout(() => (box.textContent = ""), 3600);
}
const typeLabels = {
  buy: "Закупка",
  sale: "Продажа",
  withdraw: "Вывод владельцу",
  expand: "Новая точка",
};
const lookupStore = (id) =>
  s.stores.find((st) => st.id === id)?.name ?? "Общая касса";
const productName = (id) => M.GOODS.find((p) => p.id === id)?.name ?? "—";
function action(fn) {
  try {
    const msg = fn();
    save();
    render();
    if (msg) notify(msg);
  } catch (e) {
    notify(e.message, true);
  }
}
function updateSelect(el, opts, v) {
  el.innerHTML = "";
  for (const [id, label] of opts) {
    const o = document.createElement("option");
    o.value = id;
    o.textContent = label;
    el.append(o);
  }
  if (opts.some(([id]) => id === v)) el.value = v;
}
function dashboard() {
  const t = M.totals(s.ledger),
    st = M.current(s, selected),
    f = M.eligibility(s);
  $("cash").textContent = rub(s.cash);
  $("revenue").textContent = rub(t.revenue);
  $("costs").textContent = rub(t.purchases + t.expansion);
  $("owner").textContent = rub(s.owner);
  $("day").textContent = s.day;
  $("level").textContent = M.LEVELS[s.stage].name;
  $("visitors").textContent = "Покупателей обслужено: " + st.visitors;
  $("worldname").textContent =
    st.id === "kiosk" ? "ЛАРЁК" : st.id === "shop1" ? "МАГАЗИН" : "СУПЕРМАРКЕТ";
  const icons = M.GOODS.filter((p) => st.inventory[p.id] > 0).map(
    (p) => p.icon,
  );
  $("shelf").textContent = icons.length ? icons.join("  ") : "Пустые полки";
  $("steps").innerHTML = M.LEVELS.map(
    (l, i) =>
      '<div class="step ' +
      (i === s.stage ? "active" : i < s.stage ? "done" : "") +
      '"><span class="icon">' +
      l.icon +
      "</span>" +
      l.name +
      "</div>",
  ).join("");
  $("requirements").textContent = f.level.next
    ? "Следующий шаг: «" +
      f.level.next +
      "». Выручка " +
      rub(f.revenue) +
      " / " +
      rub(f.level.target) +
      " · стоимость " +
      rub(f.level.cost)
    : "Все три этапа открыты. Управляйте сетью магазинов.";
  $("progress").style.width = f.level.next
    ? Math.min(100, (f.revenue / f.level.target) * 100) + "%"
    : "100%";
  $("expand").disabled = !f.eligible;
  $("expand").textContent = f.level.next
    ? "Открыть " + f.level.next + " (" + rub(f.level.cost) + ")"
    : "Сеть открыта";
  const old = $("ledger-store").value;
  updateSelect(
    $("store"),
    s.stores.map((x) => [x.id, x.name]),
    selected,
  );
  updateSelect(
    $("ledger-store"),
    [
      ["all", "Все магазины"],
      ...s.stores.map((x) => [x.id, x.name]),
      ["cash", "Общая касса"],
    ],
    old || "all",
  );
}
function inventory() {
  const st = M.current(s, selected),
    q = $("inventory-search").value.trim().toLowerCase(),
    f = $("stock-filter").value,
    items = M.GOODS.filter(
      (p) =>
        p.name.toLowerCase().includes(q) &&
        (f === "all" ||
          (f === "low" && st.inventory[p.id] <= 5) ||
          (f === "in" && st.inventory[p.id] > 0)),
    );
  $("stock-count").textContent =
    Object.values(st.inventory).reduce((a, v) => a + v, 0) + " шт. на полках";
  $("inventory").innerHTML =
    items
      .map(
        (p) =>
          "<tr><td>" +
          p.icon +
          " " +
          p.name +
          '</td><td class="stock-label ' +
          (st.inventory[p.id] <= 5 ? "low" : "") +
          '">' +
          st.inventory[p.id] +
          "</td><td>" +
          rub(p.cost) +
          "</td><td>" +
          rub(p.price) +
          '</td><td><div class="qty"><input type="number" aria-label="Количество: ' +
          p.name +
          '" id="qty-' +
          p.id +
          '" min="1" max="1000" value="10"><button class="secondary" data-op="buy" data-id="' +
          p.id +
          '">Купить</button><button class="primary" data-op="sale" data-id="' +
          p.id +
          '">Продать</button></div></td></tr>',
      )
      .join("") ||
    '<tr><td colspan="5">Нет товаров, соответствующих фильтру.</td></tr>';
}
function automation() {
  const st = M.current(s, selected),
    r = st.rule;
  updateSelect(
    $("rule-product"),
    M.GOODS.map((p) => [p.id, p.name]),
    r.product,
  );
  $("rule-threshold").value = r.threshold;
  $("rule-quantity").value = r.quantity;
  $("rule-enabled").checked = r.enabled;
  $("rule-status").textContent = r.enabled ? "Включён" : "Выключен";
  $("rule-status").className = "pill" + (r.enabled ? "" : " warn");
  const event = s.events
    .filter(
      (e) => e.store === selected && (e.kind === "auto" || e.kind === "skip"),
    )
    .at(-1);
  $("last-event").textContent = event
    ? "День " + event.day + " · " + event.text
    : "Автозаказ будет проверяться до и после игрового дня.";
}
function learning() {
  const st = M.current(s, selected);
  $("demand-bars").innerHTML = M.GOODS.map(
    (p) =>
      '<div class="demand-row"><span>' +
      p.icon +
      " " +
      p.name +
      '</span><div class="bar" title="Базовый прогноз ' +
      p.base +
      ' ед./день"><span style="width:' +
      Math.min(100, (st.forecast[p.id] / 14) * 100) +
      '%"></span><i style="left:' +
      (p.base / 14) * 100 +
      '%"></i></div><b>' +
      fmt(st.forecast[p.id]) +
      "</b></div>",
  ).join("");
  const recent = s.adaptation.filter((a) => a.store === selected).slice(-5),
    last = recent.at(-1);
  $("adapt-log").textContent = !last
    ? "Пунктир показывает базовый прогноз. Завершите день, чтобы увидеть расчёт."
    : last.reset
      ? "День " + last.day + " · прогноз сброшен к базовым параметрам."
      : "День " +
        last.day +
        " · прошлый прогноз → новый (продано, шт.)\n" +
        recent
          .map(
            (a) =>
              productName(a.product) +
              "   " +
              fmt(a.previous) +
              " → " +
              fmt(a.next) +
              " (" +
              a.observed +
              ")",
          )
          .join("\n");
}
let page = 0;
function ledger() {
  const q = $("ledger-search").value.trim().toLowerCase(),
    kind = $("type-filter").value,
    sid = $("ledger-store").value;
  const lo = $("from").valueAsNumber,
    hi = $("to").valueAsNumber;
  const filtered = s.ledger.filter(
    (r) =>
      (isNaN(lo) || r.day >= lo) &&
      (isNaN(hi) || r.day <= hi) &&
      (kind === "all" || r.type === kind) &&
      (sid === "all" || (sid === "cash" && !r.store) || r.store === sid) &&
      [lookupStore(r.store), productName(r.product), typeLabels[r.type]]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  const t = M.totals(filtered);
  $("filtered-revenue").textContent = rub(t.revenue);
  $("filtered-cost").textContent = rub(t.purchases + t.expansion);
  $("filtered-delta").textContent = rub(t.delta);
  $("filtered-count").textContent = filtered.length;
  const el = $("ledger");
  const pages = Math.max(1, Math.ceil(filtered.length / 50));
  page = Math.min(page, pages - 1);
  $("page").textContent = page + 1 + " / " + pages;
  $("prev").disabled = page === 0;
  $("more").disabled = page === pages - 1;
  $("net").textContent = rub(t.net);
  $("out").textContent = rub(t.owner);
  const all = M.totals(s.ledger);
  $("balance").textContent =
    "Вся сеть за всё время · " +
    rub(s.openingCash) +
    " + " +
    rub(all.revenue) +
    " − " +
    rub(all.purchases) +
    " (закупки) − " +
    rub(all.expansion) +
    " (открытия) − " +
    rub(all.owner) +
    " (вывод) = " +
    rub(s.openingCash + all.delta) +
    " · в кассе " +
    rub(s.cash);
  el.parentElement.scrollTop = 0;
  const end = filtered.length - page * 50;
  el.innerHTML =
    filtered
      .slice(Math.max(0, end - 50), end)
      .reverse()
      .map(
        (r) =>
          "<tr><td>" +
          r.id +
          " / " +
          r.day +
          "</td><td>" +
          typeLabels[r.type] +
          (r.auto ? " · авто" : "") +
          "</td><td>" +
          lookupStore(r.store) +
          "</td><td>" +
          productName(r.product) +
          "</td><td>" +
          (r.qty || "—") +
          "</td><td>" +
          (r.unit ? rub(r.unit) : "—") +
          '</td><td class="' +
          (r.cashDelta > 0 ? "positive" : "negative") +
          '">' +
          (r.cashDelta > 0 ? "+" : "") +
          rub(r.cashDelta) +
          "</td><td>" +
          rub(r.cashAfter) +
          "</td><td>" +
          (r.stockAfter ?? "—") +
          "</td></tr>",
      )
      .join("") ||
    '<tr><td colspan="9">Нет операций по выбранным условиям.</td></tr>';
  let c = M.reconcile(s);
  $("reconcile").className = "pill" + (c.ok ? "" : " warn");
  $("reconcile").textContent = c.ok ? "✓ Учёт сходится" : "⚠ Расхождение";
  $("reconcile").title =
    "Расчётная касса " + rub(c.expected) + ", реальная касса " + rub(c.actual);
}
function render() {
  dashboard();
  inventory();
  automation();
  learning();
  ledger();
}
$("store").addEventListener("change", () => {
  selected = $("store").value;
  render();
});
$("inventory").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-op]");
  if (!btn) return;
  const id = btn.dataset.id,
    q = Number($("qty-" + id).value);
  action(() => {
    const r =
      btn.dataset.op === "buy"
        ? M.buy(s, selected, id, q)
        : M.sell(s, selected, id, q);
    return (
      typeLabels[r.type] +
      ": " +
      productName(id) +
      " × " +
      q +
      " · " +
      rub(r.amount)
    );
  });
});
$("inventory-search").addEventListener("input", inventory);
$("stock-filter").addEventListener("change", inventory);
for (const id of ["from", "to", "ledger-search", "type-filter", "ledger-store"])
  $(id).oninput = () => {
    page = 0;
    ledger();
  };
function clearFilters() {
  for (const id of ["from", "to", "ledger-search"]) $(id).value = "";
  $("type-filter").value = $("ledger-store").value = "all";
  page = 0;
  ledger();
}
$("clear").onclick = clearFilters;
$("prev").onclick = () => {
  page--;
  ledger();
};
$("more").onclick = () => {
  page++;
  ledger();
};
$("next-day").addEventListener("click", () =>
  action(() => {
    let n = M.simulateDay(s);
    return "Новый день. Продаж покупателям: " + n;
  }),
);
$("bulk").addEventListener("click", () =>
  action(() => {
    let n = M.bulk(s, 30);
    return "Прошло 30 дней. Продаж покупателям: " + n;
  }),
);
$("withdraw").addEventListener("click", () =>
  action(() => {
    let r = M.withdraw(s, Number($("withdraw-amount").value));
    return "Выведено " + rub(r.amount) + " на личный баланс";
  }),
);
$("expand").addEventListener("click", () =>
  action(() => {
    let r = M.expand(s);
    selected = r.store;
    return "Открыта новая точка: " + lookupStore(selected);
  }),
);
$("save-rule").addEventListener("click", () =>
  action(() => {
    M.setRule(
      s,
      selected,
      $("rule-product").value,
      $("rule-threshold").valueAsNumber,
      Number($("rule-quantity").value),
      $("rule-enabled").checked,
    );
    return "Правило сохранено";
  }),
);
$("run-rule").addEventListener("click", () =>
  action(() => {
    const st = M.current(s, selected),
      rule = st.rule;
    if (!rule.enabled)
      return "Автозаказ выключен. Включите и сохраните правило.";
    if (st.inventory[rule.product] > rule.threshold)
      return "Запас выше порога, заказ не нужен";
    const r = M.automate(s, selected);
    return s.events.at(-1).text;
  }),
);
$("reset-weights").addEventListener("click", () =>
  action(() => {
    M.resetAdaptation(s, selected);
    return "Параметры адаптации сброшены";
  }),
);
$("reset-game").addEventListener("click", () => {
  if (confirm("Начать заново? Текущий локальный прогресс будет заменён.")) {
    s = M.create();
    selected = "kiosk";
    loadError = null;
    $("inventory-search").value = "";
    $("stock-filter").value = "all";
    clearFilters();
    save();
    render();
    notify("Новая игра начата");
  }
});
render();
if (loadError) {
  save();
  notify("Сохранение недоступно. Для замены выберите «Новая игра».", true);
} else save();
