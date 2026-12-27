# Security Specification — Higiene e Lav

## 1. Data Invariants
1. Only `marcohigelav@gmail.com` with `email_verified == true` is granted administrator privileges (`isAdmin()`).
2. Public visitors can read only non-PII collections: `/settings/*`, `/bulletins/*`, `/services/*`, `/paymentMethods/*`, and `/publicSlots/*`.
3. Client PII (`/clients/*`) is strictly readable only by the owning UID or the admin.
4. Appointments (`/appointments/*`) are readable/listable only by the owning `clientUid` or the admin.
5. Only the admin can set or modify `paymentStatus` to `'pago'`. Clients must create appointments with `paymentStatus == 'pendente'`, `status == 'agendado'`, and `clientUid == request.auth.uid`.
6. Client phone uniqueness is enforced by `/phoneIndex/{phoneDigits}` (create-only when absent).
7. Every appointment creation/cancellation atomically syncs its corresponding `/publicSlots/{appointmentId}` doc via `getAfter`/`existsAfter`.
8. Document IDs are strictly validated via `isValidId()`. Every string, list, and numeric field is bounded.
9. No plaintext passwords are ever stored in Firestore or hardcoded in frontend code.

## 2. Dirty Dozen Adversarial Payloads (Must All Be Rejected)
1. Client attempts to mark own appointment `paymentStatus: "pago"` -> `PERMISSION_DENIED`.
2. Unverified email spoofing `marcohigelav@gmail.com` with `email_verified: false` -> `PERMISSION_DENIED`.
3. Visitor attempts to list `/clients` -> `PERMISSION_DENIED`.
4. Client A attempts to read Client B's `/clients/{clientB}` -> `PERMISSION_DENIED`.
5. Client A attempts to list `/appointments` without `where('clientUid', '==', uid)` -> `PERMISSION_DENIED`.
6. Client attempts to create `/services/srv_evil` -> `PERMISSION_DENIED`.
7. Client attempts Shadow Update injecting `isAdmin: true` into `/clients/{uid}` -> `PERMISSION_DENIED`.
8. Attacker attempts to create `/appointments/{aptId}` with `clientUid` set to another user -> `PERMISSION_DENIED`.
9. Attacker attempts to inject a 1.5KB junk document ID into `/appointments/{hugeId}` -> `PERMISSION_DENIED`.
10. Attacker attempts to overwrite an existing `/phoneIndex/{phone}` owned by someone else -> `PERMISSION_DENIED`.
11. Client attempts to create an appointment without atomic `/publicSlots/{aptId}` sibling -> `PERMISSION_DENIED`.
12. Client attempts to alter `totalAmount` or `services` on an existing appointment -> `PERMISSION_DENIED`.
