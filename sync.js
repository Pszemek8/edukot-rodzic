import { createHash } from "node:crypto";
import { redis } from "./edukot-kv.js";

function send(res, status, data) {
  res.status(status).json(data);
}

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "GET, PUT, OPTIONS");
    return res.status(204).end();
  }
  if (req.method !== "GET" && req.method !== "PUT") {
    res.setHeader("Allow", "GET, PUT, OPTIONS");
    return send(res, 405, { error: "Niedozwolona metoda" });
  }

  const code = String(req.headers["x-sync-code"] || "").trim();
  if (code.length < 4 || code.length > 100) {
    return send(res, 401, { error: "Nieprawidłowy kod synchronizacji" });
  }

  const keyHash = createHash("sha256").update("dziennik-kotow:" + code).digest("hex");
  const storageKey = "dziennik-kotow:sync:" + keyHash;

  try {
    if (req.method === "GET") {
      const raw = await redis(["GET", storageKey]);
      let data = null;
      if (raw) {
        try { data = JSON.parse(raw); }
        catch { return send(res, 500, { error: "Dane synchronizacji są uszkodzone" }); }
      }
      return send(res, 200, { data });
    }

    let data = req.body;
    if (typeof data === "string") {
      try { data = JSON.parse(data); }
      catch { return send(res, 400, { error: "Nieprawidłowe dane" }); }
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return send(res, 400, { error: "Nieprawidłowe dane" });
    }

    delete data.pinHash;
    const saved = await redis(["SET", storageKey, JSON.stringify(data)]);
    if (saved !== "OK") return send(res, 502, { error: "Błąd zapisu do bazy danych" });
    return send(res, 200, { ok: true });
  } catch {
    return send(res, 500, { error: "Nie udało się połączyć z bazą danych" });
  }
}
