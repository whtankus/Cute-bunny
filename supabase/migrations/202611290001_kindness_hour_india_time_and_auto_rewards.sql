-- Kindness Hour is a single global event window: Sunday and Wednesday,
-- 11:00 PM to midnight in India Standard Time for every account.
create or replace function private.count_kindness_chat_bubble() returns trigger
language plpgsql security definer set search_path=''
as $f$
declare recipient record; event_time timestamp;
begin
 if new.kind<>'note' then return new; end if;
 event_time:=new.created_at at time zone 'Asia/Kolkata';
 if extract(isodow from event_time) not in (3,7)
    or event_time::time<time '23:00' or event_time::time>=time '24:00' then return new; end if;
 for recipient in
  select distinct candidate.user_id from (
   select new.owner_id as user_id
   union select f.follower_id from public.follows f where f.followed_id=new.owner_id
  ) candidate
 loop
  insert into private.kindness_event_daily(user_id,event_date,bubble_count)
  values(recipient.user_id,event_time::date,1)
  on conflict(user_id,event_date) do update
   set bubble_count=private.kindness_event_daily.bubble_count+1;
 end loop;
 return new;
end;$f$;

create or replace function public.get_kindness_event_status() returns jsonb
language plpgsql security definer set search_path=''
as $f$
declare uid uuid:=auth.uid(); user_tz text; india_now timestamp; india_day date;
 active_now boolean; next_day date; bubbles integer:=0; credited_total bigint:=0;
 session_start timestamptz; session_end timestamptz;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 select coalesce(nullif(streak_timezone,''),'UTC') into user_tz from public.profiles where id=uid;
 user_tz:=coalesce(user_tz,'UTC');
 india_now:=now() at time zone 'Asia/Kolkata'; india_day:=india_now::date;
 active_now:=extract(isodow from india_now) in (3,7)
   and india_now::time>=time '23:00' and india_now::time<time '24:00';

 -- Credit every completed session, including multiple sessions missed while away.
 with completed_sessions as (
  update private.kindness_event_daily set claimed_at=now()
  where user_id=uid and event_date<india_day
    and extract(isodow from event_date) in (3,7)
    and bubble_count>0 and claimed_at is null
  returning bubble_count
 )
 select coalesce(sum(bubble_count),0)::bigint into credited_total from completed_sessions;
 if credited_total>0 then
  insert into public.profile_garden_collections(user_id,petal_points,updated_at)
  values(uid,credited_total,now())
  on conflict(user_id) do update
   set petal_points=public.profile_garden_collections.petal_points+excluded.petal_points,updated_at=now();
 end if;

 if active_now then
  select coalesce(d.bubble_count,0) into bubbles from private.kindness_event_daily d
   where d.user_id=uid and d.event_date=india_day;
  session_start:=(india_day::timestamp+time '23:00') at time zone 'Asia/Kolkata';
  session_end:=((india_day+1)::timestamp) at time zone 'Asia/Kolkata';
 else
  select min(day_value::date) into next_day
  from generate_series(india_day,india_day+7,interval '1 day') day_value
  where extract(isodow from day_value) in (3,7)
    and (day_value::date>india_day or india_now::time<time '23:00');
  session_start:=(coalesce(next_day,india_day)::timestamp+time '23:00') at time zone 'Asia/Kolkata';
  session_end:=((coalesce(next_day,india_day)+1)::timestamp) at time zone 'Asia/Kolkata';
 end if;
 return jsonb_build_object('state',case when active_now then 'active' else 'waiting' end,
  'show_poster',active_now,'bubble_count',coalesce(bubbles,0),'timezone',user_tz,
  'starts_at',session_start,'ends_at',session_end,
  'days',jsonb_build_array('Sunday','Wednesday'),'schedule_timezone','Asia/Kolkata');
end;$f$;
revoke all on function public.get_kindness_event_status() from public,anon;
grant execute on function public.get_kindness_event_status() to authenticated;

create or replace function public.claim_kindness_event_reward() returns jsonb
language plpgsql security definer set search_path=''
as $f$
declare uid uuid:=auth.uid(); india_now timestamp; event_day date;
 reward integer; was_claimed boolean; balance bigint;
begin
 if uid is null then raise exception 'Authentication required'; end if;
 india_now:=now() at time zone 'Asia/Kolkata';
 if extract(isodow from india_now) in (3,7) and india_now::time>=time '23:00' and india_now::time<time '24:00' then
  raise exception 'Kindness Hour is still running. Rewards are added automatically after midnight.';
 end if;
 select max(day_value::date) into event_day
 from generate_series(india_now::date-7,india_now::date-1,interval '1 day') day_value
 where extract(isodow from day_value) in (3,7);
 select d.bubble_count,d.claimed_at is not null into reward,was_claimed
 from private.kindness_event_daily d where d.user_id=uid and d.event_date=event_day for update;
 if reward is null or reward<=0 then raise exception 'No kindness rewards are available yet.'; end if;
 if was_claimed then raise exception 'This kindness reward has already been added.'; end if;
 update private.kindness_event_daily set claimed_at=now()
 where user_id=uid and event_date=event_day and claimed_at is null;
 if not found then raise exception 'This kindness reward has already been added.'; end if;
 insert into public.profile_garden_collections(user_id,petal_points,updated_at)
 values(uid,reward,now())
 on conflict(user_id) do update
  set petal_points=public.profile_garden_collections.petal_points+excluded.petal_points,updated_at=now();
 select petal_points into balance from public.profile_garden_collections where user_id=uid;
 return jsonb_build_object('claimed',true,'event_date',event_day,'petal_points',reward,'balance',balance);
end;$f$;
revoke all on function public.claim_kindness_event_reward() from public,anon;
grant execute on function public.claim_kindness_event_reward() to authenticated;
