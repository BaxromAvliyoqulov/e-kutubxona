const uid = () => crypto.randomUUID();
export { day, empty, requireOk, field, date, change };
const day = (n = 0) =>
  new Date(Date.now() + 18000000 + n * 86400000).toISOString().slice(0, 10);
const empty = () => ({ people: [], books: [], loans: [] });
const requireOk = (ok, msg = "Ma’lumotni tekshiring") => {
  if (!ok) throw new Error(msg);
};
function field(v, max = 120) {
  requireOk(typeof v === "string" && v.trim() && v.length <= max);
  return v.trim();
}
function date(s) {
  requireOk(
    /^\d{4}-\d\d-\d\d$/.test(s) &&
      Date.parse(s) > 0 &&
      new Date(s).toISOString().startsWith(s),
    "Sana noto‘g‘ri",
  );
  return s;
}
function change(d, b) {
  const { people, books, loans } = d;
  if (b.op === "people") {
    requireOk(Array.isArray(b.rows) && b.rows.length && b.rows.length <= 5000);
    const index = new Map(people.map((p) => [p.key, p]));
    for (const r of b.rows) {
      const key = field(r.key, 64),
        name = field(r.name),
        group = field(r.group, 32);
      const p = index.get(key) || { id: uid(), key };
      if (!index.has(key)) {
        people.push(p);
        index.set(key, p);
      }
      Object.assign(p, { name, group });
      if (r.photo) {
        requireOk(
          /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(r.photo) &&
            r.photo.length < 90000,
        );
        p.photo = r.photo;
      }
    }
  } else if (b.op === "history") {
    requireOk(
      Array.isArray(b.rows) && b.rows.length > 0 && b.rows.length <= 5000,
    );
    const keys = new Map(people.map((p) => [p.key, p.id]));
    const codes = new Set(books.map((x) => x.code));
    const seen = new Set(loans.map((l) => l.external));
    for (const r of b.rows) {
      const external = field(r.id),
        person = keys.get(field(r.key)),
        code = field(r.code);
      requireOk(
        person && codes.has(code),
        "Tarixdagi ID yoki inventar kodi topilmadi",
      );
      const start = date(r.start),
        due = date(r.due),
        end = date(r.end);
      requireOk(
        start <= end &&
          start <= due &&
          end <= day() &&
          ["Yaxshi", "Eskirgan", "Shikastlangan"].includes(r.condition),
        "Tarix sanasi yoki kitob holati xato",
      );
      requireOk(!seen.has(external), "Tarix ID takrorlangan");
      seen.add(external);
      loans.push({
        id: uid(),
        external,
        person,
        code,
        start,
        due,
        end,
        condition: r.condition,
        late: Math.max(0, (Date.parse(end) - Date.parse(due)) / 86400000),
      });
    }
  } else if (b.op === "book") {
    const code = field(b.code, 64);
    requireOk(!books.some((x) => x.code === code), "Bu inventar kodi mavjud");
    books.unshift({
      code,
      title: field(b.title),
      author: field(b.author),
      isbn: b.isbn ? field(b.isbn, 32) : "",
    });
  } else if (b.op === "give") {
    const p = people.find((x) => x.id === b.person);
    requireOk(
      p && books.some((x) => x.code === b.code),
      "Kitob yoki kitobxon topilmadi",
    );
    requireOk(
      !loans.some(
        (l) =>
          l.code === b.code &&
          (!l.end || l.resolution === "Hisobdan chiqarildi"),
      ),
      "Nusxa band yoki hisobdan chiqarilgan",
    );
    requireOk(
      !loans.some(
        (l) => l.person === p.id && !l.end && (l.lost || l.due < day()),
      ),
      "Kitobxon vaqtincha bloklangan",
    );
    requireOk(date(b.due) >= day(), "Muddat o‘tgan");
    loans.unshift({
      id: uid(),
      person: p.id,
      code: b.code,
      start: day(),
      due: b.due,
    });
  } else {
    const l = loans.find((l) => l.id === b.id && !l.end);
    requireOk(l, "Ochiq qarz topilmadi");
    const note = b.note ? field(b.note, 500) : "";
    if (b.op === "lost") {
      requireOk(!l.lost);
      l.lost = day();
      l.lostNote = note;
      return;
    }
    requireOk(
      b.op === "return" &&
        ["Yaxshi", "Eskirgan", "Shikastlangan", "Hisobdan chiqarildi"].includes(
          b.condition,
        ),
    );
    if (b.condition === "Hisobdan chiqarildi") {
      requireOk(l.lost && note, "Yo‘qotish qanday qoplanganini yozing");
      l.resolution = b.condition;
    }
    Object.assign(l, {
      end: day(),
      condition: b.condition,
      note,
      late: Math.max(0, (Date.parse(day()) - Date.parse(l.due)) / 86400000),
    });
  }
}

export function sample() {
  const d = empty();
  for (const group of [
    "5A",
    "5B",
    "6A",
    "7A",
    "8B",
    "9A",
    "O‘qituvchi",
    "Xodim",
  ]) {
    for (const [i, name] of [
      "Baxromov Sarvar",
      "Azimova Malika",
      "Karimov Akmal",
      "Aliyeva Madina",
      "Sobirov Jasur",
      "Umarova Lola",
      "Rasulov Temur",
      "Ismoilova Zilola",
    ].entries()) {
      d.people.push({
        id: uid(),
        name:
          group === "5A"
            ? name
            : name.split(" ")[0] +
              " " +
              [
                "Amir",
                "Zebo",
                "Oybek",
                "Lola",
                "Kamol",
                "Saida",
                "Ali",
                "Nodira",
              ][(i + 2 * d.people.length) % 8],
        group,
        key: "P" + (100 + d.people.length),
      });
    }
  }
  for (const [i, title] of [
    "O‘tkan kunlar",
    "Shum bola",
    "Kichkina shahzoda",
    "Sariq devni minib",
    "Ikki eshik orasi",
    "Dunyoning ishlari",
    "Yulduzli tunlar",
    "Mehrobdan chayon",
    "Alkimyogar",
    "Bolalik",
    "Kecha va kunduz",
    "Ufq",
  ].entries()) {
    for (let j = 0; j < 4; j++) {
      const code = String(1001 + i * 4 + j);
      d.books.push({
        code,
        title,
        author: [
          "Abdulla Qodiriy",
          "G‘afur G‘ulom",
          "Antuan de Sent-Ekzyuperi",
          "Xudoyberdi To‘xtaboyev",
          "O‘tkir Hoshimov",
          "O‘tkir Hoshimov",
          "Pirimqul Qodirov",
          "Abdulla Qodiriy",
          "Paulo Koelo",
          "Oybek",
          "Cho‘lpon",
          "Said Ahmad",
        ][i],
      });
      if (j === 0 || j === 1)
        d.loans.unshift({
          id: uid(),
          code,
          person: d.people[(i * 5 + j) % 64].id,
          start: day(-i * 2),
          due: day(14 - i * 2),
          ...(j ? { end: day(-i), condition: "Yaxshi" } : {}),
        });
    }
  }

  return d;
}
