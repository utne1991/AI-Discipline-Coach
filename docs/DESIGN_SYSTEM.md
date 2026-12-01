# AI Discipline Coach — Design System & Mobile UX Style Guide

Tài liệu này là quy chuẩn thiết kế chính thức (Design System) dành cho toàn bộ ứng dụng **AI Discipline Coach** — bao gồm màn hình Đăng nhập (`AuthGate`), thanh điều hướng ứng dụng (`App`), 4 tab chính (`Hôm nay`, `Lịch tập`, `Mục tiêu`, `Hồ sơ`), Chế độ Tập trung (`Focus Mode`), và các biểu đồ phân tích Recharts.

---

## 1. Triết lý thẩm mỹ: Precision Athletic Editorial

- **Mục tiêu trực quan**: Sắc nét, điềm tĩnh, dễ đọc trong 1 giây ngay cả khi đang tập thể thao trên điện thoại dưới ánh sáng ngoài trời (Light Mode) hoặc tập sáng sớm/tối muộn (Dark Mode).
- **Kỷ luật Zero-Pill**: Không lạm dụng chip/badge bo tròn `rounded-full` để trang trí. Trạng thái, số liệu và siêu dữ liệu hiển thị bằng phân cấp chữ rõ ràng, dấu chấm phân tách (`·`), hoặc ký hiệu số đơn cách (`font-mono-num`).
- **Phân tầng Single-Elevation**: Giữ bề mặt phẳng với đường viền tóc (`1px`) sắc nét thay vì chồng nhiều lớp `shadow-*` nặng nề. Chỉ `BottomSheet` modal sử dụng đổ bóng sâu (`shadow-2xl`) và lớp phủ `backdrop-blur-xs`.
- **Chống AI Slop**: Không dùng dải màu gradient cầu vồng/neon, không dùng nút bấm có hiệu ứng phát sáng, không dùng bố cục rườm rà che mất hành động chính.

---

## 2. Hệ thống màu Dual-Theme (Sáng / Tối / Hệ thống)

Ứng dụng sử dụng **Tailwind CSS v4** với `@custom-variant dark (&:where(.dark, .dark *));` trong `/src/index.css` kết hợp biến CSS ngữ nghĩa (`:root` và `.dark`) và script khởi động không nháy màn hình (`zero-flash`) trong `/index.html`.

### Quy tắc phân bổ 60 – 30 – 10
- **60% Bề mặt nền (Canvas)**: Tạo khoảng thở thị giác, hạn chế mỏi mắt.
- **30% Bề mặt thẻ & thành phần (Surface & Hairline)**: Phân tách nhóm thông tin rõ ràng.
- **10% Màu nhấn & ngữ nghĩa (Accent & Semantic)**: Tập trung duy nhất vào hành động chính (Deep Teal) và cảnh báo an toàn (Amber / Rose).

### Bảng Token màu chuẩn

| Vai trò ngữ nghĩa | CSS Variable | Light Mode | Dark Mode | Class Tailwind chuẩn |
| :--- | :--- | :--- | :--- | :--- |
| **Nền chính (Canvas)** | `--surface-canvas` | `#F6F7F8` | `#0B1117` | `bg-[#F6F7F8] dark:bg-[#0B1117]` |
| **Bề mặt thẻ (Card)** | `--surface-card` | `#FFFFFF` | `#121A23` | `bg-white dark:bg-[#121A23]` |
| **Thành phần lồng trong thẻ** | — | `#FFFFFF` | `#16202B` | `bg-white dark:bg-[#16202B]` |
| **Bề mặt phụ / Input / Track** | `--surface-subtle` | `#F1F5F9` | `#1A2430` | `bg-slate-50 dark:bg-[#1A2430]` |
| **Đường viền tóc (Hairline)** | `--border-hairline` | `#E2E8F0` | `#1E293B` | `border-slate-200/90 dark:border-slate-800` |
| **Chữ chính (Primary Text)** | `--text-primary` | `#0F172A` | `#F1F5F9` | `text-slate-900 dark:text-slate-100` |
| **Chữ phụ (Secondary Text)** | `--text-secondary` | `#475569` | `#94A3B8` | `text-slate-600 dark:text-slate-400` |
| **Màu nhấn chính (Primary Accent)** | `--accent-primary` | `#0F766E` (`teal-700`) | `#14B8A6` (`teal-500`) | `bg-teal-700 dark:bg-teal-600` / `text-teal-700 dark:text-teal-400` |
| **Cảnh báo thận trọng (Caution)** | `--status-caution` | `#B45309` (`amber-700`) | `#F59E0B` (`amber-500`) | `bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800/70` |
| **Cảnh báo nguy cơ / Lỗi (Danger)** | `--status-danger` | `#BE123C` (`rose-700`) | `#FB7185` (`rose-400`) | `bg-rose-50 dark:bg-rose-950/45 border-rose-200 dark:border-rose-800/70` |

