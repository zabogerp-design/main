
create schema if not exists th_sales_internal;
revoke all on schema th_sales_internal from public;
grant usage on schema th_sales_internal to authenticated;

create table public.advertising_sales_reps (
 user_id uuid primary key references auth.users(id),
 display_name text not null check (length(trim(display_name)) between 1 and 100),
 referral_code text not null unique default replace(gen_random_uuid()::text,'-',''),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.advertising_sales_leads (
 id uuid primary key default gen_random_uuid(),
 rep_id uuid not null references public.advertising_sales_reps(user_id),
 referral_code text not null,
 business_name text not null check(length(trim(business_name)) between 1 and 180),
 contact_name text not null check(length(trim(contact_name)) between 1 and 120),
 email text not null check(length(email) between 3 and 254 and position('@' in email)>1),
 phone text check(length(phone)<=60),
 requested_format text check(length(requested_format)<=80),
 requested_duration text check(length(requested_duration)<=80),
 notes text check(length(notes)<=2000),
 status text not null default 'new' check(status in ('new','reviewing','declined')),
 created_at timestamptz not null default now()
);
create index advertising_sales_leads_rep_idx on public.advertising_sales_leads(rep_id);
create table public.advertising_sales_bookings (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid not null unique references public.advertising_sales_leads(id),
 category_id uuid not null references public.advertising_categories(id),
 advertiser_id uuid references public.advertising_advertisers(id),
 start_date date not null,
 end_date date not null,
 spaces smallint not null check(spaces in (1,2,4,6)),
 months smallint not null check(months between 1 and 12),
 total_cents bigint generated always as (10000::bigint * spaces * (case when months=12 then 10 else months end)) stored,
 status text not null default 'reserved' check(status in ('reserved','cancelled')),
 created_at timestamptz not null default now(),
 check(end_date>start_date)
);
create index advertising_sales_bookings_category_idx on public.advertising_sales_bookings(category_id,start_date,end_date) where status='reserved';
create index advertising_sales_bookings_advertiser_idx on public.advertising_sales_bookings(advertiser_id);
create table public.advertising_sales_receipts (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references public.advertising_sales_bookings(id),
 kind text not null check(kind in ('payment','refund')),
 amount_cents bigint not null check(amount_cents between 1 and 100000000),
 reference text not null unique check(length(trim(reference)) between 1 and 180),
 recorded_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now()
);
create index advertising_sales_receipts_booking_idx on public.advertising_sales_receipts(booking_id);
create index advertising_sales_receipts_actor_idx on public.advertising_sales_receipts(recorded_by);
create table public.advertising_sales_payouts (
 id uuid primary key default gen_random_uuid(),
 rep_id uuid not null references public.advertising_sales_reps(user_id),
 amount_cents bigint not null check(amount_cents between 1 and 100000000),
 reference text not null unique check(length(trim(reference)) between 1 and 180),
 recorded_by uuid not null default auth.uid() references auth.users(id),
 created_at timestamptz not null default now()
);
create index advertising_sales_payouts_rep_idx on public.advertising_sales_payouts(rep_id);
create index advertising_sales_payouts_actor_idx on public.advertising_sales_payouts(recorded_by);
do $$ declare t text; begin foreach t in array array['advertising_sales_reps','advertising_sales_leads','advertising_sales_bookings','advertising_sales_receipts','advertising_sales_payouts'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy sales_admin_read on public.%I for select to authenticated using (exists(select 1 from public.advertising_admins where user_id=(select auth.uid())))',t);
 end loop; end $$;
create policy sales_rep_self on public.advertising_sales_reps for select to authenticated using(user_id=(select auth.uid()));
create policy sales_own_leads on public.advertising_sales_leads for select to authenticated using(rep_id=(select auth.uid()) and exists(select 1 from public.advertising_sales_reps r where r.user_id=rep_id and r.active));
create policy sales_own_bookings on public.advertising_sales_bookings for select to authenticated using(exists(select 1 from public.advertising_sales_leads l where l.id=lead_id));
create policy sales_own_receipts on public.advertising_sales_receipts for select to authenticated using(exists(select 1 from public.advertising_sales_bookings b where b.id=booking_id));
create policy sales_own_payouts on public.advertising_sales_payouts for select to authenticated using(rep_id=(select auth.uid()) and exists(select 1 from public.advertising_sales_reps r where r.user_id=rep_id and r.active));

-- Only the administrator can record money, reserve inventory, or update roles.
grant update(display_name,active) on public.advertising_sales_reps to authenticated;
grant update(status) on public.advertising_sales_leads to authenticated;
grant insert(lead_id,category_id,advertiser_id,start_date,spaces,months) on public.advertising_sales_bookings to authenticated;
grant update(status,advertiser_id) on public.advertising_sales_bookings to authenticated;
grant insert(booking_id,kind,amount_cents,reference) on public.advertising_sales_receipts to authenticated;
grant insert(rep_id,amount_cents,reference) on public.advertising_sales_payouts to authenticated;
do $$ declare t text; begin foreach t in array array['advertising_sales_reps','advertising_sales_leads','advertising_sales_bookings'] loop
 execute format('create policy sales_admin_update on public.%I for update to authenticated using (exists(select 1 from public.advertising_admins where user_id=(select auth.uid()))) with check (exists(select 1 from public.advertising_admins where user_id=(select auth.uid())))',t); end loop;
 foreach t in array array['advertising_sales_bookings','advertising_sales_receipts','advertising_sales_payouts'] loop
 execute format('create policy sales_admin_insert on public.%I for insert to authenticated with check (exists(select 1 from public.advertising_admins where user_id=(select auth.uid())))',t); end loop; end $$;

-- A public enquiry may only write these fields; trusted trigger resolves an active, unguessable referral.
grant insert(referral_code,business_name,contact_name,email,phone,requested_format,requested_duration,notes) on public.advertising_sales_leads to anon, authenticated;
create policy sales_referral_insert on public.advertising_sales_leads for insert to anon,authenticated with check(rep_id is not null and status='new');
create function th_sales_internal.assign_referral() returns trigger language plpgsql security definer set search_path='' as $$
begin
 select user_id into new.rep_id from public.advertising_sales_reps where referral_code=new.referral_code and active;
 if new.rep_id is null then raise exception 'Referral is invalid or inactive'; end if;
 new.email=lower(trim(new.email)); new.business_name=trim(new.business_name);
 if exists(select 1 from public.advertising_sales_leads l where l.rep_id=new.rep_id and l.email=new.email and lower(l.business_name)=lower(new.business_name) and l.created_at>now()-interval '10 minutes') then raise exception 'An enquiry for this business was recently received'; end if;
 return new;
end $$;
revoke all on function th_sales_internal.assign_referral() from public,anon,authenticated;
create trigger sales_assign_referral before insert on public.advertising_sales_leads for each row execute function th_sales_internal.assign_referral();

create function th_sales_internal.approve_rep(p_email text,p_name text) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.advertising_admins where user_id=auth.uid()) then raise exception 'Administrator access required'; end if;
 select id into v_id from auth.users where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null;
 if v_id is null then raise exception 'No confirmed Provider account with that email. Ask the representative to register and verify their email first.'; end if;
 insert into public.advertising_sales_reps(user_id,display_name) values(v_id,trim(p_name)) on conflict(user_id) do update set display_name=excluded.display_name,active=true;
 return v_id;
end $$;
revoke all on function th_sales_internal.approve_rep(text,text) from public,anon,authenticated;
grant execute on function th_sales_internal.approve_rep(text,text) to authenticated;
create function public.advertising_sales_approve_rep(p_email text,p_name text) returns uuid language sql security invoker set search_path='' as $$ select th_sales_internal.approve_rep(p_email,p_name) $$;
revoke all on function public.advertising_sales_approve_rep(text,text) from public,anon,authenticated;
grant execute on function public.advertising_sales_approve_rep(text,text) to authenticated;

create function th_sales_internal.check_booking() returns trigger language plpgsql security invoker set search_path='' as $$
declare v_peak int;
begin
 if tg_op='UPDATE' then
   if old.status='cancelled' and new.status<>'cancelled' then raise exception 'Cancelled bookings cannot be reopened'; end if;
   if new.advertiser_id is not null and not exists(select 1 from public.advertising_advertisers a where a.id=new.advertiser_id and a.category_id=new.category_id) then raise exception 'Advertiser must belong to the booking category'; end if;
   return new;
 end if;
 if not exists(select 1 from public.advertising_sales_leads l join public.advertising_sales_reps r on r.user_id=l.rep_id where l.id=new.lead_id and l.status<>'declined' and r.active) then raise exception 'Lead is declined or representative is inactive'; end if;
 if new.advertiser_id is not null and not exists(select 1 from public.advertising_advertisers a where a.id=new.advertiser_id and a.category_id=new.category_id) then raise exception 'Advertiser must belong to the booking category'; end if;
 new.end_date=(new.start_date+make_interval(months=>new.months))::date;
 perform pg_advisory_xact_lock(hashtextextended(new.category_id::text,9811));
 select coalesce(max((select coalesce(sum(b.spaces),0) from public.advertising_sales_bookings b where b.category_id=new.category_id and b.status='reserved' and b.start_date<=s.d and b.end_date>s.d)),0) into v_peak
 from (select new.start_date as d union select b.start_date from public.advertising_sales_bookings b where b.category_id=new.category_id and b.status='reserved' and b.start_date>new.start_date and b.start_date<new.end_date) s;
 if v_peak+new.spaces>6 then raise exception 'Not enough available spaces in this category for the selected period'; end if;
 return new;
end $$;
revoke all on function th_sales_internal.check_booking() from public,anon,authenticated;
create trigger sales_check_booking before insert or update on public.advertising_sales_bookings for each row execute function th_sales_internal.check_booking();

-- Serialize all ledger changes for each rep; reject overpayment, excess refunds and over-disbursement.
create function th_sales_internal.check_receipt() returns trigger language plpgsql security invoker set search_path='' as $$
declare b public.advertising_sales_bookings%rowtype; v_rep uuid; v_net bigint;
begin
 select * into b from public.advertising_sales_bookings where id=new.booking_id for update;
 if not found then raise exception 'Booking not found'; end if;
 select rep_id into v_rep from public.advertising_sales_leads where id=b.lead_id;
 perform pg_advisory_xact_lock(hashtextextended(v_rep::text,9812));
 select coalesce(sum(case when kind='payment' then amount_cents else -amount_cents end),0) into v_net from public.advertising_sales_receipts where booking_id=b.id;
 if new.kind='payment' and (b.status='cancelled' or v_net+new.amount_cents>b.total_cents) then raise exception 'Booking is cancelled or payment exceeds remaining value'; end if;
 if new.kind='refund' and new.amount_cents>v_net then raise exception 'Refund exceeds net receipts'; end if;
 return new;
end $$;
revoke all on function th_sales_internal.check_receipt() from public,anon,authenticated;
create trigger sales_check_receipt before insert on public.advertising_sales_receipts for each row execute function th_sales_internal.check_receipt();
create function th_sales_internal.check_payout() returns trigger language plpgsql security invoker set search_path='' as $$
declare v_earned bigint; v_paid bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(new.rep_id::text,9812));
 select round(coalesce(sum(case when r.kind='payment' then r.amount_cents else -r.amount_cents end),0)*0.2)::bigint into v_earned
 from public.advertising_sales_receipts r join public.advertising_sales_bookings b on b.id=r.booking_id join public.advertising_sales_leads l on l.id=b.lead_id where l.rep_id=new.rep_id;
 select coalesce(sum(amount_cents),0) into v_paid from public.advertising_sales_payouts where rep_id=new.rep_id;
 if new.amount_cents>v_earned-v_paid then raise exception 'Commission payout exceeds available balance'; end if;
 return new;
end $$;
revoke all on function th_sales_internal.check_payout() from public,anon,authenticated;
create trigger sales_check_payout before insert on public.advertising_sales_payouts for each row execute function th_sales_internal.check_payout();
