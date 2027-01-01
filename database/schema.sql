

create table public.groups (
  id bigint generated always as identity primary key,
  name text not null,
  created_by uuid not null references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id bigint references public.groups(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  primary key (group_id, user_id)
);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;

grant select, insert on public.groups to authenticated;
grant select, insert on public.group_members to authenticated;

create function public.is_group_member(gid bigint)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.group_members
    where group_id = gid and user_id = auth.uid()
  );
$$;

revoke execute on function public.is_group_member(bigint) from public, anon;
grant execute on function public.is_group_member(bigint) to authenticated;

create policy "see own groups" on public.groups
  for select to authenticated
  using (created_by = auth.uid() or public.is_group_member(id));

create policy "create own groups" on public.groups
  for insert to authenticated
  with check (created_by = auth.uid());

create policy "see members of my groups" on public.group_members
  for select to authenticated
  using (user_id = auth.uid() or public.is_group_member(group_id));

create policy "creator adds members" on public.group_members
  for insert to authenticated
  with check (
    exists (
      select 1 from public.groups
      where id = group_id and created_by = auth.uid()
    )
  );


create function public.add_creator_as_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.group_members (group_id, user_id)
  values (new.id, new.created_by);
  return new;
end;
$$;

revoke execute on function public.add_creator_as_member() from public, anon, authenticated;

create trigger on_group_created
  after insert on public.groups
  for each row execute function public.add_creator_as_member();




create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text
);

alter table public.profiles enable row level security;
grant select on public.profiles to authenticated;

insert into public.profiles (id, email)
select id, email from auth.users
on conflict do nothing;

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create policy "see profiles in my groups" on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1 from public.group_members gm
      where gm.user_id = profiles.id
        and public.is_group_member(gm.group_id)
    )
  );

