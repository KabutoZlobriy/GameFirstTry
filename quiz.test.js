const test = require("node:test");
const assert = require("node:assert/strict");
const Game = require("./game");
const { excel, importPack, demo } = require("./questions");
const create = require("./server");

test("Excel round trip and invalid answers", async () => {
  assert.deepEqual(await importPack(await excel(demo)), demo);
  await assert.rejects(
    importPack(await excel([{ ...demo[0], correct: 5 }])),
    /Строка 2/,
  );
});
function enter(g, n) {
  for (let i = 0; i < n; i++)
    g.act("join", { name: "Игрок " + i, icon: i % 15 }, null, 0);
  for (const p of g.players) g.act("ready", { ready: true }, p, 0);
}
test("minimum 3, no manual controls, cancellable ready countdown", () => {
  const g = new Game();
  enter(g, 2);
  g.tick(7000);
  assert.equal(g.phase, "lobby");
  for (const action of ["start", "reset", "next", "reveal", "remove"])
    assert.throws(() => g.act(action, {}, null, 7000));
  g.act("join", { name: "C", icon: 2 }, null, 7000);
  const c = g.players[2];
  g.act("ready", { ready: true }, c, 7000);
  g.act("leave", {}, c, 8500);
  g.tick(15000);
  assert.equal(g.phase, "lobby");
});
test("exclusive colors and attack preview", () => {
  const g = after("Новый год");
  const [a, b, c] = g.players;
  assert.throws(() => g.act("throw", { round: 1, kind: "illusion" }, b, 31001));
  for (const [p, kind] of [
    [b, "snow"],
    [c, "bells"],
  ])
    g.act("throw", { round: 1, kind, id: a.id }, p, 31002);
  g.tick(41000);
  assert.equal(g.phase, "attacks");
  assert.equal(
    g.state(a, false, 41001).players.filter((x) => x.attack).length,
    2,
  );
  g.tick(g.deadline);
  assert.equal(a.block, "bells");
  const h = new Game();
  h.act("join", { name: "А", icon: 14, hat: 14 }, null, 0);
  assert.throws(() => h.act("join", { name: "Б", icon: 14 }, null, 1), /цвет/);
  h.act("leave", {}, h.players[0], 2);
  h.act("join", { name: "Б", icon: 14 }, null, 3);
});
test("15 HTTP clients, 15 rounds and final scores", async (t) => {
  const game = new Game();
  const server = create(game).listen(0, "127.0.0.1");
  await require("node:events").once(server, "listening");
  t.after(() => server.close());
  const call = (route, data, token = "") =>
    new Promise((resolve, reject) => {
      const req = require("node:http").request(
        {
          hostname: "127.0.0.1",
          port: server.address().port,
          path: "/" + route,
          method: data ? "POST" : "GET",
          headers: {
            host: "127.0.0.1:3030",
            origin: "http://127.0.0.1:3030",
            "x-quiz": "1",
            "x-player": token,
          },
        },
        (r) => {
          let text = "";
          r.setEncoding("utf8");
          r.on("data", (v) => (text += v));
          r.on("end", () =>
            r.statusCode === 200
              ? resolve(JSON.parse(text))
              : reject(Error(text)),
          );
        },
      );
      req.on("error", reject);
      req.end(data ? JSON.stringify(data) : undefined);
    });
  await call("mode", { coop: true });
  await assert.rejects(call("import", {}), /Нет доступа/);
  await assert.rejects(call("export"), /Нет доступа/);
  await call("mode", { coop: false });
  const players = await Promise.all(
    Array.from({ length: 15 }, (_, i) =>
      call("join", { name: "Игрок " + i, icon: i % 15 }),
    ),
  );
  await assert.rejects(call("join", { name: "Лишний", icon: 0 }), /15/);
  await Promise.all(
    players.map(({ token }) => call("ready", { ready: true }, token)),
  );
  game.tick(game.deadline);
  const main = demo.filter((x) => !x.boss);
  for (const q of [...new Set(main.map((x) => x.topic))].flatMap((t) =>
    main.filter((q) => q.topic === t),
  )) {
    const host = await call("state?tv");
    assert.equal(host.question.text, q.text);
    assert.deepEqual(host.options, q.options);
    assert.equal(host.correctAt, undefined);
    await Promise.all(
      players.map(async ({ token }, i) => {
        const p = await call("state", null, token);
        assert.deepEqual(p.options, q.options);
        assert.equal(p.correct, undefined);
        await call(
          "answer",
          { round: p.round, choice: i ? (q.correct + 1) % 4 : q.correct },
          token,
        );
      }),
    );
    const result = await call("state?tv");
    assert.equal(result.correct, q.options[q.correct]);
    assert.equal(result.correctAt, q.correct);
    game.tick(game.deadline);
  }
  const final = await call("state?tv");
  assert.equal(final.phase, "winner");
  assert.equal(final.players.length, 15);
  assert.ok(final.players[0].score >= 1000);
  assert.equal(final.players[1].score, 0);
  game.tick(game.deadline);
  assert.equal(game.phase, "lobby");
  assert.equal(game.boss, null);
});

