export const categories=['Médias/Créateurs de contenu','Acteurs/Actrices culturel / Social / Politique','Journaliste','Acteur mouvement ou variété','Élève formation','Divers','Professeur formation','Cours open / Intervenants','JD 2026/2027','Marque','Amis','Rappeurs / Chanteurs / Producteurs','JD / JDSchool','Black card','JD Fam'];
export const columns=[['CONTACT OK','contact_status'],['Surname','surname'],['First Name','first_name'],['Guest Type','guest_type'],['Invité par','invited_by'],['Email Address','email_raw'],['-','email_checked'],['Instagram','instagram'],['*','instagram_checked'],['Phone Number','phone'],['.','phone_checked'],['Comment','comment'],['RSVP','rsvp_source'],['+1','plus_one']];
export function parseCSV(text){
 text=text.replace(/^\uFEFF/,''); const first=text.split(/\r?\n/)[0]; const delimiter=(first.match(/;/g)||[]).length>(first.match(/,/g)||[]).length?';':',';
 let rows=[],row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){let c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else if(quoted||cell==='')quoted=!quoted;else cell+=c;}
 else if(c===delimiter&&!quoted){row.push(cell);cell='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';}else cell+=c;}
 if(quoted)throw Error('Guillemets non fermés dans le CSV.');row.push(cell);if(row.some(x=>x.trim()))rows.push(row);return rows;
}
const norm=s=>String(s??'').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
export function emailFrom(raw){let emails=String(raw||'').match(/[a-zA-Z0-9.!#$%&'*+=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+/g)||[];emails=[...new Set(emails.map(s=>s.toLowerCase()))];const compact=String(raw||'').trim();return {email:emails.length===1&&compact.toLowerCase()===emails[0]?emails[0]:null,emails};}
export function fromGrid(grid){if(grid.length<1)throw Error('Le document est vide.');const headers=grid[0].map(norm), indexes=columns.map(([h])=>headers.indexOf(norm(h)));
 if(indexes[1]<0&&indexes[2]<0)throw Error('Colonnes Surname et/ou First Name requises. Utilise le modèle téléchargeable.');
 return grid.slice(1).filter(row=>row.some(x=>String(x??'').trim())).map((row,i)=>{const details={};columns.forEach(([,key],n)=>details[key]=String(row[indexes[n]]??'').trim());const name=[details.first_name,details.surname].filter(Boolean).join(' ');const {email,emails}=emailFrom(details.email_raw);details.emails=emails;
 const answer=norm(details.rsvp_source), response=['oui','yes','confirme','confirmed'].includes(answer)?'yes':['non','no','decline','declined'].includes(answer)?'no':null;
 const issues=[];if(!name||name.length>120)issues.push('Nom manquant ou trop long');if(details.email_raw&&!email&&!['-','doublon'].includes(norm(details.email_raw)))issues.push('E-mail à vérifier : adresse(s) conservée(s) dans la fiche');if(norm(details.email_raw)==='doublon')issues.push('Mention Doublon à vérifier');if(details.rsvp_source&&!response)issues.push('RSVP non reconnu : réponse laissée en attente');
 return {line:i+2,name,email,details,response,issues};});}
export function toCSV(rows){const safe=v=>{let s=String(v??'');if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};return '\uFEFF'+rows.map(r=>r.map(safe).join(';')).join('\r\n');}
export function exportGrid(guests){return [columns.map(c=>c[0]),...guests.map(g=>columns.map(([,key])=>key==='email_raw'?(g.details?.email_raw||g.email||''):key==='rsvp_source'?(g.response==='yes'?'Oui':g.response==='no'?'Non':g.details?.rsvp_source||''):key==='surname'?(g.details?.surname||(!g.details?.first_name?g.name:'')):g.details?.[key]||''))];}
