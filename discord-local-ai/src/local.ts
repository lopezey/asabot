export interface Message { role: "system" | "user" | "assistant"; content: string; images?: string[] }
const speech = (process.env.SPEECH_URL || ("http://127.0.0.1:"+(process.env.SPEECH_PORT || "8765"))).replace(/\/+$/,"");
export const ollama = (process.env.OLLAMA_URL || ("http://127.0.0.1:"+(process.env.OLLAMA_PORT||11434))).replace(/\/+$/,"");
export let model = (process.env.OLLAMA_MODEL && process.env.OLLAMA_MODEL !== "auto") ? process.env.OLLAMA_MODEL : "qwen3:4b-instruct";
export const visionModel = process.env.VISION_MODEL || "qwen3-vl:2b-instruct";
/**
 * How long the chat model stays in memory after its last use ("20m", "24h", or -1 for always, the default). Loading
 * it again takes a minute or more on a server without a graphics card. Every call has to say it:
 * one that doesn't puts Ollama back to 5 minutes.
 */
export const keepAlive=((v?:string)=>!v?-1:/^-?\d+$/.test(v)?Number(v):v)(process.env.KEEP_ALIVE?.trim());
/** The picture model only visits: both in memory at once is too much for a 32 GB server. */
const visionKeepAlive="2m";
/** Without a graphics card one picture takes 10 to 25 seconds to look at, more when the model has to load first. */
export const pictureTimeoutMs=150_000;
/** How many tokens fit in one prompt plus its answer. The same everywhere: Ollama reloads the model when it changes. */
export const numCtx=Number(process.env.NUM_CTX)||4096;
const REPLY_TOKENS=360;
/** What's left for a chat prompt. */
export const promptBudget=numCtx-REPLY_TOKENS-60;
export function setActiveModel(next:string){ model = next.trim(); }
export async function listInstalledModels():Promise<string[]>{
  const b=await checked(ollama+"/api/tags",{signal:AbortSignal.timeout(4000)});
  const tags=await b.json() as {models:{name:string}[]};
  return tags.models.map(x=>x.name);
}
async function checked(url:string, init?:RequestInit) {
  const r=await fetch(url,init);
  if (!r.ok) throw Error("Local service HTTP "+r.status+" at "+url);
  return r;
}
export async function health() {
  const a=await checked(speech+"/health",{signal:AbortSignal.timeout(4000)});
  const result=await a.json() as {ready:boolean;voices:string[];whisper?:string};
  const installed=await listInstalledModels();
  if(!installed.some(x=>x===model || x===model+":latest")) throw Error("Run ollama pull "+model);
  return result;
}
/** Frees a model that's no longer in use, which would otherwise stay loaded for good. */
export async function unloadModel(old:string){
  await checked(ollama+"/api/generate",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model:old,keep_alive:0}),signal:AbortSignal.timeout(30000)});
}
export async function warmModel(){
  const r=await checked(ollama+"/api/generate",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model,prompt:"",stream:false,keep_alive:keepAlive,options:{num_ctx:numCtx}}),
    signal:AbortSignal.timeout(90000)});
  await r.json();
}
/** Has Ollama read instructions ahead of time, so the first reply that uses them doesn't wait for it. */
export async function primePrompt(system:string, stop?:AbortSignal){
  const r=await checked(ollama+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model,messages:[{role:"system",content:system}],stream:false,think:false,keep_alive:keepAlive,options:{num_predict:1,num_ctx:numCtx}}),
    signal:stop?AbortSignal.any([stop,AbortSignal.timeout(120000)]):AbortSignal.timeout(120000)});
  await r.json();
}
export async function transcribe(pcm:Buffer, signal:AbortSignal):Promise<string>{
  const r=await checked(speech+"/transcribe",{method:"POST",headers:{"Content-Type":"application/octet-stream"},body:new Uint8Array(pcm),signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])});
  return ((await r.json()) as {text:string}).text.trim();
}
export async function synthesize(text:string, voice:string, signal:AbortSignal):Promise<Buffer>{
  const speed=Number(process.env.VOICE_SPEED||"1.05");
  const r=await checked(speech+"/speak",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text,voice,speed}),signal:AbortSignal.any([signal,AbortSignal.timeout(60000)])});
  return Buffer.from(await r.arrayBuffer());
}
/** What her model writes, piece by piece as it comes. */
export async function* stream(messages:Message[], signal:AbortSignal, temperature=0.65, maxTokens=72):AsyncGenerator<string>{
  const r=await checked(ollama+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model,messages,stream:true,think:false,keep_alive:keepAlive,options:{temperature,top_p:0.9,repeat_penalty:1.1,num_predict:maxTokens,num_ctx:numCtx}}),signal:AbortSignal.any([signal,AbortSignal.timeout(90000)])});
  yield* pieces(r);
}
async function* pieces(r:Response):AsyncGenerator<string>{
  if (!r.body) throw Error("No Ollama response stream");
  let buffer="";
  const reader=r.body.getReader(), decoder=new TextDecoder();
  const read=(line:string)=>{const part=JSON.parse(line);if(part.error)throw Error("Ollama generation error");return part.message?.content||""};
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done) break;
      buffer+=decoder.decode(value,{stream:true});
      let index:number;
      while((index=buffer.indexOf("\n"))>=0){
        const line=buffer.slice(0,index); buffer=buffer.slice(index+1);
        if(line.trim())yield read(line);
      }
    }
    if(buffer.trim())yield read(buffer);
  } finally { await reader.cancel().catch(()=>{}); }
}
/** The same, a phrase at a time. */
export async function* generate(messages:Message[], signal:AbortSignal):AsyncGenerator<string>{
  let sentence="";
  for await(const piece of stream(messages,signal)){
    sentence+=piece;
    let cut:number;
    while((cut=phraseEnd(sentence))>0){
      const phrase=sentence.slice(0,cut).trim();
      sentence=sentence.slice(cut).trimStart();
      yield phrase;
    }
  }
  if(sentence.trim())yield sentence.trim();
}

