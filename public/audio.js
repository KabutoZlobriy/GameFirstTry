// The TV owns all audio. Spoken text is composed at runtime from local game events.
if (location.pathname === "/tv") {
  const panel = document.getElementById("soundPanel");
  panel.hidden = false;
  panel.innerHTML =
    '<button id="soundToggle">🔊 Включить звук</button><button id="talkToggle" hidden>Голос</button><label id="volumeLabel" hidden>Музыка<input id="volume" aria-label="Громкость музыки" type="range" min="0" max="60" value="22"></label>';
  const toggle = document.getElementById("soundToggle"),
    voice = document.getElementById("talkToggle"),
    volume = document.getElementById("volume");
  const synth = window.speechSynthesis;
  const music = new Audio("/battle.wav");
  music.loop = true;
  music.preload = "none";
  let enabled = false,
    talk = true,
    ctx,
    prev,
    current,
    utterance,
    optionsTimer,
    lastSecond;
  const attacks = {
    film: "Стоп-кадр",
    web: "Паутина",
    clones: "Рой роботов",
    snow: "Снежок",
    bells: "Куранты",
    gift: "Всем по сто очков",
    divide: "Деление очков",
    history: "Два вопроса",
    half: "Подсказка",
    blur: "Сокрушительный удар",
    illusion: "Иллюзия",
    slow: "Замедление времени",
    stars: "Звездопад",
  };
  function levels() {
    music.volume = (Number(volume.value) / 100) * (utterance ? 0.32 : 1);
  }
  volume.oninput = levels;
  function background() {
    const battle = enabled && current?.boss && current.phase !== "end";
    levels();
    if (!battle) music.pause();
    else if (music.paused)
      music.play().catch((e) => {
        if (e.name !== "AbortError")
          document.getElementById("volumeLabel").title = "Музыка недоступна";
      });
  }
  function cue(type) {
    if (!ctx || ctx.state !== "running" || !enabled) return;
    const fx = {
      attack: [620, 95, 0.24],
      hit: [160, 38, 0.22],
      join: [590, 900, 0.15],
      win: [480, 1450, 0.52],
      fail: [300, 130, 0.26],
      tick: [820, 760, 0.07],
      start: [220, 710, 0.25],
    };
    const [start, end, length] = fx[type];
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      now = ctx.currentTime;
    osc.type = type === "hit" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(start, now);
    osc.frequency.exponentialRampToValueAtTime(end, now + length);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.1, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + length);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(now + length);
  }
  function silence() {
    synth?.cancel();
    utterance = null;
    levels();
  }
  function speak(text, append = false) {
    if (!enabled || !talk || !text || !synth) return;
    if (!append) silence();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ru-RU";
    u.rate = 1.22;
    const russian = synth
      .getVoices()
      .find((v) => v.localService && /^ru/i.test(v.lang));
    if (russian) u.voice = russian;
    else if (synth.getVoices().length) {
      voice.title = "Установите локальный русский голос";
      voice.textContent = "Нет голоса";
      return;
    }
    utterance = u;
    levels();
    u.onend = u.onerror = (e) => {
      if (e.error && !["canceled", "interrupted"].includes(e.error))
        voice.title = "Проверьте русский голос Windows";
      if (utterance === u) {
        utterance = null;
        levels();
      }
    };
    synth.speak(u);
  }
  function attackLine(source, kind, name) {
    return source + ". " + attacks[kind] + (name ? ". Цель — " + name : "");
  }
  function describe(s, p) {
    const a = p.attack,
      target = s.players.find((x) => x.id === a.id);
    return attackLine(p.name, a.kind, target?.name);
  }
  function announce(s) {
    if (s.phase === "lobby")
      return speak(
        s.left ? "Все готовы. Начинаем!" : "Звук включён. Ждём игроков.",
      );
    if (s.phase === "ambush") {
      cue("attack");
      return speak(s.boss.name + "!");
    }
    if (s.phase === "play") {
      cue("start");
      speak((s.boss ? "" : s.topic + ". ") + s.question.text);
      optionsTimer = setTimeout(
        () => {
          if (
            enabled &&
            talk &&
            current?.phase === "play" &&
            current.round === s.round &&
            current.left > 4500
          )
            speak(
              s.options
                .map((x, i) => ["А", "Бэ", "Вэ", "Гэ", "Дэ"][i] + ". " + x)
                .join(". "),
              true,
            );
        },
        s.boss ? 3300 : 250,
      );
    }
    if (s.phase === "attacks") {
      cue("attack");
      return speak(
        s.players
          .filter((p) => p.attack)
          .map((p) => describe(s, p))
          .join(". "),
      );
    }
    if (s.phase === "result") {
      cue(
        s.boss
          ? s.boss.hp === 0
            ? "win"
            : s.boss.damage
              ? "hit"
              : "fail"
          : "join",
      );
      let report = s.boss
        ? s.boss.hp === 0
          ? "Противник побеждён!"
          : s.boss.damage
            ? "Урон — " + s.boss.damage + "."
            : "Без урона."
        : "";
      return speak(
        report +
          " Правильный ответ. " +
          s.correct +
          ". " +
          (!s.boss && s.note ? s.note : ""),
      );
    }
    if (s.phase === "winner" || s.phase === "end") {
      cue("win");
      return speak(
        s.phase === "end"
          ? "Командная победа!"
          : "Победа в викторине! " +
              s.players
                .filter((p) => p.score === s.players[0].score)
                .map((p) => p.name)
                .join(", "),
      );
    }
  }
  function update(s) {
    current = s;
    if (!enabled) return;
    const changed = !prev || prev.phase !== s.phase || prev.round !== s.round;
    if (changed) {
      clearTimeout(optionsTimer);
      lastSecond = null;
      background();
      announce(s);
    } else if (s.phase === "lobby") {
      const fresh = s.players.filter(
        (p) => !prev.players.some((x) => x.id === p.id),
      );
      if (s.left && !prev.left) speak("Все готовы. Начинаем!");
      else if (fresh.length) {
        cue("join");
        speak("В игре " + fresh.map((x) => x.name).join(", "));
      }
    }
    if (s.hits?.length) {
      const newHits = s.hits.slice(changed ? 0 : prev.hits?.length || 0);
      if (newHits.length) {
        cue("attack");
        speak(
          newHits
            .map((x) => attackLine(s.boss.name, x.kind, x.name))
            .join(". "),
          true,
        );
      }
    }
    if (s.phase === "play") {
      const t = Math.ceil(s.left / (s.slow ? 2000 : 1000));
      if (t <= 3 && t !== lastSecond) cue("tick");
      lastSecond = t;
    }
    prev = s;
  }
  toggle.onclick = () => {
    enabled = !enabled;
    toggle.textContent = enabled ? "🔊 Звук включён" : "🔇 Включить звук";
    toggle.setAttribute("aria-pressed", enabled);
    voice.hidden = !enabled;
    document.getElementById("volumeLabel").hidden = !enabled;
    if (!enabled) {
      clearTimeout(optionsTimer);
      silence();
      music.pause();
      return;
    }
    ctx ??= new AudioContext();
    ctx.resume();
    if (!current?.boss) {
      music.preload = "auto";
      music.load();
    }
    prev = null;
    if (current) update(current);
  };
  voice.onclick = () => {
    talk = !talk;
    voice.textContent = talk ? "Голос" : "Без голоса";
    if (!talk) silence();
    else speak("Озвучка включена");
  };
  window.quizAudio = { sync: update };
}
