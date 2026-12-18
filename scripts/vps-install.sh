#!/usr/bin/env bash
# ==============================================================================
# IQ KIDS MARKET — VPS INSTALL / UPDATE (chạy trực tiếp trên VPS 45.117.170.118)
# Idempotent: an toàn chạy lại nhiều lần, KHÔNG đụng tới các dịch vụ khác.
# Input: /tmp/iqkids_bundle.tgz (+ /tmp/iqkids_db_dump.sql.gz cho lần cài đầu)
# ==============================================================================
set -euo pipefail

APP_DIR="/opt/iqkids/app"
ENV_FILE="/opt/iqkids/backend.env"
DOMAIN="iqkids.houseandlife.vn"
BUNDLE="/tmp/iqkids_bundle.tgz"
DUMP="/tmp/iqkids_db_dump.sql.gz"
NGINX_AVAIL="/etc/nginx/sites-available/${DOMAIN}"
NGINX_ENABLED="/etc/nginx/sites-enabled/${DOMAIN}"

cd /tmp

echo "[1/8] Tạo user hệ thống & thư mục ứng dụng"
if ! id -u iqkids >/dev/null 2>&1; then
  useradd --system --home-dir /opt/iqkids --shell /usr/sbin/nologin --user-group iqkids
fi
mkdir -p "$APP_DIR" /opt/iqkids/logs /var/www/html
chmod 755 /opt/iqkids "$APP_DIR"

echo "[2/8] Giải nén mã nguồn + dist"
tar -xzf "$BUNDLE" -C "$APP_DIR"

echo "[3/8] Cấu hình môi trường (không in secret)"
if [ ! -f "$ENV_FILE" ]; then
  DB_PASSWORD=$(openssl rand -hex 16)
  JWT_SECRET_KEY=$(openssl rand -hex 32)
  JWT_REFRESH_SECRET_KEY=$(openssl rand -hex 32)
  CMS_CALLBACK_SECRET=$(openssl rand -hex 24)
  (
    umask 077
    cat > "$ENV_FILE" <<EOF
APP_ENV=production
ENV=production
IQKIDS_ENV=production
DATABASE_URL=postgresql+psycopg2://iqkids_user:${DB_PASSWORD}@127.0.0.1:5432/iqkids_db
CORS_ORIGINS=https://${DOMAIN}
IQKIDS_SERVICE_KEY=iqkids
IQKIDS_VERSION=1.0.0
IQKIDS_PUBLIC_URL=https://${DOMAIN}
IQKIDS_ADMIN_URL=https://${DOMAIN}/admin
IQKIDS_BRAND_NAME="IQ Kids"
IQKIDS_BRAND_OWNER="House & Life"
IQKIDS_HOTLINE="0905 777 594 (Mr. Linh)"
CMS_BASE_URL=https://houseandlife.vn
CMS_CALLBACK_SECRET=${CMS_CALLBACK_SECRET}
JWT_SECRET_KEY=${JWT_SECRET_KEY}
JWT_REFRESH_SECRET_KEY=${JWT_REFRESH_SECRET_KEY}
EOF
  )
  chown root:iqkids "$ENV_FILE"
  chmod 640 "$ENV_FILE"
  echo "   ✓ Đã tạo $ENV_FILE"
else
  echo "   ✓ Giữ nguyên $ENV_FILE hiện có"
fi

DATABASE_URL=$(grep -E '^DATABASE_URL=' "$ENV_FILE" | head -1 | cut -d= -f2-)
DB_PASSWORD=$(printf '%s' "$DATABASE_URL" | awk -F'[:@]' '{print $3}')
if [ -z "$DB_PASSWORD" ]; then
  echo "❌ Không đọc được mật khẩu DB từ DATABASE_URL" >&2
  exit 1
fi

echo "[4/8] Đảm bảo PostgreSQL role + database"
runuser -u postgres -- psql -q -v ON_ERROR_STOP=1 -v pw="$DB_PASSWORD" >/dev/null <<'SQL'
SELECT format('CREATE ROLE iqkids_user LOGIN PASSWORD %L', :'pw')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'iqkids_user');
\gexec
ALTER ROLE iqkids_user WITH LOGIN PASSWORD :'pw';
SELECT format('CREATE DATABASE iqkids_db OWNER iqkids_user')
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'iqkids_db');
\gexec
ALTER DATABASE iqkids_db OWNER TO iqkids_user;
SQL

