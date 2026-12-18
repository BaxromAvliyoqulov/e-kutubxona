const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
let d,
  page = "home",
  group = "",
  q = "",
  mode = "",
  timer,
  reader,
  generation = 0,
  working = false,
  setup = false,
  ranking = "",
  filter = "";
const h = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (n) => `<i data-lucide="${n}"></i>`,
  icons = () => {
    lucide.createIcons();
    document
      .querySelectorAll("img[data-photo]")
      .forEach((img) => photos.observe(img));
  };
const photos = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries)
    if (isIntersecting) {
      photos.unobserve(target);
      request("photo", { id: target.dataset.photo })
        .then((x) => {
          if (x?.jpeg && target.isConnected) target.src = x.jpeg;
        })
        .catch(() => (target.alt = "Rasm yuklanmadi"));
    }
});
const btn = (a, t, i, c = "", v = "") =>
  `<button type="button" class="${c}" data-a="${a}" data-v="${h(v)}">${i ? icon(i) : ""}${h(t)}</button>`;
const field = (n, t, v = "", type = "text", extra = "required") =>
  `<label>${t}<input name="${n}" type="${type}" value="${h(v)}" ${extra}></label>`;
const save = (t) => `<button class="primary submit">${t}</button>`;
const logo = `<strong class="logo">${icon("book-open")}E-kutubxona</strong>`;
const empty = `<p class="empty">Ma’lumot topilmadi</p>`;
const badge = (s, c = "") => `<small class="pill ${c}">${h(s)}</small>`;
const fmt = (s) => s?.split("-").reverse().join(".");
const search = (p = "Ism yoki ID orqali qidirish") =>
  `<label class="search">${icon("search")}<input id="search" placeholder="${p}" value="${h(q)}"></label>`;
const match = (...vals) =>
  vals.join(" ").toLowerCase().includes(q.trim().toLowerCase());
function notify(t) {
  const o = $("output");
  o.textContent = t;
  o.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (o.hidden = true), 3500);
}
function stop() {
  generation++;
  reader?.stop();
  reader = null;
  modal
    .querySelector("video")
    ?.srcObject?.getTracks()
    .forEach((t) => t.stop());
}
function close() {
  stop();
  modal.close();
  modal.innerHTML = "";
}
modal.oncancel = close;
function popup(title, body) {
  stop();
  modal.innerHTML = `<header><h2>${h(title)}</h2>${btn("close", "", "x")}</header>${body}<p role="alert"></p>`;
  if (!modal.open) modal.showModal();
  icons();
}
function error(e) {
  const el = $("[role=alert]");
  if (el) el.textContent = e.message;
  else notify(e.message);
}
async function api(op, data = {}) {
  const base = d;
  let x = await request(op, { since: base?.rev, ...data });
  if (x?.updated) x = await request("read", { since: base?.rev });
  for (let retry = 0; x?.records && retry < 4; retry++) {
    const same = base?.account === x.account;
    const maps = {};
    for (const k of ["people", "books", "loans"])
      maps[k] = new Map((same ? base[k] : []).map((i) => [i.id || i.code, i]));
    if (base && !same) x = await request("read", { since: -1 });
    while (x?.records) {
      for (const r of x.records)
        maps[r.kind].set(r.payload.id || r.payload.code, r.payload);
      if (!x.cursor) {
        for (const k in maps) x[k] = [...maps[k].values()];
        x.loans.sort((a, b) => b.start.localeCompare(a.start));
        delete x.records;
        return x;
      }
      x = await request("read", {
        cursor: x.cursor,
        snapshot: x.rev,
        since: same ? base.rev : -1,
      });
    }
    if (x?.restart) x = await request("read", { since: base?.rev });
  }
  if (x?.records) throw Error("Yuklashni qayta sinang");
  return x;
}
async function request(op, data = {}) {
  if (
    typeof demo === "function" &&
    (sessionStorage.getItem("demo") ||
      (op === "login" && data.login === "demo") ||
      offline)
  ) {
    const result = demo(op, data);
    if (!result) {
      login();
      return;
    }
    return result;
  }
  const r = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      op,
      account: d?.account,
      rev: d?.rev,
      today: d?.today,
      ...data,
    }),
  });
  const x = await r.json();
  if (r.status === 401) {
    setup = x.setup;
    login();
    if (x.error) error(Error(x.error));
    return;
  }
  if (!r.ok) throw Error(x.error || "So‘rov bajarilmadi");
  return x;
}
function login() {
  close();
  d = null;
  page = "home";
  q = mode = filter = group = ranking = "";
  main.innerHTML = `<section class="login"><article>${logo}<h1>${setup ? "Birinchi sozlash" : "Tizimga kirish"}</h1><form id="${setup ? "setup" : "login"}">${field("login", "Login", setup ? "admin" : "", "text", setup ? "readonly" : "required")}${field("password", setup ? "Yangi super admin paroli · kamida 10 belgi" : "Parol", "", "password", 'required minlength="10"')}${save(setup ? "Admin yaratish" : "Kirish")}</form><p role="alert"></p>${btn("demo", "Demo maktabni ko‘rish", "arrow-right", "wide")}<small>Demo barcha uchun ochiq. Faqat sinov ma’lumotlarini kiriting.</small></article></section>`;
  icons();
}
let version = 0;
async function refresh() {
  const v = ++version,
    x = await api("read");
  if (v !== version || !x || x.same) return;
  d = x;
  render();
}
async function write(op, data, msg = "Saqlandi") {
  if (working) return;
  working = true;
  version++;
  try {
    const x = await api(op, data);
    if (!x) return;
    close();
    if (["login", "setup", "logout"].includes(op)) {
      login();
      if (op !== "logout") await refresh();
      return;
    }
    d = x;
    mode = "";
    q = "";
    render();
    notify(msg);
  } finally {
    working = false;
  }
}
const nav = [
  ["home", "Bosh sahifa", "layout-dashboard"],
  ["classes", "Sinflar", "graduation-cap"],
  ["people", "Kartoteka", "users"],
  ["books", "Kitoblar", "library-big"],
  ["loans", "Berilganlar", "book-marked"],
  ["rank", "Reyting", "trophy"],
];
const actions = () =>
  btn("give", "Kitob berish", "book-up", "primary") +
  btn("take", "Qaytarish", "book-down", "soft");
