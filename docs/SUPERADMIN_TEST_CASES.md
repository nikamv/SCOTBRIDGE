# SCOTBRIDGE – Super Admin Test Cases

**URL:** `http://localhost:5173`  
**Default Super Admin Login:** `admin@scotbridge.local` / `Admin@123456`  
**Automated Test Suite:** `npm test -w @scotbridge/api` (`services/api/tests/platform.test.js`, `services/api/tests/superadmin-modules.test.js`)

---

## 1. Authentication & Security
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| SA-AUTH-01 | Invalid login | Enter `admin@scotbridge.local` and wrong password → Sign in | HTTP 401; error banner shown; failed attempt logged in `platform_login_logs` |
| SA-AUTH-02 | Valid login | Enter `admin@scotbridge.local` / `Admin@123456` → Sign in | Redirects to Dashboard; JWT access & refresh tokens stored; `auth.login` audit log created |
| SA-AUTH-03 | Refresh token rotation & reuse | Automated: `POST /auth/refresh` twice with same token | First succeeds with new token; second returns 401 and revokes entire session family |
| SA-AUTH-04 | Setup & enable MFA (TOTP) | Go to **System Settings** → **Setup TOTP Authenticator** → enter 6-digit code → **Verify & Enable** | MFA enabled; next login prompts for OTP |
| SA-AUTH-05 | Change password | Go to **System Settings → Change My Password** → enter current & new password → **Update Password** | Password updated; other active sessions revoked |
| SA-AUTH-06 | Sign out | Click **Sign out** in sidebar | Session revoked on backend; redirected to `/login` |

---

## 2. Platform Dashboard (`/`)
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| SA-DASH-01 | KPI cards | Open `/` | Displays Total/Active/Inactive/Blocked Customers, Firms & Branches, Total Staff, Tenant Databases, Healthy DBs, Storage size |
| SA-DASH-02 | Industry breakdown | Check **Customers by Industry** card | Lists all 7 seeded industries (`MEDICAL`, `KIRANA`, `JEWELLERY`, `MENS_WEAR`, `FOOTWEAR`, `HARDWARE`, `ELECTRONICS`) with live counts |
| SA-DASH-03 | Recent activities | Check **Recent Platform Activities** card | Shows latest audit actions with actor email & timestamp |

---

## 3. Customer Management (`/customers`, `/customers/:id`)
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| SA-CUST-01 | Create & provision customer | Click **+ Create Customer** → fill Business Name, Owner Name, Email, Mobile, Industry, Subdomain, Limits, Features → **Create & Provision** | New DB `scotbridge_tenant_<subdomain>` created & migrated; owner user & initial firm created; status = `ACTIVE`; generated password displayed |
| SA-CUST-02 | Duplicate subdomain rejected | Create another customer with same subdomain | HTTP 409; error message shown |
| SA-CUST-03 | Search & filter | Search by business/owner/email and filter by Status dropdown | Table updates with matching customers & pagination |
| SA-CUST-04 | Change status | Open customer → Overview → click `Set BLOCKED` then `Set ACTIVE` | Status badge updates immediately; logged in audit logs |
| SA-CUST-05 | Update limits | Open **Limits & Features** tab → change `maxFirms`/`maxStaff` → **Save Limits** | Limits saved and persist on reload |
| SA-CUST-06 | Update feature access | Open **Limits & Features** tab → toggle checkboxes → **Save Features** | `tenant_features` updated |
| SA-CUST-07 | View customer firms | Open **Firms** tab | Queries tenant DB and lists firms with branch/warehouse/user counts |
| SA-CUST-08 | View login & activity history | Open **Activity** tab | Displays tenant login sessions and platform/tenant activity logs |
| SA-CUST-09 | Internal notes | Open **Notes** tab → enter note → **Add Note** | Note saved with timestamp |
| SA-CUST-10 | Reset owner password | Click **Reset Password** button in header | Generates new temporary password, revokes owner's active sessions, displays password |
| SA-CUST-11 | Send activation invitation | Click **Send Invite** button in header | Logs `tenant.invitation.sent` and shows confirmation toast |
| SA-CUST-12 | Audited support login | Click **Support Login** button in header | Issues 15-minute `impersonatedBy` token for tenant owner and logs `tenant.impersonate` |

