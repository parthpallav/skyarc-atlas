-- Site operators keep map creatives, photos and site details up to date.
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'SITE_OPERATOR';
