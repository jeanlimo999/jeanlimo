"use strict";
// No page or reservation caching: messages remain authenticated server data.
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function valid(d){
  return d && typeof d.booking==="string" && uuid.test(d.booking) &&
    (d.role==="customer"&&d.channel==="guest" || d.role==="driver"&&["guest","dispatch"].includes(d.channel) || d.role==="dispatcher"&&d.channel==="dispatch");
}
function link(d){
  return "/ride-chat.html#role="+d.role+"&channel="+d.channel+"&booking="+encodeURIComponent(d.booking);
}
self.addEventListener("push",event=>{
  let data;try{data=event.data?.json();}catch{}
  if(!valid(data))return;
  event.waitUntil(Promise.allSettled([
    self.registration.showNotification("Jean Limo",{
      body:"New ride message. Tap to open your conversation.",
      icon:"/jl-icon-192.png",
      tag:"ride:"+data.role+":"+data.channel+":"+data.booking,
      renotify:true,
      data
    }),
    Promise.resolve().then(()=>self.navigator.setAppBadge?.())
  ]));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const data=event.notification.data;
  if(!valid(data))return;
  const url=new URL(link(data),self.location.origin).href;
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const existing=clients.find(c=>c.url===url);
    if(existing){await existing.focus();return;}
    await self.clients.openWindow(url);
  })());
});
