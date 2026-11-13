#!/usr/bin/env bash
set -eu

if [ -z "${NOKUO_EDITOR_GIT_SSH_KEY:-}" ]; then
  echo '::error::NOKUO_EDITOR_GIT_SSH_KEY is required to install the private editor dependency.' >&2
  exit 1
fi

runner_temp="${RUNNER_TEMP:?RUNNER_TEMP is required}"
case "$(uname -s)" in
  MINGW*|MSYS*) runner_temp="$(cygpath -u "$runner_temp")" ;;
esac
ssh_dir="$runner_temp/nokuo-editor-ssh"
mkdir -p "$ssh_dir"
chmod 700 "$ssh_dir"
key_path="$ssh_dir/id_ed25519"
known_hosts_path="$ssh_dir/known_hosts"
printf '%s\n' "$NOKUO_EDITOR_GIT_SSH_KEY" | tr -d '\r' > "$key_path"
chmod 600 "$key_path"
printf '%s\n' '[fn.codingguy.cn]:222 ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIPvJWLzRMSb3xBZt9SVU00IBawQvl9KDUGRZJ2knL8P5' > "$known_hosts_path"
# 使用已核验的主机密钥，避免 CI 首次连接时交互确认或跳过校验。
printf -v quoted_key '%q' "$key_path"
printf -v quoted_hosts '%q' "$known_hosts_path"
printf 'GIT_SSH_COMMAND=ssh -i %s -o UserKnownHostsFile=%s -o IdentitiesOnly=yes -o StrictHostKeyChecking=yes\n' "$quoted_key" "$quoted_hosts" >> "${GITHUB_ENV:?GITHUB_ENV is required}"
