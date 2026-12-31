const { randomUUID } = require("node:crypto");
const { demo } = require("./questions");
function check(ok, msg = "Действие уже недоступно") {
  if (!ok) throw Error(msg);
}
const effects = new Map([
  ["новый год", ["snow", "gift", "bells"]],
  ["математика", ["divide"]],
  ["марвел", ["web", "half", "blur", "illusion", "clones"]],
  ["фильмы", ["film"]],
  ["видеоигры", ["slow"]],
  ["история", ["history"]],
  ["мультики", ["stars"]],
]);
const globalSkills = ["gift", "divide", "slow", "half", "illusion"];
const all = [...effects.values()]
  .flat()
  .filter((k) => !globalSkills.includes(k));
const waves = [
  { name: "Армия эльфов", count: 3, ratio: 0.5, skills: ["snow", "stars"] },
  {
    name: "Ледяные стражи",
    count: 4,
    ratio: 0.65,
    skills: ["web", "blur", "bells"],
  },
  { name: "Санта", count: 5, ratio: 0.8, skills: all },
];
function topicSkills(q) {
  return (
    effects.get(
      q?.topic
        .toLowerCase()
        .replace(/^[^а-яёa-z]+/u, "")
        .replace(/^marvel$/, "марвел"),
    ) || ["snow", "bells"]
  );
}
function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
function grouped(questions) {
  const groups = new Map();
  for (const q of questions) {
    const key = q.topic.trim().toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(q);
  }
  return [...groups.values()].flat();
}
class Game {
  constructor() {
    this.pack = demo;
    this.title = "Зимняя разминка";
    this.players = [];
    this.coop = false;
    this.round = 0;
    this.configure(demo, this.title);
    this.reset();
  }
  configure(pack, title) {
    this.pack = pack;
    this.title = title;
    this.topics = [...new Set(pack.filter((q) => !q.boss).map((q) => q.topic))];
    this.seconds = 25;
  }
  get kinds() {
    return topicSkills(this.deck[this.index + 1]);
  }
  reset() {
    this.wave = -1;
    this.bag = [];
    this.trial = false;
    this.phase = "lobby";
    this.index = -1;
    this.boss = null;
    this.gift = false;
    this.snow = true;
    this.deadline = 0;
    for (const p of this.players)
      Object.assign(p, {
        ready: false,
        score: 0,
        answer: null,
        bonus: 0,
        attack: null,
        block: null,
      });
  }
  ranking() {
    return [...this.players].sort((a, b) => b.score - a.score);
  }
  get question() {
    return this.deck[this.index];
  }
  stage(phase, now, seconds) {
    this.phase = phase;
    this.duration = seconds;
    this.deadline = now + seconds * 1000;
  }
  get minimum() {
    return this.trial ? 1 : 3;
  }
  prepare(p, kind) {
    if (["web", "blur", "clones"].includes(kind)) p.visual = kind;
    else if (kind === "illusion") {
      const fake =
        this.question.fake ||
        [
          "Нет верного варианта",
          "Ни один из этих ответов",
          "Верного ответа здесь нет",
          "Все варианты ошибочны",
          "Ничего из перечисленного",
        ].find((t) => !this.question.options.includes(t));
      if (topicSkills(this.question).includes("illusion"))
        p.choices.splice(this.fakePosition, 0, { text: fake, index: 4 });
    } else p.block = kind;
  }
  start(now) {
    check(
      this.phase === "lobby" &&
        this.players.length >= this.minimum &&
        this.players.every((p) => p.ready),
    );
    if (this.coop) {
      this.reserve = grouped(shuffle([...demo]));
      this.beginWave(0, now);
      return;
    }
    const pool = this.pack.filter((q) => this.topics.includes(q.topic));
    this.deck = grouped(pool.filter((q) => !q.boss));
    const special = pool.filter((q) => q.boss);
    this.finale = grouped(
      shuffle(special.length ? special : [...this.deck]),
    ).slice(0, 5);
    if (this.trial) this.deck = shuffle(this.deck).slice(0, 1);
    this.reserve = [];
    this.next(now);
  }
  beginWave(i, now) {
    this.wave = i;
    const wave = waves[i];
    const count = this.trial ? 1 : wave.count;
    if (this.coop && this.reserve.length < count)
      this.reserve.push(...grouped(shuffle([...demo])));
    this.deck = this.coop ? this.reserve.splice(0, count) : [...this.finale];
    this.index = -1;
    const max = Math.ceil(this.deck.length * this.players.length * wave.ratio);
    this.bag = [];
    this.boss = { name: wave.name, wave: i, max, hp: max, damage: 0 };
    this.stage("ambush", now, this.coop && this.trial ? 1.8 : 3);
  }
  next(now) {
    if (this.boss?.hp === 0 && this.coop && this.wave < 2) {
      this.beginWave(this.wave + 1, now);
      return;
    }
    if (this.index + 1 === this.deck.length || this.boss?.hp === 0) {
      this.stage(
        this.boss ? "end" : "winner",
        now,
        this.boss || !this.trial ? 18 : 5,
      );
      return;
    }
    this.index++;
    if (this.boss) {
      this.boss.damage = 0;
      this.hits = [];
    }
    this.fakePosition = Math.floor(Math.random() * 5);
    this.round++;
    this.gift = false;
    this.divided = false;
    this.slow = this.players.some((p) => p.attack?.kind === "slow");
    this.stage(
      "play",
      now,
      (this.coop ? (this.trial ? 10 : 25) : this.seconds) * (this.slow ? 2 : 1),
    );
    for (const p of this.players) {
      const incoming = this.players.filter((x) => x.attack?.id === p.id);
      p.block = null;
      p.visual = null;
      p.choices = this.question.options.map((text, index) => ({ text, index }));
      if (this.players.some((x) => x !== p && x.attack?.kind === "illusion"))
        this.prepare(p, "illusion");
      if (p.attack?.kind === "half") {
        const wrong = shuffle(
          p.choices.filter((c) => c.index !== this.question.correct),
        ).slice(0, 2);
        p.choices = p.choices.filter((c) => !wrong.includes(c));
      }
      if (incoming.length)
        this.prepare(
          p,
          incoming.some((x) => x.attack.kind === "bells")
            ? "bells"
            : incoming[0].attack.kind,
        );
      p.strike = null;
      if (this.boss) {
        if (!this.bag.length) this.bag = shuffle([...waves[this.wave].skills]);
        p.strike = {
          kind: this.bag.pop(),
          at:
            now +
            (Math.random() < 0.35 ? 0 : 600 + Math.floor(Math.random() * 2300)),
        };
      }
      p.answer = null;
      p.bonus = 0;
    }
    for (const p of this.players) p.attack = null;
  }
  reveal(now) {
    this.stage(
      "result",
      now,
      this.boss ? (this.coop && this.trial ? 4 : 6) : 10,
    );
    this.gift = false;
    if (this.boss) this.boss.damage = 0;
    for (const p of this.players) {
      const right = p.answer === this.question.correct;
      if (this.boss) {
        if (right) this.boss.damage++;
      } else {
        p.bonus = right ? 100 + p.speed : 0;
        p.score += p.bonus;
      }
    }
    if (this.boss) {
      const boss = this.boss;
      boss.previous = boss.hp;
      boss.hp = Math.max(0, boss.hp - boss.damage);
      if (boss.hp > 0 && this.index + 1 === this.deck.length) {
        // Keep offering questions without changing health on a miss.
        boss.extra = true;
        if (!this.reserve.length) {
          const pool = this.coop ? demo : this.finale;
          this.reserve = grouped(shuffle([...pool]));
          if (this.reserve.length > 1 && this.reserve[0] === this.question)
            this.reserve.push(this.reserve.shift());
        }
        if (this.deck.length >= 200) {
          this.deck = this.deck.slice(-1);
          this.index = 0;
        }
        this.deck.push(this.reserve.shift());
      }
    }
  }
  tick(now = Date.now()) {
    if (this.phase === "lobby") {
      this.players = this.players.filter((p) => now - p.seen < 20000);
      if (
        this.players.length < this.minimum ||
        !this.players.every((p) => p.ready)
      ) {
        this.deadline = 0;
        return;
      }
      if (!this.deadline)
        this.stage("lobby", now, this.coop && this.trial ? 3 : 6);
      if (now >= this.deadline) this.start(now);
      return;
    }
    if (this.phase === "play" && this.boss)
      for (const p of this.players) {
        if (p.strike && p.answer === null && now >= p.strike.at) {
          this.hits.push({ name: p.name, kind: p.strike.kind });
          this.prepare(p, p.strike.kind);
          p.strike = null;
        }
      }
    if (now < this.deadline) return;
    if (this.phase === "result" && this.players.some((p) => p.attack)) {
      this.stage(
        "attacks",
        now,
        Math.min(
          25,
          Math.max(5, 3 * this.players.filter((p) => p.attack).length),
        ),
      );
      return;
    }
    if (this.phase === "end" || (this.phase === "winner" && !this.trial)) {
      for (const p of this.players) p.seen = now;
      this.reset();
      return;
    }
    if (this.phase === "winner") {
      this.beginWave(2, now);
      return;
    }
    if (this.phase === "play") this.reveal(now);
    else if (["result", "ambush", "attacks"].includes(this.phase))
      this.next(now);
  }
  canThrow(p) {
    return !!(
      p &&
      this.phase === "result" &&
      this.snow &&
      !this.boss &&
      !p.attack &&
      this.players.length >= 3 &&
      this.index + 1 < this.deck.length
    );
  }
  act(action, b, p, now = Date.now()) {
    this.tick(now);
    const lobby = this.phase === "lobby";
    switch (action) {
      case "join": {
        check(lobby, "Дождитесь следующей игры");
        check(!p, "Вы уже в игре");
        const name = String(b.name ?? "").trim();
        check(name && name.length <= 18, "Введите имя до 18 символов");
        check(
          !this.players.some(
            (x) => x.name.toLowerCase() === name.toLowerCase(),
          ),
          "Имя занято",
        );
        check(this.players.length < 15, "Все 15 мест заняты");
        check(Number.isInteger(b.icon) && b.icon >= 0 && b.icon < 15);
        check(
          !b.face ||
            (typeof b.face === "string" &&
              /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{1,95000}$/.test(b.face)),
        );
        check(
          !this.players.some((x) => x.icon === b.icon),
          "Этот цвет уже занят. Выберите другой",
        );
        check(
          Number.isInteger(b.hat ?? 0) &&
            (b.hat ?? 0) >= 0 &&
            (b.hat ?? 0) < 15,
        );
        this.deadline = 0;
        const token = randomUUID();
        this.players.push({
          token,
          ready: false,
          seen: now,
          id: randomUUID(),
          name,
          icon: b.icon,
          hat: b.hat ?? 0,
          face: b.face || "",
          score: 0,
          attack: null,
          bonus: 0,
          answer: null,
        });
        return { token };
      }
      case "mode":
        check(lobby && typeof b.coop === "boolean");
        this.coop = b.coop;
        this.reset();
        break;
      case "trial":
        check(
          lobby && (b.enabled || this.players.length <= 15),
          "Для обычной игры оставьте до 15 игроков",
        );
        this.trial = !!b.enabled;
        this.deadline = 0;
        this.tick(now);
        break;
      case "settings":
        check(
          lobby &&
            !this.coop &&
            [15, 25, 40, 60].includes(b.seconds) &&
            Array.isArray(b.topics),
        );
        check(
          this.pack.some((q) => !q.boss && b.topics.includes(q.topic)),
          "Оставьте хотя бы одну тему",
        );
        this.seconds = b.seconds;
        this.topics = b.topics;
        break;
      case "ready":
        check(lobby && p && this.players.includes(p));
        p.ready = !!b.ready;
        p.seen = now;
        this.tick(now);
        break;
      case "leave":
        check(lobby && p);
        this.players = this.players.filter((x) => x !== p);
        this.deadline = 0;
        break;
      case "clear":
        check(
          this.phase === "play" &&
            p &&
            p.block === b.kind &&
            b.round === this.round,
        );
        p.block = null;
        break;
      case "answer":
        check(
          this.phase === "play" &&
            p &&
            p.answer === null &&
            b.round === this.round,
        );
        check(
          p.choices.some((c) => c.index === b.choice),
          "Варианты изменились",
        );
        check(!p.block, "Сначала снимите помеху");
        p.answer = b.choice;
        p.speed = Math.round(
          (30 * (this.deadline - now)) / (1000 * this.duration),
        );
        if (this.players.every((x) => x.answer !== null)) this.reveal(now);
        break;
      case "throw": {
        check(
          this.canThrow(p) && b.round === this.round,
          "Бросок уже сделан или время истекло",
        );
        check(this.kinds.includes(b.kind));
        const target = globalSkills.includes(b.kind)
          ? null
          : this.players.find((x) => x.id === b.id && x !== p);
        check(target !== undefined, "Выберите соперника");
        p.attack = { id: target?.id, kind: b.kind };
        if (b.kind === "gift" && !this.gift) {
          this.gift = true;
          for (const x of this.players) x.score += 100;
        }
        if (b.kind === "divide" && !this.divided) {
          this.divided = true;
          const mean =
            this.players.reduce((sum, x) => sum + x.score, 0) /
            this.players.length;
          for (const x of this.players) x.score = mean;
        }
        break;
      }
      default:
        throw Error("Неизвестная команда");
    }
  }
  state(p, host, now = Date.now()) {
    this.tick(now);
    if (p && !this.players.includes(p)) p = null;
    if (p) p.seen = now;
    const { phase, round, index, title, snow, boss } = this;
    const s = { phase, round, index, title, snow, me: p?.id };
    s.coop = this.coop;
    s.trial = this.trial;
    if (phase === "attacks") s.nextTopic = this.deck[this.index + 1].topic;
    if (phase === "lobby") s.taken = this.players.map((x) => x.icon);
    if (!host && !p) return s;
    if (phase === "lobby") {
      const main = this.pack.filter((q) => !q.boss);
      s.total = main.length;
      s.selected = this.topics;
      s.duration = this.seconds;
      if (this.deadline) {
        s.left = this.deadline - now;
        s.seconds = this.duration;
      }
      s.topics = [...new Set(main.map((q) => q.topic))].map((name) => ({
        name,
        count: main.filter((q) => q.topic === name).length,
      }));
    } else {
      s.total = this.deck.length;
      s.boss = boss;
      s.topic = this.question?.topic;
      if (!["winner", "ambush"].includes(phase)) {
        s.left = this.deadline - now;
        s.seconds = this.duration;
      }
    }
    s.players = this.ranking().map((x) => ({
      id: x.id,
      ready: x.ready,
      name: x.name,
      icon: x.icon,
      hat: x.hat,
      photo: !!x.face,
      score: x.score,
      done: x.answer != null,
      bonus: x.bonus,
      right: phase === "result" && x.answer === this.question.correct,
      attack: phase === "attacks" ? x.attack : undefined,
    }));
    if (host && ["play", "result"].includes(phase)) {
      s.question = { text: this.question.text, photo: !!this.question.photo };
      const extra = this.players
        .flatMap((x) => x.choices)
        .find((c) => c.index === 4);
      s.options = [...this.question.options];
      if (extra) s.options.splice(this.fakePosition, 0, extra.text);
      if (phase === "result")
        s.correctAt = s.options.indexOf(
          this.question.options[this.question.correct],
        );
    }
    if (phase === "play") {
      s.slow = this.slow;
      if (host && boss) s.hits = this.hits;

      if (p) {
        delete s.players;
        Object.assign(s, {
          options: p.choices.map((c) => c.text),
          indices: p.choices.map((c) => c.index),
          letters: p.choices.map((c) =>
            c.index === 4
              ? this.fakePosition
              : c.index +
                Number(
                  this.players.some((x) =>
                    x.choices.some((item) => item.index === 4),
                  ) && c.index >= this.fakePosition,
                ),
          ),
          visual: p.visual,
          answer:
            p.answer === null
              ? null
              : p.choices.findIndex((c) => c.index === p.answer),
          block: p.block,
        });
      }
    }
    if (phase === "result")
      Object.assign(s, {
        correct: this.question.options[this.question.correct],
        note: this.question.note,
        kinds: this.kinds,
        nextTopic: this.deck[this.index + 1]?.topic,
        gift: this.gift,
        divided: this.divided,
        slowNext: this.players.some((x) => x.attack?.kind === "slow"),
        canThrow: this.canThrow(p),
        attack: p?.attack,
        right: p?.answer === this.question.correct,
      });
    return s;
  }
}
module.exports = Game;
