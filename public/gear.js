const hatNames = [
  "Серый кот",
  "Рыжий кот",
  "Белый кот",
  "Летающие мозги",
  "Новогодняя шапка",
  "Корона",
  "Цилиндр",
  "Рога оленя",
  "Волшебник",
  "Нимб",
  "Ушанка",
  "Пират",
  "Антенны",
  "Викинг",
  "Праздничный колпак",
];
function headwear(i) {
  const fur = ["#98a4b8", "#f89b42", "#fffaf3"][i];
  const art = [
    ...Array(3).fill(
      `<path fill="${fur}" d="M14 44Q3 35 14 23L13 5 32 15Q50 9 68 15L87 5 86 23Q97 35 86 44Z"/><path fill="#fa9a9e" stroke="none" d="M17 11L19 23 27 17M83 11L81 23 73 17"/><path d="M27 29q5-6 10 0M63 29q5-6 10 0M44 34q3 4 6 0 3 4 6 0" fill="none"/><path fill="${fur}" d="M22 40q9-8 16 0v7H22zM62 40q9-8 16 0v7H62z"/>`,
    ),
    '<path fill="white" d="M39 30L3 10Q4 33 32 33M60 30L97 10Q96 33 68 33"/><path fill="#ff91b8" d="M50 8Q37 0 30 12Q18 14 24 26Q25 37 50 32Q75 37 76 26Q82 14 70 12Q63 0 50 8Z"/><path fill="none" d="M50 9v22M39 13q6 8-7 8M61 13q-6 8 7 8M41 25l-4 6M59 25l4 6"/>',
    '<path fill="#ed4548" d="M12 38Q25-20 87 20L87 30 70 23 86 38Z"/><g fill="white"><rect x="7" y="33" width="82" height="13" rx="6"/><circle cx="89" cy="27" r="9"/></g>',
    '<path fill="#ffcc37" d="M16 45L7 9 32 24 50 3 68 24 93 9 84 45Z"/><path fill="#ed5360" d="M50 20l7 9-7 9-7-9z"/>',
    '<path fill="#364262" d="M24 39L20 4H80L76 39Z"/><path stroke="#e36569" stroke-width="8" d="M26 30H74"/><rect x="8" y="37" width="84" height="8" rx="4" fill="#121c35"/>',
    '<path stroke="#d59452" stroke-width="8" fill="none" d="M35 44L14 18V5M14 22L5 16M28 34V15M65 44L86 18V5M86 22L95 16M72 34V15"/>',
    '<path fill="#9774eb" d="M7 43L27 35 50 6 73 9 59 16 76 35 93 43Z"/><path fill="#ffe175" d="M50 17l3 6 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z"/>',
    '<ellipse cx="50" cy="22" rx="37" ry="10" stroke="#ffe26c" stroke-width="7" fill="none"/>',
    '<path fill="#ac714e" d="M9 46Q3 5 50 6Q97 5 91 46H77V34H23V46Z"/><rect x="19" y="18" width="62" height="23" rx="8" fill="#fff1d2"/>',
    '<path fill="#232639" d="M13 44L4 17 26 21Q50-13 74 21L96 17 87 44Z"/><path stroke="white" stroke-width="5" d="M41 20L59 34M59 20L41 34"/>',
    '<path d="M38 43L20 12M62 43L80 12" stroke="#81daa4" stroke-width="5"/><g fill="#bef961"><circle cx="20" cy="12" r="9"/><circle cx="80" cy="12" r="9"/></g>',
    '<path fill="#fff6d8" d="M30 35Q3 33 6 4L31 22M70 35Q97 33 94 4L69 22"/><path fill="#9dafe0" d="M19 44Q21 12 50 12Q79 12 81 44Z"/><path stroke="gold" stroke-width="6" d="M50 13V43"/>',
    '<path fill="#49d6cb" d="M24 44L50 5 76 44Z"/><path stroke="#ffdf58" stroke-width="6" d="M34 34L60 23"/><circle cx="50" cy="8" r="6" fill="#ff778b"/>',
  ];
  return `<svg class="hat h${i}" viewBox="0 0 100 50" stroke="#19303a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${art[i]}</svg>`;
}
let hat = 0;
function enemy(s) {
  const asset = ["elves", "guards", "santa"][s.boss.wave];
  return `<img class="enemyArt" src="/${asset}.png" alt="${s.boss.name}">`;
}
function optionsTV(s) {
  const result = s.phase === "result";
  return `<div class="tvOptions ${result ? "lit" : ""} ${s.options.some((x) => x.length > 40) ? "lengthy" : ""}">${s.options.map((x, i) => `<div class="${i === s.correctAt ? "correct" : ""}"><b>${"АБВГД"[i]}</b><span>${esc(x)}</span>${i === s.correctAt ? " ✓" : ""}</div>`).join("")}</div>`;
}
function recap(s) {
  return (
    countdown("Следующий вопрос · " + s.nextTopic) +
    '<h2>Кто кого атаковал</h2><section class="recap">' +
    s.players
      .filter((x) => x.attack)
      .map((x) => {
        const a = x.attack,
          target = s.players.find((y) => y.id === a.id);
        return `<div>${avatar(x)}<b>${esc(x.name)}</b> ${effects[a.kind][0]} → ${target ? esc(target.name) : a.kind === "half" ? "себе" : a.kind === "illusion" ? "соперникам" : "всем"}</div>`;
      })
      .join("") +
    "</section>"
  );
}

function impact(s, loss) {
  const eyes = [
    [
      [42, 35, 11],
      [55, 35, 11],
      [18, 62, 7],
      [26, 61, 7],
      [75, 62, 7],
      [83, 62, 7],
    ],
    [
      [27, 14, 7],
      [32, 13, 7],
      [70, 13, 7],
      [75, 14, 7],
    ],
    [
      [43, 28, 8],
      [54, 28, 8],
    ],
  ][s.boss.wave];
  const lids = eyes
    .map(
      ([x, y, w], i) =>
        `<g transform="translate(${x} ${y}) scale(${((i % 2 ? -1 : 1) * w) / 10} ${w / 10})"><ellipse rx="5" ry="3.3" fill="${s.boss.wave === 1 ? "#5fc9ee" : "#f4a16d"}"/><path d="M-4 -2 L3 0 -4 2" stroke="#291629" stroke-linecap="round" stroke-width="1.8" fill="none"/></g>`,
    )
    .join("");
  const dead = s.boss.hp === 0;
  const burst = Array.from({ length: dead ? 12 : 5 }, (_, i) => {
    const angle = (i * 2 * Math.PI) / (dead ? 12 : 5);
    return `<span class="spark" style="--dx:${Math.cos(angle) * 2.1}em;--dy:${Math.sin(angle) * 2.1}em">${i % 2 ? "✦" : "❄"}</span>`;
  }).join("");
  return `<span class="impact ${dead ? "defeated" : ""}" aria-hidden="true">
 <span class="recoil">${enemy(s)}<svg class="squint" viewBox="0 0 100 100">${lids}</svg></span>
 <span class="shot">✦</span><span class="loss">−${loss}</span>${burst}
 ${dead ? '<span class="victoryMark">✓</span>' : ""}</span>`;
}
