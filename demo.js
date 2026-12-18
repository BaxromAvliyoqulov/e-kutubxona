import { sample, day, change } from "./domain.js";
export function demo(op, data) {
  if (op === "logout") {
    sessionStorage.removeItem("demo");
    return {};
  }
  if (op === "login") {
    if (data.login !== "demo")
      throw Error("Maktab serveri hali ulanmagan. Demo rejimini tanlang.");
    sessionStorage.setItem("demo", "1");
    return {};
  }
  if (!sessionStorage.getItem("demo")) return null;
  const state = JSON.parse(sessionStorage.getItem("sample") || "null") || {
    ...sample(),
    rev: 0,
  };
  if (op !== "read") {
    change(state, {...data,op});
    state.rev++;
  }
  sessionStorage.setItem("sample", JSON.stringify(state));
  return {
    ...state,
    today: day(),
    due: day(14),
    name: "24-maktab · Lokal demo",
    account: "demo",
    demo: true,
  };
}

