# Security Specification — Kanso Board Firestore Rules

## 1. Data Invariants
- Every document in `tasks`, `notes`, `notifications`, `habits`, and `focus_sessions` belongs to exactly one `user_id` equal to `request.auth.uid`, and `user_id` + `created_at` are immutable after creation.
- All document IDs match `^[a-zA-Z0-9_-]+$` and `size <= 128`.
- `created_at` and `updated_at` must equal `request.time` (server timestamps).
- Updates use explicit action branches with `affectedKeys().hasOnly(...)` and full `isValid*` validation.
- All `list` queries enforce `resource.data.user_id == request.auth.uid`.
- Habit `completed_dates` lists are bounded to `<= 366` YYYY-MM-DD entries; FocusSession `minutes` are bounded `1..240` and `update` is denied.

## 2. Adversarial Payloads (Dirty Dozen)
1. Unauthenticated read on `/tasks/{taskId}` or `/habits/{habitId}` -> `PERMISSION_DENIED`
2. Unverified email (`email_verified == false`) write -> `PERMISSION_DENIED`
3. Cross-user `get` on another UID's task, note, habit, or focus session -> `PERMISSION_DENIED`
4. Cross-user `list` query without `user_id == request.auth.uid` -> `PERMISSION_DENIED`
5. Identity spoofing on create (`user_id != request.auth.uid`) -> `PERMISSION_DENIED`
6. Ghost/shadow field injection on create -> `PERMISSION_DENIED`
7. Shadow field update (`affectedKeys` containing `user_id` or `created_at`) -> `PERMISSION_DENIED`
8. Value poisoning on `priority` or `target_per_week` (`0` or `99`) or `minutes` (`9999`) -> `PERMISSION_DENIED`
9. Resource poisoning on document IDs (1.5KB junk ID or slash/dot characters) -> `PERMISSION_DENIED`
10. Client-forged timestamp (`created_at` / `updated_at` != `request.time`) -> `PERMISSION_DENIED`
11. Note or FocusSession referencing another user's `task_id` -> `PERMISSION_DENIED`
12. Notification message mutation or FocusSession update attempt -> `PERMISSION_DENIED`
