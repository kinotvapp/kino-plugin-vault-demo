// Vault demo — the smallest Kino plugin that reads its OWN sealed secret from the Kino vault
// (kino.vault.get, apiVersion 28) and greets the person (kino.identity, the authentication).
//
// The idea: your plugin's secret config (an API base, request-signing keys, …) lives in the Kino
// secrets vault, NOT hardcoded here. Kino runs the whole exchange from inside and hands the secret
// back only to THIS plugin, only for a person who is in the Kino group. So a copy of your plugin
// signed with another key, or anyone outside the group, gets nothing — and you can rotate the
// secret in the vault without shipping a new plugin.
//
// Before this works you must (1) sign the plugin with your author key and (2) register a secret for
// its (pluginId "vault-demo", your author fingerprint) in the Kino vault. See GUIDE.md. Until then
// kino.vault.get() answers `not_found` (or `not_member` if the person isn't in the group), and this
// demo shows that state — which is exactly the error handling your real plugin needs.

const k = globalThis.kino;

/** The screen's UI, drawn purely from `state` (no network here — that happens in screenEvent). */
export async function screen({ state = {} } = {}) {
  const children = [{ type: "text", text: "Vault demo", style: "h2" }];

  // kino.identity: who the person is, as a per-plugin pseudonym (never their real Telegram id).
  children.push({
    type: "text",
    text: state.who ? `Eres ${state.who}` : "…",
    style: "p",
  });

  // kino.vault: the plugin's own secret, or the error state.
  if (state.error) {
    children.push({ type: "text", text: labelFor(state.error), style: "p" });
    if (state.error === "not_member") {
      children.push({ type: "button", label: "Unirme al grupo", onPressed: "join" });
    } else {
      children.push({ type: "button", label: "Reintentar", onPressed: "open" });
    }
  } else if (state.secret) {
    children.push({ type: "text", text: "Secreto leído de la bóveda ✓", style: "p" });
    // Show the secret's field names so you can see it round-tripped. Never show a real credential's value.
    children.push({ type: "text", text: `Campos del secreto: ${preview(state.secret)}`, style: "caption" });
    if (state.backend) {
      children.push({
        type: "text",
        text: state.backend === "ok" ? "Llamada al backend usando el secreto ✓" : `Backend: ${state.backend}`,
        style: "caption",
      });
    }
  } else {
    children.push({ type: "text", text: "Cargando…", style: "p" });
  }

  return { type: "scaffold", body: { type: "column", padding: 16, gap: 12, children } };
}

/** Runs when the person opens the screen (and on our retry). kino.identity and kino.vault answer
 *  ONLY inside a person-started screen call — never a timer tick, a job, Home or search. */
export async function screenEvent({ name, state = {} } = {}) {
  if (name === "join") {
    // A members-only secret: send the person to the group, then let them retry.
    return { go: { url: "https://t.me/Kinoapptv" }, state };
  }
  if (name !== "open") return { state };

  const next = { ...state };

  // Authentication: a per-plugin pseudonym of the person. With a challenge your server issued you
  // could also get the signed attestation; here we only need to greet them, so no challenge.
  try {
    const me = await k.identity.telegram();
    next.who = me.id;
  } catch (_) {
    // identity may be unavailable (no Telegram validation on this device); the demo still runs.
  }

  // The plugin's OWN secret from the vault. We pass NO arguments: Kino fills in who we are.
  try {
    next.secret = await k.vault.get();
    next.error = null;
  } catch (e) {
    // not_member: the person isn't in the Kino group, or this copy's scope doesn't match.
    // not_found:  no secret is registered for this plugin yet (see GUIDE.md).
    // rate_limited / unavailable / not_available: transient — the "Reintentar" button retries.
    next.secret = null;
    next.error = (e && e.code) || "unavailable";
  }

  // The real-world pattern: use the secret to call YOUR backend. httpbin.org stands in for it here;
  // a real plugin reads, say, secret.apiBase and secret.token and talks to its own host (declared in
  // `hosts`). We send a harmless marker, never the raw secret, to show WHERE the secret would go.
  if (next.secret) {
    try {
      const res = await k.fetch("https://httpbin.org/get", {
        headers: { "X-Auth-Example": "Bearer <your secret.token goes here>" },
      });
      next.backend = res.ok ? "ok" : String(res.status);
    } catch (_) {
      next.backend = "unreachable";
    }
  }

  return { state: next };
}

function labelFor(code) {
  switch (code) {
    case "not_member": return "Esto es para los miembros del grupo de Kino. Únete y reintenta.";
    case "not_found": return "Aún no hay un secreto registrado para este plugin (ver GUIDE.md).";
    case "rate_limited": return "Demasiadas solicitudes; intenta en un momento.";
    case "not_available": return "No se pudo contactar la bóveda; revisa tu conexión y reintenta.";
    default: return "No se pudo leer el secreto; reintenta.";
  }
}

/** A short, safe preview of the secret object (keys + string lengths), never the raw values. */
function preview(secret) {
  if (secret == null || typeof secret !== "object") return String(secret);
  return Object.keys(secret).slice(0, 6).join(", ") || "(objeto vacío)";
}
