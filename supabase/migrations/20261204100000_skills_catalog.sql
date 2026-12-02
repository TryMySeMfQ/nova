-- Catalog of skills and technologies (read by the AI assistant tool `get_skill_catalog`).
-- Spec: docs/specs/ai-assistant.md. Read-only for every API role: only the service role
-- (migrations, maintenance) writes. Curated by the Nova team, not by users.

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,59}$'),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  category text not null check (char_length(btrim(category)) between 2 and 60),
  related text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index skills_category_idx on public.skills (category, name);

alter table public.skills enable row level security;
revoke all on public.skills from anon, authenticated;
grant select on public.skills to anon, authenticated;
grant select, insert, update, delete on public.skills to service_role;

create policy skills_select_all on public.skills for select to anon, authenticated using (true);

insert into public.skills (slug, name, category, related) values
  ('react', 'React', 'Front-end', '{"TypeScript","Next.js","Tailwind CSS"}'),
  ('nextjs', 'Next.js', 'Front-end', '{"React","TypeScript","Vercel"}'),
  ('typescript', 'TypeScript', 'Front-end', '{"JavaScript","React","Node.js"}'),
  ('javascript', 'JavaScript', 'Front-end', '{"TypeScript","Node.js"}'),
  ('html-css', 'HTML e CSS', 'Front-end', '{"Tailwind CSS","Acessibilidade"}'),
  ('tailwindcss', 'Tailwind CSS', 'Front-end', '{"HTML e CSS","React"}'),
  ('vuejs', 'Vue.js', 'Front-end', '{"JavaScript","TypeScript"}'),
  ('angular', 'Angular', 'Front-end', '{"TypeScript"}'),
  ('acessibilidade', 'Acessibilidade web', 'Front-end', '{"HTML e CSS","WCAG"}'),
  ('nodejs', 'Node.js', 'Back-end', '{"TypeScript","APIs REST","PostgreSQL"}'),
  ('python', 'Python', 'Back-end', '{"Django","FastAPI","Ciência de dados"}'),
  ('java', 'Java', 'Back-end', '{"Spring Boot"}'),
  ('csharp-dotnet', 'C# e .NET', 'Back-end', '{"SQL Server"}'),
  ('php', 'PHP', 'Back-end', '{"Laravel","MySQL"}'),
  ('golang', 'Go', 'Back-end', '{"APIs REST"}'),
  ('apis-rest', 'APIs REST', 'Back-end', '{"Node.js","Python","OpenAPI"}'),
  ('graphql', 'GraphQL', 'Back-end', '{"Node.js","APIs REST"}'),
  ('react-native', 'React Native', 'Mobile', '{"React","TypeScript","Android","iOS"}'),
  ('flutter', 'Flutter', 'Mobile', '{"Dart","Android","iOS"}'),
  ('kotlin', 'Kotlin', 'Mobile', '{"Android"}'),
  ('swift', 'Swift', 'Mobile', '{"iOS"}'),
  ('android', 'Android', 'Mobile', '{"Kotlin","Flutter"}'),
  ('ios', 'iOS', 'Mobile', '{"Swift","Flutter"}'),
  ('postgresql', 'PostgreSQL', 'Dados', '{"SQL","Supabase"}'),
  ('mysql', 'MySQL', 'Dados', '{"SQL","PHP"}'),
  ('mongodb', 'MongoDB', 'Dados', '{"Node.js"}'),
  ('supabase', 'Supabase', 'Dados', '{"PostgreSQL","Autenticação"}'),
  ('firebase', 'Firebase', 'Dados', '{"Autenticação","Mobile"}'),
  ('sql', 'SQL', 'Dados', '{"PostgreSQL","MySQL"}'),
  ('power-bi', 'Power BI', 'Dados', '{"SQL","Dashboards"}'),
  ('ciencia-de-dados', 'Ciência de dados', 'Dados', '{"Python","SQL"}'),
  ('ui-ux', 'Design de interface (UI/UX)', 'Design', '{"Figma","Pesquisa com usuários"}'),
  ('figma', 'Figma', 'Design', '{"UI/UX","Prototipação"}'),
  ('design-produto', 'Design de produto', 'Design', '{"UI/UX","Pesquisa com usuários"}'),
  ('testes-automatizados', 'Testes automatizados', 'Qualidade', '{"Playwright","Vitest","Cypress"}'),
  ('playwright', 'Playwright', 'Qualidade', '{"Testes automatizados","TypeScript"}'),
  ('docker', 'Docker', 'DevOps', '{"CI/CD","Linux"}'),
  ('ci-cd', 'CI/CD', 'DevOps', '{"GitHub Actions","Docker"}'),
  ('aws', 'AWS', 'DevOps', '{"Docker","Linux"}'),
  ('vercel', 'Vercel', 'DevOps', '{"Next.js"}'),
  ('seguranca-aplicacoes', 'Segurança de aplicações', 'Segurança', '{"OWASP","Autenticação"}'),
  ('autenticacao', 'Autenticação e autorização', 'Segurança', '{"Supabase","OAuth"}'),
  ('llm-integracao', 'Integração com modelos de linguagem (LLM)', 'Inteligência artificial', '{"Python","Node.js","APIs REST"}'),
  ('shopify', 'Shopify', 'E-commerce', '{"Liquid","JavaScript"}'),
  ('wordpress', 'WordPress', 'E-commerce', '{"PHP","WooCommerce"}');
