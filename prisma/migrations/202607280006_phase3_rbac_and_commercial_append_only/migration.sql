CREATE TRIGGER commercial_agreements_append_only
BEFORE UPDATE OR DELETE ON commercial_agreements
FOR EACH ROW EXECUTE FUNCTION prevent_append_only_change();

INSERT INTO permissions (id, code, description) VALUES
  ('00000000-0000-4000-8000-000000000005', 'marketplace:apply', 'Browse marketplace and act on creator applications and invitations')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code = 'marketplace:apply'
WHERE r.code IN ('ORG_ADMIN', 'ORG_VIEWER')
ON CONFLICT DO NOTHING;
