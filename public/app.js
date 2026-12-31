const $ = (id) => document.getElementById(id);
const tv = location.pathname === "/tv";
document.body.className = tv ? "tv" : "phone";

const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
let slowed = false;
let nets = [],
  network = 0,
  icon = 0,
  face = "",
  last = "",
  endAt = 0,
  timer,
  busy = false;
function warn(message) {
  $("toast").hidden = false;
  $("toast").textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), 4200);
}
let savedPlayer = "";
try {
  savedPlayer = localStorage.player || "";
} catch {}
async function request(path, data, file) {
  const headers = { "X-Player": tv ? "" : savedPlayer };
  if (file)
    headers["X-Name"] = encodeURIComponent(file.name.replace(/\.xlsx$/i, ""));
  const options = { headers };
  if (data) {
    headers["X-Quiz"] = "1";
    options.method = "POST";
    options.body = file || JSON.stringify(data);
  }
  const r = await fetch("/" + path, options);
  const obj = await r.json();
  if (!r.ok) throw Error(obj.error);
  return obj;
}
async function act(action, data = {}, file) {
  if (busy) return;
  busy = true;
  try {
    const result = await request(action, data, file);
    if (result.token) {
      savedPlayer = result.token;
      try {
        localStorage.player = savedPlayer;
      } catch {}
    }
  } catch (e) {
    warn(e.message);
  } finally {
    busy = false;
    refresh();
  }
}
const colors = [
  "#ff625e",
  "#ffac39",
  "#f9db48",
  "#82d64c",
  "#29cda1",
  "#5cdafa",
  "#478bff",
  "#9575ff",
  "#eb6ed4",
  "#ff97a8",
  "#efede8",
  "#b78458",
  "#931038",
  "#155a38",
  "#353652",
];
const names = [
  "Красный",
  "Оранжевый",
  "Жёлтый",
  "Салатовый",
  "Мятный",
  "Голубой",
  "Синий",
  "Фиолетовый",
  "Розовый",
  "Коралловый",
  "Белый",
  "Карамель",
  "Бордо",
  "Изумрудный",
  "Индиго",
];

