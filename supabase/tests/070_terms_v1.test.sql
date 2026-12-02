-- Termos v1 publicados a partir de docs/termos (Task 9).
begin;
select plan(2);
select is((select count(*)::int from public.iron_terms_versions where version like '1.0%' and active), 3,
  'os três termos v1 estão em vigor');
select is((select count(*)::int from public.iron_terms_versions
           where version like '1.0%' and encode(extensions.digest(body_md, 'sha256'), 'hex') = sha256), 3,
  'terms_v1_hash_matches');
select * from finish();
rollback;
