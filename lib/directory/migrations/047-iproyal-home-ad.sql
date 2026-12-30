-- Keep the ad, referral link and logo under the existing overseas policy.
INSERT OR IGNORE INTO content_region_rules(kind,content_key,mode,updated_at) VALUES
  ('ad','iproyal','overseas',strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  ('promotion','https://iproyal.cn/?r=1718239','overseas',strftime('%Y-%m-%dT%H:%M:%fZ','now'));
