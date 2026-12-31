# Vault demo — `kino.vault.get()` + `kino.identity`

The smallest real Kino plugin that reads its **own sealed secret** from the Kino secrets vault and
greets the person. It's the end‑to‑end example for the [`vault`](https://kinotvapp.github.io/kino-plugins/en/vault/)
capability (apiVersion 28, Kino 0.9.90), which builds on [`identity`](https://kinotvapp.github.io/kino-plugins/en/identity/).

```js
const secret = await kino.vault.get();   // your plugin's config, resolved by Kino for THIS plugin
```

## The idea

Your plugin's secret config (an API base, request‑signing keys, a token) lives in the **Kino vault**,
not hardcoded in the plugin. When you call `kino.vault.get()`, Kino runs the whole exchange from the
inside — it proves who the person is on Telegram and attests which signed plugin is asking — and hands
the secret back **only to this plugin, and only for a person who is in the Kino group**. You never see
the vault's address or choose the scope: Kino fills your `pluginId` and `author` from its own install
record, so:

- a copy of your plugin signed with a different key resolves a **different (missing)** scope → gets nothing;
- a person outside the group gets `not_member` → gets nothing;
- there is **no hardcoded fallback**, and you can **rotate** the secret in the vault without shipping a new plugin.

Because the read is gated by who the person is, `vault` rides on `identity`'s consent — declare both
capabilities and there is **nothing extra for the person to approve**.

## What this plugin does

On its screen (`screen` + `screenEvent`, opened by the person), it:

1. `await kino.identity.telegram()` → greets the person by their per‑plugin **pseudonym** (never their real Telegram id).
2. `await kino.vault.get()` → reads the secret, and shows the error state (`not_member`, `not_found`, …) when there isn't one yet.
3. makes one illustrative request (to `httpbin.org`, standing in for your backend) to show **where the secret goes** — a real plugin reads e.g. `secret.apiBase`/`secret.token` and calls its own host.

All of it is in [`plugin.js`](plugin.js), heavily commented.

## Make it work for real

1. **Sign** the plugin with your author key (`node sdk/seal.mjs --sign --repo <you>/kino-plugin-vault-demo --key <your-key>.pem`). To get the gate `token` for **live** group‑membership checks, your key must be one of Kino's `tokenAuthors`; otherwise membership is checked against the people Kino already knows.
2. **Register a secret** for your plugin's `(pluginId "vault-demo", your author fingerprint)` in the Kino vault. Until you do, `kino.vault.get()` answers `not_found` — which this demo shows on purpose.
3. **Cache** the secret yourself (`kino.storage`, ~1 h): each `get()` is a server round trip plus a live membership check.

## Try it

In Kino **0.9.90 or later**: Plugins › Agregar plugins › +, add `<you>/kino-plugin-vault-demo`, open it from the Plugins button.

See the [vault guide](https://kinotvapp.github.io/kino-plugins/en/vault/) and the full
[plugin contract](https://kinotvapp.github.io/kino-plugins/en/contract/). `contract.json` and
`kino.d.ts` in this repo are the machine‑readable reference (also good for editor autocomplete).

MIT — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
