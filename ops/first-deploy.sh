#!/usr/bin/env bash
# First deployment, once: the private GitHub repo, office.env, the release, and the
# nightly offsite backup.
#
#   ops/first-deploy.sh            # reads the AUD tag from a hidden prompt
#   pbcopy < … ; ops/first-deploy.sh --clipboard
#
# The team domain is the same Cloudflare account as travel's, so it is taken from
# ../travel/travel.env; only the new Access application's AUD tag is asked for.
# Nothing secret is printed or lands in shell history.
set -euo pipefail
cd "$(dirname "$0")/.."

# The address lives in the infra repo next to this one, like for ops/release.sh
HOST=$("$(dirname "$0")/../../infra/bin/vps" host)
VERSION=${VERSION:-0.1.0}
CRON='50 3 * * * /usr/local/bin/app-offsite.sh office /opt/office/data/office.db >> /var/log/app-backup.log 2>&1'

echo "== GitHub repo"
if git remote get-url origin >/dev/null 2>&1; then
	echo "origin is set, keeping it"
else
	# Private: the code holds no data, but nothing here needs to be public either
	gh repo create mqqx/office --private --source . --remote origin --push \
		--description "Invoices, time tracking and accounting for office.hmmr.dev"
fi

echo "== office.env"
if [[ -f office.env ]] && grep -qE '^CF_ACCESS_AUD=[0-9a-f]{64}$' office.env; then
	echo "office.env is already filled in, keeping it"
else
	team=$(grep -E '^CF_ACCESS_TEAM_DOMAIN=' ../travel/travel.env | tail -1 | cut -d= -f2-)
	[[ $team =~ ^[a-z0-9-]+\.cloudflareaccess\.com$ ]] || {
		echo "no usable CF_ACCESS_TEAM_DOMAIN in ../travel/travel.env" >&2
		exit 1
	}
	if [[ ${1:-} == --clipboard ]]; then
		aud=$(pbpaste | tr -d '[:space:]')
	else
		read -rsp "AUD tag of the office.hmmr.dev Access application: " aud
		echo
	fi
	[[ $aud =~ ^[0-9a-f]{64}$ ]] || { echo "that is not an AUD tag (64 hex characters)" >&2; exit 1; }
	umask 077
	printf 'CF_ACCESS_TEAM_DOMAIN=%s\nCF_ACCESS_AUD=%s\n' "$team" "$aud" > office.env
	echo "office.env written (AUD tag: ${#aud} characters)"
fi

echo "== release $VERSION"
# The only time the local env file goes to the host; later releases leave the host's alone
ops/release.sh "$VERSION" --push-env

echo "== offsite backup"
# Same key handling as release.sh: the VPS only knows the "ssh hetzner cloud" key
KEY=$(mktemp)
trap 'rm -f "$KEY"' EXIT
ssh-add -L | grep 'hetzner cloud' > "$KEY"
SSH=(ssh -o IdentitiesOnly=yes -i "$KEY" "$HOST")
# 03:50, after travel's 03:45, so the two never share the remote at the same moment
"${SSH[@]}" "test -x /usr/local/bin/app-offsite.sh || { echo 'app-offsite.sh is not installed, see infra README Backups' >&2; exit 1; }
	crontab -l 2>/dev/null | grep -qF 'app-offsite.sh office ' && echo 'cron line already there' \
	|| { (crontab -l 2>/dev/null; echo '$CRON') | crontab - && echo 'cron line added'; }"

echo "== first backup run, to see it work tonight's way"
"${SSH[@]}" "/usr/local/bin/app-offsite.sh office /opt/office/data/office.db >> /var/log/app-backup.log 2>&1 && tail -3 /var/log/app-backup.log"

echo
echo "Done. Open https://office.hmmr.dev, fill in Einstellungen and set the next number to your next invoice."
