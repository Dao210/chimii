DO $$ BEGIN RAISE EXCEPTION 'Collaboration data was removed. Restore a pre-retirement backup to roll back.'; END $$;