HAS_USERS=$(runuser -u postgres -- psql -d iqkids_db -tAc "SELECT to_regclass('public.users') IS NOT NULL" | tr -d '[:space:]')
if [ "$HAS_USERS" != "t" ]; then
  if [ -f "$DUMP" ]; then
    echo "   → Khôi phục dữ liệu từ dump backup..."
    gunzip -c "$DUMP" | runuser -u postgres -- psql -v ON_ERROR_STOP=1 -q -d iqkids_db
    runuser -u postgres -- psql -v ON_ERROR_STOP=1 -q -d iqkids_db <<'SQL'
ALTER DATABASE iqkids_db OWNER TO iqkids_user;
ALTER SCHEMA public OWNER TO iqkids_user;
GRANT ALL ON SCHEMA public TO iqkids_user;
GRANT ALL ON ALL TABLES IN SCHEMA public TO iqkids_user;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO iqkids_user;
SQL
    echo "   ✓ Khôi phục DB xong"
  else
    echo "   ⚠️ DB rỗng và không có dump — app sẽ tự seed dữ liệu mặc định khi khởi động"
  fi
else
  echo "   ✓ Database đã có dữ liệu, bỏ qua restore"
fi
# Xoá dump tạm trên server sau khi restore (theo quy tắc bảo mật backup)
rm -f "$DUMP"

echo "[5/8] Cài Python venv & dependencies"
chown -R iqkids:iqkids "$APP_DIR"
if [ ! -x "$APP_DIR/backend/venv/bin/python" ]; then
  runuser -u iqkids -- python3 -m venv "$APP_DIR/backend/venv"
fi
runuser -u iqkids -- "$APP_DIR/backend/venv/bin/pip" install --no-cache-dir -q --upgrade pip
runuser -u iqkids -- "$APP_DIR/backend/venv/bin/pip" install --no-cache-dir -q -r "$APP_DIR/backend/requirements.txt"

echo "[6/8] Chạy Alembic migrations"
runuser -u iqkids -- bash -c 'set -a; . /opt/iqkids/backend.env; set +a; cd /opt/iqkids/app/backend && ./venv/bin/alembic upgrade head'

echo "[7/8] Cấu hình systemd & khởi động iqkids-api"
cat > /etc/systemd/system/iqkids-api.service <<'EOF'
[Unit]
Description=IQ Kids Market API
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=iqkids
Group=iqkids
WorkingDirectory=/opt/iqkids/app/backend
EnvironmentFile=/opt/iqkids/backend.env
ExecStart=/opt/iqkids/app/backend/venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --workers 1 --proxy-headers --forwarded-allow-ips=127.0.0.1
Restart=always
RestartSec=3
TimeoutStopSec=20
MemoryMax=512M
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable iqkids-api.service >/dev/null 2>&1 || true
systemctl restart iqkids-api.service

for _ in $(seq 1 45); do
  if curl -fsS --max-time 2 http://127.0.0.1:8001/api/health >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
if ! systemctl is-active --quiet iqkids-api; then
  echo "❌ iqkids-api không chạy được. Log gần nhất:" >&2
  journalctl -u iqkids-api -n 60 --no-pager >&2 || true
  exit 1
fi
curl -fsS --max-time 5 http://127.0.0.1:8001/api/health >/dev/null || {
  echo "❌ Health check nội bộ thất bại. Log:" >&2
  journalctl -u iqkids-api -n 60 --no-pager >&2 || true
  exit 1
}
echo "   ✓ iqkids-api đang chạy trên 127.0.0.1:8001"

echo "[8/8] Cấu hình Nginx + TLS Let's Encrypt"
if [ ! -f "/etc/letsencrypt/live/${DOMAIN}/fullchain.pem" ]; then
  cat > "$NGINX_AVAIL" <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};

    location ^~ /.well-known/acme-challenge/ {
        root /var/www/html;
        default_type "text/plain";
    }
    location / {
        return 404;
    }
}
EOF
  ln -sf "$NGINX_AVAIL" "$NGINX_ENABLED"
  nginx -t
  systemctl reload nginx
  certbot certonly --webroot -w /var/www/html -d "$DOMAIN" --non-interactive --agree-tos --keep-until-expiring \
    --account d6200e12e0a6b82a12db74b89fad5ed5 \
    || certbot certonly --webroot -w /var/www/html -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email
fi

cp "$APP_DIR/scripts/nginx-iqkids.conf" "$NGINX_AVAIL"
ln -sf "$NGINX_AVAIL" "$NGINX_ENABLED"
nginx -t
systemctl reload nginx
echo "   ✓ Nginx đã cấu hình cho https://${DOMAIN}"

echo "✅ HOÀN TẤT cài đặt/cập nhật IQ Kids trên VPS."
