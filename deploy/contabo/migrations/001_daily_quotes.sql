-- Thought of the Day / daily quotes
-- Run manually against miracle_times (local or Contabo):
--   mysql -u ... -p miracle_times < deploy/contabo/migrations/001_daily_quotes.sql

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `daily_quotes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `text_hi` varchar(500) NOT NULL,
  `text_en` varchar(500) NOT NULL,
  `starts_at` datetime NOT NULL,
  `expires_at` datetime NOT NULL,
  `created_by` bigint(20) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_daily_quotes_window` (`starts_at`,`expires_at`),
  KEY `idx_daily_quotes_expires` (`expires_at`),
  KEY `idx_daily_quotes_created_by` (`created_by`),
  CONSTRAINT `fk_daily_quotes_creator`
    FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