// A CPU-only host reads ~60 prompt tokens/s and writes ~9 tokens/s: a long answer after a web
// search can take well over a minute, so give text replies more time than voice.
export const chatTimeoutMs=Number(process.env.CHAT_TIMEOUT_MS)||180_000;

/** onText: gets everything written so far, each time there's more. */
export async function chatReply(messages:Message[], signal:AbortSignal, training = false, temperature = 0.68, maxTokens = REPLY_TOKENS, onText?:(soFar:string)=>void):Promise<string>{
  const hasImages=messages.some(m=>m.images&&m.images.length>0);
  const targetModel=hasImages?visionModel:model;
  const payload=(m:string)=>JSON.stringify({model:m,messages,stream:!!onText,
    ...(m.startsWith("qwen3")?{think:false}:{}),
    keep_alive:m===model?keepAlive:visionKeepAlive,
    options:training
      ? {seed:Math.floor(Math.random()*2147483647),temperature:0.87,top_p:0.93,repeat_penalty:1.08,num_predict:180,num_ctx:numCtx}
      : {temperature,top_p:0.9,repeat_penalty:1.08,num_predict:maxTokens,num_ctx:numCtx}});
  let r=await fetch(ollama+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},
    body:payload(targetModel),signal:AbortSignal.any([signal,AbortSignal.timeout(chatTimeoutMs)])});
  if(!r.ok&&hasImages&&targetModel!==model){
    // Graceful fallback if vision model isn't pulled yet
    r=await fetch(ollama+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},
      body:payload(model),signal:AbortSignal.any([signal,AbortSignal.timeout(chatTimeoutMs)])});
  }
  if(!r.ok)throw Error("Local service HTTP "+r.status+" at "+ollama+"/api/chat");
  if(onText){
    let soFar="";
    for await(const piece of pieces(r)){soFar+=piece;onText(soFar);}
    return soFar.trim();
  }
  const data=await r.json() as {message?:{content?:string};error?:string};
  if(data.error)throw Error("Ollama generation error");
  return (data.message?.content||"").trim();
}

// Wait for a following space to distinguish sentence endings from decimals.
// Avoid forcing a TTS pause after every short interjection or comma.
export function phraseEnd(text:string){
  for(const mark of text.matchAll(/[.!?]+["’”']?(?=\s)|[,;:](?=\s)|[—–]/gu)){
    const end=mark.index+mark[0].length;
    if(/[.!?]/.test(mark[0])){
      if(/\b(?:Mr|Mrs|Ms|Dr|Prof|St|e\.g|i\.e)\.$/i.test(text.slice(0,end)))continue;
      if(end>=4)return end;
    }else if(end>=24)return end;
  }
  return 0;
}

// The chat model can't see. The vision model writes a plain description, the chat
// model answers in Asa's voice, and the description stays in the thread for follow-ups.
/** A chat model that doesn't fit on the graphics card leaves no room there: a second one pushes it out, and loading it again takes minutes. */
export function cardIsFull(loaded:{name:string;size?:number;size_vram?:number}[], chat=model):boolean{
  const it=loaded.find(m=>m.name===chat||m.name===chat+":latest");
  return !!it&&(it.size_vram??0)<(it.size??0);
}
async function pictureOptions():Promise<{num_gpu?:number}>{
  if(visionModel===model)return {};
  const loaded=await fetch(ollama+"/api/ps",{signal:AbortSignal.timeout(3000)}).then(r=>r.json()).then(d=>(d as {models?:{name:string}[]}).models||[]).catch(()=>[]);
  return cardIsFull(loaded)?{num_gpu:0}:{};
}
/** Told what to look for, a small model also lists what it didn't find ("There is no arrow"). */
export function onlyWhatsThere(description:string):string{
  const kept=description.split(/(?<=[.!?]["”]?)\s+/).filter(s=>!/^(?:there(?:['’]s|\s+(?:is|are))\s+(?:also\s+)?no\b|no\s+\w+)|\b(?:is|are)\s+not\s+(?:depicted|visible|shown|present)\b/i.test(s));
  return kept.join(" ")||description;
}
export async function describeImage(base64:string, question:string, signal:AbortSignal):Promise<string>{
  const r=await checked(ollama+"/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({model:visionModel,stream:false,keep_alive:visionModel===model?keepAlive:visionKeepAlive,
      ...(visionModel.startsWith("qwen3")?{think:false}:{}),
      options:{temperature:0.2,num_predict:120,num_ctx:numCtx,...await pictureOptions()},
      messages:[
        {role:"system",content:"Describe this picture for a friend who can't see it, in 1 to 3 plain sentences under 60 words. Say who or what is in it and what's happening. "+
          "A person: their face, hair, glasses, expression and clothes. Text: write out the words that matter, and who said them in a chat. An arrow or circle: what it points at. "+
          "Mention only what is there, never what isn't. Be specific and blunt, no flattery, and don't guess anyone's name."},
        {role:"user",content:"They asked about it: "+question.slice(0,300),images:[base64]}
      ]}),
    signal:AbortSignal.any([signal,AbortSignal.timeout(pictureTimeoutMs)])});
  const data=await r.json() as {message?:{content?:string}};
  return onlyWhatsThere((data.message?.content||"").replace(/\s+/g," ").trim()).slice(0,700);
}
