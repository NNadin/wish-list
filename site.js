/* GitHub Pages only. Gift statuses live in status.json: {"item number": "r" (reserved) | "d" (done)}.
   Everyone sees them. The owner signs in with her own GitHub key (kept in her browser only)
   and saves changes as a commit to status.json. Uses the globals of index.html:
   ST, cards, owner, artifact, bar, barT, el, render. */
{
  const API = "https://api.github.com/repos/NNadin/wish-list";
  const FILE = API + "/contents/status.json";
  const KEY = "wish-owner-key";
  const NEW_KEY = "https://github.com/settings/personal-access-tokens/new?name=wish-list&description=" +
    encodeURIComponent("Отметки в виш-листе") + "&target_name=NNadin&expires_in=365&contents=write";

  let base = {}, hideT = null, memKey = "";
  const readKey = () => { try { return localStorage.getItem(KEY) || memKey; } catch (e) { return memKey; } };
  const saveKey = k => { memKey = k; try { k ? localStorage.setItem(KEY, k) : localStorage.removeItem(KEY); } catch (e) {} };

  const clean = o => {
    const r = {};
    for (const k in o || {}) if (/^\d+$/.test(k) && (o[k] === "r" || o[k] === "d")) r[k] = o[k];
    return r;
  };
  const same = (a, b) => { const k = new Set([...Object.keys(a), ...Object.keys(b)]); return [...k].every(x => a[x] === b[x]); };
  const apply = s => {
    for (const k in ST) delete ST[k];
    Object.assign(ST, s);
    cards.forEach(c => c._paint()); render();
  };
  const api = (url, key, opt = {}) => fetch(url, {
    ...opt, cache: "no-store", referrerPolicy: "no-referrer",
    headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + key }
  });
  const fail = (status, text) => Object.assign(new Error(text), { status });

  /* The API copy is fresh at once; the copy on the site lags by a minute or two. */
  async function readLatest(key) {
    const r = await api(FILE + "?ref=main", key);
    if (r.status === 404) return { data: {}, sha: undefined };
    if (!r.ok) throw fail(r.status, "read");
    const j = await r.json();
    return { data: clean(JSON.parse(atob(j.content.replace(/\s/g, "")) || "{}")), sha: j.sha };
  }

  /* Saves only what was changed here, on top of the newest saved statuses. */
  async function save() {
    const key = readKey(), want = { ...ST }, from = base;
    const { data, sha } = await readLatest(key);
    for (const k of new Set([...Object.keys(want), ...Object.keys(from)]))
      if (want[k] !== from[k]) { if (want[k]) data[k] = want[k]; else delete data[k]; }
    const r = await api(FILE, key, {
      method: "PUT",
      body: JSON.stringify({ message: "Update gift statuses", branch: "main", sha, content: btoa(JSON.stringify(data, null, 1) + "\n") })
    });
    if (!r.ok) throw fail(r.status, "write");
    base = { ...data };
    apply(data);
  }

  const WHY = {
    401: "Ключ не подошёл или истёк. Выйди и войди с новым ключом",
    403: "У ключа нет прав на запись. Нужны Contents: Read and write",
    404: "У ключа нет доступа к wish-list. Выбери этот репозиторий при создании ключа",
    409: "Список только что изменился. Нажми «Сохранить» ещё раз"
  };

  showBar = () => {
    clearTimeout(hideT);
    bar.hidden = same(ST, base); barB.hidden = false;
    barT.textContent = "Отметки изменены, но ещё не сохранены";
  };
  /* Replaces the Claude-only save handler of index.html. */
  barB.addEventListener("click", async e => {
    e.stopImmediatePropagation();
    barB.disabled = true; barT.textContent = "Сохраняю…";
    try {
      await save();
      barB.hidden = true; barT.textContent = "Сохранено ✓ Гости увидят отметки через пару минут";
      hideT = setTimeout(() => { bar.hidden = true; }, 6000);
    } catch (err) {
      barT.textContent = WHY[err.status] || "Не получилось сохранить. Проверь интернет и попробуй ещё раз";
    }
    barB.disabled = false;
  }, true);

  /* ---------- owner sign-in ---------- */
  const link = el("button", "own-link"); link.type = "button";
  link.style.cssText = "display:block;margin:6px auto 0;min-height:44px;padding:0 16px;border:0;background:none;color:inherit;font:inherit;text-decoration:underline;cursor:pointer";
  document.querySelector(".footer").append(link);

  const dlg = el("dialog", "ask"), form = el("form"), inp = el("input"), msg = el("p"), acts = el("div", "acts");
  const go = el("button", "act main", "Войти"), no = el("button", "act", "Закрыть");
  no.type = "button"; acts.append(go, no);
  inp.type = "password"; inp.id = "owner-key"; inp.autocomplete = "off"; inp.placeholder = "github_pat_…";
  inp.setAttribute("aria-label", "Ключ GitHub");
  inp.style.cssText = "width:100%;min-height:48px;font:inherit;font-size:16px;padding:0 14px;border:1px solid var(--line);border-radius:14px;background:var(--pink-soft);color:var(--ink)";
  msg.setAttribute("role", "status"); msg.style.cssText = "margin:10px 0 0;color:#a5305f;font-weight:600"; msg.hidden = true;
  const how = el("p", "", "Нужен один раз на каждом устройстве. ");
  const a = el("a", "", "Создай ключ на GitHub"); a.href = NEW_KEY; a.target = "_blank"; a.rel = "noopener noreferrer"; a.style.color = "var(--heart)";
  how.append(a, ": в Repository access выбери Only select repositories → wish-list, в Permissions должно стоять Contents: Read and write. Скопируй ключ и вставь сюда. Он останется только в этом браузере.");
  form.append(el("h3", "", "Вход для хозяйки"), how, inp, msg, acts); dlg.append(form); document.body.append(dlg);

  const setLink = () => { link.textContent = owner ? "Выйти из режима хозяйки" : "Для хозяйки"; };
  async function enter(key) {
    const r = await api(API, key);
    if (!r.ok) throw fail(r.status, "key");
    const { data } = await readLatest(key);
    base = { ...data }; owner = true; apply(data); setLink();
  }
  link.addEventListener("click", () => {
    if (owner) { saveKey(""); owner = false; apply({ ...base }); bar.hidden = true; setLink(); return; }
    inp.value = ""; msg.hidden = true; dlg.showModal();
  });
  no.addEventListener("click", () => dlg.close());
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const key = inp.value.trim(); if (!key) { inp.focus(); return; }
    go.disabled = true; msg.hidden = true;
    try { await enter(key); saveKey(key); inp.value = ""; dlg.close(); }
    catch (err) { msg.textContent = err.status === 401 ? "Ключ не подошёл. Проверь, что он скопирован целиком" : WHY[err.status] || "Не получилось войти. Проверь интернет"; msg.hidden = false; }
    go.disabled = false;
  });

  setLink();
  (async () => {
    try {
      const r = await fetch("status.json?t=" + Date.now(), { cache: "no-store" });
      if (r.ok) { const s = clean(await r.json()); if (!owner) { base = { ...s }; apply(s); } }
    } catch (e) {}
    const key = readKey();
    if (key) try { await enter(key); } catch (e) { if (e.status === 401) saveKey(""); }
  })();
}