let people, books, debts, stats, groups;
function index() {
  removed = new Set(d.loans.filter((l) => l.resolution).map((l) => l.code));
  people = new Map(d.people.map((p) => [p.id, p]));
  books = new Map(d.books.map((b) => [b.code, b]));
  debts = new Map();
  stats = new Map(
    d.people.map((p) => [
      p.id,
      { open: [], history: [], good: 0, count: 0, late: 0, blocked: false },
    ]),
  );
  for (const l of d.loans) {
    const s = stats.get(l.person);
    s.history.push(l);
    if (!l.end) {
      s.open.push(l);
      debts.set(l.code, l);
      if (l.lost || l.due < d.today) s.blocked = true;
    } else if (!l.resolution) {
      s.count++;
      if (l.condition === "Yaxshi") s.good++;
      if (l.late) s.late++;
    }
  }
  groups = [...new Set(d.people.map((p) => p.group))].sort((a, b) =>
    a.localeCompare(b, "uz", { numeric: true }),
  );
}
const avatar = (p) =>
  p.photo === "stored"
    ? `<img class="avatar" data-photo="${h(p.id)}" alt="">`
    : p.photo
      ? `<img class="avatar" src="${p.photo}" alt="">`
      : `<b class="avatar a${p.name.charCodeAt(0) % 4}">${h(
          p.name
            .split(" ")
            .slice(0, 2)
            .map((x) => x[0])
            .join(""),
        )}</b>`;
const status = (l) =>
  l.end
    ? badge(l.condition, l.condition === "Yaxshi" ? "" : "warn")
    : l.lost
      ? badge("Yo‘qolgan", "red")
      : l.due < d.today
        ? badge(
            `${(Date.parse(d.today) - Date.parse(l.due)) / 86400000} kun kechikdi`,
            "red",
          )
        : badge("O‘qilmoqda", "blue");
