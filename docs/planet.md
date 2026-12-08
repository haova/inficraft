# Planet X & Accretion Mechanics

Tài liệu mô tả cơ chế hoạt động của Planet X (`ENTITY_X_ID = "e6f637c0-909b-45b2-8f44-8d0ef533b775"`), từ cấu trúc hình học 64 hướng, dòng bụi vũ trụ, lực hấp dẫn, sụp đổ bề mặt cho tới bù tick offline.

## 1. Cấu trúc dữ liệu (`src/core/planet.ts`)

`PlanetEntity` kế thừa `EntityBase` và được lưu trong IndexedDB store `entities`:

- `id`: `"e6f637c0-909b-45b2-8f44-8d0ef533b775"`
- `kind`: `"planet"`
- `x`, `y`: tâm hệ tọa độ `(0, 0)` (nằm giữa viewport)
- `size`: tổng diện tích tích lũy (khởi đầu `1`, mỗi hạt bụi bám vào tăng `+1`)
- `sectorAreas`: mảng `64` số (`PLANET_SECTOR_COUNT = 64`), lưu diện tích riêng của từng hướng, luôn bảo toàn `Σ sectorAreas === size`.

### Quy đổi diện tích sang bán kính & cạnh bề mặt

Với bán kính đơn vị `PLANET_UNIT_RADIUS = 2.5` (tại `size = 1`, hành tinh tròn có bán kính `2.5px`):

- Bán kính tại hướng `i` (`θ_i = i * 2π / N`):
  `r_i = PLANET_UNIT_RADIUS * sqrt(N * sectorAreas[i])`
- 64 đỉnh nối thành đa giác khép kín, cho ra độ dài từng cạnh `edgeLengths[i]`, tổng chu vi `perimeter` và bán kính lớn nhất `maxRadius`.

## 2. Va chạm & Bồi tụ (`stickAreaAtAngle`)

- Khi bụi chạm bề mặt tại góc `hitAngle`, `+1` đơn vị diện tích được phân bổ theo trọng số cosine bình phương trong cung tiếp xúc `contactHalfAngle`:
  `contactHalfAngle = min(0.45 * π, max(stepAngle * 1.1, atan2(PLANET_UNIT_RADIUS, meanRadius)))`
- Lúc `size` nhỏ, cung tiếp xúc rộng giúp bề mặt phình tự nhiên thay vì tạo gai nhọn; khi `size` lớn, cung tiếp xúc thu hẹp dần về vài hướng ngay điểm chạm.

## 3. Sụp đổ cạnh cục bộ (`settleImpactZone`)

Va chạm tại `hitAngle` chỉ kích hoạt làm mượt cục bộ xung quanh vùng vừa chịu lực (`±2` hướng quanh `centerIndex`), không làm biến dạng các vùng không bị va chạm ở phía khác của hành tinh:

- Ngưỡng chênh lệch tối đa giữa hai hướng liền kề giảm dần theo kích thước (tự trọng lực kéo tròn hành tinh lớn):
  `maxRatio = 1 + 0.35 / (1 + sqrt(max(0, size - 1)) * 0.15)`
- Nếu `areas[i] > areas[neighbor] * maxRatio`, phần dư tràn sang hướng kề bên (`flow = ((excess) / (1 + maxRatio)) * 0.5`) và lan truyền cục bộ theo hàng đợi (tối đa `maxSteps = 48` bước), bảo toàn tuyệt đối tổng `size`.

## 4. Mô phỏng Online (`src/systems/universe.ts`)

Áp dụng khi số tick cần xử lý `ticks <= ONLINE_TICK_LIMIT` (`200` tick = `10` giây):

- **Dòng bụi (`DustParticle`)**: sinh ngẫu nhiên ở rìa ngoài màn hình với xác suất cố định `DUST_SPAWN_PROB_PER_TICK = 0.08` mỗi tick, hướng băng qua hành lang trung tâm `effectiveCorridorHalfWidth = max(220, maxRadius + 80)` với tốc độ `3.0 - 5.5` px/tick. Bụi chỉ tồn tại trên RAM, không lưu DB.
- **Lực hấp dẫn (`applyPlanetGravity`)**: hút bụi về tâm `(0, 0)` theo công thức làm mềm:
  `accel = (GRAVITY_CONSTANT * planet.size) / (distSq + softening^2)` với `GRAVITY_CONSTANT = 20` và `softening = max(8, maxRadius * 1.1)`.
- **Xoay & Va chạm**:
  - Planet X xoay đều với tốc độ nền `BASE_ROTATION_SPEED = 0.008` rad/tick.
  - Quỹ đạo đoạn `prev -> next` của bụi được xoay ngược `-planetRotation` về hệ cục bộ để kiểm tra va chạm với 64 cạnh đa giác (`findCollisionEdge`).
  - Mọi hạt chạm vào đều dính 100%, đồng thời tạo phản ứng: cộng mô-men xoắn vào `angularVelocity`, giật nhẹ (`recoilX`, `recoilY`) và sinh vòng sóng xung kích `ImpactEffect` (`maxAge = 14` tick) tại điểm chạm.

## 5. Bù tick Offline (`stepOfflineCatchup`)

Khi `ticks > ONLINE_TICK_LIMIT` (quay lại sau khi đóng tab hoặc ẩn tab lâu):

1. Tính xác suất bắt bụi mỗi tick `getCaptureProbPerTick`:
   - Tính tiết diện chiếu kết hợp hệ số hội tụ hấp dẫn xấp xỉ `gravityFocus <= 4`.
   - `captureProb = min(0.95, DUST_SPAWN_PROB_PER_TICK * min(1, projectedWidth / (2 * effectiveCorridorHalfWidth)))`.
2. Nhảy qua các lần bắt bụi bằng phân phối hình học (Geometric jump, tối đa `MAX_OFFLINE_JUMPS = 5000` bước):
   - Mỗi lần dính, chọn cạnh theo trọng số `edgeLengths[i] / perimeter` (`pickEdgeBySurfaceLength`), tỷ lệ thuận với độ dài bề mặt cạnh của hướng đó.
   - Gọi `stickAreaAtAngle` để cộng `+1` và chạy `settleImpactZone` cục bộ như lúc online.
3. Nếu vẫn còn `remainingTicks` sau `5000` bước nhảy, phần còn lại được chia thành `20` batch phân bổ theo tỷ lệ cạnh `edgeLengths[i] / perimeter`.
4. Cộng dồn góc xoay `planetRotation`, xóa phản ứng tức thời cũ và rải lại bụi đang bay (`seedAmbientDust`) để khung hình nối tiếp mượt mà.

## 6. Hiển thị & Lưu trữ

- **Render (`src/render/space.ts`, `src/render/universe.ts`)**: `worldLayer` đặt tại tâm màn hình; đa giác `planetGraphics` chỉ vẽ lại khi `planet.size` đổi, còn góc xoay, độ giật, bụi và `ImpactEffect` được nội suy mượt theo `tickProgress`.
- **Persistence (`src/core/db.ts`, `src/main.ts`)**: Planet X được tải lúc `bootstrap()` (hoặc tạo mới nếu chưa có) và lưu tự động vào store `entities` mỗi `AUTO_SAVE_INTERVAL_MS` (`5000ms`), cũng như lưu ngay sau khi bù tick offline.
