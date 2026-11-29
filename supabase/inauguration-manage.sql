CREATE OR REPLACE FUNCTION public.jds_inauguration_manage(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare g school_private.inauguration_guest; addr text;
begin
 perform school_private.inauguration_require_operator();
 if action in ('contacts_import','contact_save','documents','document_upload','document_download') then
 return school_private.inauguration_contacts(action,payload);
 end if;
 case action
 when 'access' then
   return 'true'::jsonb;
 when 'artwork' then
   return (select to_jsonb(e.artwork) from school_private.inauguration_event e);
 when 'email_data' then
   return jsonb_build_object('event',(select to_jsonb(e)-'id' from school_private.inauguration_event e),
      'invite',(select to_jsonb(x) from school_private.inauguration_guest x where x.id=(payload->>'guest')::uuid));
 when 'list' then
   return jsonb_build_object('event',(select to_jsonb(e)-'id'-'artwork'||jsonb_build_object('has_artwork',e.artwork is not null) from school_private.inauguration_event e),
      'guests',(select coalesce(jsonb_agg(to_jsonb(x) order by x.name,x.id),'[]'::jsonb) from school_private.inauguration_guest x));
 when 'settings' then
   update school_private.inauguration_event set title=left(coalesce(nullif(trim(payload->>'title'),''),'Inauguration · Juste Debout School'),120),
   starts_at=nullif(payload->>'starts_at','')::timestamp at time zone 'Europe/Paris', venue=left(coalesce(trim(payload->>'venue'),''),250);
   return '{}'::jsonb;
 when 'add' then
   addr:=lower(trim(payload->>'email'));
   if addr is null or length(addr)>254 or addr !~ '^[^[:space:]@,;]+@[^[:space:]@,;]+\.[^[:space:]@,;]+$' then raise exception 'Adresse e-mail invalide.'; end if;
   insert into school_private.inauguration_guest(name,email) values(trim(payload->>'name'),addr)
   on conflict(email) do nothing returning * into g;
   if g.id is null then raise exception 'Cette adresse est déjà dans la liste.'; end if;
   return to_jsonb(g);
 else raise exception 'Action inconnue.';
 end case;
end;
$function$;
