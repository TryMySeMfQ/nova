---
name: supabase-data-security
description: Design Supabase/PostgreSQL schema, migrations, RLS policies, and secure data access for Nova.
---
# Supabase data and security skill

- Read database, authorization, and security documentation.
- Propose schema before writing migrations.
- Use UUID identifiers, constraints, indexes, and timestamps where appropriate.
- Create new migrations; never rewrite applied migrations.
- Enable and test RLS on exposed tables.
- Define SELECT/INSERT/UPDATE/DELETE policies separately where needed.
- Derive ownership from authenticated identity, never from an untrusted client field.
- Never expose service-role credentials to browser code.
- Include tests for allowed and denied access.
