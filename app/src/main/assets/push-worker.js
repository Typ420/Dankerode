// No private data is cached here or included in push payloads.
self.addEventListener('push',event=>{
 let msg={title:'HeimatNetz',body:'Du hast eine neue Benachrichtigung.',url:'/'};
 try{const p=event.data?.json();if(p?.kind==='message')msg={title:'HeimatNetz',body:'Neue Nachricht',url:'/chat'};if(p?.kind==='event')msg={title:'HeimatNetz',body:'Deine Veranstaltung beginnt bald',url:'/events'}}catch{}
 event.waitUntil(self.registration.showNotification(msg.title,{body:msg.body,icon:'/icons/icon-192.png',data:{url:msg.url}}));
});
self.addEventListener('notificationclick',event=>{event.notification.close();const path=event.notification.data?.url;const url=new URL(['/chat','/events','/'].includes(path)?path:'/',self.location.origin);event.waitUntil(self.clients.openWindow(url.href));});