---

## 4. Industries, Modules & Features (`/industries`)
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| SA-IND-01 | Create industry | Click **+ Add Industry** → enter `UPPER_CASE` code, name, description → **Save** | Industry added to list |
| SA-IND-02 | Activate/deactivate | Click **Deactivate** / **Activate** on any industry, module, or feature | Status badge toggles cleanly |
| SA-IND-03 | Modules & Features tabs | Switch to **Modules** and **Features** tabs; create a new module/feature | Listed with usage count (`Active Customers`) |

---

## 5. Databases, Migrations, Backups & Provisioning (`/databases`)
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| SA-DB-01 | Version Manager view | Open **Version Manager** tab | Shows Customer, Database, Current Version (`1.0.0`), Latest Version (`1.0.0`), Status (`UPDATED`) |
| SA-DB-02 | Migration history | Click **History** on a customer row | Modal displays applied Prisma migrations and execution log |
| SA-DB-03 | Run batch migrations | Click **Run All Pending Migrations** | Runs safely with advisory lock; updates status |
| SA-DB-04 | Database health & size | Open **Databases & Health** tab → click **Check Health** | Verifies DB connectivity and updates size in bytes |
| SA-DB-05 | Backup & Restore | Click **Backup Now** → switch to **Backups & Restore** tab → click **Restore** | Snapshot saved to `storage/backups/`; restore completes across all tables |
| SA-DB-06 | Provisioning logs | Open **Provisioning Logs** tab | Lists provisioning job steps, status, and **Retry** button on failed jobs |

---

## 6. Domains (`/domains`)
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| SA-DOM-01 | View primary subdomain | Open `/domains` | Shows `<subdomain>.scotbridge.local` created during provisioning |
| SA-DOM-02 | Add & verify custom domain | Click **+ Add Custom Domain** → select customer, enter `erp.example.com` → **Save** → click **Verify** | Domain added, verified (`Yes`), SSL status updated to `ACTIVE` |
| SA-DOM-03 | Enable/disable domain | Click **Disable** / **Enable** | Status toggles between `ACTIVE` and `INACTIVE` |

---

## 7. Staff, Roles & Permissions (`/staff`)
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| SA-STF-01 | Create custom role | Switch to **Roles & Permissions** → **+ Create Role** → select permissions → **Create Role** | Role created and listed with user count |
| SA-STF-02 | Create platform staff | Switch to **Staff Members** → **+ Add Staff** → assign role → **Create** | Staff created; can log in with assigned role permissions |
| SA-STF-03 | RBAC enforcement | Automated: login as `Viewer` role and call `POST /api/v1/platform/tenants` | HTTP 403 Forbidden |
| SA-STF-04 | Deactivate staff | Click **Deactivate** on a staff member | Account disabled and active sessions revoked |

---

## 8. Support Tickets (`/support`)
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| SA-SUP-01 | Create ticket | Click **+ New Ticket** → select customer, subject, priority, description → **Create** | Ticket appears with status `OPEN` |
| SA-SUP-02 | Reply & resolve | Click **View / Reply** → post reply → click `IN_PROGRESS` / `RESOLVED` | Reply appended with author & timestamp; status updated |

---

## 9. Reports (`/reports`)
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| SA-REP-01 | Switch report types | Click **Customers**, **Industries**, **Storage & Databases**, **Feature Usage**, **Login History**, **Audit Trail** | Each tab loads live data from backend |
| SA-REP-02 | Export CSV | Click **Export CSV** | Downloads `scotbridge-<type>.csv` |

---

## 10. Audit Logs (`/audit-logs`)
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| SA-AUD-01 | Search & paginate | Enter action filter (e.g. `tenant.create`) | Filters audit records with user email, entity, IP, and timestamp |

---

## 11. System Settings (`/settings`)
| ID | Test Case | Steps | Expected Result |
|---|---|---|---|
| SA-SET-01 | Update platform settings | Change **Platform Name**, **Main Domain**, **Maintenance Mode**, or **Email/SMS/WhatsApp Defaults** → **Save All Settings** → refresh page | Updated values persist in `system_settings` |