### Quản lý trạng thái giao diện (Theme Persistence)
- Khóa lưu trữ `localStorage`: `adc_theme_mode` (`'light' | 'dark' | 'system'`, mặc định `'system'`).
- Mã nguồn thuần: `/src/lib/theme.ts` (`parseThemeMode`, `resolveThemeMode`, `getThemeColorMeta`, `getChartPalette`).
- Context React: `/src/contexts/ThemeContext.tsx` (`ThemeProvider`, `useTheme()`).
- Đồng bộ tự động `<meta name="theme-color">` theo chế độ hiện tại (`#F6F7F8` khi Sáng, `#0B1117` khi Tối) và lắng nghe sự kiện `prefers-color-scheme` của hệ điều hành.
- **Cấm tuyệt đối**: Không bao giờ dùng hack `filter: invert()` hay ghi đè `!important` cho Dark Mode; mọi thành phần đều phải khai báo cặp màu `dark:*` rõ ràng.

---

## 3. Hệ thống chữ (Typography Scale)

- **Phông chữ chính**: `Plus Jakarta Sans` (hỗ trợ đầy đủ dấu tiếng Việt, độ rõ nét cao trên màn hình di động).
- **Phông chữ số liệu & thời gian**: `JetBrains Mono` qua lớp tiện ích `.font-mono-num` (`font-variant-numeric: tabular-nums;`) — bắt buộc dùng cho phần trăm (`%`), đồng hồ đếm ngược nghỉ, số buổi, số phút, ngày dương lịch (`DD/MM/YYYY`) và phiên bản kế hoạch (`v1`, `v2`).

| Cấp độ | Class chuẩn | Ngữ cảnh sử dụng |
| :--- | :--- | :--- |
| **Page Title (H1)** | `text-lg sm:text-xl font-bold tracking-tight` | Tiêu đề chính mỗi tab |
| **Section Heading (H2)** | `text-base sm:text-lg font-bold tracking-tight` | Tiêu đề từng thẻ chiến lược / biểu đồ |
| **Sub-section (H3)** | `text-sm font-bold` | Nhóm bài tập, mục tiêu đo lường |
| **KPI Metric** | `text-xl sm:text-2xl font-mono-num font-bold` | Số tuần kỷ luật, tỷ lệ hoàn thành, chuỗi ngày |
| **Body Copy** | `text-sm leading-relaxed` | Nội dung giải thích, mô tả chiến lược |
| **Caption / Label** | `text-xs font-semibold` hoặc `text-[11px]` | Nhãn ô nhập, ghi chú an toàn, chú thích đo lường |

---

## 4. Khoảng cách, Bo góc & Công thái học Di động (Mobile Ergonomics)

### Quy tắc bo góc đồng tâm (Radius Nesting)
- **Bottom Sheet (Mobile)**: `rounded-t-3xl` (`24px` trên di động), `sm:rounded-2xl` (`16px` trên màn hình lớn).
- **Thẻ chính (`SurfaceCard`)**: `rounded-2xl` (`16px`), đệm `p-5 sm:p-6`.
- **Nút bấm, Ô nhập, Hộp nội dung con**: `rounded-xl` (`12px`).
- **Nút bên trong `SegmentedControl` / Ô lịch ngày**: `rounded-lg` (`8px`).

### Vùng chạm ngón cái (Thumb-Zone Ergonomics)
- **Kích thước vùng chạm tối thiểu**:
  - Nút hành động chuẩn (`Button size="md"`), ô nhập (`input`, `select`), nút đóng Bottom Sheet: **`min-h-[44px]`** (`44px × 44px`).
  - Nút CTA chính (`Button size="lg"`), thanh check-in nhanh, điều hướng 4 tab dưới cùng: **`min-h-[48px]`** đến **`56px`**.
- **Giới hạn chiều cao phần tử dính (`<= 15%` viewport)**:
  - Header trên cùng gọn nhẹ (`56px`), thanh 4 tab dưới cùng (`60px + pb-safe`). Tổng chiều cao cố định không vượt quá ngưỡng gây ngộp nội dung trên màn hình nhỏ.
  - Khi bật **Chế độ Tập trung (Focus Mode)** ở tab `Hôm nay`, thanh header chính và thanh 4 tab dưới được ẩn hoàn toàn để nhường toàn bộ không gian cho bài tập, đồng hồ nghỉ và nút check-in một chạm.
- **Tối ưu vùng an toàn (Safe Area)**: Sử dụng `.pb-safe` (`env(safe-area-inset-bottom)`) cho thanh điều hướng đáy, thanh check-in Focus Mode và chân `BottomSheet`.

---

## 5. Danh mục UI Primitives (`/src/components/ui/DesignSystem.tsx`)

