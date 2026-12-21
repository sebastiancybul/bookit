# Deploy

Images are built on a laptop, stored in ECR under the commit SHA and pulled by the server. CloudFront provides HTTPS. The server itself is described in [server-setup.md](server-setup.md).

## Release

Laptop, on an up-to-date `main` (after `aws login`):

```bash
REGISTRY=$(aws sts get-caller-identity --query Account --output text).dkr.ecr.eu-north-1.amazonaws.com
TAG=$(git rev-parse --short=7 HEAD)
aws ecr get-login-password --region eu-north-1 | docker login --username AWS --password-stdin "$REGISTRY"
docker buildx build --platform linux/arm64 --provenance=false -t "$REGISTRY/bookit-backend:$TAG" --push ./backend
docker buildx build --platform linux/arm64 --provenance=false -t "$REGISTRY/bookit-frontend:$TAG" --push ./frontend
```

Server, in a Session Manager session, one line at a time:

```bash
bash
cd /
TAG=<commit SHA>
dc() { sudo -u bookit env HOME=/opt/bookit docker compose -f /opt/bookit/app/compose.prod.yaml --env-file /opt/bookit/app/.env.prod "$@"; }
sudo -u bookit env HOME=/opt/bookit git -C /opt/bookit/app pull --ff-only
sudo -u bookit sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$TAG/" /opt/bookit/app/.env.prod
dc pull
dc up -d --no-build
dc ps
```

- `--no-build` keeps a failed pull from starting a build on the 2 GiB server.
- Static files without a hash in the name (`favicon.svg`) need a CloudFront invalidation after a change.
- **Rollback:** the same server steps with the previous SHA, without `git pull`. Database migrations are not rolled back.

## Configuration

| Where | What |
|---|---|
| ECR | `bookit-backend`, `bookit-frontend`; immutable tags, last 10 images kept |
| IAM role `bookit-ec2` | inline policy `bookit-ecr-pull`: pull only, `bookit-*` repositories only |
| Server | `amazon-ecr-credential-helper`, set as `credHelpers` for the registry in `/opt/bookit/.docker/config.json` |
| `/opt/bookit/app/secrets/` (700) | `db_password.txt`, `jwt_secret.txt` (644), generated with `openssl rand`, no trailing newline |
| `/opt/bookit/app/.env.prod` (600) | `ORIGIN_VERIFY_SECRET`, `IMAGE_REGISTRY`, `IMAGE_TAG` |
| CloudFront origin | the server's public DNS name, HTTP only, custom header `X-Origin-Verify` = `ORIGIN_VERIFY_SECRET` |
| CloudFront `/api/*` | all methods, CachingDisabled, AllViewer, HSTS policy |
| CloudFront `Default (*)` | GET and HEAD, CachingOptimized, HSTS policy |

Do not change `db_password.txt` after the first start: Postgres keeps the original password.
