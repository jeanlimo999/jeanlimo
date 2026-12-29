/* Run with Node 24+: node --test tests/ride-chat.test.cjs
 * Isolated tests; no real database or SMS calls.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {stripTypeScriptTypes} = require("node:module");
const vm = require("node:vm");
const {createHash,randomBytes,createHmac,randomInt,timingSafeEqual} = require("node:crypto");
function loadLocal(file,names,globals){
  const code = stripTypeScriptTypes(readFileSync(file,"utf8"),{mode:"strip"})
    .replace(/^import[^\n]*\n/gm,"").replace(/^export /gm,"");
  return vm.runInNewContext(code+"\n;({"+names.join(",")+"})", globals, {filename:file});
}
const processMock = {env:{RIDE_CHAT_ENABLED:"true",RIDE_CHAT_LAUNCH_MODE:"live",RIDE_CHAT_GUEST_SMS_ENABLED:"true",SESSION_SECRET:"session-for-tests",RIDE_CHAT_VERIFICATION_SECRET:"a".repeat(48)}};
const helper=loadLocal("src/lib/ride-chat.ts",["rideChatEnabled","hashChatToken","uuidPattern","guestTokenPattern","isChatClosed","issueGuestChatLink","rideChatBookingAllowed"],{
  createHash,randomBytes,process:processMock,console,Date
});
const verifyHelper=loadLocal("src/lib/ride-chat-verification.ts",["verificationCookie","verificationIdentity","codeDigest","makeVerificationToken","validVerificationToken","issueVerification","consumeVerification"],{
  createHmac,randomInt,timingSafeEqual,process:processMock,Buffer,Date
});
const BK="11111111-1111-4111-8111-111111111111", DR="22222222-2222-4222-8222-222222222222", CL="33333333-3333-4333-8333-333333333333";
const token=randomBytes(32).toString("base64url");
const day=new Date().toISOString().slice(0,10);
const other="44444444-4444-4444-8444-444444444444";
let booking,driver,link,driverSession,customerSession,dispatchSession,calls,rows,verified,deliveries,challenge,pushes,insertError;
function reset(){
  processMock.env.RIDE_CHAT_ENABLED="true";processMock.env.RIDE_CHAT_LAUNCH_MODE="live";processMock.env.RIDE_CHAT_GUEST_SMS_ENABLED="true";
  booking={id:BK,confirmation:"JL-TEST",assigned_driver_id:DR,client_id:CL,status:"confirmed",trip_status:"on_the_way",ride_date:day,clients:{full_name:"Test guest",phone:"5551230100",email:"test-guest@example.test"}};
  driver={active:true,name:"Test driver",phone:"5551230200",email:"test-driver@example.test"};
  link={booking_id:BK,driver_id:DR,expires_at:new Date(Date.now()+3600000).toISOString()};
  driverSession={driverId:DR}; customerSession={clientId:CL}; dispatchSession={email:"office@example.test"};
  calls=[];rows=[];verified=true;deliveries=[];challenge=null;pushes=[];insertError=null;
}
function db(){
  return {rpc(name,args){
    if(name==="ride_chat_issue_code"){
      if(challenge) return Promise.resolve({data:false,error:null});
      challenge={...args,attempts:5,consumed:false};return Promise.resolve({data:true,error:null});
    }
    if(name==="ride_chat_verify_code"){
      if(!challenge||challenge.consumed||challenge.attempts<=0||challenge.p_subject!==args.p_subject||challenge.p_session!==args.p_session) return Promise.resolve({data:false,error:null});
      challenge.attempts--;
      if(challenge.p_code!==args.p_code)return Promise.resolve({data:false,error:null});
      challenge.consumed=true;return Promise.resolve({data:true,error:null});
    }
    throw Error("unexpected RPC");
  },from(table){
    const info={table,filters:{},action:"select"};calls.push(info);
    const q={select(){return q},eq(k,v){info.filters[k]=v;return q},match(v){Object.assign(info.filters,v);return q},order(){return q},limit(){return q},
      neq(k,v){info.not=[k,v];return q},is(k,v){info.is=[k,v];return q},in(k,v){info.in=[k,v];return q},
      maybeSingle(){return Promise.resolve({data:table==="bookings"?booking:table==="drivers"?driver:table==="ride_chat_guest_links"?(info.filters.token_hash===helper.hashChatToken(token)?link:null):table==="dispatch_users"?{active:true,name:"Office"}:null,error:null})},
      insert(v){info.action="insert";info.value=v;return Promise.resolve({error:table==="ride_chat_messages"?insertError:null})},
      update(v){info.action="update";info.value=v;return q},
      then(resolve,reject){return Promise.resolve({data:rows,error:null}).then(resolve,reject)}};
    return q;
  }};
}
const api = loadLocal("src/app/api/ride-chat/route.ts",["POST","GET"],{
  ...helper,...verifyHelper,COOKIE:"jl_session",DRIVER_COOKIE:"jl_driver",DISPATCH_COOKIE:"jl_dispatch",
  sendRidePush:async(_db,b,sender,channel)=>{pushes.push({booking:b.id,sender,channel});},
  deliverVerification:async(role,destination,code,method)=>{deliveries.push({role,destination,code,method});return true;},
  readSession:()=>customerSession,readDriverSession:()=>driverSession,readDispatchSession:()=>dispatchSession,supabaseAdmin:db,
  NextResponse:{json:(data,opts)=>{const r={data,status:opts.status,headers:opts.headers};r.cookies={set:(name,value,options)=>{r.cookie={name,value,options};}};return r;}},process:processMock,console,Date,Set,Number
});
const call=(body,origin="https://jeanlimo.com")=>api.POST({
  headers:{get:k=>k==="content-type"?"application/json":k==="origin"?origin:null},nextUrl:{origin:"https://jeanlimo.com"},
  cookies:{get:name=>{
    const roles={jl_session:["customer",customerSession?.clientId],jl_driver:["driver",driverSession?.driverId],jl_dispatch:["dispatcher",dispatchSession?.email]};
    if(roles[name]) return {value:"signed-"+roles[name][0]};
    if(verified&&name==="jl_chat_verified_guest") return {value:verifyHelper.makeVerificationToken(verifyHelper.verificationIdentity("guest",CL,token))};
    if(verified&&name.startsWith("jl_chat_verified_")){
      const role=name.replace("jl_chat_verified_","");
      const entry=Object.values(roles).find(x=>x[0]===role);
      return {value:verifyHelper.makeVerificationToken(verifyHelper.verificationIdentity(role,entry[1],"signed-"+role))};
    }
    return undefined;
  }},text:async()=>JSON.stringify(body)
});
test("feature fails closed when disabled or secret missing",async()=>{
  reset();processMock.env.RIDE_CHAT_ENABLED="false";assert.equal((await call({})).status,503);
  processMock.env.RIDE_CHAT_ENABLED="true";const old=processMock.env.RIDE_CHAT_VERIFICATION_SECRET;processMock.env.RIDE_CHAT_VERIFICATION_SECRET="";assert.equal((await call({})).status,503);processMock.env.RIDE_CHAT_VERIFICATION_SECRET=old;
});
test("guest link is opaque, hashed, expires and contains no phone or booking id",async()=>{
  reset();const url=await helper.issueGuestChatLink(db(),BK,DR);const issued=new URL(url).hash.split("=")[1];
  assert.match(issued,helper.guestTokenPattern); assert.ok(!url.includes(BK));
  assert.equal(calls[0].value.token_hash,helper.hashChatToken(issued));assert.ok(!JSON.stringify(calls[0].value).includes(issued));
  assert.ok(Date.parse(calls[0].value.expires_at)>Date.now());
});
test("valid guest link authorizes only the assigned ride and guest channel",async()=>{
  reset();const r=await call({op:"list",role:"guest",channel:"dispatch",booking:other,token});
  assert.equal(r.status,200);assert.equal(r.data.channel,"guest");assert.equal(r.data.viewer,"customer");assert.equal(r.data.booking,BK);
  const room=calls.find(x=>x.table==="ride_chat_messages");assert.equal(room.filters.booking_id,BK);assert.equal(room.filters.driver_id,DR);assert.equal(room.filters.channel,"guest");
});
test("invalid, expired and reassigned guest links are denied",async()=>{
  reset();assert.equal((await call({op:"list",role:"guest",token:"x".repeat(43)})).status,403);
  link.expires_at=new Date(Date.now()-1).toISOString();assert.equal((await call({op:"list",role:"guest",token})).status,403);
  reset();booking.assigned_driver_id=other;assert.equal((await call({op:"list",role:"guest",token})).status,403);
});
test("customer and driver cannot access an unrelated booking",async()=>{
  reset();customerSession.clientId=other;assert.equal((await call({op:"list",role:"customer",booking:BK})).status,403);
  driverSession.driverId=other;assert.equal((await call({op:"list",role:"driver",booking:BK})).status,403);
});
test("dispatch channel is separate; inactive driver denied",async()=>{
  reset();assert.equal((await call({op:"list",role:"dispatcher",booking:BK,channel:"guest"})).status,403);
  assert.equal((await call({op:"list",role:"customer",booking:BK,channel:"dispatch"})).status,403);
  assert.equal((await call({op:"list",role:"dispatcher",booking:BK,channel:"dispatch"})).status,200);
  driver.active=false;assert.equal((await call({op:"list",role:"driver",booking:BK})).status,403);
});
test("completed trips close guest links and authenticated sending",async()=>{
  reset();booking.trip_status="dropped_off";
  assert.equal((await call({op:"list",role:"guest",token})).status,403);
  assert.equal((await call({op:"send",role:"driver",booking:BK,nonce:other,kind:"text",text:"hello"})).status,409);
  const r=await call({op:"list",role:"driver",booking:BK});assert.equal(r.status,200);assert.equal(r.data.closed,true);
});
test("message sender and room are server-controlled; invalid payload and cross-origin refused",async()=>{
  reset();const r=await call({op:"send",role:"guest",token,sender:"driver",channel:"dispatch",booking:other,kind:"text",nonce:other,text:" hello "});
  assert.equal(r.status,200);const v=calls.find(x=>x.action==="insert").value;assert.equal(v.sender,"customer");assert.equal(v.channel,"guest");assert.equal(v.booking_id,BK);assert.equal(v.body,"hello");
  assert.equal((await call({op:"send",role:"guest",token,kind:"location",nonce:other,lat:99,lng:0})).status,400);
  assert.equal((await call({op:"list",role:"guest",token},"https://other.example")).status,403);
});
test("read receipts only affect the other participant's returned unread rows",async()=>{
  reset();rows=[{id:other,sender:"driver",read_at:null}];
  const r=await call({op:"list",role:"guest",token});assert.equal(r.status,200);
  const upd=calls.find(x=>x.action==="update");assert.equal(upd.filters.booking_id,BK);assert.equal(upd.filters.driver_id,DR);assert.equal(upd.filters.channel,"guest");assert.equal(upd.not[1],"customer");assert.equal(upd.in[1][0],other);
});

test("pilot excludes all unrelated bookings and does not send links unless enabled",async()=>{
  reset();processMock.env.RIDE_CHAT_LAUNCH_MODE="pilot";processMock.env.RIDE_CHAT_PILOT_BOOKING_ID=BK;
  assert.equal((await api.GET()).data.enabled,false);assert.equal((await api.GET()).data.pilot,true);assert.equal((await api.GET()).data.pilotConfigured,true);
  assert.equal((await call({op:"list",role:"driver",booking:other})).status,403);
  assert.equal((await call({op:"list",role:"driver",booking:BK})).status,200);
  processMock.env.RIDE_CHAT_GUEST_SMS_ENABLED="false";
  assert.equal(await helper.issueGuestChatLink(db(),BK,DR),null);
});
test("signed-in participants read and send without a second verification cookie",async()=>{
  reset();verified=false;
  for (const [role,channel] of [["driver","guest"],["customer","guest"],["dispatcher","dispatch"],["driver","dispatch"]]) {
    const body={role,channel,booking:BK};
    assert.equal((await call({...body,op:"list"})).status,200);
    assert.equal((await call({...body,op:"send",text:"hello",kind:"text",nonce:other})).status,200);
    const stale=await call({...body,op:"send_code",phone:"5559999999"});
    assert.equal(stale.status,200);assert.equal(stale.data.verified,true);
  }
  assert.equal(deliveries.length,0);assert.equal(challenge,null);
});
test("no second code never bypasses the signed session or ownership",async()=>{
  reset();verified=false;
  customerSession=null;assert.equal((await call({op:"list",role:"customer",booking:BK})).status,401);
  driverSession=null;assert.equal((await call({op:"send",role:"driver",booking:BK,nonce:other,text:"hello",kind:"text"})).status,401);
  dispatchSession=null;assert.equal((await call({op:"list",role:"dispatcher",channel:"dispatch",booking:BK})).status,401);
  reset();verified=false;customerSession.clientId=other;
  assert.equal((await call({op:"send_code",role:"customer",booking:BK})).status,403);
  driverSession.driverId=other;
  assert.equal((await call({op:"list",role:"driver",booking:BK})).status,403);
  assert.equal(deliveries.length,0);
});
test("guest invitation alone does not reveal messages; verification uses registered contacts",async()=>{
  reset();verified=false;
  assert.equal((await call({op:"list",role:"guest",token})).status,428);
  assert.equal((await call({op:"send",role:"guest",token,nonce:other,kind:"text",text:"hello"})).status,428);
  assert.equal((await call({op:"send_code",role:"guest",token,phone:"5559999999"})).status,200);
  assert.equal(deliveries[0].destination,booking.clients.phone);
  assert.equal(deliveries[0].role,"guest");
  assert.match(deliveries[0].code,/^[0-9]{6}$/);
  assert.equal((await call({op:"send_code",role:"guest",token,delivery:"email"})).status,429);
  const code=deliveries[0].code;
  assert.equal((await call({op:"verify_code",role:"guest",token,code:code==="000000"?"000001":"000000"})).status,400);
  const result=await call({op:"verify_code",role:"guest",token,code});
  assert.equal(result.status,200);
  assert.equal(result.cookie.options.httpOnly,true);
  assert.equal(result.cookie.options.sameSite,"strict");
  assert.equal(result.cookie.name,"jl_chat_verified_guest");
  const identity=verifyHelper.verificationIdentity("guest",CL,token);
  assert.equal(verifyHelper.validVerificationToken(identity,result.cookie.value),true);
  assert.equal(verifyHelper.validVerificationToken(verifyHelper.verificationIdentity("guest",CL,"different-link"),result.cookie.value),false);
  assert.equal(verifyHelper.validVerificationToken(verifyHelper.verificationIdentity("guest",other,token),result.cookie.value),false);
  assert.equal((await call({op:"verify_code",role:"guest",token,code})).status,400);
  verified=true;
  assert.equal((await call({op:"list",role:"guest",token})).status,200);
});
test("driver job response scopes chat buttons to assigned pilot booking",()=>{
  reset();processMock.env.RIDE_CHAT_LAUNCH_MODE="pilot";processMock.env.RIDE_CHAT_PILOT_BOOKING_ID=BK;
  const jobsApi=loadLocal("src/app/api/driver/jobs/route.ts",["toJob"],{...helper});
  assert.equal(jobsApi.toJob(booking,DR).chatEnabled,true);
  assert.equal(jobsApi.toJob({...booking,id:other},DR).chatEnabled,false);
  assert.equal(jobsApi.toJob({...booking,assigned_driver_id:other},DR),null);
  assert.equal(jobsApi.toJob({...booking,assigned_driver_id:null,trip_status:"auction"},DR).chatEnabled,false);
  processMock.env.RIDE_CHAT_ENABLED="false";assert.equal(jobsApi.toJob(booking,DR).chatEnabled,false);
});
test("driver card displays direct Guest Chat and Dispatch Chat only when its server field is true",()=>{
  const html=readFileSync("public/driver.html","utf8");
  const cardSource=html.slice(html.indexOf("    function card(j){"),html.indexOf("    function render(){"));
  const card=vm.runInNewContext(cardSource+"\ncard",{esc:String,whenLabel:()=>"",maps:()=>"",slider:()=>"",tab:"open",encodeURIComponent});
  const j={bookingId:BK,guestName:"Test"};
  assert.match(card({...j,chatEnabled:true}),/Guest Chat/);
  assert.match(card({...j,chatEnabled:true}),/Dispatch Chat/);
  assert.ok(card({...j,chatEnabled:true}).indexOf("Guest Chat")<card({...j,chatEnabled:true}).indexOf("Pickup"));
  assert.doesNotMatch(card(j),/Guest Chat|Dispatch Chat/);
  assert.doesNotMatch(card({...j,chatEnabled:true,available:true}),/Guest Chat|Dispatch Chat/);
});

test("customer reservations and dispatch board mark only the pilot assigned ride",async()=>{
  reset();processMock.env.RIDE_CHAT_LAUNCH_MODE="pilot";processMock.env.RIDE_CHAT_PILOT_BOOKING_ID=BK;
  const fixtures=[{...booking,assigned_driver_id:DR,ride_date:day},{...booking,id:other,assigned_driver_id:DR,ride_date:day},{...booking,id:"55555555-5555-4555-8555-555555555555",assigned_driver_id:null,ride_date:day}];
  const fakeDb={from(table){let q={select(){return q},eq(){return q},in(){return q},not(){return q},order(){return q},then(resolve,reject){return Promise.resolve({data:table==="bookings"?fixtures:[{id:DR,name:"Test driver",active:true}],error:null}).then(resolve,reject)}};return q;}};
  const globals={...helper,readSession:()=>customerSession,readDispatchSession:()=>dispatchSession,supabaseAdmin:()=>fakeDb,bookingIsUpcoming:()=>true,NextResponse:{json:data=>data},Date,Intl,Set,Array,Number};
  const account=loadLocal("src/app/api/account/bookings/route.ts",["GET"],globals);
  const dispatch=loadLocal("src/app/api/dispatch/board/route.ts",["GET"],globals);
  assert.equal((await account.GET()).upcoming.map(x=>x.chatEnabled).join(","),"true,false,false");
  assert.equal((await dispatch.GET()).jobs.map(x=>x.chatEnabled).join(","),"true,false,false");
});

test("guest email fallback goes to the registered contact, never a supplied address",async()=>{
  reset();verified=false;
  const req={op:"send_code",role:"guest",token,delivery:"email",email:"attacker@example.test"};
  const result=await call(req);
  assert.equal(result.status,200);assert.equal(result.data.delivery,"email");
  assert.equal(deliveries[0].destination,booking.clients.email);assert.equal(deliveries[0].method,"email");
  assert.equal((await call({...req,delivery:"sms"})).status,429);
  assert.equal(deliveries.length,1);
  assert.equal((await call({op:"verify_code",role:"guest",token,code:deliveries[0].code})).status,200);
});
test("production signed-in access fails closed without a strong signing secret",async()=>{
  reset();verified=false;
  const old=processMock.env.SESSION_SECRET;
  processMock.env.NODE_ENV="production";
  try {
    assert.equal((await call({op:"list",role:"customer",booking:BK})).status,503);
    processMock.env.SESSION_SECRET="x".repeat(32);
    assert.equal((await call({op:"list",role:"customer",booking:BK})).status,200);
  } finally {
    delete processMock.env.NODE_ENV;
    processMock.env.SESSION_SECRET=old;
  }
});

test("new chat message triggers push once; duplicate retry and denied access never send push",async()=>{
  reset();verified=false;
  const body={op:"send",role:"customer",booking:BK,nonce:other,kind:"text",text:"hello"};
  assert.equal((await call(body)).status,200);
  assert.equal(pushes.length,1);assert.equal(pushes[0].sender,"customer");assert.equal(pushes[0].booking,BK);
  insertError={code:"23505"};assert.equal((await call(body)).status,200);assert.equal(pushes.length,1);
  customerSession.clientId=other;assert.equal((await call(body)).status,403);assert.equal(pushes.length,1);
});