Mọi tính năng mới cần ưu tiên tái sử dụng các thành phần chuẩn sau thay vì viết lặp class thủ công:

1. **`Button`**
   - Props: `variant?: 'primary' | 'secondary' | 'ghost' | 'danger'`, `size?: 'md' | 'lg'`, `fullWidth?: boolean`.
   - Tích hợp sẵn phản hồi chạm `active:scale-[0.98]`, viền focus bàn phím `focus-visible:outline-2`, và trạng thái `disabled`.
2. **`SurfaceCard`**
   - Props: `ariaLabel?: string`, `className?: string`.
   - Khung thẻ chuẩn hỗ trợ sẵn cặp màu nền/viền Light & Dark (`bg-white dark:bg-[#121A23] border-slate-200/90 dark:border-slate-800 rounded-2xl`).
3. **`SegmentedControl<T>`**
   - Props: `options`, `value`, `onChange`, `ariaLabel`, `fullWidth?`.
   - Dùng cho chuyển đổi chế độ **Sáng / Tối / Hệ thống**, **Theo ngày trong tuần / Theo tuần lịch**, và **Biểu đồ tuần / Lưới từng ngày**.
4. **`BottomSheet`**
   - Props: `open`, `onClose`, `title`, `subtitle?`, `children`, `footer?`.
   - Trượt từ cạnh dưới màn hình trên mobile (`ds-sheet-up`, có thanh kéo handle), tự chuyển thành hộp thoại căn giữa trên màn hình rộng (`sm:`), khóa cuộn nền, hỗ trợ nhấn `Escape` hoặc chạm vùng mờ để đóng.
   - Các điểm đang sử dụng:
     - **Tùy chọn hiển thị & tài khoản** (`App.tsx` — mở từ nút `"Tùy chọn"` trên thanh tiêu đề).
     - **Chọn phiên bản chiến lược** (`StrategyV2RoadmapPanel.tsx` — mở từ nút `"Chọn phiên bản"`).
5. **`AlertBanner`**
   - Props: `tone: 'info' | 'success' | 'warning' | 'danger'`, `title?`, `onDismiss?`.
   - Tự động gắn `role="alert"` (với `danger`) hoặc `role="status"` và chọn icon ngữ nghĩa tương ứng.
6. **`EmptyState`**
   - Props: `title`, `description`, `action?`.
   - Hiển thị thống nhất khi người dùng chưa có dữ liệu biểu đồ, chưa có lịch sử check-in hoặc chưa tạo lịch tập.
7. **`SkeletonBlock` & `AppBootstrapSkeleton`**
   - Trạng thái tải mượt mà đồng bộ cấu trúc layout thật khi khởi tạo dữ liệu người dùng, tránh giật bố cục (CLS).

---

## 6. Chuyển động & Trạng thái đồng nhất (Motion & States)

- **Nguyên tắc chuyển động (Compositor-Only)**:
  - Chỉ tạo hoạt ảnh trên thuộc tính tối ưu GPU (`transform`, `opacity`).
  - Thời lượng ngắn gọn: `150ms` cho phản hồi nút/tab/segmented control, `180ms–200ms` cho `.ds-fade-in` và `.ds-sheet-up`.
- **Hỗ trợ giảm chuyển động**: Quy tắc `@media (prefers-reduced-motion: reduce)` trong `/src/index.css` tự động tắt toàn bộ animation và giảm `transition-duration` về `0.01ms`.
- **Đồng bộ biểu đồ Recharts theo chế độ Sáng/Tối**:
  - Mọi biểu đồ cột trong `GoalOverviewDashboard.tsx` và `PlanTab.tsx` đều đọc `useTheme().chartPalette` để cập nhật đồng bộ màu lưới (`gridStroke`), màu trục (`axisTick`, `axisTickMuted`), màu nền cột (`barTrackFill`), màu thanh dữ liệu (`barPrimary`, `barPeak`, `barEmpty`), màu hover (`cursorFill`) và khung Tooltip.

---

## 7. Checklist kiểm duyệt giao diện trước khi phát hành

- [ ] Mọi màn hình (`AuthGate`, `Hôm nay`, `Focus Mode`, `Lịch tập`, `Mục tiêu`, `Hồ sơ`, `BottomSheet`, `ErrorBoundary`) đều đạt độ tương phản rõ ràng ở cả **Chế độ Sáng** và **Chế độ Tối**.
- [ ] Tất cả nút bấm và ô tương tác chính trên di động đạt kích thước chạm tối thiểu `44px × 44px`.
- [ ] Mọi con số thống kê, thời lượng, ngày tháng đều dùng `.font-mono-num`.
- [ ] Biểu đồ Recharts không có nhãn trục hoặc đường lưới chìm màu khi chuyển sang Dark Mode.
- [ ] Đã kiểm chứng `bun run test`, `bun run lint` và `bun run build` đều **PASS**.
