import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  try {
    if (!/^\/settleiq\/(assets\/[\w.-]+|index.html)?$/.test(path))
      throw Error();
    const file = path.slice("/settleiq/".length) || "index.html";
    const data = await readFile("dist/" + file);
    res.setHeader(
      "Content-Type",
      file.endsWith(".css")
        ? "text/css"
        : file.endsWith(".js")
          ? "text/javascript"
          : "text/html",
    );
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
}).listen(4173, "127.0.0.1");
