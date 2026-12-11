import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
const mime = {
  html: "text/html",
  js: "text/javascript",
  css: "text/css",
  json: "application/json",
  svg: "image/svg+xml",
  png: "image/png",
};
export const server = createServer(async (req, res) => {
  const file = req.url.split("?")[0].replace(/^\/$/, "/index.html");
  if (/^\/[\w-]+\.(html|js|json|svg|png|css)$/.test(file)) {
    try {
      const data = await readFile("dist" + file);
      res.writeHead(200, {
        "Content-Type": mime[file.split(".")[1]] + "; charset=utf-8",
      });
      return res.end(data);
    } catch {
      res.writeHead(404);
    }
  }
  res.statusCode = 404;
  res.end();
});
if (process.argv[1]?.endsWith("serve.js"))
  server.listen(4173, "127.0.0.1", () => console.log("http://127.0.0.1:4173/"));
