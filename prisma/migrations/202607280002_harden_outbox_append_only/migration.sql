CREATE FUNCTION restrict_outbox_event_update() RETURNS trigger AS $$
BEGIN
  IF NEW.id <> OLD.id
    OR NEW.domain_event_id <> OLD.domain_event_id
    OR NEW.event_type <> OLD.event_type
    OR NEW.aggregate_type <> OLD.aggregate_type
    OR NEW.aggregate_id <> OLD.aggregate_id
    OR NEW.payload <> OLD.payload
    OR NEW.occurred_at <> OLD.occurred_at
    OR NEW.attempts < OLD.attempts
    OR (OLD.published_at IS NOT NULL AND NEW.published_at IS DISTINCT FROM OLD.published_at)
  THEN
    RAISE EXCEPTION 'outbox_events immutable business payload cannot be changed' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER outbox_events_restrict_update BEFORE UPDATE ON "outbox_events"
  FOR EACH ROW EXECUTE FUNCTION restrict_outbox_event_update();