const who = (p) =>
  `<span class="grow">${h(p.name)}<small>${h(p.group)} · ${h(p.key)}</small></span>`;
function personRow(p, i) {
  const s = stats.get(p.id);
  return `<button class="row" data-a="person" data-v="${p.id}">${i ? `<b class="pos">${i}</b>` : ""}${avatar(p)}${who(p)}${i ? badge((ranking === "care" ? s.good : s.count) + " kitob") : s.blocked ? badge("Bloklangan", "red") : badge(s.open.length ? s.open.length + " ta kitob" : "Qarzsiz")}${icon("chevron-right")}</button>`;
}
function loanRow(l) {
  const p = people.get(l.person);
  return `<button class="row" data-a="loan" data-v="${l.id}">${avatar(p)}${who(p)}<span class="grow">${h(books.get(l.code).title)}<small>#${h(l.code)} · ${fmt(l.end || l.due)}</small></span>${status(l)}</button>`;
}
const card = (title, rows, link = "") =>
  `<article><header><h2>${title}</h2>${link}</header>${rows || empty}</article>`;
function home() {
  const open = [...debts.values()],
    late = open.filter((l) => l.due < d.today || l.lost);
  const bars = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.parse(d.today) - (6 - i) * 86400000)
      .toISOString()
      .slice(0, 10);
    return [
      date,
      d.loans.filter((l) => l.start === date).length,
      d.loans.filter((l) => l.end === date && !l.resolution).length,
    ];
  });
  const max = Math.max(1, ...bars.flatMap((x) => x.slice(1)));
  return `<div class="metrics">${[
    ["Kitoblar", d.books.length, "library-big", "books"],
    ["Kitobxonlar", people.size, "users", "people"],
    ["Qo‘ldagi kitoblar", open.length, "book-open", "loans"],
    ["Muammoli qarzlar", late.length, "clock-3", "late"],
  ]
    .map(
      ([t, n, i, a], j) =>
        `<button data-a="${a}"><b class="tile a${j}">${icon(i)}</b><span><small>${t}</small><strong>${n}</strong></span></button>`,
    )
    .join("")}</div>
 <section class="split"><div>${card(
   "So‘nggi amallar",
   d.loans
     .slice()
     .sort((a, b) => (b.end || b.start).localeCompare(a.end || a.start))
     .slice(0, 7)
     .map(loanRow)
     .join(""),
   btn("loans", "Barchasi", "arrow-up-right", "link"),
 )}</div><div>${card("Haftalik faollik", `<div class="legend">Berildi <em></em> Qaytdi</div><div class="chart">${bars.map(([date, a, b]) => `<div title="${a} berildi, ${b} qaytdi"><b style="height:${2 + (a / max) * 85}%"></b><b style="height:${2 + (b / max) * 85}%"></b><small>${date.slice(-2)}</small></div>`).join("")}</div>`)}${card(
   "Faol kitobxonlar",
   leaders("")
     .slice(0, 3)
     .map((p, i) => personRow(p, i + 1))
     .join(""),
   btn("rank", "", "trophy", "link"),
 )}</div></section>`;
}
function leaders(g) {
  let k = ranking === "care" ? "good" : "count";
  return d.people
    .filter((p) => (!g || p.group === g) && stats.get(p.id)[k])
    .sort((a, b) => stats.get(b.id)[k] - stats.get(a.id)[k]);
}
let removed = new Set();
const retired = (c) => removed.has(c);
let shown = 60,
  hasMore = false;