test("all three battles require correct answers after timeouts", () => {
  for (const win of [true, false]) {
    const g = new Game();
    g.pack = [];
    g.act("mode", { coop: true }, null, 0);
    enter(g, 3);
    g.tick(6000);
    const seen = new Set();
    const played = [];
    let misses = 0;
    for (let n = 0; n < 40 && g.phase !== "end"; n++) {
      const now = g.deadline;
      if (g.phase === "play") played.push(g.question);
      if (g.phase === "result" && !g.boss.damage) {
        assert.equal(g.boss.hp, g.boss.previous);
        misses++;
      }
      if (g.phase === "ambush") seen.add(g.boss.name);
      if (g.phase === "play" && (win || misses >= 4)) {
        g.tick(now - 1000);
        for (const p of g.players) {
          if (p.block)
            g.act("clear", { kind: p.block, round: g.round }, p, now - 900);
          g.act(
            "answer",
            { choice: g.question.correct, round: g.round },
            p,
            now - 800,
          );
        }
      } else g.tick(now);
    }
    assert.equal(g.phase, "end");
    assert.deepEqual([...seen], ["Армия эльфов", "Ледяные стражи", "Санта"]);
    assert.equal(g.boss.hp, 0);
    assert.equal(misses, win ? 0 : 4);
    assert.equal(new Set(played).size, played.length);
    const blocks = played.filter((q, i) => q.topic !== played[i - 1]?.topic);
    assert.equal(new Set(blocks.map((q) => q.topic)).size, blocks.length);
  }
});
test("trial mode allows 1 or 15, exactly one question before Santa", () => {
  for (const n of [1, 15]) {
    const g = new Game();
    g.act("trial", { enabled: true }, null, 0);
    enter(g, n);
    g.tick(6000);
    assert.equal(g.deck.length, 1);
    for (const phase of ["result", "winner", "ambush", "play"]) {
      g.tick(g.deadline);
      assert.equal(g.phase, phase);
    }
    assert.ok(g.boss);
  }
});
function after(topic) {
  const g = new Game();
  g.pack = [{ ...demo[0], topic: "Вводная" }, { ...demo[1], topic }, demo[2]];
  g.topics.push("Вводная");
  enter(g, 3);
  g.tick(6000);
  g.act("answer", { choice: 1, round: 1 }, g.players[0], 6000);
  g.tick(31000);
  return g;
}
test("gifts and division apply once, slow doubles time", () => {
  const g = after("Новый год");
  for (const p of g.players)
    g.act("throw", { round: 1, kind: "gift" }, p, 31001);
  assert.deepEqual(
    g.players.map((p) => p.score),
    [230, 100, 100],
  );
  const d = after("Математика");
  d.act("throw", { round: 1, kind: "divide" }, d.players[1], 31001);
  assert.ok(d.players.every((p) => p.score === 130 / 3));
  const t = after("Видеоигры");
  t.act("throw", { round: 1, kind: "slow" }, t.players[0], 31001);
  t.tick(41000);
  t.tick(t.deadline);
  assert.equal(t.deadline, 96000);
  t.act(
    "answer",
    { choice: t.question.correct, round: 2 },
    t.players[0],
    71000,
  );
  assert.equal(t.players[0].speed, 15);
});
test("visual and option modifiers combine without losing the right answer", () => {
  for (const kind of ["web", "blur", "clones"]) {
    const g = after("Марвел"),
      [a, b, c] = g.players;
    g.act("throw", { round: 1, kind: "half" }, a, 31001);
    g.act("throw", { round: 1, kind: "illusion" }, b, 31002);
    g.act("throw", { round: 1, kind, id: a.id }, c, 31003);
    g.tick(41000);
    g.tick(g.deadline);
    const tv = g.state(null, true, 50001);
    for (const p of g.players) {
      const s = g.state(p, false, 50001);
      assert.deepEqual(
        s.letters.map((i) => tv.options[i]),
        s.options,
      );
    }
    assert.deepEqual(
      g.players.map((p) => p.choices.length),
      [3, 4, 5],
    );
    assert.equal(a.visual, kind);
    assert.ok(a.choices.some((x) => x.index === g.question.correct));
    assert.ok(c.choices.some((x) => x.text === g.question.fake));
    g.act("answer", { choice: 4, round: 2 }, c, 50001);
    g.tick(g.deadline);
    assert.equal(c.score, 0);
  }
});

