# Cloudflare Workers beta runbook

This runbook builds the invitation locally in Docker and deploys only the
resulting `dist/` directory as Workers Static Assets. The build does not send
the private overlay or key to Cloudflare. Use fictional/test content and a
separate key. The encrypted content needs the key-containing guest link; scene,
audio, and branding assets are directly downloadable by anyone who can reach
the Worker.

## Create or update the static Worker

1. In Cloudflare, open **Workers & Pages** → **Create application** →
   **Get started** → **Upload your static files**. This creates a Worker; its
   URL ends in `workers.dev`.
2. Select the generic demo folder, `tmp/demo-build/dist/`, for an initial
   deployment. It contains fictional demo content and the public demo key, but
   no private invitation, scene, or audio.
3. Choose a Worker name and finish the initial deployment. Record the full
   hostname Cloudflare assigns, such as
   `https://<worker>.<account>.workers.dev`.
4. To update an existing Worker, open that Worker in the dashboard and use its
   deployment/upload flow. Select the exact private `dist/` folder printed by
   the build below. Confirm the dashboard is updating the intended Worker, not
   creating a second one.

The owner used the dashboard's static-file flow for the beta. Wrangler is
another supported deployment route, but this runbook does not require it.
Do not connect a repository to Cloudflare; private assets and content are
built locally.

## Prepare private test content

Use the local, ignored overlay. Start with fictional fixtures and make a new
private key; never copy `demo/key.txt` into the overlay.

```sh
docker compose run --rm dev npm run private:init
cp src/content/__fixtures__/content.es.yaml private/content/
cp src/content/__fixtures__/content.en.yaml private/content/
```

Review both files locally. Keep fictional names, date, venue, links, and RSVP
details. The mock Spanish file may use the owner-provided Tally test form; verify
that it is safe for test submissions before submitting anything, because Tally
may record responses. Do not paste private YAML, keys, guest URLs, or account
credentials into chat, Git, or a pull request.

If test inputs live outside the checkout, mount the overlay read-only. For
example, replace `"$HOME/invite-inputs"` with its actual local directory:

```sh
docker compose run --rm \
  -v "$HOME/invite-inputs:/overlay:ro" \
  -e PRIVATE_DIR=/overlay \
  -e BASE_PATH=/ \
  -e SITE_URL=https://YOUR_WORKER.YOUR_ACCOUNT.workers.dev \
  -e INVITE_BASE_URL=https://YOUR_WORKER.YOUR_ACCOUNT.workers.dev/ \
  dev npm run private:build
```

With the default `private/` overlay, omit the volume and `PRIVATE_DIR` options.
Set `SITE_URL` to the exact origin without a trailing slash. Set
`INVITE_BASE_URL` to that origin with a trailing slash. Use `BASE_PATH=/`.

The command prints a build-specific `tmp/private-build-<id>/dist/` path and a
guest URL only after encryption, production build, and `dist:check` succeed.
It builds in isolation, retains only the checked distribution, and leaves any
existing output alone on failure. Upload only that exact `dist/` folder; never
upload the repository, overlay, or `tmp/` parent. Do not upload the build log:
it contains the guest URL and therefore the key.

## Deploy the private beta (owner action)

1. Confirm the owner approves the deployment and accepts that the scene/audio
   files are public. Use only synthetic invitation data.
2. Build for the exact `workers.dev` origin as shown above.
3. In the Cloudflare dashboard, open the existing Worker and start a new static
   asset deployment. Upload/select the printed private `dist/` folder itself
   (containing `index.html` and `_headers`), not its parent.
4. Wait for deployment to complete. Confirm the Worker hostname is unchanged
   and test the guest link locally. Do not include the key-containing guest
   link in screenshots, logs, or feedback requests.

### Optional Cloudflare Access

Workers are publicly reachable by default. Cloudflare Access can add an
identity gate, but it is optional and configured through Cloudflare Zero Trust.
If account setup requests billing details, review Cloudflare's current terms
before proceeding; this runbook does not assume Access is enabled. Without an
Access policy, treat the site and all its assets as public even when the URL is
not widely shared. Access does not replace invitation encryption or key
handling.

The current beta was deployed without Access after the owner declined the
account's card prompt. The owner accepted the public-asset risk and shared the
synthetic beta link for feedback. Do not use real guest data or treat this beta
as access-controlled.

## Verify the beta

Use the exact Worker origin:

```sh
ORIGIN=https://YOUR_WORKER.YOUR_ACCOUNT.workers.dev
curl -fsSI "$ORIGIN/"
curl -fsS "$ORIGIN/" | grep -E 'canonical|og:url|og:image'
```

Check all of the following before accepting a beta:

- The page loads over HTTPS, the guest link opens the intended language, and
  encrypted content decrypts. Test both languages and the RSVP fallback.
- Canonical and social URLs use the exact Worker origin, not `localhost`, a
  preview path, or a GitHub URL.
- `/` and `/index.html` have `Cache-Control: no-cache`; verify the generated
  manifest likewise. Resolve a hashed file under `/assets/` from the HTML and
  confirm the immutable cache policy. Check `X-Content-Type-Options`,
  `Referrer-Policy`, `X-Frame-Options`, and `Permissions-Policy`.
- The deployment contains no plaintext YAML, key, config, private overlay, or
  source map. The local `dist:check` must have passed; remember it checks
  filenames and paths, not file contents. Encrypted content is expected.
- On desktop and Android, test first load, refresh, language selection, entry,
  fallback background, reduced motion, and placeholder RSVP behavior. Confirm
  no real RSVP is collected.
- Confirm the generic deployment remains available in deployment history for
  rollback. If a replacement fails validation, use Cloudflare's deployment
  controls to restore the previous working version.

Do not share the guest URL or include it in HITL evidence. Describe outcomes
without secrets or personal data.

## Rebuild, replace, and roll back

For a content correction, edit the private YAML locally and rebuild for the
same Worker origin. Upload the newly printed `dist/` as a new deployment. Keep
the previous successful version until the replacement passes checks; use
Cloudflare's deployment history to roll back if needed.

If the beta guest key is exposed, treat it as compromised. Create a new private
key, rebuild the encrypted content, and deploy a new version. Previously copied
ciphertext may still be readable with the old key; rotation does not revoke
already-distributed guest links. Do not reuse a leaked key.

## After the beta

The beta is not permission to share the final invitation. Complete and validate
F15, build the intended final content via the same local Docker path, and get
owner approval before any final deployment or link sharing. Public GitHub
publication remains separate from the private build and must contain only the
sanitized template history and generic files.

References: Cloudflare's [Workers Static Assets guide](https://developers.cloudflare.com/workers/static-assets/get-started/),
[static asset configuration](https://developers.cloudflare.com/workers/static-assets/binding/),
and [Cloudflare Access for Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/).
