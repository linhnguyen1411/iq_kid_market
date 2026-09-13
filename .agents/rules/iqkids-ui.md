# IQKids Pixel UI — AI Agent Guidelines

Tài liệu hướng dẫn dành cho AI Agent khi làm việc với package `@ngochoinct/ui-builder`.

## 1. Giới thiệu

`@ngochoinct/ui-builder` là thư viện Pixel UI chính thức của **IQKids**, cung cấp các thành phần giao diện (React components), linh vật (Mascot), biểu tượng (PixelIcon), và hình nền (Backgrounds) mang phong cách **Pixel Art 16-bit** cho các ứng dụng gamification học tập.

---

## 2. Quy tắc sử dụng Mascot (`<Mascot />`)

* **Bắt buộc dùng `<Mascot />`**: Mọi biểu cảm, cảm xúc, hướng dẫn, thông báo thành công/thất bại hoặc avatar nhân vật TRONG ứng dụng IQKids đều BẮT BUỘC phải dùng `<Mascot />`.
* **TUYỆT ĐỐI KHÔNG DÙNG EMOJI**: Không dùng các ký tự Emoji (ví dụ: 😀, 🎉, 😢, 👍, 🎒, 🏆, v.v.) để thể hiện cảm xúc hay trạng thái nhân vật.
* **Cách import & sử dụng**:
  ```tsx
  import { Mascot } from "@ngochoinct/ui-builder/react";

  <Mascot pose="cheer" size={72} />
  ```

### Danh sách đầy đủ các `pose` Mascot (23 poses):

| Pose Key | Mô tả / Ngữ cảnh sử dụng |
| :--- | :--- |
| `angry` | Giận dữ, không đồng ý, lỗi nặng |
| `back` | Quay lưng lại, phía sau |
| `backpack` | Mang cặp sách, đi học, chuẩn bị |
| `banana` | Chuối, vui nhộn, đồ ăn |
| `celebrate` | Ăn mừng, chiến thắng, hoàn thành xuất sắc |
| `cheer` | Vui vẻ, cổ vũ, chào đón |
| `cool` | Đeo kính râm, ngầu, làm tốt lắm |
| `cry` | Khóc, buồn, thất bại, sai rồi |
| `excited` | Hào hứng, phấn khích |
| `idea` | Có ý tưởng, bóng đèn, gợi ý |
| `laptop` | Làm việc với máy tính, lập trình, học tập |
| `love` | Yêu thích, thả tim, hài lòng |
| `meditate` | Thiền, tập trung, bình tĩnh, chờ đợi |
| `read` | Đọc sách, học bài, nghiên cứu |
| `run` | Chạy, hành động, tiến lên, nhanh lên |
| `search` | Tìm kiếm, kính lúp, tra cứu |
| `shy-love` | Ngượng ngùng, e ấp |
| `sleep` | Ngủ, nghỉ ngơi, tạm dừng |
| `superhero` | Siêu nhân, anh hùng, xuất sắc |
| `surprise` | Bất ngờ, ngạc nhiên |
| `think` | Suy nghĩ, thắc mắc, câu hỏi |
| `trophy` | Cầm cúp, vô địch, thành tích cao |
| `wink` | Nháy mắt, hóm hỉnh, mẹo nhỏ |

---

## 3. Quy tắc sử dụng PixelIcon (`<PixelIcon />`)

* **Sử dụng `PixelIcon` chính thức**: Sử dụng `PixelIcon` cho các biểu tượng giao diện, chỉ số (XP, Coin), phần thưởng, xếp hạng.
* **Cách import & sử dụng**:
  ```tsx
  import { PixelIcon } from "@ngochoinct/ui-builder/react";

  <PixelIcon name="coin-gold" size={32} />
  <PixelIcon name="book-open" category="icons" size={48} />
  ```

### Danh sách asset icons hiện có (`category="icons"`):
* `book-open` — Sách đang mở
* `brain-pink` — Bộ não màu hồng / Tư duy
* `code-bracket-left` — Dấu ngoặc nhọn trái `<`
* `code-bracket-right` — Dấu ngoặc nhọn phải `>`
* `coin-gold` — Đồng xu vàng
* `crown-gold` — Vương miện vàng
* `medal-rank-1` — Huy chương Hạng 1
* `medal-rank-2` — Huy chương Hạng 2
* `medal-rank-3` — Huy chương Hạng 3
* `trophy-gold` — Cúp vàng

