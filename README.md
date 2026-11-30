# Wedding Invite v2

A static, bilingual wedding invitation template. Customize the invitation with
YAML, share it with an encrypted guest link, and optionally embed a Tally RSVP
form. The demo uses fictional content and runs without photos, a 3D scene, or
audio.

## Run the demo locally

With Docker and Docker Compose:

```sh
docker compose run --rm --build -p 127.0.0.1:4173:4173 dev \
  sh -c 'npm run demo:build && npm --prefix tmp/demo-build run preview'
```

Open the demo guest URL printed by the build. The demo key is public by design
and must never be reused for your own invitation. The demo uses a placeholder
RSVP and does not collect real responses.

The build writes to `tmp/demo-build/dist/`, leaving your invitation's generated
files alone. If you already have Node 24 and npm, you can also run `npm ci`,
`npm run demo:build`, then `npm --prefix tmp/demo-build run preview`.

## Set up your invitation

1. Create `config/` and copy `content.es.yaml` and `content.en.yaml` from
   [`src/content/__fixtures__/`](src/content/__fixtures__/). Edit the copies with
   your own names, date (including time zone offset), and invitation sections.
2. For RSVP, fill in `tallyUrl` (a Tally embed URL) and `nameFieldId` together in
   at least one language. Keep the RSVP section ID and position consistent
   across both languages. The template remembers confirmed names only in the
   current tab; Tally processes form responses.
3. Encrypt the local content and preview it:

   ```sh
   docker compose run --rm --build -e INVITE_BASE_URL=http://localhost:8080/ \
     dev npm run content:encrypt
   docker compose --profile preview up --build preview
   ```

   Open the guest URL printed by the encryption command. It creates
   `config/key.txt` if needed and writes encrypted content to `public/generated/`.
   Re-encrypt and rebuild after editing the YAML. Anyone with the guest link can
   read the invitation: keep the link, key, and local inputs out of Git.

### Optional branding, scene, and audio

- **Branding:** Put overrides in `config/branding/`: `icon.svg` (square viewBox)
  or `icon.png` (square, at least 192×192), `apple-touch-icon.png` (180×180), and
  `og.png` or `og.jpg` (1200×630). Each missing file falls back to the original
  generic artwork.
- **Scene:** Put `welcome-2d.webp` in `src/assets/scene/` for a welcome image.
  `welcome.splat` and `scene.json` in the same directory can add a 3D scene.
  Without scene assets the invitation uses a CSS background.
- **Audio:** Leave `src/assets/audio/` empty to hide the audio controls, or add
  1–5 mono MP3s at 32 kHz with no ID3 tags (240,000 bytes per track, 600,000 bytes
  total). Audio plays only after entering the invitation.

Media and branding shipped in a build can be fetched directly. Use assets you
have permission to distribute and keep personal information out of them.

## Build for static hosting

| Build | `BASE_PATH` | `SITE_URL` |
| --- | --- | --- |
| GitHub Pages demo | `/<repo>/` | `https://<user>.github.io` |
| Cloudflare Pages invitation | `/` | `https://<project>.pages.dev` |

`BASE_PATH` sets the public path for assets. `SITE_URL` is the origin used for
canonical and social URLs. Set `INVITE_BASE_URL` when encrypting to print a
guest URL with the right origin and path.

For a GitHub Pages demo build, pass the variables to `npm run demo:build` and
use `tmp/demo-build/dist/` as the Pages artifact. For your invitation, encrypt
locally and export the Docker build output:

```sh
docker build --target build \
  --build-arg BASE_PATH=/ \
  --build-arg SITE_URL=https://example.pages.dev \
  -t wedding-invite-build .
container=$(docker create wedding-invite-build)
docker cp "$container:/app/dist" ./dist
docker rm "$container"
```

Export into a fresh `dist/` directory so old files can't be carried over. The
build runs `dist:check`; only its static output is intended for Cloudflare
Pages Direct Upload. Cloudflare Pages uses the included `_headers` file for
cache and security headers.

## Contributing and license

See [CONTRIBUTING.md](CONTRIBUTING.md) for the checks and contribution
guidelines. The code and [original default artwork](src/branding/defaults/SOURCES.md)
are available under the [MIT license](LICENSE). Dependencies retain their
respective licenses.
