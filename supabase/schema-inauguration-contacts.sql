-- Invitation metadata and private supporting documents. Existing RSVP / scans are preserved.
alter table school_private.inauguration_guest add column if not exists details jsonb not null default '{}'::jsonb;
create table if not exists school_private.inauguration_document (
 id uuid primary key default gen_random_uuid(), name text not null check(length(name) between 1 and 180),
 content text not null check(length(content)<=7000000), uploaded_at timestamptz not null default now(), uploaded_by uuid not null references auth.users(id)
);
alter table school_private.inauguration_document enable row level security;
revoke all on school_private.inauguration_document from public,anon,authenticated;
create or replace function school_private.inauguration_contacts(action text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r jsonb; d jsonb; nm text; addr text; gid uuid; n int:=0; skipped int:=0; warnings int:=0; ids jsonb:='[]';
begin
 perform school_private.inauguration_require_operator();
 if octet_length(payload::text)>7500000 then raise exception 'Document trop volumineux.'; end if;
 if action='documents' then
  return (select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'uploaded_at',uploaded_at) order by uploaded_at desc),'[]') from school_private.inauguration_document);
 elsif action='document_upload' then
  if coalesce(payload->>'name','') !~* '\.(csv|xlsx|pdf|docx|txt)$' or coalesce(payload->>'content','') !~ '^data:[a-zA-Z0-9.+/;-]+;base64,[A-Za-z0-9+/=]+$' then raise exception 'Format de document non accepté.'; end if;
  insert into school_private.inauguration_document(name,content,uploaded_by) values(left(payload->>'name',180),payload->>'content',auth.uid()) returning id into gid;
  return jsonb_build_object('id',gid);
 elsif action='document_download' then
  return (select jsonb_build_object('name',name,'content',content) from school_private.inauguration_document where id=(payload->>'id')::uuid);
 elsif action not in ('contacts_import','contact_save') then raise exception 'Action inconnue.'; end if;
 if action='contact_save' then payload:=jsonb_build_object('rows',jsonb_build_array(payload)); end if;
 if jsonb_typeof(payload->'rows') is distinct from 'array' or jsonb_array_length(payload->'rows')>1000 then raise exception 'Maximum 1 000 lignes par import.'; end if;
 lock table school_private.inauguration_guest in share row exclusive mode;
 for r in select value from jsonb_array_elements(payload->'rows') loop
  nm:=trim(coalesce(r->>'name','')); addr:=nullif(lower(trim(r->>'email')),'');
  d:=coalesce(r->'details','{}');
  if length(nm) not between 1 and 120 or jsonb_typeof(d)<>'object' or octet_length(d::text)>16000 then
   if action='contact_save' then raise exception 'Nom requis (120 caractères maximum) et notes limitées.'; end if;
   skipped:=skipped+1; continue;
  end if;
  if addr is not null and (length(addr)>254 or addr !~ '^[^[:space:]@,;]+@[^[:space:]@,;]+\.[^[:space:]@,;]+$') then
   d:=d||jsonb_build_object('email_raw',coalesce(d->>'email_raw',addr)); addr:=null; warnings:=warnings+1;
  end if;
  gid:=null;
  if action='contact_save' and nullif(r->>'id','') is not null then
   update school_private.inauguration_guest set name=nm,email=addr,details=d where id=(r->>'id')::uuid returning id into gid;
   if gid is null then raise exception 'Invité introuvable.'; end if;
  else
   -- A repeated file must never overwrite responses, sent invitations, scan history or notes.
   if exists(select 1 from school_private.inauguration_guest g where (addr is not null and g.email=addr) or lower(regexp_replace(trim(g.name),'\s+',' ','g'))=lower(regexp_replace(nm,'\s+',' ','g'))) then
    skipped:=skipped+1; continue;
   end if;
   insert into school_private.inauguration_guest(name,email,details,response,responded_at)
   values(nm,addr,d,case when r->>'response' in ('yes','no') then r->>'response' else null end,
    case when r->>'response' in ('yes','no') then now() else null end) returning id into gid;
  end if;
  n:=n+1; ids:=ids||jsonb_build_array(gid);
 end loop;
 return jsonb_build_object('saved',n,'skipped',skipped,'warnings',warnings,'ids',ids);
end $$;
revoke all on function school_private.inauguration_contacts(text,jsonb) from public,anon,authenticated;
