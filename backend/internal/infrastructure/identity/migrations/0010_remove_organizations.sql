-- 組織を後の版へ回したため、組織の表と組織にだけ使う列を消す。
DROP TABLE identity_organization_memberships;
DROP TABLE identity_organization_exclusions;
DROP TABLE identity_organizations;
ALTER TABLE identity_invitations DROP COLUMN organization_id;
ALTER TABLE identity_users DROP COLUMN personal_invite;
