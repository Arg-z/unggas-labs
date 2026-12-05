# Deployment

Target: Ubuntu VPS, nginx reverse proxy, systemd service, Let's Encrypt TLS, domain
`unggaslabs.tech` → the host. Application listens on `127.0.0.1:3000`.

## Build

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm build
```

`next.config.ts` sets `output: "standalone"`, so the runtime needs `.next/standalone`,
`.next/static` and `public`.

## systemd

```ini
[Unit]
Description=UnggasLabs Poultry Calculator
After=network.target

[Service]
Type=simple
DynamicUser=yes
WorkingDirectory=/home/ubuntu/unggas-labs
Environment=NODE_ENV=production
Environment=PORT=3000
Environment=HOSTNAME=127.0.0.1
ExecStart=/usr/bin/node .next/standalone/server.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes
PrivateTmp=yes

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now unggaslabs
curl -I http://127.0.0.1:3000
```

If the standalone output nests under a directory, copy `.next/static` into
`.next/standalone/.next/static` and `public` into `.next/standalone/public`, then run
`server.js` from the standalone root.

## nginx

```nginx
server {
  listen 80;
  server_name unggaslabs.tech www.unggaslabs.tech;
  return 301 https://$host$request_uri;
}

server {
  listen 443 ssl http2;
  server_name unggaslabs.tech;

  ssl_certificate     /etc/letsencrypt/live/unggaslabs.tech/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/unggaslabs.tech/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
curl -I https://unggaslabs.tech
```

## Docker alternative

```bash
docker compose build
docker compose up -d
```

The compose file binds `127.0.0.1:3000`, so nginx remains the public entry point.

## Updates

```bash
git pull --ff-only
pnpm install --frozen-lockfile
pnpm build
sudo systemctl restart unggaslabs
```

## Security

- TLS via certbot; renewal timer verified.
- Headers and CSP set by the application; nginx adds nothing that weakens them.
- Service runs as a dynamic unprivileged user and binds loopback only.