function list() {
  hasMore = false;
  const result = rowsView();
  return (
    result +
    (hasMore ? btn("moreRows", "Yana ko‘rsatish", "chevron-down", "soft") : "")
  );
}
function subset(data) {
  hasMore = data.length > shown;
  return data.slice(0, shown);
}
function rowsView() {
  if (page === "home") return home();
  if (page === "classes" && !group)
    return `<div class="grid">${
      groups
        .filter((g) => !["Xodim", "O‘qituvchi"].includes(g))
        .map(
          (g) =>
            `<button data-a="group" data-v="${h(g)}">${icon("graduation-cap")}<strong>${h(g)}</strong><small>${d.people.filter((p) => p.group === g).length} o‘quvchi</small></button>`,
        )
        .join("") || empty
    }</div>`;
  if (page === "rank")
    return card(
      ranking === "care"
        ? "Yaxshi holatda qaytarilgan kitoblar"
        : "Qaytarilgan kitoblar",
      subset(leaders(group))
        .map((p, i) => personRow(p, i + 1))
        .join(""),
    );
  if (page === "books")
    return card(
      "Inventar",
      subset(d.books.filter((b) => match(b.title, b.author, b.code, b.isbn)))
        .map(
          (b, i) =>
            `<button class="row" data-a="copy" data-v="${h(b.code)}"><b class="cover a${i % 4}">${icon("book")}</b><span class="grow">${h(b.title)}<small>${h(b.author)} · #${h(b.code)}</small></span>${retired(b.code) ? badge("Chiqarilgan", "red") : debts.has(b.code) ? status(debts.get(b.code)) : badge("Mavjud")}</button>`,
        )
        .join(""),
    );
  if (page === "loans")
    return card(
      "Kitob aylanishi",
      subset(
        d.loans.filter(
          (l) =>
            (filter === "all" ||
              (!l.end && (!filter || l.lost || l.due < d.today))) &&
            match(
              l.code,
              books.get(l.code).title,
              people.get(l.person).name,
              people.get(l.person).group,
            ),
        ),
      )
        .map(loanRow)
        .join(""),
    );
  return card(
    group ? h(group) : "Barcha kitobxonlar",
    subset(
      d.people.filter(
        (p) => (!group || group === p.group) && match(p.name, p.group, p.key),
      ),
    )
      .map((p) => personRow(p))
      .join(""),
  );
}
function render() {
  if (d.admin) {
    main.innerHTML = `<section class="admin"><header>${logo}${btn("logout", "Chiqish", "log-out")}</header><header><h1>Maktablar</h1>${btn("create", "Maktab ochish", "plus", "primary")}</header>${card("Obunalar", d.schools.map((s) => `<div class="row"><span class="grow">${h(s.name)}<small>${h(s.login)} · ${fmt(s.expiry) || "Doimiy"}</small></span>${(s.expiry ? btn("payment", "", "receipt", "", s.login) : "") + btn("renew", "Muddat", "calendar", "", s.login)}${btn("password", "", "key-round", "", s.login)}</div>`).join(""))}${d.payments?.length ? card("Oxirgi to‘lovlar", d.payments.map((p) => `<div class="row">${h(p.account)} · ${h(p.reference)} · ${h(p.amount)} UZS · ${fmt(p.until_day)}</div>`).join("")) : ""}</section>`;
    icons();
    return;
  }
  index();
  const item = ([a, t, i]) => btn(a, t, i, a === page ? "active" : "");
  const select = `<select id="group"><option value="">Butun maktab</option>${groups.map((g) => `<option ${group === g ? "selected" : ""}>${h(g)}</option>`).join("")}</select>`;
  main.innerHTML = `<aside>${logo}<nav>${nav.map(item).join("")}</nav><footer>${icon("school")}<span class="grow">${h(d.name)}<small>${d.demo ? "Demo" : "Kutubxonachi"}</small></span>${btn("logout", "", "log-out")}</footer></aside>
 <section class="body"><header class="mobile">${logo}${btn("logout", "", "log-out")}</header><header class="heading"><div><small>${h(d.name)} &nbsp; / &nbsp; ${fmt(d.today)}${d.demo ? " · Demo" : ""}</small><h1>${mode === "give" ? "Kitobxon tanlang" : mode === "take" ? "Kitobni qaytarish" : nav.find((n) => n[0] === page)[1]}</h1></div><div class="actions">${actions()}</div></header>
 <div class="tools">${
   page === "books"
     ? search("Kitob, muallif yoki kod") +
       btn("book", "Kitob qo‘shish", "plus", "primary")
     : page === "loans"
       ? search("Kitob, ism, sinf yoki kod") +
         `<select id="filter">${[
           ["", "Qo‘lda"],
           ["late", "Muammoli"],
           ["all", "Tarix"],
         ]
           .map(
             ([v, t]) =>
               `<option value="${v}" ${filter === v ? "selected" : ""}>${t}</option>`,
           )
           .join("")}</select>` +
         btn("take", "", "scan-barcode", "primary")
       : page === "people" || (page === "classes" && group)
         ? search() +
           select +
           btn("add", "Qo‘shish", "user-plus", "primary") +
           btn("import", "Import", "upload", "soft")
         : page === "classes"
           ? btn("add", "Qo‘shish", "user-plus", "primary") +
             btn("import", "Import", "upload", "soft")
           : page === "rank"
             ? select +
               btn(
                 "toggle",
                 ranking ? "Kitobxonlar" : "Kitobni asrash",
                 "award",
                 "soft",
               )
             : ""
 }</div>
 <div id="list">${list()}</div></section><nav class="bottom">${[nav[0], nav[1], ["give", "Berish", "book-up"], ["take", "Qaytarish", "book-down"], ["more", "Yana", "menu"]].map(item).join("")}</nav>`;
  icons();
}

