// ÉcoGestion — complément privé au Code.gs existant. Ne pas déployer publiquement.
// Utilise ECO, authorized, eligible, guests, fingerprint, fmt, props, events et syncTickets.
function ecoAdminGuard_(){
  authorized();
  if(String(Session.getActiveUser().getEmail()).toLowerCase()!==ECO.calendar)
    throw Error('Accès réservé à ÉcoGestion.');
}
function ecoAdminList(){
  ecoAdminGuard_();
  return events().filter(e=>eligible(e)&&guests(e).length===1).map(e=>{
    const rec=JSON.parse(props().getProperty('ECO_EVENT_'+e.id)||'null');
    return {id:e.id,version:fingerprint(e),date:fmt(e.start.dateTime),
      end:fmt(e.end.dateTime),client:guests(e)[0].displayName||guests(e)[0].email,
      email:guests(e)[0].email,service:e.summary,ticket:rec?(rec.fp===fingerprint(e)?rec.state:'renouvellement à vérifier'):'non enregistré'};
  });
}
function ecoAdminReschedule(id,version,localDateTime,confirmed){
  ecoAdminGuard_();
  if(confirmed!==true)throw Error('Confirmez le créneau avec le client avant le report.');
  if(!/^[a-zA-Z0-9_-]{1,1024}$/.test(String(id)))throw Error('Identifiant invalide.');
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(localDateTime)))throw Error('Date invalide.');
  const start=new Date(localDateTime+':00-04:00');
  if(!Number.isFinite(start.getTime())||Utilities.formatDate(start,ECO.tz,"yyyy-MM-dd'T'HH:mm")!==localDateTime
     ||start.getTime()<=Date.now()||start.getTime()>Date.now()+ECO.days*86400000)
    throw Error('Choisissez une date future valide dans les 31 jours.');
  const lock=LockService.getScriptLock();lock.waitLock(5000);
  try{
    if(props().getProperty('ECO_LIVE')!=='yes')throw Error('Envoi des tickets inactif.');
    const e=Calendar.Events.get(ECO.calendar,id);
    if(!ecoSingleBooking_(e)||fingerprint(e)!==version||new Date(e.start.dateTime)<=new Date())
      throw Error('Rendez-vous modifié ou indisponible : actualisez la liste.');
    const rec=JSON.parse(props().getProperty('ECO_EVENT_'+id)||'null');
    if(!rec||rec.state!=='sent'||rec.fp!==version||props().getProperty('ECO_ARRIVED_'+rec.ref))
      throw Error('Ticket non validé, en cours ou client déjà arrivé : traitement manuel.');
    const recipient=guests(e)[0].email.toLowerCase();
    if(recipient===ECO.calendar||recipient==='contact@softsystem97.com')
      throw Error('Destinataire interne : report bloqué.');
    const duration=new Date(e.end.dateTime)-new Date(e.start.dateTime);
    if(start.getTime()===Date.parse(e.start.dateTime))throw Error('Horaire inchangé.');
    if(!Number.isFinite(duration)||duration<=0)throw Error('Durée invalide.');
    const end=new Date(start.getTime()+duration);
    if(end.getTime()>Date.now()+ECO.days*86400000)throw Error('Hors période.');
    let pageToken;
    do{
      const r=Calendar.Events.list(ECO.calendar,{timeMin:start.toISOString(),timeMax:end.toISOString(),
        singleEvents:true,showDeleted:false,maxResults:2500,pageToken:pageToken});
      if((r.items||[]).some(x=>x.id!==id&&x.status!=='cancelled'&&x.transparency!=='transparent'))
        throw Error('Créneau occupé. Choisissez un autre horaire.');
      pageToken=r.nextPageToken;
    }while(pageToken);
    const latest=Calendar.Events.get(ECO.calendar,id);
    if(!ecoSingleBooking_(latest)||latest.etag!==e.etag||fingerprint(latest)!==version)
      throw Error('Rendez-vous modifié : actualisez la liste.');
    // Google Calendar notifications; preserve original event and attendee.
    // Native booking rules/other calendars must be checked by the administrator beforehand.
    Calendar.Events.patch({start:{dateTime:start.toISOString(),timeZone:ECO.tz},
      end:{dateTime:end.toISOString(),timeZone:ECO.tz}},ECO.calendar,id,{sendUpdates:'all'});
    // Existing syncTickets detects the new fingerprint and issues a new QR reference.
    console.log('Report enregistré par ÉcoGestion. Nouvelle référence attendue au prochain cycle.');
    return 'Report enregistré. Vérifier la notification et le nouveau ticket dans le journal.';
  }finally{lock.releaseLock();}
}
function ecoAdminPage(){
  ecoAdminGuard_();
  return HtmlService.createHtmlOutput('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><h1>ÉcoGestion — administration privée</h1><p>Vérifiez le créneau dans Google Agenda et obtenez l’accord du client avant le report.</p><p><a href="https://calendar.google.com/" target="_blank" rel="noopener noreferrer">Ouvrir Google Agenda — annuler un rendez-vous</a></p><button id="refresh">Actualiser</button><div id="list"></div><p id="status" role="status"></p><script>const L=document.getElementById("list"),S=document.getElementById("status");function err(e){S.textContent=e.message||"Opération impossible";}function load(){S.textContent="Chargement";google.script.run.withFailureHandler(err).withSuccessHandler(rows=>{L.replaceChildren();S.textContent=rows.length+" rendez-vous";rows.forEach(r=>{const box=document.createElement("section"),p=document.createElement("p"),d=document.createElement("input"),b=document.createElement("button");p.textContent=r.date+" — "+r.client+" — "+r.service+" — ticket : "+r.ticket;d.type="datetime-local";d.setAttribute("aria-label","Nouvelle date et heure Guadeloupe");b.textContent="Reporter";b.onclick=()=>{if(!d.value||!confirm("Créneau vérifié dans Agenda et accepté par le client ?"))return;b.disabled=true;google.script.run.withFailureHandler(e=>{b.disabled=false;err(e)}).withSuccessHandler(x=>{S.textContent=x;b.disabled=false;load()}).ecoAdminReschedule(r.id,r.version,d.value,true)};const c=document.createElement("button");c.textContent="Annuler ce rendez-vous";c.onclick=()=>{if(!confirm("Annuler le rendez-vous de "+r.client+" du "+r.date+" et avertir le client ?"))return;c.disabled=b.disabled=true;google.script.run.withFailureHandler(e=>{c.disabled=b.disabled=false;err(e)}).withSuccessHandler(load).ecoAdminCancel(r.id,r.version,true)};box.append(p,d,b,c);L.append(box)})}).ecoAdminList()}document.getElementById("refresh").onclick=load;load();</script>');
}

