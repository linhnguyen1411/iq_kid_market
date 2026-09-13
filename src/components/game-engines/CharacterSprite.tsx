import React from 'react';
import { Mascot, MascotPose } from '@ngochoinct/ui-builder/react';

export type CharacterTheme = 'monkey' | 'cat' | 'robot' | 'spaceship';

export interface CharacterSpriteProps {
  theme: CharacterTheme;
  size?: number;
  direction?: 'right' | 'down' | 'left' | 'up';
  isHit?: boolean;
  isGoal?: boolean;
  isRunning?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * 🐱 Pixel Cat Sprite (16x16 Authentic Retro Grid)
 */
function PixelCat({
  size = 32,
  direction = 'right',
  isHit = false,
  isGoal = false,
  isRunning = false,
}: Omit<CharacterSpriteProps, 'theme'>) {
  const isUp = direction === 'up';
  const isFlipped = direction === 'left';

  // State: Normal, Up (Back view), Hit (Dizzy/Cry), Goal (Celebrate/Happy)
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      style={{
        transform: isFlipped ? 'scaleX(-1)' : 'none',
        display: 'block',
        imageRendering: 'pixelated',
      }}
    >
      {/* Shadow */}
      <ellipse cx="12" cy="22" rx="7" ry="2" fill="rgba(0,0,0,0.25)" />

      {isUp ? (
        // BACK VIEW (Khi đi lên trên)
        <g>
          {/* Tai mèo */}
          <rect x="5" y="4" width="3" height="4" fill="#D97706" />
          <rect x="6" y="5" width="2" height="3" fill="#F59E0B" />
          <rect x="16" y="4" width="3" height="4" fill="#D97706" />
          <rect x="16" y="5" width="2" height="3" fill="#F59E0B" />

          {/* Đầu mèo sau gáy */}
          <rect x="6" y="6" width="12" height="8" fill="#F59E0B" />
          <rect x="7" y="5" width="10" height="2" fill="#F59E0B" />
          {/* Mảng màu cam sọc lưng */}
          <rect x="11" y="6" width="2" height="4" fill="#B45309" />
          <rect x="8" y="7" width="2" height="3" fill="#B45309" />
          <rect x="14" y="7" width="2" height="3" fill="#B45309" />

          {/* Thân mèo */}
          <rect x="7" y="13" width="10" height="7" fill="#F59E0B" />
          <rect x="8" y="14" width="8" height="5" fill="#D97706" />
          <rect x="11" y="14" width="2" height="4" fill="#B45309" />

          {/* Đuôi mèo ngoe nguẩy */}
          <rect x="15" y="15" width="2" height="2" fill="#D97706" />
          <rect x="17" y="13" width="2" height="3" fill="#F59E0B" />
          <rect x="18" y="11" width="2" height="3" fill="#FDE68A" />

          {/* Chân sau */}
          <rect x="7" y="20" width="3" height="2" fill="#FEF3C7" />
          <rect x="14" y="20" width="3" height="2" fill="#FEF3C7" />
        </g>
      ) : (
        // FRONT / SIDE VIEW
        <g>
          {/* Tai mèo trái */}
          <rect x="5" y="3" width="4" height="4" fill="#B45309" />
          <rect x="6" y="4" width="2" height="3" fill="#F59E0B" />
          <rect x="6" y="5" width="2" height="2" fill="#F43F5E" />

          {/* Tai mèo phải */}
          <rect x="15" y="3" width="4" height="4" fill="#B45309" />
          <rect x="16" y="4" width="2" height="3" fill="#F59E0B" />
          <rect x="16" y="5" width="2" height="2" fill="#F43F5E" />

          {/* Đầu mèo */}
          <rect x="5" y="6" width="14" height="8" fill="#F59E0B" />
          <rect x="6" y="5" width="12" height="1" fill="#F59E0B" />
          <rect x="4" y="8" width="1" height="5" fill="#F59E0B" />
          <rect x="19" y="8" width="1" height="5" fill="#F59E0B" />

          {/* Má lông & cằm trắng */}
          <rect x="5" y="10" width="4" height="4" fill="#FEF3C7" />
          <rect x="15" y="10" width="4" height="4" fill="#FEF3C7" />
          <rect x="9" y="11" width="6" height="3" fill="#FEF3C7" />

          {/* Má hồng */}
          <rect x="5" y="11" width="2" height="1" fill="#FDA4AF" />
          <rect x="17" y="11" width="2" height="1" fill="#FDA4AF" />

          {/* Râu mèo */}
          <rect x="2" y="10" width="3" height="1" fill="#78350F" />
          <rect x="2" y="12" width="3" height="1" fill="#78350F" />
          <rect x="19" y="10" width="3" height="1" fill="#78350F" />
          <rect x="19" y="12" width="3" height="1" fill="#78350F" />

          {/* Mũi & miệng */}
          <rect x="11.5" y="10.5" width="1.5" height="1" fill="#F43F5E" />
          <rect x="11" y="12" width="2" height="1" fill="#78350F" />

          {/* MẮT MÈO THEO TRẠNG THÁI */}
          {isHit ? (
            // Bị va chạm: Mắt xoay vòng X X và giọt nước mắt xanh
            <g>
              {/* Mắt trái X */}
              <rect x="7" y="8" width="1" height="1" fill="#1E293B" />
              <rect x="9" y="8" width="1" height="1" fill="#1E293B" />
              <rect x="8" y="9" width="1" height="1" fill="#1E293B" />
              <rect x="7" y="10" width="1" height="1" fill="#1E293B" />
              <rect x="9" y="10" width="1" height="1" fill="#1E293B" />
              {/* Mắt phải X */}
              <rect x="14" y="8" width="1" height="1" fill="#1E293B" />
              <rect x="16" y="8" width="1" height="1" fill="#1E293B" />
              <rect x="15" y="9" width="1" height="1" fill="#1E293B" />
              <rect x="14" y="10" width="1" height="1" fill="#1E293B" />
              <rect x="16" y="10" width="1" height="1" fill="#1E293B" />
              {/* Giọt nước mắt */}
              <rect x="18" y="11" width="2" height="3" fill="#38BDF8" />
            </g>
          ) : isGoal ? (
            // Về đích: Mắt cười tít ^ ^ và ngôi sao lấp lánh
            <g>
              <rect x="7" y="8" width="3" height="1" fill="#78350F" />
              <rect x="6" y="9" width="1" height="1" fill="#78350F" />
              <rect x="10" y="9" width="1" height="1" fill="#78350F" />

              <rect x="14" y="8" width="3" height="1" fill="#78350F" />
              <rect x="13" y="9" width="1" height="1" fill="#78350F" />
              <rect x="17" y="9" width="1" height="1" fill="#78350F" />
            </g>
          ) : (
            // Bình thường: Mắt tròn đen to long lanh có đốm sáng
            <g>
              <rect x="7" y="8" width="3" height="3" fill="#0F172A" />
              <rect x="7" y="8" width="1" height="1" fill="#FFFFFF" />
              <rect x="14" y="8" width="3" height="3" fill="#0F172A" />
              <rect x="14" y="8" width="1" height="1" fill="#FFFFFF" />
            </g>
          )}

          {/* Chuông cổ đỏ vàng */}
          <rect x="7" y="14" width="10" height="1" fill="#DC2626" />
          <rect x="11" y="14" width="2" height="2" fill="#FACC15" />
          <rect x="11.5" y="14.5" width="1" height="1" fill="#78350F" />

          {/* Thân mèo */}
          <rect x="7" y="15" width="10" height="5" fill="#F59E0B" />
          <rect x="9" y="15" width="6" height="5" fill="#FEF3C7" />

          {/* Đuôi mèo */}
          <rect x="16" y="17" width="2" height="2" fill="#D97706" />
          <rect x="18" y="15" width="2" height="3" fill="#F59E0B" />
          <rect x="19" y="13" width="2" height="3" fill="#FDE68A" />

          {/* Chân trước & móng */}
          {isRunning ? (
            <g>
              <rect x="7" y="19" width="3" height="3" fill="#FEF3C7" />
              <rect x="14" y="18" width="3" height="2" fill="#FEF3C7" />
            </g>
          ) : isGoal ? (
            <g>
              {/* Giơ 2 tay lên ăn mừng */}
              <rect x="4" y="12" width="3" height="3" fill="#FEF3C7" />
              <rect x="17" y="12" width="3" height="3" fill="#FEF3C7" />
              <rect x="8" y="19" width="3" height="2" fill="#FEF3C7" />
              <rect x="13" y="19" width="3" height="2" fill="#FEF3C7" />
            </g>
          ) : (
            <g>
              <rect x="7" y="19" width="3" height="2" fill="#FEF3C7" />
              <rect x="14" y="19" width="3" height="2" fill="#FEF3C7" />
            </g>
          )}
        </g>
      )}
    </svg>
  );
}

