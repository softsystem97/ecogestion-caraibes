const owner='ecogestion97139@gmail.com',tz='America/Guadeloupe';
const services=["Nouvelle demande CAF / inscription","Création d’espace CAF","Déclaration de ressources à zéro","Mise à jour de déclaration de ressources","Demande RSA","Demande de prime d’activité","Demande de logement / aide au logement","Accompagnement France Travail","Ouverture des droits CMU / complémentaire santé solidaire","Renouvellement CMU / complémentaire santé solidaire","Création de compte Ameli / CPAM","Commande de carte Vitale","Aide à la prise de rendez-vous Doctolib (IRM, scanner, radio)","Première demande de passeport — accompagnement","Renouvellement de passeport — accompagnement","Première demande de carte d’identité — accompagnement","Renouvellement de carte d’identité — accompagnement","Renouvellement de titre de séjour — accompagnement","Création d’espace Impôts","Paiement en ligne de facture (bailleur, eau…)","Paiement en ligne d’amende / contravention","Impression d’attestation CAF / France Travail / Ameli","Impression de documents depuis l’espace Impôts","Création d’adresse e-mail","Envoi / réception d’e-mail ou de document","Numérisation, scan et envoi de documents","Saisie de courrier avec modèle","Création de courrier administratif","CV ou lettre de motivation","Saisie de devis et factures","Déplacement administratif","Autre demande administrative — à confirmer"];
function doGet(){return HtmlService.createHtmlOutputFromFile('Booking').addMetaTag('viewport','width=device-width, initial-scale=1').setTitle('ÉcoGestion Caraïbes')}
function calendar_(){
 if(Session.getEffectiveUser().getEmail()!==owner)throw Error('Compte ÉcoGestion requis');
 return CalendarApp.getCalendarById(owner)
}
function label_(d){return Utilities.formatDate(d,tz,'dd/MM/yyyy HH:mm')}
function slots_(){
 const c=calendar_(),from=new Date(),end=new Date(+from+28*86400000);
 const events=c.getEvents(from,end);
 return events.filter(e=>e.getTitle()==='ECO-LIBRE'&&!e.isAllDayEvent()&&e.getStartTime()>from&&e.getEndTime()<=end&&e.getTransparency()===CalendarApp.EventTransparency.TRANSPARENT&&!events.some(o=>o.getTransparency()!==CalendarApp.EventTransparency.TRANSPARENT&&o.getStartTime()<e.getEndTime()&&o.getEndTime()>e.getStartTime())).map(e=>({start:+e.getStartTime(),end:+e.getEndTime(),label:label_(e.getStartTime())+' – '+Utilities.formatDate(e.getEndTime(),tz,'HH:mm')}))
}
function slots(){return slots_().map(x=>({start:x.start,label:x.label}))}
function hash_(s){return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s))}
function key_(){return Utilities.getUuid()+Utilities.getUuid()}
function ticket_(token){
 if(typeof token!=='string'||token.length!==72)throw Error('Ticket invalide');
 const p=PropertiesService.getScriptProperties(),id=p.getProperty(hash_(token));
 if(!id)throw Error('Ticket invalide');
 const t=JSON.parse(p.getProperty(id));
 if(!t||t.end<Date.now())throw Error('Ticket expiré');
 return {t,admin:hash_(token)===t.admin}
}
function readTicket(token){const {t,admin}=ticket_(token);return {id:t.id,label:t.label,cancelled:t.cancelled,admin}}
function saveBooking(data,token,action){
 const lock=LockService.getScriptLock();lock.waitLock(10000);
 try{
 const c=calendar_(),p=PropertiesService.getScriptProperties(),base=ScriptApp.getService().getUrl();
 if(!base||MailApp.getRemainingDailyQuota()<2)throw Error('Service indisponible');
 let t,event,client,staff;
 if(token){
 const record=ticket_(token);t=record.t;
 if(t.cancelled||!['cancel','move'].includes(action)||action==='move'&&!record.admin)throw Error('Action refusée');
 event=c.getEventById(t.event);
 if(!event||event.getTag('ticket')!==t.id||+event.getStartTime()!==t.start)throw Error('Rendez-vous modifié. Contactez ÉcoGestion.');
 }else{
 if(action!=='book'||!Number.isInteger(data.service)||!services[data.service])throw Error('Motif invalide');
 for(const k of ['first','last','email','phone'])if(typeof data[k]!=='string'||data[k].length>120||/[\r\n]/.test(data[k])||k!=='phone'&&!data[k].trim())throw Error('Coordonnées invalides');
 if(!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(data.email)||data.email.toLowerCase()===owner)throw Error('Adresse invalide');
 if(p.getProperty(hash_(data.email.toLowerCase()))>Date.now())throw Error('Veuillez patienter avant une nouvelle réservation.');
 client=key_();staff=key_();
 t={id:'ECO-'+Utilities.getUuid(),email:data.email,admin:hash_(staff),cancelled:false};
 }
 if(action==='cancel'){event.deleteEvent();t.cancelled=true}
 else{
 const slot=slots_().find(x=>x.start===data.start);
 if(!slot)throw Error('Créneau indisponible');
 Object.assign(t,slot);
 const a=new Date(t.start),b=new Date(t.end);
 if(event)event.setTime(a,b);
 else{
 event=c.createEvent('ÉcoGestion · '+t.id,a,b,{description:[data.first,data.last,data.phone,data.email,services[data.service]].join('\n')});
 event.setTag('ticket',t.id);t.event=event.getId();
 p.setProperty(hash_(client),t.id);p.setProperty(t.admin,t.id);
 p.setProperty(hash_(t.email.toLowerCase()),String(Date.now()+300000));
 }
 }
 p.setProperty(t.id,JSON.stringify(t));
 const subject='ÉcoGestion · '+({book:'Rendez-vous confirmé',move:'Rendez-vous déplacé',cancel:'Rendez-vous annulé'})[action];
 const body=subject+'\n'+t.label+' (Guadeloupe)\n'+t.id+'\n';
 let warning=false;
 for(const [to,key] of [[t.email,client],[owner,staff]]){
 try{MailApp.sendEmail(to,subject,body+(key?'Gérer le rendez-vous : '+base+'#'+key:t.cancelled?'':"Utilisez le lien du premier courriel pour gérer ce rendez-vous."))}
 catch(e){warning=true}
 }
 return {id:t.id,label:t.label,warning}
 }finally{lock.releaseLock()}
}