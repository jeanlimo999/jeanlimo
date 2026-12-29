/* Run with Node 24+: node --test tests/ride-chat.test.cjs
 * Isolated tests; no real database or SMS calls.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {stripTypeScriptTypes} = require("node:module");
const vm = require("node:vm");
const {createHash,randomBytes} = require("node:crypto");
function loadLocal(file,names,globals){
  const code = stripTypeScriptTypes(readFileSync(file,"utf8"),{mode:"strip"})
    .replace(/^import[^\n]*\n/gm,"").replace(/^export /gm,"");
  return vm.runInNewContext(code+"\n;({"+names.join(",")+"})", globals, {filename:file});
}
const processMock = {env:{RIDE_CHAT_ENABLED:"true",SESSION_SECRET:"a".repeat(48)}};
const helper=loadLocal("src/lib/ride-chat.ts",["rideChatEnabled","hashChatToken","uuidPattern","guestTokenPattern","isChatClosed","issueGuestChatLink"],{
  createHash,randomBytes,process:processMock,console,Date
});
const BK="11111111-1111-4111-8111-111111111111", DR="22222222-2222-4222-8222-222222222222", CL="33333333-3333-4333-8333-333333333333";
const token=randomBytes(32).toString("base64url");
const day=new Date().toISOString().slice(0,10);
const other="44444444-4444-4444-8444-444444444444";
let booking,driver,link,driverSession,customerSession,dispatchSession,calls,rows,processEnv;
function reset(){
  processMock.env.RIDE_CHAT_ENABLED="true";
  booking={id:BK,confirmation:"JL-TEST",assigned_driver_id:DR,client_id:CL,status:"confirmed",trip_status:"on_the_way",ride_date:day,clients:{full_name:"Test guest"}};
  driver={active:true,name:"Test driver"};
  link={booking_id:BK,driver_id:DR,expires_at:new Date(Date.now()+3600000).toISOString()};
  driverSession={driverId:DR}; customerSession={clientId:CL}; dispatchSession={email:"office@example.test"};
  calls=[];rows=[];
}
function db(){
  return {from(table){
    const info={table,filters:{},action:"select"};calls.push(info);
    const q={select(){return q},eq(k,v){info.filters[k]=v;return q},match(v){Object.assign(info.filters,v);return q},order(){return q},limit(){return q},
      neq(k,v){info.not=[k,v];return q},is(k,v){info.is=[k,v];return q},in(k,v){info.in=[k,v];return q},
      maybeSingle(){return Promise.resolve({data:table==="bookings"?booking:table==="drivers"?driver:table==="ride_chat_guest_links"?(info.filters.token_hash===helper.hashChatToken(token)?link:null):table==="dispatch_users"?{active:true,name:"Office"}:null,error:null})},
      insert(v){info.action="insert";info.value=v;return Promise.resolve({error:null})},
      update(v){info.action="update";info.value=v;return q},
      then(resolve,reject){return Promise.resolve({data:rows,error:null}).then(resolve,reject)}};
    return q;
  }};
}
const api = loadLocal("src/app/api/ride-chat/route.ts",["POST","GET"],{
  ...helper,readSession:()=>customerSession,readDriverSession:()=>driverSession,readDispatchSession:()=>dispatchSession,supabaseAdmin:db,
  NextResponse:{json:(data,opts)=>({data,status:opts.status,headers:opts.headers})},process:processMock,console,Date,Set,Number
});
const call=(body,origin="https://jeanlimo.com")=>api.POST({
  headers:{get:k=>k==="content-type"?"application/json":k==="origin"?origin:null},nextUrl:{origin:"https://jeanlimo.com"},text:async()=>JSON.stringify(body)
});
test("feature fails closed when disabled or secret missing",async()=>{
  reset();processMock.env.RIDE_CHAT_ENABLED="false";assert.equal((await call({})).status,503);
  processMock.env.RIDE_CHAT_ENABLED="true";const old=processMock.env.SESSION_SECRET;processMock.env.SESSION_SECRET="";assert.equal((await call({})).status,503);processMock.env.SESSION_SECRET=old;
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
