-- Operator-only deterministic seed. All timestamps are midnight America/Chicago.
-- Running twice is safe; conflicting existing IDs, titles, or schedule abort.
begin;
lock table public.challenges in share row exclusive mode;
insert into public.model_configs(id,provider,model_name,model_revision,system_prompt_version,max_input_characters,max_output_tokens,max_html_bytes,max_generation_seconds)
values ('e9e03e7e-89fa-45bf-89ad-e3083ab29910','groq','openai/gpt-oss-120b','provider-managed','html-v2',600,3000,32768,30)
on conflict(id) do nothing;
create temporary table first_ten_release_seed(day integer, title text, description text) on commit drop;
insert into first_ten_release_seed values
(1,'One Button','Build a game controlled with only one button or tap. Make timing or decisions matter.'),
(2,'Gravity Flip','Make a game where changing the direction of gravity is central to solving challenges.'),
(3,'Color Rules','Design a puzzle where colors change what objects do. Include symbols or other visual cues.'),
(4,'Chain Reaction','Start a chain reaction the player can plan and watch unfold.'),
(5,'Against the Clock','Create a game where time is part of the challenge. Give the player meaningful choices.'),
(6,'Tiny World','Fit an entire playable world on one screen, with a clear way to explore or succeed.'),
(7,'Hidden Path','Make a game where the player discovers a hidden route using clues.'),
(8,'Role Swap','Let the player switch between two distinct roles or abilities to overcome challenges.'),
(9,'Every Move Counts','Make a puzzle where the player must reach the goal with a limited number of moves.'),
(10,'Make It Grow','Create an interactive game where something grows as the player succeeds.');
insert into public.challenges(id,challenge_number,release_day,title,description,starts_at,ends_at,voting_ends_at,model_config_id,status)
select ('e9e03e7e-89fa-45bf-89ad-'||lpad(day::text,12,'0'))::uuid,day+4,day,title,description,
  (date '2026-12-31'+(day-1))::timestamp at time zone 'America/Chicago',
  (date '2026-12-31'+day)::timestamp at time zone 'America/Chicago',
  (date '2026-12-31'+day)::timestamp at time zone 'America/Chicago' + interval '24 hours',
  'e9e03e7e-89fa-45bf-89ad-e3083ab29910','scheduled' from first_ten_release_seed
on conflict(id) do nothing;
do $$
begin
 if not exists(select 1 from public.model_configs where id='e9e03e7e-89fa-45bf-89ad-e3083ab29910' and provider='groq' and model_name='openai/gpt-oss-120b' and model_revision='provider-managed' and system_prompt_version='html-v2' and max_input_characters=600 and max_output_tokens=3000 and max_html_bytes=32768 and max_generation_seconds=30) then raise exception 'unexpected daily pinned model';end if;
 if (select count(*) from first_ten_release_seed s join public.challenges c on c.id=('e9e03e7e-89fa-45bf-89ad-'||lpad(s.day::text,12,'0'))::uuid where c.release_day=s.day and c.challenge_number=s.day+4 and c.title=s.title and c.description=s.description and c.status='scheduled' and c.starts_at=(date '2026-12-31'+(s.day-1))::timestamp at time zone 'America/Chicago' and c.ends_at=(date '2026-12-31'+s.day)::timestamp at time zone 'America/Chicago' and c.voting_ends_at=c.ends_at+interval '24 hours' and c.model_config_id='e9e03e7e-89fa-45bf-89ad-e3083ab29910')<>10 then raise exception 'unexpected existing release schedule';end if;
end $$;
commit;
