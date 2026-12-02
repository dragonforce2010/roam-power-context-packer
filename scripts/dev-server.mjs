// Serves the repo root with CORS so Roam can load it as a developer extension:
//   roamAlphaAPI.depot.developer.install({ url: "http://127.0.0.1:8765" })
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const port = Number(process.env.PORT ?? 8790);
const types = { ".js": "text/javascript", ".css": "text/css", ".md": "text/markdown", ".json": "application/json" };

createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");
  try {
    const body = await readFile(join(root, path === "/" ? "README.md" : path));
    res.writeHead(200, { "Content-Type": types[extname(path)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
  console.log(req.method, path, res.statusCode);
}).listen(port, "127.0.0.1", () => console.log(`dev server on http://127.0.0.1:${port}`));
