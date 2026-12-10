// Copies the built plugin files into ../public/plugins so the website serves them at https://<your domain>/plugins
// (manifest.json + dist/ + assets/). Run it with: npm run publish:web
const fs = require("fs");
const path = require("path");

const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, "rash.config.json"), "utf8"));
const out = path.join(__dirname, "..", "public", "plugins");
const base = cfg.domain ? `${String(cfg.domain).replace(/\/+$/, "")}/plugins/assets` : cfg.iconBase;

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(__dirname, "dist"), path.join(out, "dist"), { recursive: true });
fs.cpSync(path.join(__dirname, "assets"), path.join(out, "assets"), { recursive: true });

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "manifest.json"), "utf8")).map((p) => ({ ...p, icon: `${base}/logo.png` }));
fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
fs.writeFileSync(path.join(out, "plugin.json"), JSON.stringify({ name: cfg.name, logo: `${base}/logo.png`, providers: manifest.filter((p) => !p.disabled).length, built: new Date().toISOString() }, null, 2) + "\n");
console.log(`Rash Plugin: ${manifest.length} providers -> ${out}`);
console.log(`Source link for CineHub: ${cfg.domain ? cfg.domain.replace(/\/+$/, "") + "/plugins" : "https://<your-domain>/plugins"}`);
