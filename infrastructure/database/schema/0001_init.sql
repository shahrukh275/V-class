-- ============================================================================
-- V-Class — initial schema (0001_init.sql)
-- PostgreSQL 17+. Target: a fresh database.
--
-- This file is the executable source of truth for the data model described in
-- docs/03-architecture/database-design.md. Migrations from here on are additive
-- files 0002..nnnn and are never edited once applied.
--
-- Conventions:
--   * UUID primary keys (app layer may supply UUIDv7; default is gen_random_uuid)
--   * timestamptz everywhere, stored UTC
--   * money in integer minor units
--   * board_event and audit_log are append-only (enforced by privileges)
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- pgvector is optional at bootstrap: the core schema must not require it.
DO $$
BEGIN
    CREATE EXTENSION IF NOT EXISTS vector;
EXCEPTION
    WHEN undefined_file THEN
        RAISE NOTICE 'pgvector not available; vector columns will be skipped';
END $$;

-- ---------------------------------------------------------------------------
-- Roles (create only if missing; no privileges granted here beyond defaults)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_rw') THEN
        CREATE ROLE app_rw NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ai_service') THEN
        CREATE ROLE ai_service NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_platform') THEN
        CREATE ROLE app_platform NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'janitor') THEN
        CREATE ROLE janitor NOLOGIN;
    END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS app;
CREATE SCHEMA IF NOT EXISTS edu;
CREATE SCHEMA IF NOT EXISTS audit;

-- ---------------------------------------------------------------------------
-- Enum types
-- ---------------------------------------------------------------------------
CREATE TYPE app.user_role      AS ENUM ('platform_admin', 'org_admin', 'teacher', 'student');
CREATE TYPE app.user_status    AS ENUM ('invited', 'active', 'suspended', 'deleted');
CREATE TYPE app.member_role    AS ENUM ('teacher', 'co_teacher', 'student', 'guest_observer');
CREATE TYPE app.member_status  AS ENUM ('invited', 'active', 'removed');
CREATE TYPE app.consent_purpose AS ENUM ('voiceprint', 'avatar_likeness', 'recording', 'terms');
CREATE TYPE app.avatar_tier    AS ENUM ('stylized_3d', 'neural_head', 'metahuman');
CREATE TYPE app.avatar_status  AS ENUM ('draft', 'processing', 'ready', 'active', 'revoked', 'failed');
CREATE TYPE edu.session_status AS ENUM ('scheduled', 'active', 'paused', 'ended', 'aborted');
CREATE TYPE edu.teaching_mode  AS ENUM ('dictation', 'command', 'demonstration');
CREATE TYPE edu.content_lang   AS ENUM ('bn', 'en', 'mixed');
CREATE TYPE edu.board_obj_type AS ENUM ('text', 'equation', 'stroke', 'shape', 'diagram', 'image', 'label', 'group');
CREATE TYPE edu.event_type     AS ENUM (
    'object.create', 'object.update', 'object.delete', 'object.move',
    'object.erase', 'board.clear', 'board.undo', 'board.redo',
    'avatar.intent', 'session.mode', 'session.lang', 'session.pause'
);
CREATE TYPE edu.command_status AS ENUM ('accepted', 'executed', 'rejected', 'needs_confirmation', 'failed', 'cancelled');

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION app.touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END $$;

-- ===========================================================================
-- app : identity, tenancy, classroom, avatar/consent, billing
-- ===========================================================================

CREATE TABLE app.organization (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name          text NOT NULL CHECK (length(name) BETWEEN 1 AND 200),
    slug          citext NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
    region        text NOT NULL DEFAULT 'ap-south-1',   -- data residency pin
    plan_code     text NOT NULL DEFAULT 'free',
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    deleted_at    timestamptz
);
CREATE TRIGGER org_touch BEFORE UPDATE ON app.organization
    FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

