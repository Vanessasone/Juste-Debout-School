import { createClient } from '@supabase/supabase-js';
import { key } from './config.js';

const school = createClient('https://zmzunjphubbdumowcurk.supabase.co', key, {
  auth: { storageKey: 'jds-school-auth-v1', detectSessionInUrl: false }
});
const directorEmail = 'nicolas@juste-debout.com';
const mimeTypes = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};
const guide = [
  [/stages?|cours|planning/, 'Ouvre le planning School pour retrouver les cours. Pour créer ou modifier un cours ou un stage, utilise les commandes d’édition si elles sont proposées pour ton campus.', '/app/schedule.html', 'Ouvrir le planning'],
  [/compte|inscription|eleve|dossier/, 'Ouvre les dossiers d’inscription dans l’espace Direction et recherche la personne concernée.', '/app/enrollments.html', 'Ouvrir les dossiers'],
  [/bulletin|notes?|archive/, 'Ouvre les bulletins, puis choisis le campus, la promotion et la période.', '/app/bulletins.html', 'Ouvrir les bulletins'],
  [/document|fichier|piece|depose|ajoute|classe|mets/, 'Ajoute la pièce jointe et indique la promotion. Je peux déposer un document dans « Documents et annonces » de cette promotion.']
];
const normalize = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const element = (tag, text) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
};
function matchGroup(groups, request) {
  const query = ' ' + normalize(request) + ' ';
  const campuses = ['core', 'industry'].filter(campus => query.includes(' ' + campus + ' '));
  const matches = groups.filter(group => {
    const name = normalize(group.name);
    return name && query.includes(' ' + name + ' ') &&
      (!campuses.length || campuses.includes(normalize(group.campus)));
  });
  return matches.length === 1 ? matches[0].id : '';
}

async function mount() {
  const { data: { user } } = await school.auth.getUser();
  if (user?.email?.toLowerCase() !== directorEmail || !user.email_confirmed_at) return;
  const { data: context, error } = await school.rpc('jds_school_cockpit');
  if (error || !context?.groups) return;
  const groups = context.groups;
  const launcher = element('button', 'Nico IA');
  launcher.id = 'nico-ia-launcher';
  launcher.type = 'button';
  launcher.setAttribute('aria-expanded', 'false');
  launcher.setAttribute('aria-controls', 'nico-ia-panel');
  const panel = element('section');
  panel.id = 'nico-ia-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Nico IA');
  const header = element('header');
  const close = element('button', 'Fermer');
  close.type = 'button';
  header.append(element('strong', 'Nico IA'), close);
  const conversation = element('div');
  conversation.className = 'nico-chat';
  conversation.setAttribute('role', 'log');
  const message = (text, route, label) => {
    const row = element('p', text);
    if (route) {
      const link = element('a', label);
      link.href = route;
      row.append(document.createElement('br'), link);
    }
    conversation.append(row);
    conversation.scrollTop = conversation.scrollHeight;
  };
  message('Pose une question sur School ou joins un fichier. Exemple : « Mets ce PDF dans les documents de la promotion CORE 1. »');
  const form = element('form');
  const prompt = element('textarea');
  prompt.placeholder = 'Ta demande…';
  prompt.setAttribute('aria-label', 'Ta demande');
  prompt.rows = 2;
  prompt.maxLength = 1200;
  const attachment = element('input');
  attachment.type = 'file';
  attachment.accept = '.pdf,.jpg,.jpeg,.png,.docx,.xlsx';
  const fileLabel = element('label', 'Pièce jointe');
  fileLabel.append(attachment);
  const submit = element('button', 'Envoyer la demande');
  submit.type = 'submit';
  const action = element('div');
  form.append(prompt, fileLabel, submit);
  panel.append(header, conversation, form, action);
  document.body.append(launcher, panel);
  function show(open) {
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    (open ? prompt : launcher).focus();
  }
  close.onclick = () => show(false);
  launcher.onclick = () => show(panel.hidden);
  panel.addEventListener('keydown', event => { if (event.key === 'Escape') show(false); });

  form.onsubmit = async event => {
    event.preventDefault();
    const request = prompt.value.trim();
    const file = attachment.files[0];
    if (!request && !file) return;
    action.replaceChildren();
    if (request) message('Toi : ' + request);
    if (!file) {
      const match = guide.find(([pattern]) => pattern.test(normalize(request)));
      submit.disabled = true;
      try {
        const { data } = await school.functions.invoke('jds-nico-ia', { body: { question: request }, timeout: 15000 });
        if (data?.available && data.text) {
          message(data.text);
          return;
        }
        if (match) message(match[1], match[2], match[3]);
        else message('Le mode conversationnel est indisponible. Je peux te guider pour le planning, les dossiers, les bulletins ou le dépôt d’un document de formation.');
      } finally {
        submit.disabled = false;
        prompt.value = '';
      }
      return;
    }
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!Object.hasOwn(mimeTypes, extension) || !file.size || file.size > 20 * 1024 * 1024) {
      message('Choisis un PDF, JPEG, PNG, Word DOCX ou Excel XLSX, de 20 Mo maximum.');
      return;
    }
    const destination = element('select');
    const placeholder = element('option', 'Choisir la promotion');
    placeholder.value = '';
    destination.append(placeholder);
    for (const group of groups) {
      const option = element('option', [group.campus, group.name, group.season].filter(Boolean).join(' · '));
      option.value = group.id;
      destination.append(option);
    }
    destination.value = matchGroup(groups, request);
    const label = element('label', 'Destination');
    label.append(destination);
    const save = element('button', 'Déposer en brouillon');
    save.type = 'button';
    save.disabled = !destination.value;
    destination.onchange = () => { save.disabled = !destination.value; };
    action.append(element('p', file.name + ' → Documents et annonces de la promotion. Le fichier sera enregistré en brouillon.'), label, save);
    const documentId = crypto.randomUUID();
    let uploadedPath;
    save.onclick = async () => {
      if (save.disabled) return;
      save.disabled = destination.disabled = submit.disabled = true;
      const groupId = destination.value;
      const destinationName = destination.selectedOptions[0].textContent;
      const path = groupId + '/' + documentId + '.' + extension;
      try {
        const files = school.storage.from('school-training');
        if (uploadedPath !== path) {
          const uploaded = await files.upload(path, file, { contentType: mimeTypes[extension], upsert: false });
          if (uploaded.error) throw uploaded.error;
          uploadedPath = path;
        }
        const registered = await school.from('jds_training_posts').insert({
          id: documentId, group_id: groupId, title: file.name.slice(0, 200),
          body: '', kind: 'document', storage_path: path, status: 'draft'
        });
        if (registered.error) {
          const check = await school.from('jds_training_posts').select('id').eq('id', documentId).maybeSingle();
          if (check.error || !check.data) {
            const cleanup = await files.remove([path]);
            if (!cleanup.error) uploadedPath = undefined;
            throw registered.error;
          }
        }
        const access = await files.createSignedUrl(path, 300);
        message('Brouillon enregistré dans ' + destinationName + '.', access.data?.signedUrl, 'Ouvrir le fichier (5 min)');
        action.replaceChildren();
        form.reset();
      } catch {
        message('Le dépôt a échoué. Vérifie que tu as accès à cette promotion et réessaie.');
      } finally {
        submit.disabled = false;
        if (action.contains(save)) save.disabled = destination.disabled = false;
      }
    };
  };
}

mount().catch(() => {});
