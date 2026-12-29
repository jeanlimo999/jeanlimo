/* Isolated security and service-worker tests: no provider or database requests. */
const test=require("node:test"), assert=require("node:assert/strict"), vm=require("node:vm");
const {readFileSync}=require("node:fs"),{stripTypeScriptTypes}=require("node:module"),{createHash,createECDH,randomBytes}=require("node:crypto");
function load(file,names,globals){
  const source=stripTypeScriptTypes(readFileSync(file,"utf8"),{mode:"strip"}).replace(/^import[^\n]*\n/gm,"").replace(/^export /gm,"");
  return vm.runInNewContext(source+"\n;({"+names.join(",")+"})",globals,{filename:file});
}
const BK="11111111-1111-4111-8111-111111111111",CL="22222222-2222-4222-8222-222222222222",DR="33333333-3333-4333-8333-333333333333",OTHER="44444444-4444-4444-8444-444444444444";
const ec=createECDH("prime256v1");ec.generateKeys();
const sub={endpoint:"https://web.push.apple.com/Qtest",keys:{p256dh:ec.getPublicKey().toString("base64url"),auth:randomBytes(16).toString("base64url")}};
const env={RIDE_CHAT_LAUNCH_MODE:"pilot",RIDE_CHAT_PILOT_BOOKING_ID:BK,RIDE_PUSH_PUBLIC_KEY:ec.getPublicKey().toString("base64url"),RIDE_PUSH_PRIVATE_KEY:ec.getPrivateKey().toString("base64url")};
const sent=[], filters=[], booked={id:BK,client_id:CL,assigned_driver_id:DR,status:"confirmed",trip_status:"on_location"};
let actualBooking={...booked}, currentRole="customer", token="session-for-test", pushErr=null, dbCalls=0;
const fakeDb={from(table){
  const filter={table};filters.push(filter);const q={select(){return q},eq(k,v){filter[k]=v;return q},gt(){return q},order(){return q},limit(){return q},delete(){filter.deleted=true;return q},
  maybeSingle(){return Promise.resolve({data:table==="bookings"?actualBooking:table==="drivers"?{active:true}:table==="dispatch_users"?{active:true}:null,error:null})},
  then(resolve,reject){return Promise.resolve({data:table==="ride_chat_push_subscriptions"?[{id:"sub",subject:CL,endpoint:sub.endpoint,...sub.keys,session_hash:"a".repeat(64)}]:[],error:null}).then(resolve,reject)}};
  return q;
}};
const helper=load("src/lib/ride-notifications.ts",["isPushRole","validPushEndpoint","validPushSubscription","recipientRole","mayUsePush","notificationIdentity","sendRidePush"],{
  createHash,Buffer,URL,Date,console,process:{env},cookies:()=>({get:()=>token?{value:token}:null}),COOKIE:"c",DRIVER_COOKIE:"d",DISPATCH_COOKIE:"o",
  readSession:()=>currentRole==="customer"?{clientId:CL,exp:Date.now()+100000}:null,
  readDriverSession:()=>currentRole==="driver"?{driverId:DR,exp:Date.now()+100000}:null,
  readDispatchSession:()=>currentRole==="dispatcher"?{email:"office@example.test",exp:Date.now()+100000}:null,
  rideChatEnabled:()=>true,rideChatBookingAllowed:id=>id===BK,isChatClosed:b=>b.trip_status==="completed",
  uuidPattern:/^[0-9a-f-]{36}$/,
  webpush:{sendNotification:async(subscription,payload,options)=>{sent.push({subscription,payload:JSON.parse(payload),options});if(pushErr)throw pushErr;}}
});
test("only approved HTTPS push providers accepted; reject SSRF and malformed subscription keys",()=>{
  assert.equal(helper.validPushSubscription(sub),true);
  for(const bad of ["http://web.push.apple.com/x","https://127.0.0.1/x","https://web.push.apple.com.evil.test/x","https://web.push.apple.com:444/x","https://user@web.push.apple.com/x","https://example.com/x","https://fcm.googleapis.com/#x"]){
    assert.equal(helper.validPushEndpoint(bad),false,bad);
  }
  assert.equal(helper.validPushSubscription({...sub,keys:{p256dh:"a".repeat(87),auth:sub.keys.auth}}),false);
});
test("pilot notifications limited to signed-in test booking owner or assigned chauffeur",async()=>{
  currentRole="customer";token="session";actualBooking={...booked};
  const identity=await helper.notificationIdentity(fakeDb,"customer");
  assert.ok(identity);assert.equal(await helper.mayUsePush(fakeDb,identity),true);
  assert.equal(await helper.mayUsePush(fakeDb,{...identity,subject:OTHER}),false);
  token="";assert.equal(await helper.notificationIdentity(fakeDb,"customer"),null);
  token="session";
});
test("each message targets the opposite authorized role and has no message text or location in push",async()=>{
  assert.equal(helper.recipientRole("driver","guest"),"customer");
  assert.equal(helper.recipientRole("customer","guest"),"driver");
  assert.equal(helper.recipientRole("driver","dispatch"),"dispatcher");
  assert.equal(helper.recipientRole("dispatcher","dispatch"),"driver");
  actualBooking={...booked};sent.length=0;filters.length=0;
  await helper.sendRidePush(fakeDb,booked,"driver","guest");
  assert.equal(sent.length,1);assert.equal(sent[0].payload.role,"customer");assert.equal(sent[0].payload.booking,BK);
  assert.deepEqual(Object.keys(sent[0].payload).sort(),["booking","channel","role"]);
  assert.equal(filters.find(f=>f.table==="ride_chat_push_subscriptions").subject,CL);
});
test("reassigned and completed trips do not send push; expired provider endpoint is removed",async()=>{
  actualBooking={...booked,assigned_driver_id:OTHER};sent.length=0;
  await helper.sendRidePush(fakeDb,booked,"driver","guest");assert.equal(sent.length,0);
  actualBooking={...booked,trip_status:"completed"};await helper.sendRidePush(fakeDb,booked,"driver","guest");assert.equal(sent.length,0);
  actualBooking={...booked};pushErr={statusCode:410};filters.length=0;
  await helper.sendRidePush(fakeDb,booked,"driver","guest");assert.equal(sent.length,1);
  assert.ok(filters.some(f=>f.deleted&&f.id==="sub"&&f.session_hash==="a".repeat(64)));pushErr=null;
});
test("notification service worker opens only the validated conversation",async()=>{
  const listeners={},shown=[],opened=[];
  const self={location:{origin:"https://jeanlimo.com"},navigator:{},addEventListener:(n,f)=>listeners[n]=f,registration:{showNotification:async(title,opts)=>shown.push({title,opts})},clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}};
  vm.runInNewContext(readFileSync("public/ride-push-sw.js","utf8"),{self,URL,Promise,encodeURIComponent});
  const push={role:"driver",booking:BK,channel:"guest"};
  let wait;listeners.push({data:{json:()=>push},waitUntil:p=>wait=p});await wait;
  assert.equal(shown.length,1);assert.match(shown[0].opts.body,/New ride message/);
  listeners.notificationclick({notification:{data:push,close(){}},waitUntil:p=>wait=p});await wait;
  assert.equal(opened[0],"https://jeanlimo.com/ride-chat.html#role=driver&channel=guest&booking="+BK);
  listeners.push({data:{json:()=>({...push,booking:"https://evil.test"})},waitUntil:p=>wait=p});assert.equal(shown.length,1);
});