function ecoSingleBooking_(e){
  if(!e||e.status!=='confirmed'||e.recurrence||e.recurringEventId||
     !e.organizer||!e.organizer.self||!eligible(e)||guests(e).length!==1)return false;
  const email=String(guests(e)[0].email||'').trim().toLowerCase();
  return !!email && email!==ECO.calendar && email!=='contact@softsystem97.com';
}

// Appeler sous le verrou du contrôle QR, avant de valider l'arrivée.
function ecoRequireCurrentTicket_(id,ref){
  ecoAdminGuard_();
  if(!id||!ref)throw Error('Ticket incomplet.');
  const rec=JSON.parse(props().getProperty('ECO_EVENT_'+id)||'null');
  const e=Calendar.Events.get(ECO.calendar,id);
  if(!ecoSingleBooking_(e)||!rec||rec.state!=='sent'||rec.ref!==ref||
     rec.fp!==fingerprint(e)||props().getProperty('ECO_ARRIVED_'+ref))
    throw Error('Ticket périmé, annulé ou déjà utilisé.');
  return e;
}

function ecoAdminCancel(id,version,confirmed){
  ecoAdminGuard_();
  if(confirmed!==true||typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,1024}$/.test(id))
    throw Error('Annulation non confirmée.');
  const lock=LockService.getScriptLock();
  lock.waitLock(5000);
  try{
    const rec=JSON.parse(props().getProperty('ECO_EVENT_'+id)||'null');
    const e=ecoRequireCurrentTicket_(id,rec&&rec.ref);
    if(rec.fp!==version||!(Date.parse(e.start.dateTime)>Date.now()))
      throw Error('Rendez-vous modifié ou passé.');
    Calendar.Events.remove(ECO.calendar,id,{sendUpdates:'all'});
    return 'Annulation enregistrée.';
  }finally{lock.releaseLock();}
}
