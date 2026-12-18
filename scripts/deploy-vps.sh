#!/usr/bin/env bash
# ==============================================================================
# SCRIPT DEPLOY IQ KIDS MARKET LÊN VPS 45.117.170.118
# Tên miền: https://iqkids.houseandlife.vn (House & Life ecosystem)
# An toàn cho VPS dùng chung: chỉ chạm user/DB/thư mục/service của iqkids,
# KHÔNG đụng tới cinnamongo, bds, varena, nongsanxanh, ecosystem-cms.
# ==============================================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT_DIR"

VPS_HOST="${VPS_HOST:-root@45.117.170.118}"
DOMAIN="iqkids.houseandlife.vn"
BASE_URL="https://${DOMAIN}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BUNDLE_FILE="/tmp/iqkids_deploy_${TIMESTAMP}.tgz"

echo "======================================================================"
echo "🚀 DEPLOY IQ KIDS MARKET → ${BASE_URL}"
echo "   VPS: ${VPS_HOST} | Thời gian: $(date)"
echo "======================================================================"

echo ""
echo "--- [1/6] PRE-FLIGHT CHECK (kết nối + baseline dịch vụ khác) ---"
ssh -o BatchMode=yes -o ConnectTimeout=8 "$VPS_HOST" "true" || {
  echo "❌ Không thể kết nối SSH tới $VPS_HOST"
  exit 1
}
check_other_services() {
  local label="$1"
  echo "   [$label]"
  ssh -o ConnectTimeout=8 "$VPS_HOST" '
    for port in 8080 3102 3050 3080 3180; do
      code=$(curl -s -o /dev/null --max-time 3 -w "%{http_code}" "http://127.0.0.1:${port}/" || echo "ERR")
      echo "     port ${port}: ${code}"
    done
    docker ps --filter "name=cinnamongo" --format "     docker {{.Names}}: {{.Status}}" 2>/dev/null || true
    for u in "https://houseandlife.vn/" "https://v-arena.houseandlife.vn/" "https://nongsanxanh.houseandlife.vn/"; do
      code=$(curl -s -o /dev/null --max-time 6 -w "%{http_code}" -L "$u" || echo "ERR")
      echo "     ${u}: ${code}"
    done
  '
}
check_other_services "TRƯỚC deploy"

echo ""
echo "--- [2/6] BACKUP CSDL IQ KIDS (nếu đã tồn tại trên VPS) ---"
HAS_DB=$(ssh -o ConnectTimeout=8 "$VPS_HOST" "cd /tmp && runuser -u postgres -- psql -tAc \"SELECT to_regclass('public.users') IS NOT NULL\" -d iqkids_db 2>/dev/null || echo f" | tr -d '[:space:]')
if [ "$HAS_DB" = "t" ]; then
  mkdir -p "$ROOT_DIR/data/backups"
  BACKUP_FILE="$ROOT_DIR/data/backups/iqkids_db_backup_${TIMESTAMP}.sql.gz"
  ssh -o ConnectTimeout=8 "$VPS_HOST" "cd /tmp && runuser -u postgres -- pg_dump -d iqkids_db | gzip -c" > "$BACKUP_FILE"
  gzip -t "$BACKUP_FILE"
  echo "   ✓ Backup: $BACKUP_FILE ($(ls -lh "$BACKUP_FILE" | awk '{print $5}'))"
else
  echo "   ℹ️ DB chưa tồn tại trên VPS (cài mới lần đầu) — sẽ restore từ dump local"
fi

echo ""
echo "--- [3/6] BUILD FRONTEND + CHẠY TEST BACKEND ---"
(cd "$ROOT_DIR/backend" && ./venv/Scripts/python.exe -m pytest tests/test_satellite_cms.py -q)
npm run build
echo "   ✓ Frontend build xong (dist/)"

echo ""
echo "--- [4/6] ĐÓNG GÓI & TẢI LÊN VPS ---"
tar -czf "$BUNDLE_FILE" \
  --exclude='backend/venv' \
  --exclude='backend/.pytest_cache' \
  --exclude='backend/__pycache__' \
  --exclude='backend/*/__pycache__' \
  --exclude='backend/*/*/__pycache__' \
  --exclude='backend/*.db' \
  --exclude='backend/.env' \
  --exclude='backend/tests' \
  --exclude='backend/test_be*.py' \
  dist backend public package.json scripts/nginx-iqkids.conf

scp -q "$BUNDLE_FILE" "${VPS_HOST}:/tmp/iqkids_bundle.tgz"
sed 's/\r$//' "$ROOT_DIR/scripts/vps-install.sh" | ssh -o ConnectTimeout=8 "$VPS_HOST" "cat > /tmp/iqkids_vps_install.sh"

LOCAL_DUMP="$ROOT_DIR/data/backups/iqkids_db_backup_20261019_141351.sql.gz"
if [ "$HAS_DB" != "t" ] && [ -f "$LOCAL_DUMP" ]; then
  scp -q "$LOCAL_DUMP" "${VPS_HOST}:/tmp/iqkids_db_dump.sql.gz"
  echo "   ✓ Đã tải bundle + dump DB backup local lên VPS"
else
  echo "   ✓ Đã tải bundle lên VPS"
fi
rm -f "$BUNDLE_FILE"

echo ""
echo "--- [5/6] CÀI ĐẶT / CẬP NHẬT TRÊN VPS ---"
ssh -o ConnectTimeout=15 "$VPS_HOST" "bash /tmp/iqkids_vps_install.sh"
ssh -o ConnectTimeout=8 "$VPS_HOST" "rm -f /tmp/iqkids_bundle.tgz /tmp/iqkids_vps_install.sh /tmp/iqkids_db_dump.sql.gz" || true

echo ""
echo "--- [6/6] XÁC MINH SAU DEPLOY ---"
sleep 2
echo "👉 Health:"
curl -sS --max-time 15 "${BASE_URL}/api/health" || true
echo ""
echo "👉 Manifest:"
curl -sS --max-time 15 "${BASE_URL}/.well-known/house-life-service.json" | head -c 600 || true
echo ""
echo "👉 Frontend HTTP: $(curl -s -o /dev/null --max-time 15 -w '%{http_code}' "${BASE_URL}/" || echo ERR)"
echo "👉 robots.txt HTTP: $(curl -s -o /dev/null --max-time 15 -w '%{http_code}' "${BASE_URL}/robots.txt" || echo ERR)"

check_other_services "SAU deploy"

echo ""
echo "======================================================================"
echo "🎉 DEPLOY HOÀN TẤT: ${BASE_URL}"
echo "======================================================================"