/**
 * 🚀 Pixel Spaceship / Rocket Sprite (Futuristic Retro 16x16)
 */
function PixelSpaceship({
  size = 32,
  direction = 'right',
  isHit = false,
  isGoal = false,
  isRunning = false,
}: Omit<CharacterSpriteProps, 'theme'>) {
  // Rocket naturally points UP. Rotate based on direction:
  const rotation =
    direction === 'right' ? 90 : direction === 'down' ? 180 : direction === 'left' ? 270 : 0;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      style={{
        transform: `rotate(${rotation}deg)`,
        transformOrigin: 'center center',
        display: 'block',
        imageRendering: 'pixelated',
      }}
    >
      {/* Shadow */}
      <ellipse cx="12" cy="12" rx="7" ry="7" fill="rgba(0,0,0,0.15)" />

      {/* Mũi phi thuyền (Nose cone) */}
      <rect x="11" y="2" width="2" height="2" fill="#EF4444" />
      <rect x="10" y="4" width="4" height="2" fill="#EF4444" />

      {/* Thân chính (Fuselage) */}
      <rect x="9" y="6" width="6" height="8" fill="#F8FAFC" />
      <rect x="8" y="8" width="8" height="6" fill="#F8FAFC" />
      {/* Sọc trang trí thân */}
      <rect x="9" y="8" width="1" height="6" fill="#E2E8F0" />
      <rect x="14" y="8" width="1" height="6" fill="#CBD5E1" />

      {/* Kính buồng lái (Cockpit Dome Glass) */}
      <rect x="10" y="7" width="4" height="4" fill="#06B6D4" />
      <rect x="11" y="8" width="2" height="2" fill="#22D3EE" />
      <rect x="10" y="7" width="1" height="1" fill="#FFFFFF" />

      {/* Cánh trái (Left wing) */}
      <rect x="6" y="11" width="3" height="5" fill="#EF4444" />
      <rect x="5" y="14" width="2" height="3" fill="#DC2626" />
      <rect x="7" y="16" width="2" height="2" fill="#B91C1C" />

      {/* Cánh phải (Right wing) */}
      <rect x="15" y="11" width="3" height="5" fill="#EF4444" />
      <rect x="17" y="14" width="2" height="3" fill="#DC2626" />
      <rect x="15" y="16" width="2" height="2" fill="#B91C1C" />

      {/* Động cơ đẩy (Thruster nozzle) */}
      <rect x="9" y="14" width="6" height="2" fill="#475569" />
      <rect x="10" y="16" width="4" height="1" fill="#334155" />

      {/* LỬA ĐỘNG CƠ / HIỆU ỨNG */}
      {isHit ? (
        // Khói va chạm
        <g>
          <rect x="10" y="17" width="4" height="3" fill="#94A3B8" />
          <rect x="8" y="19" width="3" height="3" fill="#64748B" />
          <rect x="13" y="19" width="3" height="3" fill="#CBD5E1" />
          {/* Tia điện hỏng */}
          <rect x="11" y="9" width="2" height="2" fill="#EF4444" />
        </g>
      ) : isGoal ? (
        // Siêu tốc đẩy cực quang khi thắng
        <g>
          <rect x="11" y="17" width="2" height="3" fill="#38BDF8" />
          <rect x="10" y="19" width="4" height="3" fill="#06B6D4" />
          <rect x="11" y="21" width="2" height="3" fill="#FFFFFF" />
        </g>
      ) : isRunning ? (
        // Đang bay (Lửa phun mạnh)
        <g>
          <rect x="11" y="17" width="2" height="2" fill="#FEF08A" />
          <rect x="10" y="18" width="4" height="2" fill="#F59E0B" />
          <rect x="11" y="20" width="2" height="3" fill="#EF4444" />
        </g>
      ) : (
        // Đang chờ (Ngọn lửa nhỏ)
        <g>
          <rect x="11" y="17" width="2" height="2" fill="#F59E0B" />
          <rect x="11.5" y="18.5" width="1" height="2" fill="#EF4444" />
        </g>
      )}
    </svg>
  );
}

