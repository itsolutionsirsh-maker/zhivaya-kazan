#!/usr/bin/env bash
# Подтянуть свежий main с GitHub, пересобрать игру и перезапустить сервер — только если что-то изменилось.
# Запускается таймером zhivaya-kazan-update.timer от root.
set -euo pipefail
APP=/opt/zhivaya-kazan
cd "$APP"
OLD=$(sudo -u zk git rev-parse HEAD)
sudo -u zk git fetch -q origin main
NEW=$(sudo -u zk git rev-parse origin/main)
[ "$OLD" = "$NEW" ] && exit 0
sudo -u zk git reset -q --hard origin/main
sudo -u zk bash -c "cd '$APP' && python3 tools/build_deploy.py >/dev/null && cd server/node && (npm ci --omit=dev --no-audit --no-fund >/dev/null 2>&1 || npm install --omit=dev --no-audit --no-fund >/dev/null)"
systemctl restart zhivaya-kazan
echo "Обновлено: ${OLD:0:7} → ${NEW:0:7}"

# Разовый шаг: добавить ключ Ори для деплоя лендинга atlantidaclub.com (не трогает игру).
ORI_KEY='ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAID8y/WThxrSL/ke67a9Vw2oQCAmIC6S60uWqYJM7xvjt ori@atlantida'
ZK_HOME=$(getent passwd zk | cut -d: -f6)
if [ -n "$ZK_HOME" ] && [ -d "$ZK_HOME" ]; then
  mkdir -p "$ZK_HOME/.ssh"
  touch "$ZK_HOME/.ssh/authorized_keys"
  if ! grep -qF "$ORI_KEY" "$ZK_HOME/.ssh/authorized_keys"; then
    echo "$ORI_KEY" >> "$ZK_HOME/.ssh/authorized_keys"
    chown -R zk:zk "$ZK_HOME/.ssh"
    chmod 700 "$ZK_HOME/.ssh"
    chmod 600 "$ZK_HOME/.ssh/authorized_keys"
    echo "Ключ Ори добавлен в authorized_keys пользователя zk"
  fi
fi
