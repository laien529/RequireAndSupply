ALTER TABLE collaborations ADD COLUMN mcn_relation_id UUID;
ALTER TABLE collaborations ADD CONSTRAINT collaborations_mcn_relation_id_fkey FOREIGN KEY (mcn_relation_id) REFERENCES creator_management_relations(id) ON DELETE RESTRICT;
