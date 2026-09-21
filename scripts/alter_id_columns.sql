-- Mở rộng độ dài cột ID chống lỗi StringDataRightTruncation
ALTER TABLE user_achievements ALTER COLUMN id TYPE VARCHAR(100);
ALTER TABLE user_scratch_progress ALTER COLUMN id TYPE VARCHAR(100);
ALTER TABLE attempts ALTER COLUMN id TYPE VARCHAR(100);
ALTER TABLE wallet_transactions ALTER COLUMN id TYPE VARCHAR(100);

-- Kiểm tra lại schema
\d user_achievements
