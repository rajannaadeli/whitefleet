-- Replace :user_id with your internal users.id (bigint) for a Clerk user who should access whitefleet-platform.
-- Role: super_admin | support

INSERT INTO platform_staff (user_id, role)
VALUES (:user_id, 'super_admin')
ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role;
