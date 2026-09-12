# Asset Guide

## Nguồn sự thật

- `source/` giữ PNG gốc và không bị chỉnh sửa.
- `src/assets/` giữ WebP được ứng dụng import khi build.
- `manifest/<category>.json` mô tả asset theo category.
- `src/lib/assets.ts` là registry TypeScript duy nhất và là đường import duy nhất cho component/feature.

## Trạng thái thư viện hiện tại

Thư viện hiện gồm 408 WebP asset thuộc các category: `mascot` (23), `icons` (10), `tiles` (282), `obstacles` (77), `backgrounds` (16), và `ui` (1). Mọi asset đều được định nghĩa trong `manifest/*.json` và đăng ký tại `src/lib/assets.ts`.

```text
source/mascot/            # PNG gốc
src/assets/mascot/        # WebP mascot
manifest/mascot.json      # metadata mascot
src/lib/assets.ts         # imports, mascots registry, MascotPose
```

## Quy chuẩn

- Không redraw, recolor, crop hoặc đổi tên asset đã có manifest hợp lệ.
- Dùng WebP trong `src/assets/`; PNG gốc luôn được giữ lại trong `source/`.
- Tên file và key dùng lowercase kebab-case. Key manifest `pose` phải khớp key registry và file WebP.
- Kích thước trong manifest là nguồn đúng cho artwork đã import; không resize mascot hiện có để ép một kích thước chung.
- Không import `.webp` trực tiếp ngoài `src/lib/assets.ts` và không tạo registry `index.ts` thứ hai.

## Thêm asset mới

1. Giữ PNG gốc tại `source/<category>/`.
2. Xuất WebP vào `src/assets/<category>/` mà không thay đổi artwork.
3. Thêm metadata vào `manifest/<category>.json`: category, key/pose, file, kích thước và tên PNG nguồn.
4. Thêm import, registry entry và union type vào `src/lib/assets.ts`.
5. Nếu asset có renderer riêng, cập nhật mapping của component đó tại một chỗ.
6. Chạy `npm run check` và `npm run build`.

## Cách dùng

Mascot chỉ được render qua component typed:

```tsx
<Mascot pose="cheer" size={72} />
```

## Checklist

- PNG gốc vẫn tồn tại.
- WebP nằm đúng category.
- Không có hash trùng trong category.
- Mỗi WebP có manifest và mỗi entry manifest có file.
- Mỗi asset có import/entry/type trong `src/lib/assets.ts`.
- Không có direct import trong feature/page.
