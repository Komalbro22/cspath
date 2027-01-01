/**
 * Downloads all objects from a Supabase Storage bucket (default: "submission-files")
 * into ./backups/storage/<bucket>/ preserving folder structure.
 *
 * Usage:
 *   $env:NEXT_PUBLIC_SUPABASE_URL = "https://sfmmyuzmxzwszkglwlkp.supabase.co"
 *   $env:SUPABASE_SECRET_KEY = "<secret-key>"
 *   node scripts/backup-storage.mjs
 *
 * Never commits files (./backups/ is gitignored).
 * Requires Node.js 20+.
 */
import fs from "node:fs";
import path from "node:path";

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/+$/, "");
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY || "";
const BUCKET = process.env.BACKUP_BUCKET || "submission-files";
const OUT_ROOT = path.resolve(process.env.BACKUP_DIR || path.join("backups", "storage", BUCKET));

if (!SUPABASE_URL || !SECRET_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY.");
  process.exit(1);
}

const headers = {
  apikey: SECRET_KEY,
  Authorization: `Bearer ${SECRET_KEY}`,
  "Content-Type": "application/json",
};

async function listFolder(prefix = "") {
  const files = [];
  let offset = 0;
  const limit = 100;

  while (true) {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/list/${encodeURIComponent(BUCKET)}`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        prefix,
        limit,
        offset,
        sortBy: { column: "name", order: "asc" },
      }),
    });

    if (!res.ok) {
      throw new Error(`Storage list failed (${res.status}): ${await res.text()}`);
    }

    const items = await res.json();
    if (!Array.isArray(items) || items.length === 0) break;

    for (const item of items) {
      const name = item?.name;
      if (!name || name === ".emptyFolderPlaceholder") continue;
      const fullPath = prefix ? `${prefix}/${name}` : name;
      // Folders in Supabase Storage list responses have id === null
      if (item.id === null) {
        const nested = await listFolder(fullPath);
        files.push(...nested);
      } else {
        files.push({ path: fullPath, size: item?.metadata?.size ?? null });
      }
    }

    if (items.length < limit) break;
    offset += limit;
  }

  return files;
}

async function downloadObject(objectPath) {
  const encodedPath = objectPath
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const res = await fetch(
    `${SUPABASE_URL}/storage/v1/object/authenticated/${encodeURIComponent(BUCKET)}/${encodedPath}`,
    {
      headers: {
        apikey: SECRET_KEY,
        Authorization: `Bearer ${SECRET_KEY}`,
      },
    }
  );
  if (!res.ok) {
    throw new Error(`Download failed for ${objectPath} (${res.status})`);
  }
  const dest = path.join(OUT_ROOT, ...objectPath.split("/"));
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  return buf.byteLength;
}

const objects = await listFolder("");
console.log(`Found ${objects.length} file(s) in bucket "${BUCKET}".`);

if (objects.length === 0) {
  fs.mkdirSync(OUT_ROOT, { recursive: true });
  fs.writeFileSync(path.join(OUT_ROOT, "EMPTY_BUCKET.txt"), `Bucket "${BUCKET}" had 0 files at ${new Date().toISOString()}\n`);
  process.exit(0);
}

let totalBytes = 0;
for (const obj of objects) {
  const bytes = await downloadObject(obj.path);
  totalBytes += bytes;
  console.log(`  downloaded ${obj.path} (${bytes} bytes)`);
}

console.log(`Done: ${objects.length} file(s), ${totalBytes} bytes saved to ${OUT_ROOT}`);