function avatar(p) {
  const image = p.preview ? face : p.photo ? "/avatar?id=" + p.id : "";
  return `<span class="pawn" style="--suit:${colors[p.icon]}"><span class="coat"></span><span class="hood">${image ? '<img src="' + image + '">' : '<span class="smile">•‿•</span>'}</span>${headwear(p.preview ? hat : (p.hat ?? 0))}</span>`;
}
function line(s) {
  return `<div class="line" style="--n:${s.players.length}">${s.players
    .map(
      (p) => `<div class="piece ${p.done ? "ready" : ""}">
 ${avatar(p)}<b>${esc(p.name)}</b><small>${s.phase === "play" ? (p.done ? "✓" : "…") : s.phase === "result" && s.boss ? (p.right ? "−1" : "—") : score(p.score)}</small></div>`,
    )
    .join("")}</div>`;
}
function gauge(s) {
  if (!s.boss) return "";
  const { max, hp, damage } = s.boss;
  const hit = s.phase === "result" && damage > 0;
  const loss = s.boss.previous - hp;
  const sprite = hit ? impact(s, loss) : enemy(s);
  return `<div class="enemy">${sprite}<div><b>${s.boss.name} · ${hp} / ${max} ♥</b><div class="hp"><div class="${hit ? "drain" : ""}" style="--before:${(100 * (s.boss.previous ?? max)) / max}%;width:${(100 * hp) / max}%"></div></div></div></div>`;
}
function countdown(label = "") {
  return `<div class="bar"><div id="fill"></div></div><div class="clock"><small>${esc(label)}</small><b id="time"></b></div>`;
}
function join(s) {
  if (icon < 0 || s.taken.includes(icon))
    icon = colors.findIndex((_, i) => !s.taken.includes(i));
  if (icon < 0) return "<h2>Все места заняты</h2>";
  return `<form id="join"><div id="preview">${avatar({ icon, preview: true })}</div>
 <input id="name" placeholder="Твоё имя" required maxlength="18" autocomplete="off">
 <h3>Цвет фишки</h3>
 <div class="icons">${colors.map((v, i) => `<button type="button" aria-label="${names[i]}" style="background:${v}" class="${i === icon ? "selected" : ""}" data-icon="${i}" ${s.taken.includes(i) ? "disabled" : ""}></button>`).join("")}</div>
 <h3>Головной убор</h3><div class="hats">${hatNames.map((name, i) => `<button type="button" class="${i === hat ? "chosen" : ""}" data-hat="${i}" title="${name}" aria-label="${name}">${headwear(i)}</button>`).join("")}</div>
 <label class="link" id="selfie"><span id="cameraText">📷 Сделать селфи</span><input hidden type="file" id="camera" accept="image/*" capture="user"></label>
 <button id="enter">Я в игре →</button></form>`;
}
const effects = {
  snow: ["❄ Снежок", 3],
  bells: ["🔔 Куранты", 12],
  gift: ["🎁 Подарок · всем +100"],
  divide: ["➗ Деление · поровну всем"],
  web: ["🕸 Запаутинить буквы"],
  half: ["🍔 Где бургер? Убрать 2 неверных у себя"],
  blur: ["💥 Сокрушительный удар"],
  illusion: ["🌀 Иллюзия · соперникам +1 вариант"],
  clones: ["Рой роботов"],
  film: ["🎬 Стоп-кадр"],
  slow: ["⏳ Замедлить время для всех"],
  history: ["📜 Два вопроса"],
  stars: ["⭐ Звездопад", "Поймай 4 звезды", ["⭐", "⭐", "⭐", "⭐"]],
};
const score = (n) => Number(n.toFixed(2)).toLocaleString("ru-RU");
function historyQuiz(s) {
  const year = new Date().getFullYear();
  const rows = [
    [
      "Какой сейчас год от Рождества Христова?",
      year,
      year - 1,
      year + 1,
      year - 10,
    ],
    ["Продолжи легендарную надпись «Цой …»", "жив", "не жив"],
  ];
  function show(i) {
    const [title, correct, ...wrong] = rows[i];
    $("steps").textContent = title;
    const keys = [correct, ...wrong];
    keys.unshift(...keys.splice(Math.floor(Math.random() * keys.length)));
    $("pad").replaceChildren(
      ...keys.map((k) => {
        const button = document.createElement("button");
        button.textContent = k;
        button.onclick = () => {
          if (k !== correct) {
            button.classList.add("miss");
            return;
          }
          if (!i) return show(1);
          $("pad").replaceChildren();
          act("clear", { kind: s.block, round: s.round });
          last = "";
        };
        return button;
      }),
    );
  }
  show(0);
}
function challenge(s) {
  const [title, rule, steps] = effects[s.block];
  const headline = (s.boss ? "Атака босса! " : "") + title;
  if (s.block === "film")
    return `<h3>${headline}</h3><p>Останови маркер в золотой зоне</p><div class="strip"><span id="marker"></span></div><button id="freeze">Стоп!</button><p id="hint" aria-live="polite"></p>`;
  if (s.block === "history")
    return (
      "<h3>" +
      headline +
      '</h3><div id="steps"></div><div class="pad" id="pad"></div>'
    );
  if (!steps)
    return `<button id="hit" class="hit">${headline}<br>Осталось <b id="remaining">${rule}</b></button>`;
  return `<h3>${headline}</h3><p>${rule}</p><div id="steps"></div><div class="pad" id="pad"></div>`;
}
function puzzle(s) {
  if ($("freeze")) {
    $("freeze").onclick = () => {
      const bar = $("marker").parentElement.getBoundingClientRect();
      const x =
        ($("marker").getBoundingClientRect().left - bar.left) / bar.width;
      if (x >= 0.32 && x <= 0.68) {
        $("marker").style.animationPlayState = "paused";
        $("freeze").disabled = true;
        act("clear", { kind: s.block, round: s.round });
        last = "";
      } else $("hint").textContent = "Ещё дубль! Лови середину.";
    };
    return;
  }
  if (!$("pad") && !$("hit")) return;
  if (s.block === "history") return historyQuiz(s);
  const [, count, steps] = effects[s.block];
  let i = 0;
  function advance() {
    i++;
    if (i === (steps?.length || count)) {
      $("hit")?.setAttribute("disabled", "");
      if ($("pad")) $("pad").replaceChildren();
      act("clear", { kind: s.block, round: s.round });
      last = "";
    } else if (steps) buttons();
    else $("remaining").textContent = count - i;
  }
  if (!steps) {
    $("hit").onclick = advance;
    return;
  }
  function buttons() {
    const moving = s.block === "stars";
    const keys = moving
      ? [steps[0], "·", "·", "·"]
      : Array.from(new Set(steps));
    for (let j = keys.length - 1; j > 0; j--) {
      const k = Math.floor(Math.random() * (j + 1));
      [keys[k], keys[j]] = [keys[j], keys[k]];
    }
    $("steps").textContent = i + " / " + steps.length;
    $("pad").replaceChildren(
      ...keys.map((k) => {
        const button = document.createElement("button");
        button.textContent = k;
        button.onclick = () => {
          if (k === steps[i]) advance();
          else button.classList.add("miss");
        };
        return button;
      }),
    );
  }
  buttons();
}
function play(s, me) {
  const top =
    countdown(
      (s.boss?.extra && s.index + 1 === s.total ? "Доп. вопрос · " : "") +
        s.topic +
        (s.slow ? " · ⏳ Время ×2" : ""),
    ) + gauge(s);
  if (tv)
    return (
      top +
      `<div class="question${s.question.text.length > 95 ? " long" : ""}">${s.question.photo ? '<img src="/picture?r=' + s.round + '">' : ""}
 <h1>${esc(s.question.text)}</h1></div>
 ${optionsTV(s)}${s.hits?.length ? '<div class="foeHits">' + s.hits.map((x) => esc(s.boss.name) + " · " + effects[x.kind][0] + " → " + esc(x.name)).join(" &nbsp; • &nbsp; ") + "</div>" : ""}<b>Ответили ${s.players.filter((p) => p.done).length} из ${s.players.length}</b>
 ${line(s)}`
    );
  if (s.answer !== null)
    return (
      top +
      "<h2>Ответ принят ✓</h2><p>" +
      esc(s.options[s.answer]) +
      "</p><p>Смотри на телевизор</p>"
    );
  if (s.block) return top + challenge(s);
  return (
    top +
    (s.visual ? "<small>" + effects[s.visual][0] + "</small>" : "") +
    '<div class="answers ' +
    (s.visual || "") +
    '">' +
    s.options
      .map(
        (o, i) =>
          `<button data-letter="${s.letters[i]}" data-choice="${s.indices[i]}"><b>${"АБВГД"[s.letters[i]]}</b><span>${esc(o)}</span></button>`,
      )
      .join("") +
    (s.visual === "clones"
      ? '<div class="bots"><button aria-label="Сбить робота"><img src="/drone.png" alt="" draggable="false"></button><button aria-label="Сбить робота"><img src="/drone.png" alt="" draggable="false"></button><button aria-label="Сбить робота"><img src="/drone.png" alt="" draggable="false"></button></div>'
      : "") +
    "</div>"
  );
}
function tricks(s) {
  if (s.boss || s.index + 1 === s.total || s.players.length < 2) return "";
  const describe = (a) => {
    const target = s.players.find((x) => x.id === a.id);
    return effects[a.kind][0] + (target ? " → " + esc(target.name) : "");
  };
  if (tv) {
    const hits = s.players
      .filter((p) => p.attack)
      .map((p) => esc(p.name) + " · " + describe(p.attack));
    return (
      '<p class="snow">' +
      (hits.join(" · ") ||
        "На телефоне выберите действие · " + esc(s.nextTopic)) +
      "</p>"
    );
  }
  if (s.attack) return '<p class="snow">✓ ' + describe(s.attack) + "</p>";
  if (!s.canThrow) return "";
  const target = s.kinds.some(
    (k) => !["divide", "slow", "gift", "illusion", "half"].includes(k),
  );
  return `<section class="tricks"><b>Дальше · ${esc(s.nextTopic)}</b>${
    target
      ? `<label for="target">Соперник для атаки</label><select id="target">${s.players
          .filter((p) => p.id !== s.me)
          .map(
            (p) =>
              `<option value="${p.id}">${esc(p.name)} · ${score(p.score)}</option>`,
          )
          .join("")}</select>`
      : ""
  }
 <div class="skills">${s.kinds.map((k) => '<button data-kind="' + k + '">' + effects[k][0] + "</button>").join("")}</div></section>`;
}
function outcome(s, me) {
  const winners = s.players
    .filter((x) => x.score === s.players[0].score)
    .map((x) => esc(x.name))
    .join(", ");
  if (s.phase === "attacks") return recap(s);
  if (s.phase === "winner")
    return (
      '<div class="announce"><label>🏆 Победа в викторине</label><h2>' +
      winners +
      "</h2></div>" +
      (tv ? line(s) : board(s))
    );
  if (s.phase === "ambush")
    return `<section class="ambush">${enemy(s)}<h1>${s.boss.name}</h1><p>${s.coop ? "Бой " + (s.boss.wave + 1) + " из 3 · " : ""}Каждый верный ответ снимает одно сердце</p></section>`;
  if (s.phase === "end")
    return (
      countdown("До новой игры") +
      '<div class="announce"><h2>🏆 Командная победа!</h2>' +
      (s.coop
        ? "Армия эльфов, ледяные стражи и Санта побеждены!"
        : "Санта побеждён!<p>🏆 Викторина · " + winners + "</p>") +
      "</div>" +
      (tv ? line(s) : board(s))
    );
  const info = tv
    ? "Правильный ответ"
    : s.right
      ? "Верно!"
      : "Правильный ответ";
  const next =
    s.boss?.hp === 0 && s.coop && s.boss.wave < 2
      ? "До следующего боя"
      : s.index + 1 === s.total || s.boss?.hp === 0
        ? "До итогов"
        : s.players.some((x) => x.attack) || s.attack
          ? "До показа атак"
          : "До вопроса";
  return (
    countdown(next) +
    gauge(s) +
    `<div class="summary"><label>${info}${!tv && !s.boss && me.bonus ? " +" + me.bonus : ""}</label>
 ${tv ? '<h3 class="recall">' + esc(s.question.text) + "</h3>" + optionsTV(s) : "<h2>" + esc(s.correct) + "</h2>"}
 ${s.divided ? '<b class="snow">➗ Баллы разделены поровну</b>' : ""}${s.slowNext ? '<b class="snow">⏳ Следующий вопрос · время ×2</b>' : ""}
 ${s.gift ? '<b class="snow">🎁 Подарок от Санты · всем +100</b>' : ""}
 ${s.boss ? `<b>Командный урон · ${s.boss.damage}</b>${!s.boss.hp ? '<p class="snow">Бой выигран!</p>' : s.boss.extra ? "<p>Ещё один вопрос!</p>" : ""}` : ""}
 ${tricks(s)}<p>${esc(s.note)}</p></div>` +
    (tv ? line(s) : board(s))
  );
}
function board(s) {
  return (
    '<section class="list">' +
    s.players
      .map(
        (p, i) => `<div class="row ${p.id === s.me ? "mine" : ""}">
 <small>${s.players.findIndex((x) => x.score === p.score) + 1}</small>${avatar(p)}<b>${esc(p.name)}</b>
 ${p.bonus && s.phase === "result" ? "<em>+" + p.bonus + "</em>" : ""}<strong>${score(p.score)}</strong></div>`,
      )
      .join("") +
    "</section>"
  );
}
function waitText(s) {
  return s.left
    ? countdown("Старт через")
    : s.trial
      ? (s.coop
          ? "Проба · три боя · готовы "
          : "Проба · 1 вопрос и бой · готовы ") +
        s.players.filter((x) => x.ready).length +
        " из " +
        s.players.length
      : s.players.length < 3
        ? "Ждём ещё игроков · минимум 3"
        : "Готовы " +
          s.players.filter((p) => p.ready).length +
          " из " +
          s.players.length;
}
function lobby(s) {
  return `<div class="grid"><section><label>НОВОГОДНЯЯ ИГРА</label>
 <h1>Кто с нами<span>?</span></h1>
 <h3>${waitText(s)}</h3>
 <div class="chips">${s.players.map((p) => `<span class="chip">${avatar(p)}${esc(p.name)} ${p.ready ? "✓" : ""}</span>`).join("") || "Подключитесь к домашнему Wi-Fi и наведите камеру на QR-код."}</div>
 <div class="modes"><button id="normal" aria-pressed="${!s.coop}">Викторина</button><button id="coop" aria-pressed="${s.coop}">Кооператив</button></div>
 ${
   s.coop
     ? `<p>Армия эльфов → Ледяные стражи → Санта</p><small>${s.trial ? "От 1 игрока · до первой победы над каждым врагом · 10 секунд" : "Встроенные вопросы · 25 секунд"}</small><button id="trial" aria-pressed="${s.trial}">${s.trial ? "Вернуть полный кооператив" : "Тестовый прогон"}</button>`
     : `<div class="settings"><b>${esc(s.title)} · ${s.total} вопр.</b>
 <div class="topics">${s.topics.map((t, i) => `<label><input type="checkbox" data-topic="${i}" ${s.selected.includes(t.name) ? "checked" : ""}>${esc(t.name)} · ${t.count}</label>`).join("")}</div>
 <div><label class="link">Загрузить Excel<input hidden type="file" id="file" accept=".xlsx"></label>
 <a href="/export">Скачать Excel</a></div>
 <select id="duration">${[15, 25, 40, 60].map((n) => `<option value="${n}" ${s.duration === n ? "selected" : ""}>${n} сек.</option>`).join("")}</select>
 <button id="trial" aria-pressed="${s.trial}">${s.trial ? "Вернуть обычную игру" : "Тестовый прогон"}</button>
</div>`
 }<button class="quiet" id="stop">Остановить сервер</button></section>
 <section class="paper"><h2>Вход в игру</h2><img id="qr" src="/qr?i=${network}" alt="QR">
 <b id="url">${nets[network].url}</b>
 <select id="net">${nets.map((n, i) => `<option value="${i}" ${i === network ? "selected" : ""}>${esc(n.name)}</option>`).join("")}</select>
 </section></div>`;
}
async function resize(file) {
  const img = await createImageBitmap(file);
  const c = document.createElement("canvas"),
    d = Math.min(img.width, img.height);
  c.width = c.height = 160;
  c.getContext("2d").drawImage(
    img,
    (img.width - d) / 2,
    (img.height - d) / 2,
    d,
    d,
    0,
    0,
    160,
    160,
  );
  img.close();
  return c.toDataURL("image/jpeg", 0.8);
}
function render(s) {
  const me = s.players?.find((p) => p.id === s.me) || (s.me && { id: s.me });
  if (!tv && !me)
    return s.phase === "lobby"
      ? join(s)
      : "<h2>Игра уже идёт</h2>Можно войти в следующую партию.";
  if (s.phase === "lobby")
    return tv
      ? lobby(s)
      : `<div class="welcome">${avatar(me)}<h2>${esc(me.name)}, ты в игре!</h2>
 <p>${s.coop ? "Кооператив · три боя" : "Викторина"} · Вопрос на телевизоре. Выбирай ответ здесь.</p><p>${s.coop ? "Каждый верный ответ наносит урон" : "100 за точность и до 30 за скорость"}</p>
 <div>${waitText(s)}</div><button id="ready">${me.ready ? "Отменить готовность" : "Готов!"}</button><button id="leave" class="quiet">Выйти</button></div>`;
  if (s.phase === "play") return play(s, me);
  return outcome(s, me);
}
function bind(s) {
  const on = (id, fn, event = "onclick") => {
    if ($(id)) $(id)[event] = fn;
  };
  on(
    "net",
    (e) => {
      network = +e.target.value;
      $("qr").src = "/qr?i=" + network;
      $("url").textContent = nets[network].url;
    },
    "onchange",
  );
  on(
    "file",
    (e) => {
      const f = e.target.files[0];

      if (f) act("import", {}, f);
      e.target.value = "";
    },
    "onchange",
  );
  on(
    "camera",
    async (e) => {
      if (!e.target.files[0]) return;
      try {
        if ($("enter")) $("enter").disabled = true;
        face = await resize(e.target.files[0]);
        $("preview").innerHTML = avatar({ icon, preview: true });
        $("cameraText").textContent = "📷 Переснять";
      } catch {
        warn("Не удалось открыть снимок. Попробуй ещё раз");
      } finally {
        if ($("enter")) $("enter").disabled = false;
        e.target.value = "";
      }
    },
    "onchange",
  );
  on(
    "join",
    (e) => {
      e.preventDefault();
      act("join", { name: $("name").value, icon, hat, face });
    },
    "onsubmit",
  );
  on("ready", () =>
    act("ready", { ready: !s.players.find((p) => p.id === s.me).ready }),
  );
  on("leave", () => act("leave"));
  for (const el of document.querySelectorAll("[data-topic],#duration"))
    el.onchange = () => {
      const topics = Array.from(
        document.querySelectorAll("[data-topic]:checked"),
        (x) => s.topics[+x.dataset.topic].name,
      );
      if (!topics.length) {
        el.checked = true;
        warn("Оставьте хотя бы одну тему");
        return;
      }
      act("settings", { seconds: +$("duration").value, topics });
    };
  on("normal", () => {
    if (s.coop) act("mode", { coop: false });
  });
  on("coop", () => {
    if (!s.coop) act("mode", { coop: true });
  });
  on("trial", () => act("trial", { enabled: !s.trial }));
  for (const bot of document.querySelectorAll(".bots button"))
    bot.onclick = () => bot.remove();
  on("stop", async () => {
    if (!confirm("Остановить сервер и удалить участников из памяти?")) return;
    try {
      await request("stop", {});
      $("root").textContent =
        "Игра остановлена. Для запуска откройте start.cmd.";
    } catch (e) {
      warn(e.message);
    }
  });
  puzzle(s);
  for (const el of document.querySelectorAll("[data-kind]"))
    el.onclick = () =>
      act("throw", {
        round: s.round,
        id: $("target")?.value,
        kind: el.dataset.kind,
      });
  for (const el of document.querySelectorAll("[data-choice]"))
    el.onclick = () =>
      act("answer", { choice: +el.dataset.choice, round: s.round });
  for (const el of document.querySelectorAll("[data-hat]"))
    el.onclick = () => {
      hat = +el.dataset.hat;
      $("preview").innerHTML = avatar({ icon, preview: true });
      document.querySelector(".chosen")?.classList.remove("chosen");
      el.classList.add("chosen");
    };
  for (const el of document.querySelectorAll("[data-icon]"))
    el.onclick = () => {
      icon = +el.dataset.icon;
      $("preview").innerHTML = avatar({ icon, preview: true });
      document.querySelector(".selected")?.classList.remove("selected");
      el.classList.add("selected");
    };
}
function draw(s) {
  const typed = $("name")?.value;
  const prior = $("target")?.value;
  $("root").innerHTML = render(s);
  if (prior && $("target")) $("target").value = prior;
  if ($("name") && typed !== undefined) $("name").value = typed;
  if ($("cameraText") && face) $("cameraText").textContent = "📷 Переснять";
  bind(s);
  if (s.phase === "play" && !s.block && s.answer === null && last === "") {
    for (const el of document.querySelectorAll("[data-choice]")) {
      el.disabled = true;
      setTimeout(() => (el.disabled = false), 350);
    }
  }
  clock();
}
let duration = 1,
  seq = 0,
  applied = 0;
