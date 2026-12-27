// Panel haseł (tylko w webview chrome)
(() => {
  const CHARS = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*-_=+";
  function generate(length = 20) {
    let out = "";
    const limit = 256 - (256 % CHARS.length); // bez obciążenia modulo
    while (out.length < length) for (const b of crypto.getRandomValues(new Uint8Array(length))) if (b < limit && out.length < length) out += CHARS[b % CHARS.length];
    return out;
  }
  function parseCsv(text) {
    const rows = [[]];
    let cell = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else if (c === '"') quoted = true;
      else if (c === ",") { rows.at(-1).push(cell); cell = ""; }
      else if (c === "\n") { rows.at(-1).push(cell); cell = ""; rows.push([]); }
      else if (c !== "\r") cell += c;
    }
    rows.at(-1).push(cell);
    const head = rows.shift().map((h) => h.replace(/^\uFEFF/, "").toLowerCase());
    const [s, u, p] = ["url", "username", "password"].map((n) => head.indexOf(n));
    if (s < 0 || u < 0 || p < 0) throw new Error("Brak kolumn url, username, password");
    return rows.filter((r) => r[s] && r[p]).map((r) => ({ site: r[s], user: r[u] || "", password: r[p] }));
  }
  if (typeof module !== "undefined") { module.exports = { generate, parseCsv }; return; }

  const { invoke } = window.__TAURI__.core;
  const el = (tag, props = {}, onClick) => {
    const n = Object.assign(document.createElement(tag), props);
    if (onClick) { n.type = "button"; n.addEventListener("click", () => Promise.resolve(onClick()).catch(say)); }
    return n;
  };
  const panel = el("aside", { id: "kPw", hidden: true });
  const note = el("p");
  note.setAttribute("role", "status");
  const say = (m) => { note.textContent = String(m); };
  const field = (placeholder, type = "text", value = "") => el("input", { placeholder, type, value, autocomplete: "off", ariaLabel: placeholder });
  document.body.append(panel);
  let wasUnlocked = false;

  function close() {
    panel.hidden = true;
    panel.replaceChildren();
    invoke("set_menu_open", { open: false });
  }
  async function render() {
    const [exists, unlocked, origin, offer] = await invoke("pw_status");
    wasUnlocked = unlocked;
    panel.replaceChildren(el("button", { textContent: "× Zamknij" }, close), note);
    if (!unlocked) {
      const master = field("Hasło główne", "password");
      panel.append(el("p", { textContent: exists ? "Sejf zablokowany." : "Utwórz hasło główne (min. 10 znaków). Nie da się go odzyskać." }), master,
        el("button", { textContent: exists ? "Odblokuj" : "Utwórz sejf" }, async () => { await invoke("pw_unlock", { master: master.value }); say(""); await render(); }));
      return;
    }
    if (offer) panel.append(el("p", { textContent: `Zapisać hasło dla ${offer[1] || "(bez loginu)"} na ${offer[0]}?` }),
      el("button", { textContent: "Zapisz" }, async () => { await invoke("pw_offer", { accept: true }); await render(); }),
      el("button", { textContent: "Odrzuć" }, async () => { await invoke("pw_offer", { accept: false }); await render(); }));

    const search = field("Szukaj"), list = el("div");
    const site = field("https://adres", "text", origin || ""), user = field("Login"), password = field("Hasło", "password");
    const entries = await invoke("pw_list");
    const draw = () => list.replaceChildren(...entries.filter((r) => r.join(" ").toLowerCase().includes(search.value.toLowerCase())).map(([s, u]) => {
      const key = { site: s, user: u }, box = el("div"), secret = el("code");
      box.append(el("p", { textContent: `${u} · ${s}` }), secret);
      if (s === origin) box.append(el("button", { textContent: "Wypełnij na tej stronie" }, async () => { await invoke("pw_fill", key); close(); }));
      box.append(
        el("button", { textContent: "Pokaż / ukryj" }, async () => { secret.textContent = secret.textContent ? "" : await invoke("pw_reveal", key); }),
        el("button", { textContent: "Kopiuj" }, async () => {
          await navigator.clipboard.writeText(await invoke("pw_reveal", key));
          say("Skopiowano. Schowek wyczyszczę za 30 s.");
          setTimeout(() => navigator.clipboard.writeText("").catch(() => {}), 30000);
        }),
        el("button", { textContent: "Edytuj" }, async () => { site.value = s; user.value = u; password.value = await invoke("pw_reveal", key); }),
        el("button", { textContent: "Usuń" }, (() => { let armed = false; return async function () { if (!armed) { armed = true; say("Kliknij „Usuń” jeszcze raz."); return; } await invoke("pw_delete", key); await render(); }; })()));
      return box;
    }));
    search.addEventListener("input", draw);
    draw();

    const file = field("Import CSV", "file"), master = field("Hasło główne do eksportu", "password");
    file.accept = ".csv";
    file.addEventListener("change", async () => {
      try {
        let ok = 0, bad = 0;
        for (const row of parseCsv(await file.files[0].text())) await invoke("pw_save", row).then(() => ok++, () => bad++);
        await render();
        say(`Zaimportowano ${ok}, pominięto ${bad}. Usuń plik CSV, jest niezaszyfrowany.`);
      } catch (e) { say(e); }
    });
    panel.append(search, list, el("h3", { textContent: "Dodaj lub zmień" }), site, user, password,
      el("button", { textContent: "Generuj" }, () => { password.value = generate(); password.type = "text"; }),
      el("button", { textContent: "Zapisz wpis" }, async () => { await invoke("pw_save", { site: site.value, user: user.value, password: password.value }); say("Zapisano."); await render(); }),
      el("h3", { textContent: "CSV (hasła jawnym tekstem!)" }), file, master,
      el("button", { textContent: "Eksportuj niezaszyfrowany CSV" }, async () => say("Zapisano: " + await invoke("pw_export", { master: master.value }))),
      el("button", { textContent: "Zablokuj sejf" }, async () => { await invoke("pw_lock"); await render(); }));
  }

  const button = el("button", { className: "nav", textContent: "⚿", title: "Hasła", ariaLabel: "Hasła" }, async () => {
    for (const id of ["kPanel", "kGroup"]) { const other = document.getElementById(id); if (other) other.hidden = true; }
    button.textContent = "⚿";
    panel.hidden = false;
    await invoke("set_menu_open", { open: true });
    await render();
  });
  document.getElementById("menu").before(button);
  document.addEventListener("click", (e) => { const b = e.target.closest?.("button.nav"); if (b && b !== button) { panel.hidden = true; panel.replaceChildren(); } }, true);
  window.__TAURI__.event.listen("pw-offer", () => { button.textContent = "⚿•"; button.title = "Hasła: jest propozycja zapisu"; });
  // po automatycznej blokadzie usuwamy dane z DOM
  setInterval(async () => { if (!panel.hidden && wasUnlocked && !(await invoke("pw_status"))[1]) render(); }, 15000);
})();