### Danh sách asset khác:
* **Obstacles & Objects** (`category="obstacles"`): 77 items
  * `question-block` — Khối chấm hỏi phần thưởng
  * **Stone / Đá (32 items)**: `obj-stone-001` đến `obj-stone-032`
  * **Tree / Cây lớn (5 items)**: `obj-tree-002`, `obj-tree-006`, `obj-tree-07`, `obj-tree-48x48-01`, `obj-tree-48x48-02`
  * **Flower / Hoa (8 items)**: `obj-flower-02`, `obj-flower-09`, `obj-flower-83`, `obj-flower-84`, `obj-flower-84-02`, `obj-flower-86`, `obj-flower-87`, `obj-flower-88`
  * **Grass Tuft / Bụi cỏ (18 items)**: `obj-grass-03`, `obj-grass-07`, `obj-grass-10` đến `18`, `obj-grass-81`, `obj-grass-82`, `obj-grass-84`, `obj-grass-85`, `obj-grass-86`, `obj-grass-89`
  * **Mushroom / Nấm (10 items)**: `obj-mushroom-05`, `obj-mushroom-09`, `obj-mushroom-09-02`, `obj-mushroom-15`, `obj-mushroom-16`, `obj-mushroom-17`, `obj-mushroom-18`, `obj-mushroom-83`, `obj-mushroom-84`, `obj-mushroom-85`
  * **Stump / Gốc cây (3 items)**: `obj-stump-01`, `obj-stump-02`, `obj-stump-04`
* **UI** (`category="ui"`): `chat-bubble`

---

## 4. Quy tắc sử dụng Background (`<PixelBackground />` & `/assets/backgrounds`)

* **Ưu tiên dùng `<PixelBackground />` hoặc WebP Background trong thư viện**: Dùng component `<PixelBackground name="..." />` hoặc asset WebP background có sẵn tại `/assets/backgrounds/`.
* **Cách import & sử dụng**:
  ```tsx
  import { PixelBackground, AssetProvider } from "@ngochoinct/ui-builder/react";

  // Dùng trực tiếp component
  <PixelBackground name="bg-01-skyday" fit="cover" />

  // Hoặc dùng container bọc nội dung với lớp phủ overlay
  <PixelBackground name="bg-04-forest" overlay="rgba(0,0,0,0.3)" style={{ minHeight: "400px" }}>
    <div className="p-6 text-white">Nội dung bài học</div>
  </PixelBackground>

  // Cấu hình AssetProvider toàn cục ở root ứng dụng (nếu custom path static assets)
  <AssetProvider baseUrl="/custom-assets">
    <App />
  </AssetProvider>
  ```
* **KHÔNG dùng CSS background thay thế**: Không thay thế nền khung cảnh học tập/game bằng màu CSS thuần (CSS solid colors) hoặc CSS gradient đơn điệu khi đã có WebP background phù hợp.
* **Danh sách Background WebP hiện có (đầy đủ mô tả bối cảnh)**:
  * `bg-01-skyday` — Ban ngày, bầu trời xanh & đồi cỏ (Daytime Sky & Hills)
  * `bg-02-sunset` — Hoàng hôn rực rỡ (Sunset Sky)
  * `bg-03-night` — Ban đêm, bầu trời nhiều sao (Starry Night Sky)
  * `bg-04-forest` — Rừng cây xanh tươi (Green Forest)
  * `bg-05` — Dãy núi tuyết, hồ nước & đồi thông (Snowy Mountains & Lake)
  * `bg-07` — Sa mạc, cây xương rồng & núi đá (Desert & Cacti)
  * `bg-08` — Bãi biển nhiệt đới, rặng dừa & biển xanh (Tropical Beach & Ocean)
  * `bg-09` — Lớp học IQ KIDS, bảng đen & bàn ghế học sinh (Classroom)
  * `bg-10` — Thư viện / Phòng học tập, tủ sách gỗ & cửa sổ nắng (Library & Study Room)
  * `bg-11` — Vũ trụ, hành tinh có vành đai & tinh thể tím (Outer Space & Galaxy)
  * `bg-12` — Mùa đông tuyết rơi, rừng thông phủ tuyết (Winter & Snow Landscape)
  * `bg-14` — Mùa thu lá vàng, rừng cây lá phong màu cam đỏ (Autumn Forest & Falling Leaves)
  * `bg-15` — Mùa hoa anh đào, hoa đào nở hồng & cánh hoa rơi (Spring & Sakura Blossoms)
  * `bg-16` — Lâu đài trên mây, đảo bay thần thoại & thác nước (Sky Castle & Floating Islands)
  * `background-1` — Nền tổng quát, đồng cỏ phong cảnh (General Prairie Landscape)
  * `background-404` — Nền trang lỗi 404 / Không tìm thấy (404 Not Found Page Background)

