import nodemailer from "nodemailer";
import Telnyx from "telnyx";
import type { ChatRole } from "./ride-chat-verification";

// Do not log provider errors, since they can contain a recipient or message body.
export async function deliverVerification(role: ChatRole, destination: string, code: string) {
  const body = "Your Jean Limo ride messaging verification code is "+code+". Valid for 10 minutes. Do not share this code.";
  try {
    if(role === "dispatcher"){
      if(!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD || !destination.includes("@")) return false;
      const transporter = nodemailer.createTransport({service:"gmail",auth:{
        user:process.env.GMAIL_USER,pass:process.env.GMAIL_APP_PASSWORD
      }});
      const result = await transporter.sendMail({from:process.env.GMAIL_USER,to:destination,subject:"Jean Limo verification code",text:body});
      return result.accepted.length > 0;
    }
    const digits = destination.replace(/\D/g,"");
    if(digits.length<10 || digits.length>15 || !process.env.TELNYX_API_KEY || !process.env.TELNYX_FROM_NUMBER) return false;
    const client = new Telnyx({apiKey:process.env.TELNYX_API_KEY});
    const result = await client.messages.send({
      from:process.env.TELNYX_FROM_NUMBER,to:digits.length===10?"+1"+digits:"+"+digits,text:body
    });
    return !!result.data;
  }catch{
    console.error("Ride chat verification delivery failed");
    return false;
  }
}