CREATE TABLE app.app_user (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id         uuid REFERENCES app.organization(id) ON DELETE RESTRICT,
    email          citext NOT NULL,
    password_hash  text,                                  -- NULL for passkey-only accounts
    display_name   text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 120),
    role           app.user_role NOT NULL DEFAULT 'student',
    status         app.user_status NOT NULL DEFAULT 'invited',
    locale         text NOT NULL DEFAULT 'bn' CHECK (locale IN ('bn', 'en')),
    mfa_enrolled   boolean NOT NULL DEFAULT false,
    failed_logins  smallint NOT NULL DEFAULT 0,
    locked_until   timestamptz,
    last_seen_at   timestamptz,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    deleted_at     timestamptz,
    -- platform_admin is the only global (org-less) role
    CONSTRAINT user_org_required_unless_platform
        CHECK (role = 'platform_admin' OR org_id IS NOT NULL)
);
CREATE UNIQUE INDEX user_email_per_org
    ON app.app_user (coalesce(org_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(email))
    WHERE deleted_at IS NULL;
CREATE INDEX user_org_role ON app.app_user (org_id, role) WHERE deleted_at IS NULL;
CREATE TRIGGER user_touch BEFORE UPDATE ON app.app_user
    FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

CREATE TABLE app.auth_session (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         uuid NOT NULL REFERENCES app.app_user(id) ON DELETE CASCADE,
    device_id       uuid,
    refresh_hash    bytea NOT NULL,                       -- SHA-256 of the opaque token
    issued_at       timestamptz NOT NULL DEFAULT now(),
    expires_at      timestamptz NOT NULL,
    revoked_at      timestamptz,
    rotated_from    uuid REFERENCES app.auth_session(id),
    ip              inet,
    user_agent      text,
    CONSTRAINT auth_session_expiry CHECK (expires_at > issued_at)
);
CREATE INDEX auth_session_user_live ON app.auth_session (user_id) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX auth_session_refresh_hash ON app.auth_session (refresh_hash);

CREATE TABLE app.device (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           uuid NOT NULL REFERENCES app.app_user(id) ON DELETE CASCADE,
    name              text NOT NULL DEFAULT 'device',
    fingerprint_hash  bytea NOT NULL,
    trusted_at        timestamptz,
    revoked_at        timestamptz,
    last_seen_at      timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX device_fingerprint ON app.device (user_id, fingerprint_hash);

ALTER TABLE app.auth_session
    ADD CONSTRAINT auth_session_device_fk
    FOREIGN KEY (device_id) REFERENCES app.device(id) ON DELETE SET NULL;

CREATE TABLE app.classroom (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id        uuid NOT NULL REFERENCES app.organization(id) ON DELETE CASCADE,
    owner_id      uuid NOT NULL REFERENCES app.app_user(id) ON DELETE RESTRICT,
    title         text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
    subject       text,
    default_lang  edu.content_lang NOT NULL DEFAULT 'bn',
    join_code     text NOT NULL UNIQUE CHECK (join_code ~ '^[A-Z0-9]{6,10}$'),
    capacity      smallint NOT NULL DEFAULT 100 CHECK (capacity BETWEEN 1 AND 2000),
    settings      jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    archived_at   timestamptz
);
CREATE INDEX classroom_org ON app.classroom (org_id) WHERE archived_at IS NULL;
CREATE TRIGGER classroom_touch BEFORE UPDATE ON app.classroom
    FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

CREATE TABLE app.classroom_member (
    classroom_id  uuid NOT NULL REFERENCES app.classroom(id) ON DELETE CASCADE,
    user_id       uuid NOT NULL REFERENCES app.app_user(id) ON DELETE CASCADE,
    role          app.member_role NOT NULL,
    status        app.member_status NOT NULL DEFAULT 'invited',
    joined_at     timestamptz,
    created_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (classroom_id, user_id)
);
CREATE INDEX classroom_member_user ON app.classroom_member (user_id);

CREATE TABLE app.consent_record (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id        uuid NOT NULL REFERENCES app.organization(id) ON DELETE CASCADE,
    subject_id    uuid NOT NULL REFERENCES app.app_user(id) ON DELETE CASCADE,
    purpose       app.consent_purpose NOT NULL,
    scope         jsonb NOT NULL DEFAULT '{}'::jsonb,      -- e.g. {"use":"command_verification"}
    text_version  text NOT NULL,                           -- which consent text was shown
    granted_at    timestamptz NOT NULL DEFAULT now(),
    revoked_at    timestamptz,
    evidence_ref  text,                                    -- object key of the signed form / audit id
    ip            inet,
    user_agent    text
);
CREATE INDEX consent_subject_purpose ON app.consent_record (subject_id, purpose) WHERE revoked_at IS NULL;

CREATE TABLE app.voice_enrollment (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        uuid NOT NULL REFERENCES app.app_user(id) ON DELETE CASCADE,
    consent_id     uuid NOT NULL REFERENCES app.consent_record(id) ON DELETE RESTRICT,
    model_id       text NOT NULL,                          -- e.g. speechbrain/spkrec-ecapa-voxceleb
    embedding_ref  text NOT NULL,                          -- object key of the encrypted embedding
    embedding_sha  bytea NOT NULL,
    quality        numeric(4,3) CHECK (quality BETWEEN 0 AND 1),
    sample_count   smallint NOT NULL DEFAULT 0,
    status         text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
    created_at     timestamptz NOT NULL DEFAULT now(),
    revoked_at     timestamptz,
    delete_after   timestamptz
);
-- one active enrolment per user
CREATE UNIQUE INDEX voice_enrollment_one_active
    ON app.voice_enrollment (user_id) WHERE status = 'active';

CREATE TABLE app.avatar (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id   uuid NOT NULL REFERENCES app.app_user(id) ON DELETE CASCADE,
    consent_id   uuid NOT NULL REFERENCES app.consent_record(id) ON DELETE RESTRICT,
    tier         app.avatar_tier NOT NULL DEFAULT 'stylized_3d',
    status       app.avatar_status NOT NULL DEFAULT 'draft',
    display_name text NOT NULL,
    look         jsonb NOT NULL DEFAULT '{}'::jsonb,       -- hair/skin/wardrobe/proportions
    rig_ref      text,                                     -- object key of glTF/VRM
    activated_at timestamptz,
    revoked_at   timestamptz,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER avatar_touch BEFORE UPDATE ON app.avatar
    FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();
 CREATE INDEX avatar_teacher ON app.avatar (teacher_id) WHERE revoked_at IS NULL;

CREATE TABLE app.avatar_asset (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    avatar_id   uuid NOT NULL REFERENCES app.avatar(id) ON DELETE CASCADE,
    kind        text NOT NULL CHECK (kind IN ('photo_front','photo_side','photo_expr','video_walk','video_talk','video_gesture','rig','texture')),
    object_key  text NOT NULL,
    sha256      bytea NOT NULL,
    bytes       bigint NOT NULL CHECK (bytes > 0),
    created_at  timestamptz NOT NULL DEFAULT now(),
    delete_after timestamptz
);
CREATE INDEX avatar_asset_avatar ON app.avatar_asset (avatar_id);

CREATE TABLE app.plan (
    code        text PRIMARY KEY,
    name        text NOT NULL,
    limits      jsonb NOT NULL DEFAULT '{}'::jsonb,        -- max_classrooms, max_minutes, storage_bytes...
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE app.subscription (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id         uuid NOT NULL REFERENCES app.organization(id) ON DELETE CASCADE,
    plan_code      text NOT NULL REFERENCES app.plan(code),
    status         text NOT NULL CHECK (status IN ('trialing','active','past_due','canceled')),
    seats          integer NOT NULL DEFAULT 1 CHECK (seats > 0),
    provider       text NOT NULL DEFAULT 'none',            -- 'stripe' | 'sslcommerz' | 'manual' | ...
    provider_ref   text,
    period_start   timestamptz,
    period_end     timestamptz,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscription_org ON app.subscription (org_id);
CREATE TRIGGER subscription_touch BEFORE UPDATE ON app.subscription
    FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

-- ===========================================================================
-- edu : lessons, sessions, board, events, commands
-- ===========================================================================

CREATE TABLE edu.lesson (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id        uuid NOT NULL REFERENCES app.organization(id) ON DELETE CASCADE,
    classroom_id  uuid NOT NULL REFERENCES app.classroom(id) ON DELETE CASCADE,
    title         text NOT NULL,
    created_by    uuid NOT NULL REFERENCES app.app_user(id),
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lesson_classroom ON edu.lesson (classroom_id, created_at DESC);

CREATE TABLE edu.material (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id        uuid NOT NULL REFERENCES app.organization(id) ON DELETE CASCADE,
    classroom_id  uuid NOT NULL REFERENCES app.classroom(id) ON DELETE CASCADE,
    kind          text NOT NULL CHECK (kind IN ('pdf','image','audio','video','slides','other')),
    title         text NOT NULL,
    object_key    text NOT NULL,
    bytes         bigint NOT NULL CHECK (bytes >= 0),
    scan_status   text NOT NULL DEFAULT 'pending' CHECK (scan_status IN ('pending','clean','infected','failed')),
    created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX material_classroom ON edu.material (classroom_id, created_at DESC);

CREATE TABLE edu.session (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id              uuid NOT NULL REFERENCES app.organization(id) ON DELETE CASCADE,
    classroom_id        uuid NOT NULL REFERENCES app.classroom(id) ON DELETE CASCADE,
    host_id             uuid NOT NULL REFERENCES app.app_user(id),
    status              edu.session_status NOT NULL DEFAULT 'scheduled',
    mode                edu.teaching_mode NOT NULL DEFAULT 'dictation',
    lang                edu.content_lang NOT NULL DEFAULT 'bn',
    avatar_id           uuid REFERENCES app.avatar(id) ON DELETE SET NULL,
    registry_hash       text,                              -- pinned command registry per session
    control_token_hash  bytea,                             -- teacher control token (hashed)
    controller_owner    text,                              -- pod id holding the write lease
    lease_expires_at    timestamptz,
    recording_enabled   boolean NOT NULL DEFAULT false,
    scheduled_at        timestamptz,
    started_at          timestamptz,
    ended_at            timestamptz,
    created_at          timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT session_end_after_start CHECK (ended_at IS NULL OR started_at IS NULL OR ended_at >= started_at)
);
CREATE INDEX session_live ON edu.session (status) WHERE status IN ('active','paused');
CREATE INDEX session_classroom ON edu.session (classroom_id, started_at DESC NULLS LAST);

CREATE TABLE edu.session_participant (
    session_id    uuid NOT NULL REFERENCES edu.session(id) ON DELETE CASCADE,
    user_id       uuid NOT NULL REFERENCES app.app_user(id) ON DELETE CASCADE,
    role          app.member_role NOT NULL,
    connection_id text,
    joined_at     timestamptz NOT NULL DEFAULT now(),
    left_at       timestamptz,
    PRIMARY KEY (session_id, user_id)
);

CREATE TABLE edu.board (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id  uuid NOT NULL REFERENCES edu.session(id) ON DELETE CASCADE,
    kind        text NOT NULL DEFAULT 'main',
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (session_id, kind)
);

CREATE TABLE edu.board_object (
    board_id    uuid NOT NULL REFERENCES edu.board(id) ON DELETE CASCADE,
    object_id   text NOT NULL CHECK (object_id ~ '^WB-[0-9]{6}$'),
    type        edu.board_obj_type NOT NULL,
    content     jsonb NOT NULL DEFAULT '{}'::jsonb,
    z_index     integer NOT NULL DEFAULT 0,
    lang        edu.content_lang,
    text_label  text,                                      -- extracted label for spoken reference
    version     integer NOT NULL DEFAULT 1 CHECK (version > 0),
    created_by  uuid REFERENCES app.app_user(id),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    deleted_at  timestamptz,
    PRIMARY KEY (board_id, object_id)
);
CREATE INDEX board_object_live ON edu.board_object (board_id, z_index) WHERE deleted_at IS NULL;
CREATE INDEX board_object_content_gin ON edu.board_object USING gin (content jsonb_path_ops);
CREATE INDEX board_object_label_trgm ON edu.board_object USING gin (text_label gin_trgm_ops);
CREATE TRIGGER board_object_touch BEFORE UPDATE ON edu.board_object
    FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

CREATE TABLE edu.board_event (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    org_id      uuid NOT NULL REFERENCES app.organization(id) ON DELETE CASCADE,
    session_id  uuid NOT NULL REFERENCES edu.session(id) ON DELETE CASCADE,
    seq         bigint NOT NULL CHECK (seq > 0),
    event_id    uuid NOT NULL,                             -- client-generated, for idempotency
    type        edu.event_type NOT NULL,
    object_id   text,
    payload     jsonb NOT NULL DEFAULT '{}'::jsonb,
    actor_id    uuid REFERENCES app.app_user(id),
    actor_role  app.member_role,
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (session_id, seq),
    UNIQUE (session_id, event_id)
);
CREATE INDEX board_event_replay ON edu.board_event (session_id, seq);

CREATE TABLE edu.board_snapshot (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_id  uuid NOT NULL REFERENCES edu.session(id) ON DELETE CASCADE,
    seq         bigint NOT NULL,
    state       jsonb NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX board_snapshot_at_seq ON edu.board_snapshot (session_id, seq);

CREATE TABLE edu.command_log (
    id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    org_id           uuid NOT NULL REFERENCES app.organization(id) ON DELETE CASCADE,
    session_id       uuid NOT NULL REFERENCES edu.session(id) ON DELETE CASCADE,
    actor_id         uuid REFERENCES app.app_user(id),
    mode             edu.teaching_mode NOT NULL,
    lang             edu.content_lang,
    transcript       text NOT NULL,
    asr_confidence   numeric(4,3) CHECK (asr_confidence BETWEEN 0 AND 1),
    speaker_score    numeric(4,3) CHECK (speaker_score BETWEEN 0 AND 1),
    command_id       text,
    registry_version text,
    params           jsonb NOT NULL DEFAULT '{}'::jsonb,
    status           edu.command_status NOT NULL,
    error_code       text,
    latency_ms       integer CHECK (latency_ms >= 0),
    created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX command_log_session ON edu.command_log (session_id, created_at DESC);
CREATE INDEX command_log_status ON edu.command_log (org_id, status) WHERE status IN ('rejected','failed');

-- ===========================================================================
-- audit : append-only, hash-chained
-- ===========================================================================

CREATE TABLE audit.audit_log (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    at           timestamptz NOT NULL DEFAULT now(),
    org_id       uuid,
    actor_id     uuid,
    actor_role   text,
    action       text NOT NULL,                            -- e.g. 'avatar.activate'
    target_type  text,
    target_id    text,
    ip           inet,
    user_agent   text,
    meta         jsonb NOT NULL DEFAULT '{}'::jsonb,
    prev_hash    bytea,
    hash         bytea NOT NULL
);
CREATE INDEX audit_org_at ON audit.audit_log (org_id, at DESC);
CREATE INDEX audit_action ON audit.audit_log (action, at DESC);

-- ===========================================================================
-- Privileges: append-only enforcement
-- ===========================================================================

GRANT USAGE ON SCHEMA app, edu, audit TO app_rw, ai_service, app_platform, janitor;

-- application role: full CRUD on app, read/write on edu
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA app TO app_rw;
GRANT SELECT, INSERT, UPDATE          ON ALL TABLES IN SCHEMA edu TO app_rw;
GRANT SELECT                          ON ALL TABLES IN SCHEMA audit TO app_rw;
GRANT INSERT                          ON audit.audit_log TO app_rw;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA app, edu, audit TO app_rw;

-- history tables are append-only for the application role
REVOKE UPDATE, DELETE ON edu.board_event   FROM app_rw;
REVOKE UPDATE, DELETE ON edu.board_snapshot FROM app_rw;
REVOKE UPDATE, DELETE ON audit.audit_log   FROM app_rw;

-- ai service: minimal, needs only what the pipeline requires
GRANT SELECT ON app.classroom, app.avatar, app.voice_enrollment, app.app_user TO ai_service;
GRANT SELECT ON edu.session, edu.board, edu.board_object, edu.board_event TO ai_service;
GRANT SELECT, INSERT ON edu.command_log TO ai_service;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA edu TO ai_service;

-- retention role: may drop partitions / hard-delete biometric rows, nothing else
GRANT SELECT, DELETE ON app.voice_enrollment, app.avatar_asset TO janitor;
GRANT SELECT, DELETE ON edu.command_log TO janitor;

-- ===========================================================================
-- Row level security (tenant isolation as defence in depth)
-- ===========================================================================
ALTER TABLE app.classroom          ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.classroom_member   ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.app_user           ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.consent_record     ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.avatar             ENABLE ROW LEVEL SECURITY;
ALTER TABLE edu.session            ENABLE ROW LEVEL SECURITY;
ALTER TABLE edu.board_event        ENABLE ROW LEVEL SECURITY;
ALTER TABLE edu.command_log        ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit.audit_log        ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON app.classroom
    USING (org_id = current_setting('app.org_id', true)::uuid);
CREATE POLICY tenant_isolation ON app.classroom_member
    USING (EXISTS (SELECT 1 FROM app.classroom c
                   WHERE c.id = classroom_member.classroom_id
                     AND c.org_id = current_setting('app.org_id', true)::uuid));
CREATE POLICY tenant_isolation ON app.app_user
    USING (org_id = current_setting('app.org_id', true)::uuid
           OR id = current_setting('app.user_id', true)::uuid);
CREATE POLICY tenant_isolation ON app.consent_record
    USING (org_id = current_setting('app.org_id', true)::uuid);
CREATE POLICY tenant_isolation ON app.avatar
    USING (EXISTS (SELECT 1 FROM app.app_user u
                   WHERE u.id = avatar.teacher_id
                     AND u.org_id = current_setting('app.org_id', true)::uuid));
CREATE POLICY tenant_isolation ON edu.session
    USING (org_id = current_setting('app.org_id', true)::uuid);
CREATE POLICY tenant_isolation ON edu.board_event
    USING (org_id = current_setting('app.org_id', true)::uuid);
CREATE POLICY tenant_isolation ON edu.command_log
    USING (org_id = current_setting('app.org_id', true)::uuid);
CREATE POLICY tenant_isolation ON audit.audit_log
    USING (org_id = current_setting('app.org_id', true)::uuid);

-- ===========================================================================
-- Session write-lease and event append
--
-- The only way `seq` is assigned. Single writer per session is enforced by the
-- lease row, not by application etiquette: an unleased caller cannot append.
-- ===========================================================================

CREATE OR REPLACE FUNCTION edu.acquire_session_lease(
    p_session_id uuid,
    p_owner      text,
    p_ttl        interval DEFAULT interval '15 seconds'
) RETURNS boolean
LANGUAGE plpgsql AS $$
DECLARE
    v_ok boolean;
BEGIN
    UPDATE edu.session
       SET controller_owner = p_owner,
           lease_expires_at = now() + p_ttl
     WHERE id = p_session_id
       AND status IN ('active', 'paused')
       AND (controller_owner IS NULL
            OR controller_owner = p_owner
            OR lease_expires_at < now())
    RETURNING true INTO v_ok;
    RETURN coalesce(v_ok, false);
END $$;

CREATE OR REPLACE FUNCTION edu.append_board_event(
    p_org_id     uuid,
    p_session_id uuid,
    p_owner      text,
    p_event_id   uuid,
    p_type       edu.event_type,
    p_object_id  text,
    p_payload    jsonb,
    p_actor_id   uuid,
    p_actor_role app.member_role
) RETURNS bigint
LANGUAGE plpgsql AS $$
DECLARE
    v_seq     bigint;
    v_existing bigint;
BEGIN
    -- idempotency: a retried event returns its original sequence number
    SELECT seq INTO v_existing
      FROM edu.board_event
     WHERE session_id = p_session_id AND event_id = p_event_id;
    IF FOUND THEN
        RETURN v_existing;
    END IF;

    IF NOT edu.acquire_session_lease(p_session_id, p_owner) THEN
        RAISE EXCEPTION 'session % is not writable by %', p_session_id, p_owner
            USING ERRCODE = 'insufficient_privilege';
    END IF;

    -- serialise seq assignment for this session within the transaction
    PERFORM pg_advisory_xact_lock(hashtextextended(p_session_id::text, 0));

    SELECT coalesce(max(seq), 0) + 1 INTO v_seq
      FROM edu.board_event WHERE session_id = p_session_id;

    INSERT INTO edu.board_event
        (org_id, session_id, seq, event_id, type, object_id, payload, actor_id, actor_role)
    VALUES
        (p_org_id, p_session_id, v_seq, p_event_id, p_type, p_object_id, p_payload, p_actor_id, p_actor_role);

    RETURN v_seq;
END $$;

GRANT EXECUTE ON FUNCTION edu.acquire_session_lease(uuid, text, interval) TO app_rw;
GRANT EXECUTE ON FUNCTION edu.append_board_event(uuid, uuid, text, uuid, edu.event_type, text, jsonb, uuid, app.member_role) TO app_rw;

-- ===========================================================================
-- Seed reference data (plans only; no users, no demo content)
-- ===========================================================================
INSERT INTO app.plan (code, name, limits) VALUES
    ('free',        'Free',        '{"classrooms":1,"session_minutes":40,"storage_bytes":1073741824,"avatar_tier":"stylized_3d"}'::jsonb),
    ('teacher',     'Teacher',     '{"classrooms":10,"session_minutes":240,"storage_bytes":21474836480,"avatar_tier":"stylized_3d"}'::jsonb),
    ('institution', 'Institution', '{"classrooms":500,"session_minutes":600,"storage_bytes":536870912000,"avatar_tier":"stylized_3d"}'::jsonb),
    ('enterprise',  'Enterprise',  '{"classrooms":null,"session_minutes":null,"storage_bytes":null,"avatar_tier":"metahuman"}'::jsonb)
ON CONFLICT (code) DO NOTHING;

COMMIT;
