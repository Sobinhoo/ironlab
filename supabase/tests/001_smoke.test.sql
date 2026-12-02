begin;
select plan(1);
select has_table('public', 'profiles', 'tabela profiles existe');
select * from finish();
rollback;