function person(id) {
  const p = people.get(id),
    s = stats.get(id);
  popup(
    p.name,
    `<div class="row">${avatar(p)}${who(p)}${s.blocked ? badge("Bloklangan", "red") : badge("Faol")}</div><p>Qo‘lida ${s.open.length} · Qaytargan ${s.count} · Yaxshi ${s.good} · Kechikkan ${s.late}</p>
 <div class="tools">${s.blocked ? "Avval muammoli qarzni yoping" : btn("issue", "Kitob berish", "book-up", "primary", id)}${s.open.length ? btn("receive", "Qaytarish", "scan-barcode", "soft", id) : ""}${btn("edit", "", "pencil", "", id)}</div><h3>Tarix</h3>${s.history.map(loanRow).join("") || empty}`,
  );
}
const scan = (name, t = "Inventar kodi", v = "") =>
  `<div class="scan">${field(name, t, v)}${btn("camera", "", "camera", "soft", name)}</div><video hidden muted playsinline></video><label class="link">Suratdan skanerlash<input hidden type="file" accept="image/*" data-barcode="${name}"></label>`;
function issue(id, code = "") {
  if (!id) {
    mode = "give";
    page = "people";
    group = q = "";
    render();
    return;
  }
  popup(
    "Kitob berish",
    `<p>${h(people.get(id).name)}</p><form id="give" data-id="${id}">${scan("code", "Nusxa kodi", code)}${field("due", "Qaytarish muddati", d.due, "date", `required min="${d.today}"`)}${save("Kitob berish")}</form>`,
  );
}
function loan(id) {
  const l = d.loans.find((x) => x.id === id);
  popup(
    books.get(l.code).title,
    `<p>${h(people.get(l.person).name)} · #${h(l.code)}</p>${status(l)}<p>Berildi ${fmt(l.start)} · Muddat ${fmt(l.due)}</p>${l.lost ? `<p>Yo‘qolgan ${fmt(l.lost)} · ${h(l.lostNote)}</p>` : ""}${l.end ? `<p>Yopildi ${fmt(l.end)} · ${l.late || 0} kun kechikish</p><p>${h(l.note)}</p>` : `<form id="return" data-id="${id}"><div class="choices">${["Yaxshi", "Eskirgan", "Shikastlangan", ...(l.lost ? ["Hisobdan chiqarildi"] : [])].map((c, i) => `<label><input type="radio" name="condition" value="${c}" ${i ? "" : "checked"}><span>${c}</span></label>`).join("")}</div>${field("note", "Izoh yoki qoplash tafsilotlari", "", "text", 'maxlength="500"')}${save("Tasdiqlash")}${l.lost ? "" : btn("lost", "Yo‘qolgan deb belgilash", "", "danger", id)}</form>`}`,
  );
}
async function camera(name) {
  stop();
  const gen = generation,
    video = $("video");
  if (!navigator.mediaDevices?.getUserMedia)
    throw Error(
      "Kamera uchun HTTPS yoki localhost kerak. Kodni qo‘lda kiriting.",
    );
  video.hidden = false;
  const input = modal.querySelector(`[name="${name}"]`);
  const controls =
    await new ZXingBrowser.BrowserMultiFormatReader().decodeFromConstraints(
      { video: { facingMode: { ideal: "environment" } } },
      video,
      (r, e, c) => {
        if (!r || gen !== generation) return;
        input.value = r.getText();
        if (reader !== c) c.stop();
        stop();
        video.hidden = true;
        if (["receive", "give"].includes(input.form.id))
          input.form.requestSubmit();
        else input.dispatchEvent(new Event("input", { bubbles: true }));
      },
    );
  if (gen === generation) reader = controls;
  else controls.stop();
}
function edit(p = {}) {
  popup(
    p.id ? "Kartani tahrirlash" : "Yangi kartoteka",
    `<form id="people">${field("key", "Doimiy ID", p.key || crypto.randomUUID().slice(0, 8), "text", p.id ? "readonly" : "required")}${field("name", "Familiya va ism", p.name)}${field("group", "Sinf yoki lavozim", p.group || group, "text", 'required list="groups"')}<datalist id="groups">${[...new Set([...groups, "O‘qituvchi", "Xodim"])].map((g) => `<option>${h(g)}</option>`).join("")}</datalist><label>Rasm<input type="file" accept="image/*" name="photo"></label>${save("Saqlash")}</form>`,
  );
}
document.onclick = async (e) => {
  const el = e.target.closest("[data-a]");
  if (!el) return;
  const { a, v } = el.dataset;
  try {
    if (a === "camera") return await camera(v);
    if (a === "lost") {
      popup(
        "Yo‘qotishni qayd etish",
        `<form id="lost" data-id="${v}"><p>Kitob qaytarilguncha yoki zarari qoplanguncha karta bloklanadi.</p>${field("note", "Izoh", $("[name=note]").value, "text", "")}${save("Yo‘qolgan deb belgilash")}</form>`,
      );
      return;
    }
    close();
    if (a === "moreRows") {
      shown += 60;
      $("#list").innerHTML = list();
      icons();
      return;
    }
    shown = 60;
    if (a === "close") return;
    if (a === "demo" || a === "logout")
      return await write(a === "demo" ? "login" : "logout", { login: "demo" });
    if (a === "more")
      return popup(
        "Bo‘limlar",
        nav
          .slice(2)
          .map(([n, t, i]) => btn(n, t, i, "wide"))
          .join(""),
      );
    if (a === "payment")
      return popup(
        "To‘lovni tasdiqlash",
        '<form id="payment">' +
          field("login", "Maktab", v, "text", "readonly") +
          field("reference", "Kvitansiya ID") +
          field("amount", "Summa · UZS", "", "number", 'required min="1"') +
          field(
            "expiry",
            "Yangi muddat",
            d.schools.find((s) => s.login === v).expiry,
            "date",
          ) +
          save("To‘lov olindi") +
          "</form>",
      );
    if (a === "create" || a === "renew" || a === "password")
      return popup(
        a === "create" ? "Maktab ochish" : v,
        `<form id="${a}">${a === "create" ? field("name", "Maktab nomi") + field("login", "Login") : field("login", "Login", v, "text", "readonly")}${a === "renew" ? "" : field("password", "Yangi parol · 10+ belgi", "", "password")}${a === "password" ? "" : field("expiry", "Obuna tugashi · doimiy bo‘lsa bo‘sh qoldiring", d.schools.find((s) => s.login === v)?.expiry, "date", "")}${save("Saqlash")}</form>`,
      );
    if (a === "person") return mode === "give" ? issue(v, filter) : person(v);
    if (a === "loan") return loan(v);
    if (a === "issue") return issue(v);
    if (a === "copy") {
      if (debts.has(v)) return loan(debts.get(v).id);
      if (retired(v)) return notify("Hisobdan chiqarilgan");
      const b = books.get(v);
      return popup(
        b.title,
        `<p>${h(b.author)} · #${h(v)} · ${h(b.isbn)}</p>${btn("give", "Kitob berish", "book-up", "primary", v)}${d.loans
          .filter((l) => l.code === v)
          .map(loanRow)
          .join("")}`,
      );
    }
    if (a === "book")
      return popup(
        "Kitob qo‘shish",
        `<form id="book">${scan("isbn", "Nashr shtrix-kodi · ixtiyoriy").replace("required", "")}${field("title", "Kitob nomi")}${field("author", "Muallif")}<p>Har bir nusxaga alohida kod yozing.</p>${scan("code", "Inventar kodi")}${save("Saqlash")}</form>`,
      );
    if (a === "edit" || a === "add") return edit(people.get(v));
    if (a === "history")
      return popup(
        "Qaytarilgan kitoblar tarixi",
        '<p>CSV · sanalar YYYY-MM-DD</p><pre>id,key,code,start,due,end,condition\nH1,001,1001,2025-01-01,2025-01-14,2025-01-10,Yaxshi</pre><form id="history"><input type="file" name="csv" required>' +
          save("Yuklash") +
          "</form>",
      );
    if (a === "import")
      return popup(
        "Kundalik va e-jurnal",
        `<form id="excel"><p>XLSX · birinchi varaq. Ustunlar nomi turgan qatorni belgilang.</p><input type="file" name="xlsx" accept=".xlsx" required>${field("header", "Sarlavha qatori", "1", "number")}${save("Ustunlarni tanlash")}</form><hr><p>CSV · UTF-8 fayl. Bir xil ID mavjud kartani yangilaydi. Xodimlar uchun sinf o‘rniga Xodim yoki O‘qituvchi yozing.</p><pre>id,ism,sinf\n001,Baxromov Sarvar,5A</pre><form id="import"><input type="file" name="csv" accept=".csv" required>${save("Yuklash")}</form>${btn("history", "Tarix importi", "history", "wide")}`,
      );
    if (a === "receive" || a === "take") {
      if (v) {
        page = "loans";
        q = people.get(v).name;
        filter = "";
        render();
      }
      if (a === "take") {
        page = "loans";
        mode = "take";
        filter = q = group = "";
        render();
      }
      return popup(
        "Kitobni qaytarish",
        `<form id="receive" data-id="${v}">${scan("code")}${save("Topish")}</form>${btn("close", "Ro‘yxatdan tanlash", "search", "wide")}`,
      );
    }
    if (a === "toggle") {
      ranking = ranking ? "" : "care";
      render();
      return;
    }
    if (a === "group") {
      group = v;
      q = "";
      page = "classes";
      render();
      return;
    }
    mode = a === "give" ? "give" : "";
    filter = a === "late" ? "late" : v;
    page = mode ? "people" : a === "late" ? "loans" : a;
    group = q = ranking = "";
    render();
  } catch (err) {
    error(err);
  }
};
document.oninput = (e) => {
  const f = e.target;
  if (f.id === "search") {
    q = f.value;
    $("#list").innerHTML = list();
    icons();
  }
  if (f.name === "isbn" && f.value) {
    const b = d.books.find((x) => x.isbn === f.value);
    if (b) {
      f.form.elements.title.value = b.title;
      f.form.elements.author.value = b.author;
    }
  }
};
document.onchange = async (e) => {
  if (e.target.dataset.barcode) {
    const file = e.target.files[0];
    if (!file) return;
    stop();
    const input = modal.querySelector(
      '[name="' + e.target.dataset.barcode + '"]',
    );
    const url = URL.createObjectURL(file);
    try {
      const r =
        await new ZXingBrowser.BrowserMultiFormatReader().decodeFromImageUrl(
          url,
        );
      if (!input.isConnected) return;
      input.value = r.getText();
      if (["receive", "give"].includes(input.form.id))
        input.form.requestSubmit();
      else input.dispatchEvent(new Event("input", { bubbles: true }));
    } catch {
      error(
        Error("Kod aniqlanmadi. Yaqinroq surat oling yoki kodni kiriting."),
      );
    } finally {
      URL.revokeObjectURL(url);
      e.target.value = "";
    }
    return;
  }

  if (e.target.id === "group") {
    group = e.target.value;
    render();
  }
  if (e.target.id === "filter") {
    filter = e.target.value;
    render();
  }
};
let sheet = [];
async function mapSheet(b) {
  if (b.xlsx.size > 5000000) throw Error("5 MB dan kichik fayl tanlang");
  const rows = await readXlsxFile(b.xlsx);
  const header = Number(b.header) - 1,
    cols = rows[header];
  if (!cols || rows.length <= header + 1)
    throw Error("Sarlavha qatorini tekshiring");
  sheet = rows.slice(header + 1);
  const pick = (id, label, optional = false) =>
    `<label>${label}<select name="${id}" ${optional ? "" : "required"}><option value="">Tanlang</option>${cols.map((c, i) => `<option value="${i}">${i + 1} · ${h(c)}</option>`).join("")}</select></label>`;
  popup(
    "Ustunlar",
    '<form id="columns"><p>' +
      sheet.length +
      " qator. Mavjud ID kartani yangilaydi.</p>" +
      pick("key", "Doimiy ID") +
      pick("name", "F.I.Sh. yoki familiya") +
      pick("first", "Ism alohida bo‘lsa", true) +
      pick("group", "Sinf yoki lavozim", true) +
      field("fixed", "Sinf ustuni bo‘lmasa umumiy guruh", "", "text", "") +
      save("Import qilish") +
      "</form>",
  );
}
async function importSheet(b) {
  const ids = new Set();
  const rows = sheet.map((r, i) => {
    const get = (k) => (b[k] === "" ? "" : String(r[b[k]] ?? "").trim());
    const key = get("key"),
      name = [get("name"), get("first")].filter(Boolean).join(" "),
      group = get("group") || b.fixed.trim();
    if (!key || !name || !group || ids.has(key))
      throw Error(i + 1 + "-yozuvda ID, ism yoki sinfni tekshiring");
    ids.add(key);
    return { key, name, group };
  });
  await write("people", { rows }, rows.length + " karta saqlandi");
  sheet = [];
}

