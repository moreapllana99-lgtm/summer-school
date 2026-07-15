-- ============================================================================
-- BuildAI — Supabase Authentication Database Setup
-- ============================================================================
-- Copy this entire file into the Supabase SQL Editor and run it.
-- URL: https://supabase.com/dashboard/project/<your-project-id>/sql/new
--
-- What this creates:
--   1. profiles table (extends auth.users)
--   2. Row Level Security (RLS) — users can only read/update their own row
--   3. Auto-create profile on signup (trigger)
--   4. Auto-create profile on login if missing (function — call from client)
--   5. updated_at auto-timestamp
-- ============================================================================

-- 1. PROFILES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name   TEXT NOT NULL DEFAULT '',
    email       TEXT NOT NULL DEFAULT '',
    avatar_url  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index on email for lookups
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- ============================================================================
-- 2. ROW LEVEL SECURITY
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Users can read their own profile
CREATE POLICY "Users can view own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

-- Users can insert their own profile (used by the auto-create function)
CREATE POLICY "Users can insert own profile"
    ON public.profiles FOR INSERT
    WITH CHECK (auth.uid() = id);

-- Users can update their own profile
CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- Service role can manage all profiles (bypasses RLS)
-- This is automatic — no policy needed. The service_role key has full access.

-- ============================================================================
-- 3. FUNCTION: upsert_profile (call from client on login if profile missing)
--    This is a SECURITY DEFINER function so it can insert even if the user
--    hasn't confirmed their email yet (profiles insert policy checks auth.uid).
-- ============================================================================
CREATE OR REPLACE FUNCTION public.upsert_profile(
    p_full_name  TEXT,
    p_email      TEXT,
    p_avatar_url TEXT DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_profile public.profiles;
BEGIN
    INSERT INTO public.profiles (id, full_name, email, avatar_url)
    VALUES (auth.uid(), p_full_name, p_email, p_avatar_url)
    ON CONFLICT (id) DO UPDATE SET
        full_name  = EXCLUDED.full_name,
        email      = EXCLUDED.email,
        avatar_url = COALESCE(EXCLUDED.avatar_url, profiles.avatar_url),
        updated_at = now()
    RETURNING * INTO v_profile;

    RETURN v_profile;
END;
$$;

-- ============================================================================
-- 4. TRIGGER: auto-create profile on signup
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, email)
    VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
        COALESCE(NEW.email, '')
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 5. TRIGGER: auto-update updated_at
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_profiles_updated_at ON public.profiles;
CREATE TRIGGER set_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 6. ENABLE REALTIME (optional — live profile updates)
-- ============================================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;

-- ============================================================================
-- 7. VERIFICATION QUERIES (run after applying)
-- ============================================================================
-- Check tables exist:
--   SELECT table_name FROM information_schema.tables
--   WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
--   Expected: profiles

-- Check policies:
--   SELECT policyname, tablename, cmd FROM pg_policies
--   WHERE schemaname = 'public';
--   Expected: 3 policies on profiles (SELECT, INSERT, UPDATE)

-- Check triggers:
--   SELECT trigger_name, event_manipulation, event_object_table
--   FROM information_schema.triggers
--   WHERE trigger_schema = 'public';
--   Expected: set_profiles_updated_at
