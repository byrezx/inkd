-- Feedback is private and survives subsequent edits and assignment expiry.
CREATE TABLE editorial_feedback (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  project TEXT NOT NULL,
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  version INTEGER NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('comment','request_changes')),
  note TEXT NOT NULL,
  path TEXT NOT NULL CHECK(json_valid(path)),
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY(project,kind,id,version) REFERENCES journal(project,kind,id,version)
);
CREATE INDEX feedback_record ON editorial_feedback(project,kind,id,seq DESC);

-- Record the reason and return the exact reviewed body to draft in the same statement.
CREATE TRIGGER return_to_editor AFTER INSERT ON editorial_feedback
WHEN NEW.action='request_changes' BEGIN
  INSERT INTO journal(project,kind,id,version,state,live,body,actor,action)
    SELECT project,kind,id,version+1,'draft',live,body,NEW.actor,'request_changes'
    FROM journal WHERE project=NEW.project AND kind=NEW.kind AND id=NEW.id AND version=NEW.version;
END;