/**
 * 🤖 Pixel Robot Sprite (Retro Sci-Fi Mecha 16x16)
 */
function PixelRobot({
  size = 32,
  direction = 'right',
  isHit = false,
  isGoal = false,
  isRunning = false,
}: Omit<CharacterSpriteProps, 'theme'>) {
  const isUp = direction === 'up';
  const isFlipped = direction === 'left';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      style={{
        transform: isFlipped ? 'scaleX(-1)' : 'none',
        display: 'block',
        imageRendering: 'pixelated',
      }}
    >
      {/* Shadow */}
      <ellipse cx="12" cy="22" rx="7" ry="2" fill="rgba(0,0,0,0.25)" />

      {/* Anten trên đầu */}
      <rect x="11" y="2" width="2" height="3" fill="#94A3B8" />
      <rect
        x="10"
        y="1"
        width="4"
        height="2"
        fill={isHit ? '#EF4444' : isGoal ? '#10B981' : '#F59E0B'}
      />

      {/* Đầu Robot */}
      <rect x="6" y="5" width="12" height="8" fill="#0284C7" />
      <rect x="7" y="4" width="10" height="1" fill="#38BDF8" />
      <rect x="6" y="5" width="1" height="8" fill="#38BDF8" />
      <rect x="17" y="5" width="1" height="8" fill="#0369A1" />

      {/* Tai robot 2 bên */}
      <rect x="4" y="7" width="2" height="4" fill="#64748B" />
      <rect x="18" y="7" width="2" height="4" fill="#64748B" />

      {isUp ? (
        // BACK VIEW (Lưng Robot)
        <g>
          {/* Lưng đầu có khe thông gió tản nhiệt */}
          <rect x="8" y="7" width="8" height="1" fill="#0C4A6E" />
          <rect x="8" y="9" width="8" height="1" fill="#0C4A6E" />
          <rect x="8" y="11" width="8" height="1" fill="#0C4A6E" />

          {/* Khối thân sau lưng */}
          <rect x="6" y="14" width="12" height="6" fill="#0284C7" />
          <rect x="7" y="13" width="10" height="1" fill="#0369A1" />

          {/* Bình pin năng lượng */}
          <rect x="8" y="15" width="8" height="4" fill="#0F172A" />
          <rect x="9" y="16" width="2" height="2" fill="#10B981" />
          <rect x="12" y="16" width="2" height="2" fill="#10B981" />
          <rect x="14" y="16" width="1" height="2" fill="#10B981" />
        </g>
      ) : (
        // FRONT / SIDE VIEW
        <g>
          {/* Kính màn hình mặt (Visor Screen) */}
          <rect x="7" y="7" width="10" height="4" fill="#0F172A" />

          {/* MẮT / VISOR LED THEO TRẠNG THÁI */}
          {isHit ? (
            // Mắt lỗi X X đỏ
            <g>
              <rect x="8" y="8" width="1" height="1" fill="#EF4444" />
              <rect x="10" y="8" width="1" height="1" fill="#EF4444" />
              <rect x="9" y="9" width="1" height="1" fill="#EF4444" />
              <rect x="8" y="10" width="1" height="1" fill="#EF4444" />
              <rect x="10" y="10" width="1" height="1" fill="#EF4444" />

              <rect x="13" y="8" width="1" height="1" fill="#EF4444" />
              <rect x="15" y="8" width="1" height="1" fill="#EF4444" />
              <rect x="14" y="9" width="1" height="1" fill="#EF4444" />
              <rect x="13" y="10" width="1" height="1" fill="#EF4444" />
              <rect x="15" y="10" width="1" height="1" fill="#EF4444" />
            </g>
          ) : isGoal ? (
            // Mắt trái tim hoặc cười xanh lấp lánh
            <g>
              <rect x="8" y="8" width="3" height="2" fill="#22D3EE" />
              <rect x="9" y="7" width="1" height="1" fill="#22D3EE" />
              <rect x="13" y="8" width="3" height="2" fill="#22D3EE" />
              <rect x="14" y="7" width="1" height="1" fill="#22D3EE" />
            </g>
          ) : (
            // Mắt LED xanh cyan bình thường
            <g>
              <rect x="8" y="8" width="3" height="2" fill="#22D3EE" />
              <rect x="9" y="8" width="1" height="1" fill="#FFFFFF" />
              <rect x="13" y="8" width="3" height="2" fill="#22D3EE" />
              <rect x="14" y="8" width="1" height="1" fill="#FFFFFF" />
            </g>
          )}

          {/* Cổ robot */}
          <rect x="10" y="13" width="4" height="1" fill="#64748B" />

          {/* Thân Robot */}
          <rect x="6" y="14" width="12" height="6" fill="#0284C7" />
          <rect x="7" y="14" width="10" height="1" fill="#38BDF8" />

          {/* Bảng đồng hồ ngực (Chest Meter) */}
          <rect x="8" y="15" width="8" height="4" fill="#0F172A" />
          <rect x="9" y="16" width="2" height="2" fill="#F43F5E" />
          <rect x="12" y="16" width="3" height="1" fill="#FACC15" />
          <rect x="12" y="17" width="2" height="1" fill="#38BDF8" />

          {/* Cánh tay Robot */}
          {isGoal ? (
            // Giơ cả 2 tay lên ăn mừng
            <g>
              <rect x="4" y="11" width="2" height="4" fill="#94A3B8" />
              <rect x="4" y="10" width="3" height="2" fill="#FACC15" />
              <rect x="18" y="11" width="2" height="4" fill="#94A3B8" />
              <rect x="17" y="10" width="3" height="2" fill="#FACC15" />
            </g>
          ) : (
            <g>
              <rect x="4" y="15" width="2" height="4" fill="#94A3B8" />
              <rect x="4" y="18" width="2" height="2" fill="#FACC15" />
              <rect x="18" y="15" width="2" height="4" fill="#94A3B8" />
              <rect x="18" y="18" width="2" height="2" fill="#FACC15" />
            </g>
          )}
        </g>
      )}

      {/* Chân / Bánh xích Robot */}
      {isRunning ? (
        <g>
          <rect x="7" y="20" width="4" height="2" fill="#334155" />
          <rect x="13" y="19" width="4" height="3" fill="#475569" />
          <rect x="6" y="21" width="12" height="1" fill="#0F172A" />
        </g>
      ) : (
        <g>
          <rect x="7" y="20" width="4" height="2" fill="#475569" />
          <rect x="13" y="20" width="4" height="2" fill="#475569" />
          <rect x="6" y="21" width="12" height="1" fill="#0F172A" />
        </g>
      )}
    </svg>
  );
}

