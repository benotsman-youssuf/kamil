CREATE TABLE IF NOT EXISTS published_articles (
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  published_at TEXT NOT NULL,
  PRIMARY KEY (name, slug)
);
