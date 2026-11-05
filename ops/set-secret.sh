#!/usr/bin/env bash
# Sets one secret in office.env from a hidden prompt and puts it live on the host:
#   ops/set-secret.sh ANTHROPIC_API_KEY
#   ops/set-secret.sh GITLAB_TOKEN
#
# The value never shows on screen, in the shell history or in a process list. Needs the
# "ssh hetzner cloud" key in the SSH agent (1Password) for the deploy; DEPLOY=0 skips it.
set -euo pipefail
cd "$(dirname "$0")/.."

NAME=${1:?usage: ops/set-secret.sh NAME}
ENV_FILE=${ENV_FILE:-office.env}
# The address lives in the infra repo next to this one, like for ops/release.sh
HOST=$("$(dirname "$0")/../../infra/bin/vps" host)
DIR=/opt/office

case "$NAME" in
ANTHROPIC_API_KEY) PATTERN='^sk-ant-[A-Za-z0-9_-]{20,}$' ;;
GITLAB_TOKEN) PATTERN='^gl[a-z]+-[A-Za-z0-9_.-]{20,}$' ;;
*) PATTERN='^[^[:space:]]+$' ;;
esac

read -rsp "$NAME (input hidden): " VALUE
echo
VALUE=${VALUE//[[:space:]]/}
if [[ ! $VALUE =~ $PATTERN ]]; then
	echo "That doesn't look like $NAME (${#VALUE} characters); nothing changed." >&2
	exit 1
fi

# Through the environment, not argv, so the value stays out of the process list
touch "$ENV_FILE"
chmod 600 "$ENV_FILE"
NAME="$NAME" VALUE="$VALUE" awk '
	BEGIN { line = ENVIRON["NAME"] "=" ENVIRON["VALUE"] }
	index($0, ENVIRON["NAME"] "=") == 1 { if (!done) print line; done = 1; next }
	{ print }
	END { if (!done) print line }
' "$ENV_FILE" > "$ENV_FILE.new"
mv "$ENV_FILE.new" "$ENV_FILE"
chmod 600 "$ENV_FILE"
unset VALUE
echo "$NAME saved in $ENV_FILE ($(grep -c "^$NAME=" "$ENV_FILE") line)."

[[ ${DEPLOY:-1} == 0 ]] && exit 0
KEY=$(mktemp)
trap 'rm -f "$KEY"' EXIT
ssh-add -L | grep 'hetzner cloud' > "$KEY"
SSH=(-o IdentitiesOnly=yes -i "$KEY")
scp -q "${SSH[@]}" "$ENV_FILE" "$HOST:$DIR/office.env"
ssh "${SSH[@]}" "$HOST" "cd $DIR && chmod 600 office.env && docker compose up -d --quiet-pull 2>&1 | tail -1"
echo "Live on the host; the app restarted with the new $NAME."
