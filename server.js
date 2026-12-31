const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const QR = require("qrcode");
const Game = require("./game");
const { excel, importPack } = require("./questions");
const port = Number(process.env.QUIZ_PORT || 3030),
  local = "127.0.0.1:" + port;
const urls = Object.entries(os.networkInterfaces())
  .flatMap(([name, list]) =>
    list
      .filter((a) => a.family === "IPv4" && !a.internal)
      .map((a) => ({
        name,
        url: "http://" + a.address + ":" + port,
        virtual: /tun|vpn|virtual|vethernet|docker|wsl/i.test(name),
      })),
  )
  .sort((a, b) => a.virtual - b.virtual);
if (!urls.length) urls.push({ name: "Только ПК", url: "http://" + local });
async function body(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    if ((size += c.length) > limit) throw Error("Файл слишком большой");
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
function create(g = new Game()) {
  const sprites = new Map();
  const server = http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
    );
    function send(data, type = "application/json", code = 200) {
      res.writeHead(code, { "Content-Type": type });
      res.end(type === "application/json" ? JSON.stringify(data) : data);
    }
    const deny = () => send({ error: "Нет доступа" }, "application/json", 403);
    try {
      const url = new URL(req.url, "http://" + local),
        route = url.pathname;
      const host =
        req.socket.remoteAddress === "127.0.0.1" &&
        (req.headers.host === local ||
          (server.alias &&
            req.headers.host === "127.0.0.1:3132" &&
            req.socket.localPort === 3132));
      const player = g.players.find((x) => x.token === req.headers["x-player"]);
      if (req.method === "GET") {
        if (route === "/battle.wav") {
          if (!host) return deny();
          const track = path.join(__dirname, "music-48s-35186ac2d2b8.wav");
          const size = fs.statSync(track).size;
          const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || "");
          const start = range ? Number(range[1]) : 0;
          const end = range?.[2]
            ? Math.min(size - 1, Number(range[2]))
            : size - 1;
          if (start > end) {
            res.writeHead(416, { "Content-Range": "bytes */" + size });
            return res.end();
          }
          res.setHeader("Accept-Ranges", "bytes");
          res.setHeader("Cache-Control", "private, max-age=86400");
          if (range)
            res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
          res.writeHead(range ? 206 : 200, {
            "Content-Type": "audio/wav",
            "Content-Length": end - start + 1,
          });
          const stream = fs.createReadStream(track, { start, end });
          res.on("close", () => stream.destroy());
          stream.on("error", () => res.destroy()).pipe(res);
          return;
        }
        const file = {
          "/": "index.html",
          "/tv": "index.html",
          "/app.js": "app.js",
          "/gear.js": "gear.js",
          "/audio.js": "audio.js",
          "/style.css": "style.css",
        }[route];
        if (/^\/(elves|guards|santa|drone)\.png$/.test(route)) {
          if (!sprites.has(route)) {
            const asset = path.join(__dirname, "public", route.slice(1));
            if (!fs.existsSync(asset))
              return send(
                { error: "Нет изображения" },
                "application/json",
                404,
              );
            sprites.set(route, fs.readFileSync(asset));
          }
          res.setHeader("Cache-Control", "private, max-age=3600");
          return send(sprites.get(route), "image/png");
        }
        if (route === "/boss.png")
          return send(
            fs.readFileSync(path.join(__dirname, "public", "boss.png")),
            "image/png",
          );
        if (file)
          return send(
            fs.readFileSync(path.join(__dirname, "public", file)),
            file.endsWith("html")
              ? "text/html; charset=utf-8"
              : file.endsWith("js")
                ? "text/javascript"
                : "text/css",
          );
        if (route === "/state")
          return send(g.state(player, host && url.searchParams.has("tv")));
        if (route === "/avatar") {
          const face = g.players.find(
            (x) => x.id === url.searchParams.get("id"),
          )?.face;
          if (face) {
            res.setHeader("Cache-Control", "private, max-age=600");
            return send(
              Buffer.from(face.split(",")[1], "base64"),
              "image/jpeg",
            );
          }
        }
        if (!host) return deny();
        if (route === "/net") return send(urls);
        if (route === "/qr")
          return send(
            await QR.toBuffer(urls[Number(url.searchParams.get("i"))].url, {
              width: 480,
            }),
            "image/png",
          );
        if (route === "/picture" && ["play", "result"].includes(g.phase)) {
          const name = g.question.photo;
          if (name)
            return send(
              fs.readFileSync(path.join(__dirname, "photos", name)),
              "image/" +
                name.split(".").pop().toLowerCase().replace(/^jpg$/, "jpeg"),
            );
        }
        if (route === "/export") {
          if (g.coop) return deny();
          res.setHeader(
            "Content-Disposition",
            'attachment; filename="quiz.xlsx"',
          );
          return send(
            await excel(g.pack),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          );
        }
        return deny();
      }
      if (
        req.method !== "POST" ||
        req.headers.origin !== "http://" + req.headers.host ||
        req.headers["x-quiz"] !== "1"
      )
        return deny();
      const action = route.slice(1);
      if (
        !host &&
        !["join", "throw", "answer", "ready", "leave", "clear"].includes(action)
      )
        return deny();
      if (action === "stop" && host && g.phase === "lobby") {
        send({});
        server.alias?.close();
        server.close();
        return;
      }
      if (action === "import") {
        if (g.coop) return deny();
        const pack = await importPack(await body(req, 2000000));
        if (g.coop) return deny();
        if (g.phase !== "lobby") throw Error("Игра уже началась");

        g.configure(
          pack,
          decodeURIComponent(req.headers["x-name"] || "Квиз").slice(0, 60),
        );
        return send({});
      }
      send(
        g.act(
          action,
          JSON.parse((await body(req, 105000)).toString()),
          player,
        ) || {},
      );
    } catch (e) {
      send({ error: e.message }, "application/json", 400);
    }
  });
  const timer = setInterval(() => g.tick(), 100);
  timer.unref();
  server.on("close", () => clearInterval(timer));
  return server;
}
if (require.main === module) {
  const main = create();
  const tv = "http://" + local + "/tv";
  function openTV() {
    if (process.argv.includes("--open"))
      require("node:child_process").spawn("explorer.exe", [tv], {
        windowsHide: true,
      });
  }
  main.on("error", async (error) => {
    if (error.code === "EADDRINUSE") {
      try {
        const state = await (
          await fetch("http://" + local + "/state?tv")
        ).json();
        if (Array.isArray(state.players) && typeof state.coop === "boolean") {
          console.log("Quiz already running:", tv);
          openTV();
          return;
        }
      } catch {}
    }
    console.error(error.message);
    process.exitCode = 1;
  });
  main.listen(port, "0.0.0.0", () => {
    if (port === 3030 && process.argv.includes("--legacy-link")) {
      const alias = http.createServer(main.listeners("request")[0]);
      alias.on("error", (e) =>
        console.warn("Old link unavailable:", e.message),
      );
      alias.listen(3132, "0.0.0.0", () => {
        main.alias = alias;
      });
    }
    console.log("TV:", tv, "\\nPlayers:", urls[0].url, "\\nCtrl+C to stop");
    openTV();
  });
}
module.exports = create;
