# Vietnamese Pixel Fonts (`@ngochoinct/ui-builder`)

First-class 16-bit Vietnamese Pixel Font system integrated into the `@ngochoinct/ui-builder` asset library. Enables crisp, editable Vietnamese pixel art typography in web applications without rasterizing text into PNG images.

---

## 1. Available Fonts & Recommended Sizes

| Font Family | File | Category | Recommended Size | Usage / Context |
| :--- | :--- | :--- | :--- | :--- |
| **PixelVN 8x8** | `PixelVN_8x8.ttf` | bitmap | `8px` | Labels, buttons, badges, status bars |
| **PixelVN 16** | `PixelVN_16.ttf` | bitmap | `16px` | Dialog boxes, menus, chat bubbles, HUD |
| **PixelVN 24** | `PixelVN_24.ttf` | bitmap | `24px` | Page titles, header text, victory banners |

---

## 2. Vietnamese Character Support

Full support for all standard ASCII characters, numbers, common UI symbols, and complete Vietnamese Unicode accents (lowercase & uppercase):

- **Lowercase Vowels & Accents**:
  `ă â ê ô ơ ư đ`
  `à á ả ã ạ` | `ằ ắ ẳ ẵ ặ` | `ầ ấ ẩ ẫ ậ`
  `è é ẻ ẽ ẹ` | `ề ế ể ễ ệ`
  `ò ó ỏ õ ọ` | `ờ ớ ở ỡ ợ`
  `ù ú ủ ũ ụ` | `ừ ứ ử ữ ự`
  `ỳ ý ỷ ỹ ỵ`

- **Uppercase Vowels & Accents**:
  `Ă Â Ê Ô Ơ Ư Đ`
  `À Á Ả Ã Ạ` | `Ằ Ắ Ẳ Ẵ Ặ` | `Ầ Ấ Ẩ Ẫ Ậ`
  `È É Ẻ Ẽ Ẹ` | `Ề Ế Ể Ễ Ệ`
  `Ò Ó Ỏ Õ Ọ` | `Ờ Ớ Ở Ỡ Ợ`
  `Ù Ú Ủ Ũ Ụ` | `Ừ Ứ Ử Ữ Ự`
  `Ỳ Ý Ỷ Ỹ Ỵ`

---

## 3. Import Examples

### ES Module / TypeScript Import

```tsx
import { PixelVN8, PixelVN16, PixelVN24 } from "@ngochoinct/ui-builder";
```

Or direct asset path import:

```tsx
import PixelVN16 from "@ngochoinct/ui-builder/assets/fonts/PixelVN_16.ttf";
```

---

## 4. CSS `@font-face` Example

```css
@font-face {
  font-family: "PixelVN16";
  src: url("@ngochoinct/ui-builder/assets/fonts/PixelVN_16.ttf") format("truetype");
  font-weight: normal;
  font-style: normal;
  font-display: swap;
}

.pixel-text {
  font-family: "PixelVN16", monospace;
  font-size: 16px;
  line-height: 1;
  image-rendering: pixelated;
}
```

---

## 5. React Usage Example

```tsx
import React from "react";
import { PixelVN16, Mascot, PixelIcon } from "@ngochoinct/ui-builder";

export function QuestDialog() {
  return (
    <div style={{ fontFamily: "PixelVN16, monospace", fontSize: "16px" }}>
      <style>{`
        @font-face {
          font-family: 'PixelVN16';
          src: url('${PixelVN16}') format('truetype');
        }
      `}</style>

      <div className="flex items-center gap-3 bg-slate-900 text-white p-4 rounded border-2 border-amber-400">
        <Mascot pose="cheer" size={48} />
        <div>
          <h3 style={{ fontSize: "24px" }}>Chào mừng các bạn nhỏ!</h3>
          <p className="flex items-center gap-2">
            Hoàn thành bài tập để nhận được <PixelIcon name="coin-gold" size={16} /> 100 Xu!
          </p>
        </div>
      </div>
    </div>
  );
}
```