function clock() {
  if (!$("time")) return;
  const left = Math.max(0, endAt - Date.now());
  $("time").textContent = Math.ceil(left / (slowed ? 2000 : 1000)) + " с";
  $("fill").style.width = Math.min(100, (left / duration) * 100) + "%";
}
async function refresh() {
  const n = ++seq;
  let received = false;
  try {
    if (tv && !nets.length) nets = await request("net");
    const s = await request(tv ? "state?tv" : "state");
    if (n < applied) return;
    applied = n;
    received = true;
    if (typeof headwear !== "function" || typeof s.coop !== "boolean") {
      $("status").textContent = "Версия игры изменилась";
      if (!$("reload")) {
        $("root").innerHTML =
          '<p>Обновите игру на этом устройстве.</p><button id="reload">Обновить</button>';
        $("reload").onclick = () => location.reload();
      }
      last = "";
      return;
    }
    $("status").textContent = ["play", "result"].includes(s.phase)
      ? (s.boss ? "Бой " + (s.coop ? s.boss.wave + 1 : 1) + " · " : "Вопрос ") +
        (s.index + 1) +
        " / " +
        s.total
      : s.phase === "winner"
        ? "Итоги"
        : s.phase === "end"
          ? "Финал"
          : "● В сети";
    if (s.left) {
      slowed = !!s.slow;
      endAt = Date.now() + s.left;
      duration = s.seconds * 1000;
      s.left = true;
    }
    if (tv) {
      try {
        window.quizAudio?.sync({ ...s });
      } catch (err) {
        console.error("Звук", err);
      }
    }
    const key = JSON.stringify(s);
    if (last !== key) {
      if (!last || JSON.parse(last).phase !== s.phase) window.scrollTo(0, 0);
      draw(s);
      last = key;
    }
  } catch (e) {
    if (n < applied) return;
    if (received) {
      $("status").textContent = "Ошибка экрана · обновите страницу";
      console.error(e);
    } else $("status").textContent = "Нет связи · повторяем";
  }
}
for (const asset of ["drone", "elves", "guards", "santa"]) {
  const img = new Image();
  img.fetchPriority = "low";
  img.src = "/" + asset + ".png";
}
setInterval(clock, 100);
setInterval(refresh, 450);
refresh();