---

## 5. Quy tắc Pixel Art 16-bit

1. **Pixel-perfect rendering**: Luôn duy trì thuộc tính `image-rendering: pixelated` (hoặc `crisp-edges`) khi hiển thị các asset Pixel Art để tránh bị mờ mượt (anti-aliasing).
2. **Không tự ý sửa artwork gốc**: Không thay đổi màu sắc, vẽ lại (redraw), cắt ghép (crop) hoặc làm méo tỉ lệ khung hình của asset WebP hiện có.
3. **Giữ tỉ lệ chuẩn**: Sử dụng thuộc tính `size` của component `<Mascot />` hoặc `<PixelIcon />` để scale đồng dạng asset.

---

## 6. Thứ tự ưu tiên chọn Asset (Asset Priority)

Khi thiết kế hoặc tạo mới UI / Feature cho dự án IQKids, AI Agent phải tuân thủ nghiêm ngặt thứ tự ưu tiên sau:

1. **Mascot (`<Mascot />`)**: Chọn pose mascot phù hợp nhất để biểu thị nhân vật, trạng thái cảm xúc, phản hồi học tập hoặc mascot dẫn đường.
2. **PixelIcon (`<PixelIcon />`)**: Sử dụng icon pixel trong thư viện cho chỉ số, huy hiệu, phần thưởng, nút nhấn UI.
3. **Background**: Chọn hình nền WebP phù hợp ngữ cảnh không gian (skyday, sunset, night, forest, v.v.).
4. **Existing Asset**: Ưu tiên tối đa việc tái sử dụng các asset đã được khai báo và xuất bản trong `@ngochoinct/ui-builder`.
5. **New Asset**: Chỉ tạo hoặc thêm asset mới vào `source/<category>/` + `src/assets/<category>/` khi hoàn toàn không có asset hiện có nào đáp ứng được yêu cầu.

```
Mascot ──> PixelIcon ──> Background ──> Existing Asset ──> New Asset
```

---

## Pixel Typography Rules

Rules:

- Always use PixelVN fonts for Vietnamese UI.
- Never rasterize text into PNG.
- Text must remain editable.
- Use 8px for labels/buttons.
- Use 16px for dialog and menus.
- Use 24px for page titles.
- Preserve integer scaling only (1x,2x,3x,4x).

---

## 7. Map Editor Specification & Rules

* **Source of Truth**: Luôn đọc `specs/map-editor.agent.json` trước khi khởi tạo hoặc sinh mã nguồn liên quan đến Map Editor.
* **Grid Standard**: Lưới chuẩn 45 × 32 ô (tile size 32×32px).
* **Autotile Requirement**: Tính toán lại chỉ số Blob-47 cho các ô lân cận ngay sau mỗi thao tác vẽ/đổ/xóa (paint, fill, erase).
* **Asset Source**: Chỉ dùng asset công bố tại `manifest/tiles.json`, KHÔNG tự ý tạo placeholder asset.
* **Format Export**: Xuất định dạng Stage JSON chuẩn (`stage-001.json`) với đầy đủ `cols`, `rows`, `terrain`, `spawn`, `goal`.


