-- Store account-level default story style and length preferences.
ALTER TABLE "User" ADD COLUMN "storyPreferenceJson" JSONB;
