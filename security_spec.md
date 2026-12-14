# Ikhlaas School Management System — Security Specification

## 1. Data Invariants
1. **Identity & Privilege Escalation**: Users cannot assign themselves an administrative, teacher, accountant, or receptionist role during profile creation unless pre-authorized by an Admin in `role_invites` or matching the verified bootstrapped admin email (`xamseabdi737@gmail.com` with `email_verified == true`).
2. **Parent-Child Isolation**: Parents can only `get` or `list` `students`, `attendance`, `results`, `submissions`, and `payments` where `resource.data.parentUid == request.auth.uid` (or `request.auth.uid in resource.data.guardianUids` on `students`). Cross-family reads are strictly denied.
3. **Teacher Class Scoping**: Teachers can only read and record attendance, marks, and homework for classes in their verified `assignedClassIds`.
4. **Published Results Boundary**: Parents and students can only read `results` and `examinations` where `published == true`. Only authorized teachers and admins can enter or modify marks.
5. **Payment Verification Integrity**: Mobile money payments submitted by non-accounting users must enter with `verificationStatus == 'pending_verification'`; only Accountants or Admins can transition `verificationStatus` to `'verified'` or `'rejected'`.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps on write must equal `request.time`, and `createdAt` is immutable on update.
7. **Audit Log Immutability**: `audit_logs` records can be created by verified active users matching `actorUid == request.auth.uid`, readable only by Admins, and never updated or deleted.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Assigned Super Admin**: New user attempts `create /users/{uid}` with `role: "super_admin"` without matching bootstrapped email or `role_invites` -> **PERMISSION_DENIED**.
2. **Shadow Ghost Field Injection**: User attempts `update /users/{uid}` injecting `{ isVerified: true }` -> **PERMISSION_DENIED** (blocked by `hasOnly` and `isValidUser`).
3. **Unverified Email Spoofing**: Request with `email: "xamseabdi737@gmail.com"` and `email_verified: false` -> **PERMISSION_DENIED**.
4. **Cross-Parent Student Scraping**: Parent A attempts `get /students/student_of_parent_B` or unfiltered `list /students` -> **PERMISSION_DENIED**.
5. **Parent Reading Unpublished Grades**: Parent attempts `get /results/{id}` where `published == false` -> **PERMISSION_DENIED**.
6. **Parent Forging Mobile Money Verification**: Parent creates `payments` with `paymentMethod: "mobile_money"` and `verificationStatus: "verified"` -> **PERMISSION_DENIED**.
7. **Teacher Accessing Unassigned Class**: Teacher assigned to `class_1` attempts to create `attendance` for `class_2` -> **PERMISSION_DENIED**.
8. **Student Modifying Own Marks**: Student attempts `update /results/{id}` changing `totalScore` -> **PERMISSION_DENIED**.
9. **Oversized Document ID Poisoning**: Attacker writes `/students/<1500-char-id>` -> **PERMISSION_DENIED** (`isValidId` cap at 128 chars).
10. **Client-Forged Timestamp**: Client attempts `create /attendance/{id}` with `createdAt: "2020-01-01T00:00:00Z"` instead of server `request.time` -> **PERMISSION_DENIED**.
11. **Audit Log Tampering**: Staff or admin attempts `delete /audit_logs/{id}` or `update /audit_logs/{id}` -> **PERMISSION_DENIED**.
12. **Blanket User Directory Scraping**: Non-admin authenticated parent attempts `list /users` -> **PERMISSION_DENIED**.
