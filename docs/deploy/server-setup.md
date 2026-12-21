# Server setup

How the production server is built, step by step, and why. Everything is created by hand in the AWS Console (browser); this file is what makes it repeatable.

## Overview

| Resource | Value |
|---|---|
| Region | `eu-north-1` (Stockholm) |
| Instance | `bookit-server`, `t4g.small` (ARM, 2 vCPU, 2 GiB) |
| OS | Ubuntu Server 26.04 LTS, 64-bit (Arm) |
| Disk | 20 GiB gp3, encrypted |
| Access | AWS Systems Manager Session Manager, no SSH, port 22 closed |
| Firewall | Security group `bookit-web`: inbound HTTP 80 from CloudFront only |
| Address | Elastic IP; its public DNS name is the CloudFront origin |
| App directory | `/opt/bookit/app`, owned by the system user `bookit` |

Every resource is tagged `Project=bookit`.

```
Internet ──HTTPS──▶ CloudFront ──HTTP :80──▶ EC2 (nginx ▶ backend ▶ postgres)
You ──AWS Console / IAM──▶ Session Manager ◀──outbound HTTPS── SSM agent on EC2
```

The CloudFront → EC2 hop is plain HTTP: without a domain there is no certificate for the origin. Accepted for now; HTTPS to the origin comes with a domain. The `X-Origin-Verify` secret stops other CloudFront distributions, not someone who can read traffic on that hop.

## 1. IAM role for the instance

IAM → Roles → Create role.

- Trusted entity: AWS service, use case **EC2**
- Permissions: `AmazonSSMManagedInstanceCore`
- Name: `bookit-ec2`, tag `Project=bookit`

The instance gets short-lived credentials for this role through the instance metadata service. No key is stored on disk. The policy only lets the SSM agent register and receive sessions; ECR pull and S3 backups are added later with the least privilege they need.

## 2. Security group

EC2 → Security Groups → Create security group.

- Name: `bookit-web`, VPC: default
- Inbound: HTTP (80) from the prefix list `com.amazonaws.global.cloudfront.origin-facing`
- No SSH rule
- Outbound: default (all traffic), needed by apt, Docker Hub, ECR and the SSM agent

The prefix list counts as about 55 rules against the per-group limit of 60, so keep it as the only inbound rule. It admits every CloudFront distribution, not only ours; nginx closes that gap by rejecting requests without the secret `X-Origin-Verify` header.

The security group is the firewall. ufw is not used: Docker publishes ports through its own iptables rules and bypasses it.

## 3. EC2 instance

EC2 → Instances → Launch instances.

| Section | Setting |
|---|---|
| Name and tags | `Name=bookit-server` (instances, volumes), `Project=bookit` (instances, volumes, network interfaces) |
| AMI | Ubuntu Server 26.04 LTS, architecture **64-bit (Arm)** (choose it before the instance type) |
| Instance type | `t4g.small` |
| Key pair | Proceed without a key pair |
| Network | default VPC, auto-assign public IP enabled, existing security group `bookit-web` only |
| Storage | 20 GiB gp3, Encrypted (key `aws/ebs`), delete on termination |
| IAM instance profile | `bookit-ec2` |
| Termination protection | Enable |
| Metadata | Accessible, **V2 only (token required)**, hop limit **1** |
| Credit specification | Standard |

- IMDSv2 with hop limit 1 keeps the role credentials away from containers and from SSRF.
- Standard credit mode slows the CPU down when credits run out instead of charging for extra CPU.
- Termination protection guards the database on the root volume until backups exist.

Check: Connect → Session Manager → Connect, then `uname -m` prints `aarch64`.

## 4. Elastic IP

EC2 → Elastic IPs → Allocate Elastic IP address (Amazon's pool, tags `Name=bookit-server-eip`, `Project=bookit`), then Actions → Associate Elastic IP address → instance `bookit-server`.

CloudFront accepts only a DNS name as an origin. The instance's public DNS name (`ec2-<ip>.eu-north-1.compute.amazonaws.com`) changes on every stop/start unless an Elastic IP is attached. Every public IPv4 address costs about $3.6 a month, attached or not: release the Elastic IP when the server is removed.

## 5. System updates

In a Session Manager session (run `bash` first; the session starts in `sh`):

```bash
sudo apt update
sudo apt full-upgrade -y
ls /var/run/reboot-required
```

Reboot with `sudo reboot` if the file exists.

Security updates install themselves every day (`unattended-upgrades`, enabled by default). Check:

```bash
cat /etc/apt/apt.conf.d/20auto-upgrades
systemctl is-enabled unattended-upgrades
timedatectl
```

The server clock stays in UTC; the demo reset timer sets its own time zone.

## 6. Swap

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-swappiness.conf
sudo sysctl --system
free -h
```

About 1.3 GiB is free before the app starts, and the Compose memory limits add up to about 1.5 GiB. Swap keeps a short spike from waking the OOM killer. Swap in steady use means the server is too small.

## 7. Docker

From Docker's own apt repository (the Ubuntu `docker.io` package lags behind):

```bash
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
printf 'Types: deb\nURIs: https://download.docker.com/linux/ubuntu\nSuites: %s\nComponents: stable\nSigned-By: /etc/apt/keyrings/docker.asc\n' "$(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}")" | sudo tee /etc/apt/sources.list.d/docker.sources
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo docker run --rm hello-world
```

Docker is not upgraded by `unattended-upgrades`; upgrade it deliberately with `apt`.

## 8. App user and directory

```bash
sudo useradd --system --create-home --home-dir /opt/bookit --shell /usr/sbin/nologin bookit
sudo usermod -aG docker bookit
sudo chmod 750 /opt/bookit
sudo -u bookit docker ps
```

`bookit` owns the app files and secrets, runs `docker compose` and the demo reset. It has no password and no login shell; act as it with `sudo -u bookit`. Membership in the `docker` group is root-equivalent, so this user is about one clear owner, not isolation (rootless Docker is a later option). The repository is checked out into `/opt/bookit/app`, next to the home directory's own files.

## 9. Nightly demo reset

Enabled after the first deploy, once the database exists. The units live in `deploy/systemd/`:

```bash
sudo systemctl link /opt/bookit/app/deploy/systemd/bookit-demo-reset.service /opt/bookit/app/deploy/systemd/bookit-demo-reset.timer
sudo systemctl enable --now bookit-demo-reset.timer
systemctl list-timers bookit-demo-reset.timer
```

Manual run and logs:

```bash
sudo systemctl start bookit-demo-reset.service
journalctl -u bookit-demo-reset.service -n 20
```

The timer runs at 03:00 Europe/Warsaw, a time that exists exactly once on both daylight saving changes. `Persistent=true` catches up after a night the server was off. That catch-up runs right at boot, often before the Postgres container accepts connections, so a failed run is retried every minute, up to 5 times in 15 minutes.

## Teardown

1. Instance → Change termination protection → off, then Terminate (the encrypted volume is deleted with it).
2. Elastic IPs → Release.
3. Security group `bookit-web` and role `bookit-ec2` cost nothing and can stay.