/**
 * Bộ renderer chung cho toàn bộ nhân vật (Khỉ, Mèo, Phi thuyền, Robot)
 */
export function CharacterSprite({
  theme,
  size = 36,
  direction = 'right',
  isHit = false,
  isGoal = false,
  isRunning = false,
  className = '',
  style = {},
}: CharacterSpriteProps) {
  if (theme === 'cat') {
    return (
      <div className={`inline-flex items-center justify-center select-none ${className}`} style={style}>
        <PixelCat
          size={size}
          direction={direction}
          isHit={isHit}
          isGoal={isGoal}
          isRunning={isRunning}
        />
      </div>
    );
  }

  if (theme === 'spaceship') {
    return (
      <div className={`inline-flex items-center justify-center select-none ${className}`} style={style}>
        <PixelSpaceship
          size={size}
          direction={direction}
          isHit={isHit}
          isGoal={isGoal}
          isRunning={isRunning}
        />
      </div>
    );
  }

  if (theme === 'robot') {
    return (
      <div className={`inline-flex items-center justify-center select-none ${className}`} style={style}>
        <PixelRobot
          size={size}
          direction={direction}
          isHit={isHit}
          isGoal={isGoal}
          isRunning={isRunning}
        />
      </div>
    );
  }

  // Mặc định: Chú Khỉ Mascot 16-bit nguyên bản
  const pose: MascotPose = isHit
    ? 'cry'
    : isGoal
    ? 'celebrate'
    : direction === 'up'
    ? 'back'
    : isRunning
    ? 'run'
    : 'cheer';

  const isFlipped = direction === 'left';

  return (
    <div
      className={`inline-flex items-center justify-center select-none ${className}`}
      style={{
        transform: isFlipped ? 'scaleX(-1)' : undefined,
        ...style,
      }}
    >
      <Mascot pose={pose} size={size} style={{ imageRendering: 'pixelated' }} />
    </div>
  );
}

export default CharacterSprite;
