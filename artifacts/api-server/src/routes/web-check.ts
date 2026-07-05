import { Router } from "express";
import path from "path";
import fs from "fs";

const router = Router();

// The web-check-api files live at artifacts/api-server/src/web-check-api.
// We read them directly (not bundled) so path must be absolute from project root.
// process.cwd() is /home/runner/workspace when the server starts.
const apiDir = path.resolve(process.cwd(), "src/web-check-api");

// Set env var so the web-check middleware uses Vercel/Node (Express) handler format
process.env.WC_SERVER = "true";

let routeFiles: fs.Dirent[] = [];
try {
  routeFiles = fs.readdirSync(apiDir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith(".js") && !d.name.startsWith("_"));
} catch (err: any) {
  console.error(`[web-check] Could not read API dir at ${apiDir}: ${err.message}`);
}

for (const dirent of routeFiles) {
  const routeName = dirent.name.replace(/\.js$/, "");
  const filePath = path.join(apiDir, dirent.name);

  router.get(`/${routeName}`, async (req, res) => {
    try {
      const mod = await import(filePath);
      const handler = mod.default || mod.handler;
      await handler(req, res);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Internal Server Error" });
    }
  });
}

export default router;