document.onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target,
    { id } = f.dataset,
    b = Object.fromEntries(new FormData(f));
  try {
    if (f.id === "receive") {
      const l = debts.get(b.code.trim());
      if (!l || (id && id !== l.person))
        throw Error("Ushbu kod uchun mos qarz topilmadi");
      return loan(l.id);
    }
    if (f.id === "excel") return await mapSheet(b);
    if (f.id === "columns") return await importSheet(b);
    if (["import", "history"].includes(f.id)) {
      const r = Papa.parse((await b.csv.text()).replace(/^\uFEFF/, ""), {
        header: true,
        skipEmptyLines: "greedy",
      });
      if (
        r.errors.length ||
        !r.data.length ||
        new Set(r.data.map((x) => x.id?.trim())).size !== r.data.length
      )
        throw Error("CSV formatini va takrorlangan ID larni tekshiring");
      if (f.id === "history") return await write("history", { rows: r.data });
      return await write(
        "people",
        {
          rows: r.data.map((x) => ({ key: x.id, name: x.ism, group: x.sinf })),
        },
        `${r.data.length} karta saqlandi`,
      );
    }
    if (f.id === "people") {
      if (b.photo.size) {
        const im = await createImageBitmap(b.photo),
          c = document.createElement("canvas"),
          size = Math.min(im.width, im.height);
        c.width = c.height = 180;
        c.getContext("2d").drawImage(
          im,
          (im.width - size) / 2,
          (im.height - size) / 2,
          size,
          size,
          0,
          0,
          180,
          180,
        );
        b.photo = c.toDataURL("image/jpeg", 0.8);
      } else delete b.photo;
      return await write("people", { rows: [b] });
    }
    if (f.id === "give") {
      b.person = id;
      b.code = b.code.trim();
    }
    if (["lost", "return"].includes(f.id)) b.id = id;
    await write(
      f.id,
      b,
      f.id === "give"
        ? "Kitob berildi"
        : f.id === "return"
          ? "Qarz yopildi"
          : "Saqlandi",
    );
  } catch (err) {
    error(err);
  }
};
refresh().catch(error);
setInterval(() => {
  if (
    d &&
    !d.admin &&
    !working &&
    !modal.open &&
    !document.hidden &&
    document.activeElement.tagName !== "INPUT"
  )
    refresh().catch(() => notify("Server bilan aloqa uzildi"));
}, 4000);
