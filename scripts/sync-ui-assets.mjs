import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const sourceAssets = path.resolve(projectRoot, 'node_modules/@ngochoinct/ui-builder/assets');
const targetAssets = path.resolve(projectRoot, 'public/assets');

console.log('🔄 Đang đồng bộ Assets từ @ngochoinct/ui-builder sang public/assets...');

if (!fs.existsSync(sourceAssets)) {
  console.warn('⚠️ Không tìm thấy thư mục: ' + sourceAssets);
  process.exit(0);
}

try {
  if (!fs.existsSync(targetAssets)) {
    fs.mkdirSync(targetAssets, { recursive: true });
  }

  // Sao chép đè các thư mục assets
  fs.cpSync(sourceAssets, targetAssets, { recursive: true, force: true });

  const categories = fs.readdirSync(targetAssets);
  console.log(`✅ Đồng bộ thành công ${categories.length} danh mục assets vào public/assets!`);
  console.log('   Danh mục: ' + categories.join(', '));
} catch (err) {
  console.error('❌ Lỗi khi đồng bộ assets:', err);
  process.exit(1);
}
