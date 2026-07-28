ALTER TABLE upload_authorizations ADD COLUMN expected_sha256 TEXT;
ALTER TABLE upload_authorizations ADD CONSTRAINT upload_authorizations_expected_sha256_check CHECK (expected_sha256 IS NULL OR expected_sha256 ~ '^sha256:[0-9a-f]{64}$');
