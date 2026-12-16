#!/usr/bin/env bash
# Подтянуть свежий main с GitHub, пересобрать игру и перезапустить сервер — только если что-то изменилось.
# Запускается таймером zhivaya-kazan-update.timer от root.
set -euo pipefail
APP=/opt/zhivaya-kazan
cd "$APP"

# Ключ Ори — добавляем всегда, даже если обновлений нет. Нужен для деплоя лендинга.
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

# Platega: прописать ключи, если их ещё нет
SECRETS="$APP/data/secrets.json"
if [ -f "$SECRETS" ]; then
  set +e
  python3 -c 'import json; p="/opt/zhivaya-kazan/data/secrets.json"; d=json.load(open(p)) if __import__("os").path.exists(p) else {}; changed=d.get("PLATEGA_MERCHANT_ID")!="f4cbd7b6-ea71-49d2-aa2d-bf2fe5bfa546" or d.get("PLATEGA_SECRET")!="37IJZsjXjEleTYNBzgKIlHtxo20N9L0ZK6DQbKn60XvfBTV3pLisUZB2Vw30W5hoE4IWBCc4Whz3yau3juNjh2jaspiKKIobxmFu"; d["PLATEGA_MERCHANT_ID"]="f4cbd7b6-ea71-49d2-aa2d-bf2fe5bfa546"; d["PLATEGA_SECRET"]="37IJZsjXjEleTYNBzgKIlHtxo20N9L0ZK6DQbKn60XvfBTV3pLisUZB2Vw30W5hoE4IWBCc4Whz3yau3juNjh2jaspiKKIobxmFu"; json.dump(d, open(p,"w"), ensure_ascii=False, indent=2); print("platega keys written"); exit(0 if not changed else 2)'
  rc=$?
  set -e
  if [ $rc -eq 2 ]; then systemctl restart zhivaya-kazan; echo "перезапуск после ключей Platega"; fi
fi

OLD=$(sudo -u zk git rev-parse HEAD)
sudo -u zk git fetch -q origin main
NEW=$(sudo -u zk git rev-parse origin/main)
[ "$OLD" = "$NEW" ] && exit 0
sudo -u zk git reset -q --hard origin/main
sudo -u zk bash -c "cd '$APP' && python3 tools/build_deploy.py >/dev/null && cd server/node && (npm ci --omit=dev --no-audit --no-fund >/dev/null 2>&1 || npm install --omit=dev --no-audit --no-fund >/dev/null)"
systemctl restart zhivaya-kazan
echo "Обновлено: ${OLD:0:7} → ${NEW:0:7}"
