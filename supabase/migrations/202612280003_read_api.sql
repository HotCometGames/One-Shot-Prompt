begin;
-- Service-only projections: never return object keys, guest secrets, emails or other voters.
create function public.project_cards(p_user uuid default null)
returns table(
  id uuid,slug text,challenge_id uuid,user_id uuid,title text,description text,username text,avatar_url text,
  tags text[],likes bigint,plays bigint,liked boolean,trend double precision,published_at timestamptz,
  daily_rank bigint,all_time_rank bigint
) language sql stable set search_path='' as $$
  with visible as (
    select p.id,p.slug,p.challenge_id,p.user_id,p.title,p.description,pr.username,pr.avatar_url,
      coalesce((select array_agg(t.tag order by t.tag) from public.project_tags t where t.project_id=p.id),'{}') as tags,
      s.total_likes as likes,s.total_plays as plays,
      exists(select 1 from public.votes v where v.user_id=p_user and v.project_id=p.id) as liked,
      (s.recent_likes*3+ln(1+s.total_plays::double precision))/(1+greatest(0,extract(epoch from (now()-p.published_at))/86400))::double precision as trend,
      p.published_at,c.finalized_at,
      row_number() over(partition by p.challenge_id order by s.total_likes desc,p.published_at asc,p.id asc) as live_daily_rank,
      row_number() over(order by s.total_likes desc,p.published_at asc,p.id asc) as all_time_rank
    from public.projects p join public.profiles pr on pr.id=p.user_id join public.project_stats s on s.project_id=p.id
      join public.challenges c on c.id=p.challenge_id
    where p.visibility='public' and p.moderation_status='approved'
  )
  select v.id,v.slug,v.challenge_id,v.user_id,v.title,v.description,v.username,v.avatar_url,v.tags,v.likes,v.plays,v.liked,v.trend,v.published_at,
    case when v.finalized_at is not null then l.final_rank else v.live_daily_rank end,v.all_time_rank
  from visible v left join public.leaderboard_snapshots l on l.project_id=v.id and l.challenge_id=v.challenge_id
$$;

create function public.explore_projects(p_user uuid default null,p_sort text default 'recent',p_tag text default null,p_challenge uuid default null,p_limit integer default 20,p_offset integer default 0)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (
    select * from public.project_cards(p_user) x where (p_tag is null or lower(trim(p_tag))=any(x.tags))
      and (p_challenge is null or x.challenge_id=p_challenge)
      and (p_sort<>'daily' or (p_challenge is not null and x.daily_rank is not null))
    order by case when p_sort='daily' then x.daily_rank end asc nulls last,
      case when p_sort='all-time' then x.all_time_rank end asc nulls last,
      case when p_sort='trending' then x.trend end desc nulls last,
      x.published_at desc,x.id
    limit least(greatest(coalesce(p_limit,20),1),50) offset least(greatest(coalesce(p_offset,0),0),10000)
  ) t
$$;

create function public.get_public_project(p_slug text,p_user uuid default null) returns jsonb language sql stable set search_path='' as $$
  select to_jsonb(x) from public.project_cards(p_user) x where x.slug=p_slug or x.id::text=p_slug limit 1
$$;

create function public.profile_summary(p_user uuid,p_limit integer default 20,p_offset integer default 0)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'user',to_jsonb(pr),
    'total_projects',(select count(*) from public.projects p where p.user_id=pr.id),
    'total_likes',(select coalesce(sum(s.total_likes),0) from public.projects p join public.project_stats s on s.project_id=p.id where p.user_id=pr.id),
    'best_daily_rank',(select min(l.final_rank) from public.leaderboard_snapshots l join public.projects p on p.id=l.project_id where p.user_id=pr.id),
    'projects',coalesce((select jsonb_agg(to_jsonb(t)) from (
      select p.id,p.slug,p.challenge_id,p.title,p.description,p.visibility,p.moderation_status,p.created_at,p.published_at,s.total_likes as likes,s.total_plays as plays,
        x.daily_rank,x.all_time_rank,coalesce((select array_agg(tag order by tag) from public.project_tags pt where pt.project_id=p.id),'{}') as tags
      from public.projects p join public.project_stats s on s.project_id=p.id
      left join public.project_cards(p_user) x on x.id=p.id
      where p.user_id=pr.id order by p.created_at desc,p.id limit least(greatest(coalesce(p_limit,20),1),50) offset least(greatest(coalesce(p_offset,0),0),10000)
    ) t),'[]'::jsonb),
    'drafts',coalesce((select jsonb_agg(to_jsonb(d)) from (
      select a.id,a.challenge_id,a.draft_title as title,a.draft_description as description,a.draft_tags as tags,a.status,a.created_at
      from public.attempts a where a.user_id=pr.id and a.status='completed' and not exists(select 1 from public.projects p where p.attempt_id=a.id)
      order by a.created_at desc limit 50
    ) d),'[]'::jsonb)
  ) from public.profiles pr where pr.id=p_user
$$;

create function public.get_attempt(p_user uuid,p_guest uuid,p_challenge uuid) returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',a.id,'challenge_id',a.challenge_id,'status',a.status,'claimed',a.user_id is not null,
    'title',a.draft_title,'description',a.draft_description,'tags',a.draft_tags,'created_at',a.created_at,
    'published_id',(select p.id from public.projects p where p.attempt_id=a.id and p.visibility='public' and p.moderation_status='approved'))
  from public.attempts a where a.challenge_id=p_challenge and (
    (p_user is not null and p_guest is null and a.user_id=p_user) or
    (p_user is null and p_guest is not null and a.guest_session_id=p_guest and a.user_id is null and a.expires_at>now()
      and exists(select 1 from public.guest_sessions g where g.id=p_guest and g.claimed_by is null and g.expires_at>now()))
  ) limit 1
$$;

-- Approvals require a trusted moderator identity. Worker must independently verify the object
-- and the approval workflow before calling. No automatic approval is built in.
create function public.moderate_project(p_moderator uuid,p_project uuid,p_status text) returns boolean language plpgsql set search_path='' as $$
begin
  perform public.require_active(p_moderator);
  if not exists(select 1 from public.account_controls where user_id=p_moderator and role in ('admin','moderator')) then raise exception 'moderator required'; end if;
  if p_status not in ('approved','rejected','pending') then raise exception 'invalid status'; end if;
  perform 1 from public.challenges c join public.projects p on p.challenge_id=c.id where p.id=p_project for update of c;
  perform public.finalize_challenge((select challenge_id from public.projects where id=p_project));
  update public.projects set moderation_status=p_status,visibility=case when p_status='approved' then visibility else 'private' end where id=p_project;
  return found;
end $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname=any(array['project_cards','explore_projects','get_public_project','profile_summary','get_attempt','moderate_project'])
  loop execute format('revoke all on function %s from public,anon,authenticated',f.signature);
       execute format('grant execute on function %s to service_role',f.signature);
  end loop;
end $$;
commit;
