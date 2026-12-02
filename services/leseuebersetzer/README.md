# Private article translation

Klarwerk can translate a permitted versioned passage on demand using a dedicated CPU worker. It accepts English, German and Dutch. German–Dutch translations pass through English. `POST /translate` accepts a bearer-authenticated JSON object with `q` of up to 2,000 characters, `source` (`auto`, `de`, `en`, `nl`), a target language and `format: "text"`. The success object contains `translatedText`. Read permission, version binding and the user's request belong to the Klarwerk API. The worker has no product database connection. `GET /health` reports readiness and supported languages.

## Build and attach

From the repository root build the worker using `docker build -t klarwerk-leseuebersetzer:local services/leseuebersetzer`. Downloading model packages and Python dependencies occurs at build time. Four versioned Argos packages are checked against the SHA-256 digests in `models.json`. The final image contains only the tokenizer, runtime model files and package metadata/readmes. Input text is processed offline using CTranslate2 in int8 CPU mode and SentencePiece, with local language detection by Lingua. The image starts with a non-root identity. One inference request holds the model at a time; overload returns 503.

For the Compose installation merge the optional `docker-compose.leseuebersetzer.yml` overlay with `docker-compose.prod.yml`. The app uses the `unix` reading mode. The worker has no network interface except the empty namespace's loopback, and serves requests only over the Unix socket. It never needs a database URL. The app mounts one dedicated directory read-only. The worker has the same read-only directory and a writable nested mount for the socket. Its root filesystem is read-only. A missing worker leaves the original article available.

Allocate a service-only numeric group, mount directory and bearer secret through the operator. On an empty destination initialise the directories and secret with the following equivalent permissions. Replace the two variables with the target directory and approved group ID. UID 65532 is the worker. Use an operator shell with trace disabled. The token must contain 32–512 visible ASCII characters with no whitespace. The generation step below fails if that file already exists.

```sh
install -d -o root -g "$KLARWERK_TRANSLATOR_GID" -m 0750 "$KLARWERK_TRANSLATOR_DIR"
install -d -o 65532 -g "$KLARWERK_TRANSLATOR_GID" -m 2750 "$KLARWERK_TRANSLATOR_DIR/socket"
(umask 077; set -C; openssl rand -hex 32 > "$KLARWERK_TRANSLATOR_DIR/service.token")
chown root:"$KLARWERK_TRANSLATOR_GID" "$KLARWERK_TRANSLATOR_DIR/service.token"
chmod 0440 "$KLARWERK_TRANSLATOR_DIR/service.token"
docker compose -f docker-compose.prod.yml -f docker-compose.leseuebersetzer.yml config --quiet
docker compose -f docker-compose.prod.yml -f docker-compose.leseuebersetzer.yml up -d --build
```

The app and worker must both have read access to the token and permission to traverse the directory. On Linux, connecting to the socket also requires write permission on the socket inode (0660); a read-only bind mount of its directory is sufficient. The socket directory itself must be writable only by the worker/host administrator. Set `KLARWERK_TRANSLATOR_GID` to an isolated group, or use the dedicated app's existing service GID when all accounts with that GID are trusted. To rotate, atomically replace the token on the host and restart both clients before serving translation requests.

Probe `/health` inside the worker using `python healthcheck.py`. From the app namespace test authorised translation, failed authentication and inability to open the worker from another account. Inspect the worker's network mode and absence of port binding, read-only filesystem, memory, CPU and PID limits, and check the app remains responsive under concurrent requests. For rollback disable the adapter in the release configuration before stopping the worker. Preserve the protected service directory for secrets management.

## Workstation integration test

A restricted local Python environment can run the exact worker without a container. On a supported Python version install `requirements.txt`, use `prepare_models.py ./models`, supply the token-file path in `KLARWERK_LESEUEBERSETZER_TOKEN_FILE`, and run `TRANSLATOR_MODELS=./models TRANSLATOR_PORT=5187 python server.py`. The default bind is loopback. The app’s explicit `loopback` mode selects port 5187. The Linux production image uses the Unix socket by default.

Preserve whitespace, marked code blocks, inline code, URLs, numeric references and command lines in the response. A translation is a machine-generated reading aid: snippets and ambiguous terms can be mistranslated. Allow immediate return to the original. Fail visibly for an unsupported language, unavailable model or overload. Keep deployment logs free of questions, source passages, replies and keys.

Model packages are distributed by Argos Open Technologies. This project uses the CC0 option of their dual licence for the model binaries. [Maintainer’s clarification](https://github.com/argosopentech/argos-translate/issues/533) · [Argos package index](https://github.com/argosopentech/argospm-index) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/)

Runtime components include [CTranslate2](https://github.com/OpenNMT/CTranslate2), [SentencePiece](https://github.com/google/sentencepiece) and [Lingua](https://github.com/pemistahl/lingua-py). Their package notices ship with their Python distributions.