test("solo co-op trial retries on wrong answers without removing HP", () => {
  const g = new Game();
  g.act("mode", { coop: true }, null, 0);
  g.act("trial", { enabled: true }, null, 0);
  enter(g, 1);
  g.tick(3000);
  for (let i = 0; i < 3; i++) {
    assert.equal(g.phase, "ambush");
    assert.equal(g.boss.wave, i);
    g.tick(g.deadline);
    assert.equal(g.duration, 10);
    assert.equal(g.deck.length, 1);
    g.tick(g.deadline);
    assert.equal(g.phase, "result");
    assert.equal(g.boss.hp, 1);
    g.tick(g.deadline);
    g.tick(g.deadline - 1000);
    const p = g.players[0];
    assert.equal(g.state(null, true, g.deadline - 1000).hits.length, 1);
    if (p.block)
      g.act("clear", { kind: p.block, round: g.round }, p, g.deadline - 950);
    g.act(
      "answer",
      { choice: (g.question.correct + 1) % 4, round: g.round },
      p,
      g.deadline - 900,
    );
    assert.equal(g.boss.hp, 1);
    g.tick(g.deadline);
    g.tick(g.deadline - 1000);
    if (p.block)
      g.act("clear", { kind: p.block, round: g.round }, p, g.deadline - 950);
    g.act(
      "answer",
      { choice: g.question.correct, round: g.round },
      p,
      g.deadline - 900,
    );
    assert.equal(g.boss.hp, 0);
    g.tick(g.deadline);
  }
  assert.equal(g.phase, "end");
  g.tick(g.deadline);
  assert.equal(g.trial, false);
});

test("Santa never takes damage for incorrect choices, even after the initial deck", () => {
  const g = new Game();
  g.act("trial", { enabled: true }, null, 0);
  enter(g, 1);
  g.tick(6000);
  for (let i = 0; i < 4; i++) g.tick(g.deadline);
  const hp = g.boss.hp,
    p = g.players[0];
  for (let i = 0; i < 12; i++) {
    const now = g.deadline - 1000;
    g.tick(now);
    if (p.block) g.act("clear", { kind: p.block, round: g.round }, p, now);
    g.act(
      "answer",
      { round: g.round, choice: (g.question.correct + 1) % 4 },
      p,
      now,
    );
    assert.equal(g.boss.damage, 0);
    assert.equal(g.boss.hp, hp);
    g.tick(g.deadline);
    assert.equal(g.phase, "play");
  }
});