create function public.add_member_by_email(gid bigint, member_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid;
begin
  if not exists (
    select 1 from public.groups where id = gid and created_by = auth.uid()
  ) then
    raise exception 'Only the group creator can add members';
  end if;

  select id into uid from public.profiles
  where lower(email) = lower(trim(member_email));

  if uid is null then
    raise exception 'No user with that email. Ask them to sign up first.';
  end if;

  insert into public.group_members (group_id, user_id)
  values (gid, uid)
  on conflict do nothing;
end;
$$;

revoke execute on function public.add_member_by_email(bigint, text) from public, anon;
grant execute on function public.add_member_by_email(bigint, text) to authenticated; 

-- --
create table public.expenses (
  id bigint generated always as identity primary key,
  group_id bigint not null references public.groups(id) on delete cascade,
  paid_by uuid not null references auth.users(id),
  description text not null,
  amount_paise bigint not null check (amount_paise > 0),
  split_type text not null check (split_type in ('equal', 'exact', 'percentage')),
  created_by uuid not null references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.expense_splits (
  expense_id bigint not null references public.expenses(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  share_paise bigint not null check (share_paise >= 0),
  primary key (expense_id, user_id)
);

alter table public.expenses enable row level security;
alter table public.expense_splits enable row level security;

grant select on public.expenses to authenticated;
grant select on public.expense_splits to authenticated;

create policy "members see expenses" on public.expenses
  for select to authenticated
  using (public.is_group_member(group_id));

create policy "members see splits" on public.expense_splits
  for select to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_id and public.is_group_member(e.group_id)
    )
  );

create function public.add_expense(
  gid bigint, payer uuid, descr text, total bigint, stype text, splits jsonb
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id bigint;
  sum_shares bigint;
begin
  if not public.is_group_member(gid) then
    raise exception 'You are not a member of this group';
  end if;

  if not exists (
    select 1 from public.group_members where group_id = gid and user_id = payer
  ) then
    raise exception 'The payer is not in this group';
  end if;

  select coalesce(sum((s->>'share_paise')::bigint), 0) into sum_shares
  from jsonb_array_elements(splits) s;

  if sum_shares <> total then
    raise exception 'Shares must add up exactly to the total';
  end if;

  if exists (
    select 1 from jsonb_array_elements(splits) s
    where not exists (
      select 1 from public.group_members gm
      where gm.group_id = gid and gm.user_id = (s->>'user_id')::uuid
    )
  ) then
    raise exception 'Everyone in the split must be a group member';
  end if;

  insert into public.expenses (group_id, paid_by, description, amount_paise, split_type)
  values (gid, payer, trim(descr), total, stype)
  returning id into new_id;

  insert into public.expense_splits (expense_id, user_id, share_paise)
  select new_id, (s->>'user_id')::uuid, (s->>'share_paise')::bigint
  from jsonb_array_elements(splits) s;

  return new_id;
end;
$$;

revoke execute on function public.add_expense(bigint, uuid, text, bigint, text, jsonb) from public, anon;
grant execute on function public.add_expense(bigint, uuid, text, bigint, text, jsonb) to authenticated;



-- --
create function public.delete_expense(eid bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  gid bigint;
  creator uuid;
begin
  select group_id, created_by into gid, creator
  from public.expenses where id = eid;

  if gid is null then
    raise exception 'Expense not found';
  end if;

  if not (
    creator = auth.uid()
    or exists (
      select 1 from public.groups where id = gid and created_by = auth.uid()
    )
  ) then
    raise exception 'Only the person who added this expense or the group creator can delete it';
  end if;

  delete from public.expenses where id = eid;
end;
$$;

revoke execute on function public.delete_expense(bigint) from public, anon;
grant execute on function public.delete_expense(bigint) to authenticated;











create table public.settlements (
  id bigint generated always as identity primary key,
  group_id bigint not null references public.groups(id) on delete cascade,
  from_user uuid not null references auth.users(id),
  to_user uuid not null references auth.users(id),
  amount_paise bigint not null check (amount_paise > 0),
  created_by uuid not null references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);

alter table public.settlements enable row level security;
grant select on public.settlements to authenticated;

create policy "members see settlements" on public.settlements
  for select to authenticated
  using (public.is_group_member(group_id));

create function public.record_settlement(
  gid bigint, payer_id uuid, receiver_id uuid, amount bigint
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  new_id bigint;
begin
  if not public.is_group_member(gid) then
    raise exception 'You are not a member of this group';
  end if;

  if auth.uid() <> payer_id and auth.uid() <> receiver_id then
    raise exception 'Only the payer or the receiver can record this payment';
  end if;

  if not exists (
    select 1 from public.group_members where group_id = gid and user_id = payer_id
  ) or not exists (
    select 1 from public.group_members where group_id = gid and user_id = receiver_id
  ) then
    raise exception 'Both people must be group members';
  end if;

  insert into public.settlements (group_id, from_user, to_user, amount_paise)
  values (gid, payer_id, receiver_id, amount)
  returning id into new_id;

  return new_id;
end;
$$;

revoke execute on function public.record_settlement(bigint, uuid, uuid, bigint) from public, anon;
grant execute on function public.record_settlement(bigint, uuid, uuid, bigint) to authenticated;




create function public.update_expense(
  eid bigint, payer uuid, descr text, total bigint, stype text, splits jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  gid bigint;
  creator uuid;
  sum_shares bigint;
begin
  select group_id, created_by into gid, creator
  from public.expenses where id = eid;

  if gid is null then
    raise exception 'Expense not found';
  end if;

  if not (
    creator = auth.uid()
    or exists (
      select 1 from public.groups where id = gid and created_by = auth.uid()
    )
  ) then
    raise exception 'Only the person who added this expense or the group creator can edit it';
  end if;

  if not exists (
    select 1 from public.group_members where group_id = gid and user_id = payer
  ) then
    raise exception 'The payer is not in this group';
  end if;

  select coalesce(sum((s->>'share_paise')::bigint), 0) into sum_shares
  from jsonb_array_elements(splits) s;

  if sum_shares <> total then
    raise exception 'Shares must add up exactly to the total';
  end if;

  if exists (
    select 1 from jsonb_array_elements(splits) s
    where not exists (
      select 1 from public.group_members gm
      where gm.group_id = gid and gm.user_id = (s->>'user_id')::uuid
    )
  ) then
    raise exception 'Everyone in the split must be a group member';
  end if;

  update public.expenses
  set paid_by = payer, description = trim(descr), amount_paise = total, split_type = stype
  where id = eid;

  delete from public.expense_splits where expense_id = eid;

  insert into public.expense_splits (expense_id, user_id, share_paise)
  select eid, (s->>'user_id')::uuid, (s->>'share_paise')::bigint
  from jsonb_array_elements(splits) s;
end;
$$;

revoke execute on function public.update_expense(bigint, uuid, text, bigint, text, jsonb) from public, anon;
grant execute on function public.update_expense(bigint, uuid, text, bigint, text, jsonb) to authenticated;