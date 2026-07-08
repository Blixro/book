# Domain, DNS, SSL/TLS and HTTPS Redirection

> Task 86.2 — Configure domain and SSL. **LIVE DNS/CERT ISSUANCE DEFERRED**
> (requires a registered domain and access to the DNS provider).

This covers two supported topologies:

- **A. Self-hosted VM** behind the nginx `proxy` in `docker-compose.prod.yml`,
  using **Let's Encrypt** certificates.
- **B. AWS managed edge** (CloudFront/ALB) using **AWS Certificate Manager (ACM)**.

The HTTPS redirect and security headers are already implemented in
`deploy/nginx/prod.conf` (and per-app `nginx.conf`). The backend also sets HSTS
via Helmet (`backend/src/index.ts`).

## 1. Domain & DNS records

Register `apnademand.com` (or your domain) and create these records at your DNS
provider (Route 53 / Cloudflare / registrar):

| Type | Host | Value | Used for |
|------|------|-------|----------|
| A / ALIAS | `apnademand.com` | edge IP or CloudFront/ALB | Customer web |
| CNAME | `www` | `apnademand.com` | www redirect |
| A / CNAME | `vendor` | edge | Vendor panel |
| A / CNAME | `admin` | edge | Admin panel |
| A / CNAME | `api` | edge | Backend API |
| CNAME | `_acme-challenge.*` | (only for DNS-01 challenge) | Cert validation |
| MX / TXT | as needed | SPF/DKIM for transactional email | Email deliverability |

Staging uses `staging.apnademand.com` / `staging-api.apnademand.com` (referenced
by `deploy-staging.yml`).

## 2. Topology A — Let's Encrypt on the self-hosted VM

The `proxy` service serves the ACME http-01 challenge from `/var/www/certbot`
and 301-redirects all other HTTP traffic to HTTPS (see `deploy/nginx/prod.conf`).

### First issuance (one-time, on the host)

```bash
# Ensure DNS A records point at this host and ports 80/443 are open.
# Issue a single cert covering all subdomains:
sudo certbot certonly --webroot -w /var/www/certbot \
  -d apnademand.com -d www.apnademand.com \
  -d vendor.apnademand.com -d admin.apnademand.com -d api.apnademand.com \
  --email ops@apnademand.com --agree-tos --no-eff-email

# Certs land in /etc/letsencrypt/live/apnademand.com/ which is mounted
# read-only into the proxy container. Reload nginx to pick them up:
docker compose -f docker-compose.prod.yml exec proxy nginx -s reload
```

### Auto-renewal

Let's Encrypt certs last 90 days. Add a cron/systemd timer on the host:

```bash
# /etc/cron.d/certbot-renew  — twice daily renewal attempt + nginx reload
0 0,12 * * * root certbot renew --webroot -w /var/www/certbot --quiet \
  --deploy-hook "docker compose -f /opt/apnademand/docker-compose.prod.yml exec -T proxy nginx -s reload"
```

### HTTPS redirect (already configured)

`deploy/nginx/prod.conf` port-80 server block:

```nginx
server {
    listen 80 default_server;
    server_name _;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 301 https://$host$request_uri; }
}
```

Each `:443` vhost sets HSTS: `Strict-Transport-Security "max-age=63072000;
includeSubDomains; preload"`.

## 3. Topology B — AWS ACM (CloudFront / ALB)

1. Request a **public certificate** in ACM for `apnademand.com`, `*.apnademand.com`.
   - For CloudFront the cert MUST be in **us-east-1**; for ALB use the region of the ALB.
2. Validate via **DNS validation** (ACM gives CNAME records to add in Route 53 —
   one click if Route 53 hosts the zone). DNS validation auto-renews.
3. Attach the cert to the CloudFront distribution / ALB HTTPS (443) listener.
4. CloudFront: set **Viewer Protocol Policy = Redirect HTTP to HTTPS**.
   ALB: add an HTTP:80 listener rule that 301-redirects to HTTPS:443.
5. Point Route 53 ALIAS records at the CloudFront distribution / ALB.

## 4. Verification (after live setup — deferred)

```bash
curl -I http://apnademand.com           # expect 301 -> https
curl -I https://apnademand.com          # expect 200 + Strict-Transport-Security
curl -sS https://api.apnademand.com/health   # expect {"status":"ok", ...}
# TLS grade / chain check:
openssl s_client -connect apnademand.com:443 -servername apnademand.com </dev/null
```

## Deferred actions checklist (human operator)

- [ ] Register domain and delegate DNS
- [ ] Create A/CNAME records for root, www, vendor, admin, api
- [ ] Issue certificate (certbot for A, ACM DNS-validation for B)
- [ ] Confirm HTTP->HTTPS 301 and valid chain on every subdomain
- [ ] Configure certbot renewal timer (topology A only)
