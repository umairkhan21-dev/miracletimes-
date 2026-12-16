-- Up to 5 images per article. Featured image stays on articles.featured_image_id.
-- Run manually against miracle_times (local or Contabo):
--   mysql -u ... -p miracle_times < deploy/contabo/migrations/002_article_images.sql

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `article_images` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `article_id` bigint(20) unsigned NOT NULL,
  `media_id` bigint(20) unsigned NOT NULL,
  `sort_order` int(10) unsigned NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_article_image` (`article_id`,`media_id`),
  KEY `idx_article_images_order` (`article_id`,`sort_order`),
  KEY `fk_article_images_media` (`media_id`),
  CONSTRAINT `fk_article_images_article` FOREIGN KEY (`article_id`) REFERENCES `articles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_article_images_media` FOREIGN KEY (`media_id`) REFERENCES `media` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO article_images (article_id, media_id, sort_order)
SELECT a.id, a.featured_image_id, 0
FROM articles a
WHERE a.featured_image_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM article_images ai
    WHERE ai.article_id = a.id AND ai.media_id = a.featured_image_id
  );
