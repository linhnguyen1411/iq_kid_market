UPDATE games 
SET category = 'vietnamese' 
WHERE template_code = 'language' 
   OR id LIKE 'pack_tieng_viet_%' 
   OR id LIKE 'pack_tieng_anh_%';

UPDATE games 
SET category = 'math' 
WHERE template_code = 'math' 
   OR id LIKE 'pack_toan_nhanh_%' 
   OR title ILIKE '%Toán%' 
   OR title ILIKE '%Phép tính%' 
   OR title ILIKE '%Cộng có nhớ%';

UPDATE games 
SET category = 'scratch' 
WHERE id = 'g_scratch_studio';

-- Đồng bộ category cho game_versions nếu có
UPDATE game_versions gv
SET category = g.category
FROM games g
WHERE gv.game_id = g.id;

SELECT category, count(*) AS total_games, 
       count(*) FILTER (WHERE is_published = true AND review_status = 'approved') AS published_games
FROM games 
GROUP BY category
ORDER BY total_games DESC;
