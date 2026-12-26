import { Client, GatewayIntentBits, Partials, Events, SlashCommandBuilder, ChannelType,
  AttachmentBuilder, MessageFlags, PermissionFlagsBits, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  type ButtonInteraction, type Guild, type VoiceBasedChannel, type ChatInputCommandInteraction,
  type VoiceState, type Message as DiscordMessage } from "discord.js";
import { joinVoiceChannel, entersState, VoiceConnectionStatus, createAudioPlayer,
  createAudioResource, AudioPlayerStatus, StreamType, EndBehaviorType,
  type VoiceConnection } from "@discordjs/voice";
import prism from "prism-media";
import { Readable } from "node:stream";
import { setTimeout as delay } from "node:timers/promises";
import { inTurn } from "./net.ts";
import { QuietTime } from "./quiet.ts";
import { createServer } from "node:net";
import { createHash } from "node:crypto";
import { downsample, upsample, rms } from "./audio.ts";
import { health, transcribe, synthesize, generate, stream, chatReply, warmModel, unloadModel, primePrompt, describeImage, pictureTimeoutMs, chatTimeoutMs, promptBudget, model as activeModel, setActiveModel, listInstalledModels, type Message } from "./local.ts";
import { shouldReply, cleanSpeech, cleanChatReply, stripBotMention, silenceMs, settleMs,
  addressedToBot, answersUntagged, notForHer, swapsPart, followsUpBot, otherTags, friendAnswersFirst, pickOpenQuestion, stripLeadingAddress, asksToNameSomeone, turnNote, funAboutSomeone, funNote, hasOwnAngle, asksAdvice, canPlayAlong, weirdMood, weirdMessage, weirdComeback, readyComeback, casualAngle, soundsRepeated, seriousMessage, asksHerTaste, asksAboutChat, emptyComeback, disagreesWithHer, peopleFacts, inventedReason, isOnlyName, guessesGender, friendMentioned, asksAboutFriend, friendFacts, noClue, knowsNothingOfYou, cannedOrEcho, reactsToHerPrompt, talksToHerPrompt, worthJoiningPrompt, openToAll, groupQuestion, plainlyToHer, pureReaction, emojiBack, toldToHush, hushedLine, mentioned, recitesInstructions, dodgesRequest, tagsPeople, opinionOnNew, dropCanned, saysOwnName, withoutTheLost, FIRST_PERSON_PROMPT, dropAskerName, fixThey, strayScript, THEY_PROMPT, keepName, nameOnly, moreComing, type PersonFacts, joinReactionChance, parseReactionChoice, botMayReply, splitIntoBursts, typingDelayMs, shouldChimeIn, isSkip,
  spokenText, systemPrompt, textSystemPrompt, silverContext, helpText, type Mode, type Utterance } from "./policy.ts";
import { audioReady, watchConnection } from "./connection.ts";
import { AmphionCall } from "./amphion/call.ts";
import { allowed, bridgeConfig } from "./amphion/config.ts";
import { store, maybeExtractMemoryFact } from "./memory.ts";
import { Preferences, casualTurn, styleScore } from "./style.ts";
import { corpus, backfillChannel, stripCopiedLines, allLinesCopied, overusedWords, reusedWords, emojiKey, type FetchableChannel } from "./corpus.ts";
import { needsWebSearch, webSearch, formatSearchContext, fetchImageAsBase64,
  isImageAttachment, isAudioAttachment, wantsVoiceNoteReply, pcm24kToWav,
  decodeAudioUrlTo16kPcm } from "./media.ts";
import { computeWrapped, formatWrapped, monthPeriod, yearPeriod, dueRecaps, loadWrappedState, saveWrappedState, type Period, type Award } from "./wrapped.ts";
import { hasSlur, insteadOfSlur } from "./slurs.ts";
import { comeback as punComeback } from "./puns.ts";
import { tidyWeird, tidyFun, noFun, madeUpMessage } from "./tidy.ts";
import { passOn, passedOn, askWhat, notFromHere, meansHerself, readAsHerself, asMyself, SHE } from "./passon.ts";
import { realQuestion, jokeSetup, answerPrompt, jokePrompt, transcript, afterThinking, worthKnowing, whoIsWho, justPicking, pickNote, wordsForSomeone, outLoud, needsWorking, fixIt } from "./smart.ts";
import { gameTips, maybeGameTip, noTip, sayThis } from "./gametips.ts";
import { firstPart, likeTheGroup } from "./texting.ts";
import { timesNote } from "./times.ts";
import { persona, opinionsPrompt, favoriteAsked, readsFromFile } from "./persona.ts";
import { profiles, profileBuildPrompt, parseProfileAnswer, sanitizeNotes, groundedNotes, tellingMessages, wordsTheyReturnTo, TOPIC_PROMPT, parseTopics, signatureSayings, profilesPromptSection, pickCallback, dueForRefresh } from "./profiles.ts";
import { reactionLog, scanChannelReactions, type ReactableMessage } from "./reactlog.ts";
import { pickRound, scoreRound, loadScores, saveScores, leaderboard } from "./whosaid.ts";
import { butlerConfig, takeSnapshot, describeSnapshot, diffAlerts, newAlertMemory, asksAboutServer, type Snapshot } from "./butler.ts";
import { patchPrompt, patchOfWhat } from "./patches.ts";
import { Planner, birthdayWish, discordTime, plainTime, type Asker } from "./planner.ts";
import { PatchAlerts } from "./patchalerts.ts";
import { dateName } from "./when.ts";
import { voiceSystem, voiceStream, asksWhich, notesFor, telegramSystem, telegramAnswer, patchTake, factChecked, type Turn } from "./surfaces.ts";
import { checkedTip, kindOf, workedAnswer, workedPhrases, type AskOnce, type AskLive } from "./worked.ts";
import { exactAnswer } from "./exact.ts";
import { TelegramBridge, parseLinks, type TelegramIncoming, type TelegramReply } from "./telegram.ts";
import { currentConversation, toTurns, fitTurns, CONVERSATION_NOTE, type ChatLine } from "./conversation.ts";
import { parseImagineIntent, generateComfyImage, planVisualRequest, extractEmbeddedImagine, asksForVisual, conversationContext, ImageCooldownError, ImageRefusedError, sexualImageRequest } from "./comfy.ts";

const token=process.env.DISCORD_TOKEN, guildId=process.env.DISCORD_GUILD_ID;
if(!token||!guildId){
  console.error("Set DISCORD_TOKEN and DISCORD_GUILD_ID in .env before starting the bot.");
  process.exit(1);
}
const name=process.env.BOT_NAME||"Asa";
const isTestRun=guildId==="test";
const preferences=new Preferences();
function refreshPreferences(){
  try { preferences.refresh() } catch { console.warn("Could not reload chat preferences. Keeping the previous model.") }
}
const messageContentEnabled=process.env.MESSAGE_CONTENT_INTENT==="true";
const backend=process.env.VOICE_BACKEND||"local";
if(!["local","amphion"].includes(backend))throw Error("Unknown VOICE_BACKEND");
const bridge=backend==="amphion"?bridgeConfig():undefined;
// The shortcut and npm start can both launch this file. Only one Discord
// client should process interactions for this bot on the same PC.
if(process.platform==="win32"){
  const lock=createServer(socket=>socket.destroy());
  const botId=createHash("sha256").update(token).digest("hex").slice(0,24);
  lock.on("error",(err:NodeJS.ErrnoException)=>{
    console.error(err.code==="EADDRINUSE"?"This bot is already running. Close this extra window.":"Could not reserve the bot launcher.");
    process.exit(1);
  });
  await new Promise<void>(resolve=>lock.listen("\\\\.\\pipe\\discord-local-ai-"+botId,resolve));
  lock.unref();
}
const defaultMode:Mode=["active","name","social"].includes(process.env.MODE||"")?process.env.MODE as Mode:"social";
const client=new Client({
  intents:[
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.DirectMessages,
    ...(messageContentEnabled?[GatewayIntentBits.MessageContent]:[])
  ],
  // Message partials let deletes of uncached (backfilled) messages reach the corpus.
  partials:[Partials.Channel,Partials.Message,Partials.Reaction,Partials.User]
});
const commands=[
  new SlashCommandBuilder().setName("join").setDescription(bridge?"Join voice and stream eligible speakers to AmphionLive":"Join your voice channel and start processing speech locally"),
  new SlashCommandBuilder().setName("leave").setDescription("Disconnect the AI and clear session memory"),
  new SlashCommandBuilder().setName("mode").setDescription("Set the bot's talkativeness")
    .addStringOption(o=>o.setName("style").setDescription("Conversation style").setRequired(true)
      .addChoices({name:"Social — occasional banter",value:"social"},{name:"Active — reply to most turns",value:"active"},{name:"Name — only when addressed",value:"name"})),
  new SlashCommandBuilder().setName("voice").setDescription("Choose a local AI voice")
    .addStringOption(o=>o.setName("preset").setDescription("Voice").setRequired(true)
      .addChoices({name:"Mina — Deadlock voice clone",value:"mina"},{name:"Asa — conversational",value:"asa"},{name:"Heart — feminine",value:"af_heart"},{name:"Bella — feminine",value:"af_bella"},{name:"Sarah — feminine",value:"af_sarah"},{name:"Adam — masculine",value:"am_adam"},{name:"Michael — masculine",value:"am_michael"})),
  new SlashCommandBuilder().setName("ask").setDescription("Ask the AI to speak an answer in the channel")
    .addStringOption(o=>o.setName("message").setDescription("Your message").setRequired(true).setMaxLength(400)),
  new SlashCommandBuilder().setName("model").setDescription("View or switch the active local Ollama model")
    .addStringOption(o=>o.setName("name").setDescription("Model name (e.g. qwen3:4b-instruct, qwen3:8b, qwen3:1.7b) — leave blank to list").setRequired(false).setMaxLength(80)),
  new SlashCommandBuilder().setName("imagine").setDescription("Generate or restyle an image locally with ComfyUI")
    .addStringOption(o=>o.setName("prompt").setDescription("What to create or how to restyle the image").setRequired(true).setMaxLength(400))
    .addAttachmentOption(o=>o.setName("image").setDescription("Optional image to restyle / reimagine").setRequired(false)),
  new SlashCommandBuilder().setName("memory").setDescription("View or manage what Asa remembers across calls and chats")
    .addStringOption(o=>o.setName("action").setDescription("Memory action").setRequired(true)
      .addChoices(
        {name:"View — list saved memories",value:"view"},
        {name:"Remember — save a new fact",value:"remember"},
        {name:"Forget — delete by #id or keyword",value:"forget"},
        {name:"Clear — wipe all saved memories",value:"clear"}
      ))
    .addStringOption(o=>o.setName("text").setDescription("Fact to remember, or #id / keyword to forget").setRequired(false).setMaxLength(220)),
  new SlashCommandBuilder().setName("style").setDescription("Train or inspect how Asa mirrors your Discord speech style")
    .addStringOption(o=>o.setName("action").setDescription("Style action").setRequired(true)
      .addChoices(
        {name:"Status — show learned slang & cadence",value:"status"},
        {name:"Scan — learn from recent messages in this channel",value:"scan"},
        {name:"Sample — feed a sample line of how you talk",value:"sample"},
        {name:"Enable — turn style mirroring on",value:"on"},
        {name:"Disable — turn style mirroring off",value:"off"},
        {name:"Reset — clear learned style profile",value:"reset"},
        {name:"History — read this channel's full history (mods)",value:"history"},
        {name:"History all — read every channel's full history (mods)",value:"history-all"},
        {name:"Opt out — stop saving my messages and delete them",value:"optout"},
        {name:"Opt in — let Asa learn from my messages again",value:"optin"}
      ))
    .addStringOption(o=>o.setName("text").setDescription("Sample message when using Sample").setRequired(false).setMaxLength(200)),
  new SlashCommandBuilder().setName("status").setDescription("Show listening status, conversation mode and voice"),
  new SlashCommandBuilder().setName("wrapped").setDescription("Asa Wrapped: a recap of the server's chat")
    .addStringOption(o=>o.setName("period").setDescription("Which recap").setRequired(true)
      .addChoices({name:"Last month",value:"last-month"},{name:"This month so far",value:"this-month"},{name:"This year so far",value:"this-year"},{name:"A past year",value:"year"}))
    .addIntegerOption(o=>o.setName("year").setDescription("The year, for A past year (e.g. 2025)").setRequired(false).setMinValue(2015).setMaxValue(2100)),
  new SlashCommandBuilder().setName("whosaid").setDescription("Who said it? Guess who wrote a real line from the chat")
    .addStringOption(o=>o.setName("action").setDescription("Play a round or see the scores").setRequired(false)
      .addChoices({name:"Play a round",value:"play"},{name:"Leaderboard",value:"leaderboard"})),
  new SlashCommandBuilder().setName("birthday").setDescription("Birthdays Asa posts about in the server")
    .addStringOption(o=>o.setName("action").setDescription("What to do").setRequired(true)
      .addChoices({name:"Set mine",value:"set"},{name:"Remove mine",value:"remove"},{name:"See everyone's",value:"list"},{name:"Post them in this channel (Manage Server)",value:"channel"}))
    .addIntegerOption(o=>o.setName("month").setDescription("1 to 12, for Set mine").setRequired(false).setMinValue(1).setMaxValue(12))
    .addIntegerOption(o=>o.setName("day").setDescription("1 to 31, for Set mine").setRequired(false).setMinValue(1).setMaxValue(31)),
  new SlashCommandBuilder().setName("patches").setDescription("A post when a game you play gets a new patch (Manage Server)")
    .addStringOption(o=>o.setName("action").setDescription("What to do").setRequired(true)
      .addChoices({name:"See the list",value:"list"},{name:"Add a game",value:"add"},{name:"Remove a game",value:"remove"},{name:"Turn on here",value:"here"},{name:"Turn off",value:"off"}))
    .addStringOption(o=>o.setName("game").setDescription("The game's full name, for Add and Remove").setRequired(false).setMaxLength(80)),
  new SlashCommandBuilder().setName("server").setDescription("Home server status: disks, parity, containers and RAM"),
  new SlashCommandBuilder().setName("help").setDescription("How to use Asa (only you see this)"),
  new SlashCommandBuilder().setName("profile").setDescription("See or change what Asa has picked up about you (only you see this)")
    .addStringOption(o=>o.setName("action").setDescription("What to do").setRequired(false)
      .addChoices({name:"View — what she knows about me",value:"view"},{name:"Forget — delete one note by number",value:"forget"},
        {name:"Clear — delete all my notes",value:"clear"},{name:"Opt out — stop keeping notes about me",value:"optout"},{name:"Opt in — let her get to know me again",value:"optin"}))
    .addIntegerOption(o=>o.setName("number").setDescription("Note number, for Forget").setRequired(false).setMinValue(1).setMaxValue(20)),
];
const planner=new Planner(name), patchAlerts=new PatchAlerts();
let telegram:TelegramBridge|undefined;
let current:Call|AmphionCall|undefined, joining=false, historyScanning=false;
let lastEnd="No calls since startup.";
type Capture={stop:(discard:boolean)=>void};
class Call {
  readonly player=createAudioPlayer();
  readonly captures=new Map<string,Capture>();
  private generation?:AbortController;
  private readonly session=new AbortController();
  private memory:Message[]=[];
  private pending:Utterance[]=[];
  private jobs:{pcm:Buffer;name:string;id:string}[]=[];
  private processing=false;
  private responseTimer?:ReturnType<typeof setTimeout>;
  private deadline:ReturnType<typeof setTimeout>;
  private lastReply=0;
  private closed=false;
  private manual=false;
  private greeting=false;
  private heard=0;
  private played=0;
  private issue="";
  private lastInput=0;
  private latency="";
  mode:Mode=defaultMode;
  voice=process.env.VOICE||"af_heart";
  readonly channel:VoiceBasedChannel;
  readonly connection:VoiceConnection;
  constructor(channel:VoiceBasedChannel,connection:VoiceConnection){
    this.channel=channel;
    this.connection=connection;
    connection.subscribe(this.player);
    this.player.on("error",err=>{console.error("Playback error:",err.message);this.interrupt()});
    connection.receiver.speaking.on("start",id=>this.capture(id));
    watchConnection(connection,reason=>this.close(reason));
    this.deadline=setTimeout(()=>this.close("session time limit"),Math.max(1,Number(process.env.MAX_SESSION_MINUTES)||180)*60000);
  }
  get ready(){return !this.closed}
  leaveIfEmpty(){
    if(!this.channel.members.some(m=>!m.user.bot))this.close("voice channel empty");
  }
  status(){
    const voice=this.channel.guild.members.me?.voice;
    const state=this.connection.state.status!==VoiceConnectionStatus.Ready?"Reconnecting":
      !audioReady(this.connection)?"Waiting for Discord voice encryption":
      voice?.serverMute?"Server muted":voice?.serverDeaf?"Server deafened":"Listening";
    return [state,this.mode,this.voice,"Transcribed "+this.heard,"Played "+this.played,this.latency,this.issue].filter(Boolean).join(" | ");
  }
  async greet(){
    this.greeting=true;
    try{
      const audio=await synthesize(spokenText("Hey, it's "+name+". What's up?",name),this.voice,this.session.signal);
      await this.play(audio,this.session.signal);
    }catch(err){
      if(this.ready){this.issue="Greeting failed";console.error(this.issue,(err as Error).message)}
    }finally{this.greeting=false;this.schedule()}
  }
  private interrupt(){
    this.generation?.abort(); this.generation=undefined;
    this.player.stop(true);
  }
  close(reason="bot shutdown"){
    if(this.closed)return;
    this.closed=true;clearTimeout(this.deadline);
    this.session.abort();
    this.interrupt();
    for(const c of this.captures.values())c.stop(true);
    this.captures.clear();this.pending=[];this.jobs=[];this.memory=[];
    if(this.responseTimer)clearTimeout(this.responseTimer);
    if(this.connection.state.status!==VoiceConnectionStatus.Destroyed)this.connection.destroy();
    if(current===this)current=undefined;
    lastEnd="Last call ended ("+reason+").";
    console.log(lastEnd,"Session memory discarded.");
  }
  private capture(id:string){
    if(!this.ready||this.captures.has(id))return;
    const member=this.channel.members.get(id);
    if(!member||member.user.bot)return;
    const receiver=this.connection.receiver;
    const stream=receiver.subscribe(id,{end:{behavior:EndBehaviorType.AfterSilence,duration:silenceMs}});
    const decoder=new prism.opus.Decoder({rate:48000,channels:2,frameSize:960});
    const parts:Buffer[]=[];let size=0, voiced=0, finished=false;
    const stop=(discard:boolean)=>{
      if(finished)return;finished=true;clearTimeout(limit);
      this.captures.delete(id);stream.unpipe(decoder);stream.destroy();decoder.destroy();
      if(!discard&&this.ready&&voiced>=120&&size>=4800){
        if(this.jobs.length<8){
          this.jobs.push({id,pcm:Buffer.concat(parts),name:member.displayName.slice(0,64)});
          void this.process();
        }
      }
      this.schedule();
    };
    const limit=setTimeout(()=>stop(false),16000);
    this.captures.set(id,{stop});
    stream.on("error",()=>{this.issue="Voice receive error";stop(true)});
    decoder.on("error",()=>{this.issue="Voice decoding error";stop(true)});
    decoder.on("data",(data:Buffer)=>{
      if(!this.ready)return stop(true);
      const pcm=downsample(data);
      size+=pcm.length;parts.push(pcm);
      if(rms(pcm)>220){voiced+=pcm.length/32;this.lastInput=performance.now()}
      if(voiced>=180&&this.generation)this.interrupt();
      if(size>=512000)stop(false);
    });
    decoder.once("end",()=>stop(false));
    stream.once("close",()=>{if(!finished&& !stream.readableEnded)stop(true)});
    stream.pipe(decoder);
  }
  private async process(){
    if(this.processing)return;
    this.processing=true;
    try{
      while(this.ready&&this.jobs.length){
        const job=this.jobs.shift()!;
        try{
          const text=await transcribe(job.pcm,this.session.signal);
          if(text&&this.ready){
            this.heard++;
            this.pending.push({name:job.name,text,id:job.id});
            if(this.pending.length>12)this.pending.shift();
            if(!isTestRun){
              if(!corpus.isOptedOut(job.id))store.observeUtterance(text,"voice",name);
              store.checkExplicitRemember(job.name,text,{userId:job.id});
              saveLater(job.name,text,{userId:job.id});
            }
          }
        }catch(err){if(this.ready){this.issue="Transcription failed";console.error(this.issue,(err as Error).message)}}
      }
    } finally {this.processing=false;this.schedule()}
  }
  ask(displayName:string,text:string){
    if(!this.ready)throw Error("The call has ended.");
    if(!this.greeting)this.interrupt();
    this.pending.push({name:displayName,text});this.manual=true;this.schedule();
  }
  private schedule(){
    if(this.responseTimer)clearTimeout(this.responseTimer);
    if(!this.ready||this.greeting||!this.pending.length||(!this.manual&&(this.processing||this.captures.size)))return;
    this.responseTimer=setTimeout(()=>void this.respond(),this.manual?0:settleMs);
  }
  private async respond(){
    if(!this.ready||this.greeting||this.generation||!this.pending.length||(!this.manual&&(this.captures.size||this.processing)))return;
    const turns=this.pending.splice(0);
    const forced=this.manual;this.manual=false;
    const content=turns.map(t=>JSON.stringify({speaker:t.name,said:t.text})).join("\n");
    this.memory.push({role:"user",content});
    this.memory=this.memory.slice(-16);
    const solo=this.channel.members.filter(m=>!m.user.bot).size===1;
    if(!forced&&!shouldReply(this.mode,turns,name,Date.now()-this.lastReply,Math.random(),solo))return;
    const started=forced?performance.now():this.lastInput;
    const ctl=new AbortController();this.generation=ctl;
    const signal=ctl.signal;
    const said:string[]=[];
    this.lastReply=Date.now();
    let playback=Promise.resolve();
    try {
      const combinedSaid=turns.map(t=>t.text).join(" ");
      const chat=this.memory.slice(0,-1).map(m=>m.content);
      // A reminder asked for in a call comes back in the voice channel's own chat.
      const asker=turns.at(-1)!;
      const ready=!isTestRun&&asker.id?planner.answer(turns.filter(t=>t.id===asker.id).map(t=>t.text).join(" "),{userId:asker.id,place:{kind:"server",channelId:this.channel.id},now:new Date(),time:plainTime,names:memberIds()}):null;
      const notes=isTestRun||ready?undefined:await notesFor(combinedSaid,name,chat,signal);
      const searchResults=!isTestRun&&!ready&&notes===undefined&&!opinionOnNew(combinedSaid,name)&&!(maybeGameTip(combinedSaid)&&realQuestion(combinedSaid,name))&&needsWebSearch(combinedSaid)?await webSearch(combinedSaid,signal):[];
      const turn:Turn={name,speaker:turns.at(-1)!.name,said:combinedSaid,recent:recentOwn,older:olderOwn,opinions:persona.about(combinedSaid),chat,notes,ready};
      const sys=voiceSystem(turn,(isTestRun?"":store.memoryPromptSection(name,{said:combinedSaid})+(store.styleEnabled?corpus.promptSection(combinedSaid,{k:6}):""))+formatSearchContext(searchResults),
        isTestRun?"":store.stylePromptSection("voice",corpus.size<200));
      // A real question or a joke is worked out before she speaks, from what the last person said.
      const own=turns.slice(turns.findLastIndex(t=>t.name!==asker.name)+1).map(t=>t.text).join(" ");
      const earlier=[...saidLines(this.memory.slice(0,-1),asker.name),...turns.slice(0,-1).filter(t=>t.name!==asker.name).map(t=>({speaker:t.name,text:t.text,own:false}))];
      const history=this.memory;
      const phrases=async function*(){
        let any=false;
        if(!isTestRun)try{
          for await(const phrase of workedPhrases({...turn,said:own},earlier,{results:searchResults,signal,memory:store.memoryPromptSection(name,{said:own})},askOnce(signal),askLive(signal),q=>webSearch(q,signal))){any=true;yield phrase}
        }catch(err){if(signal.aborted)return;console.error("Working out an answer failed",(err as Error).message)}
        if(!any)yield* voiceStream(turn,sys,history,signal);
      };
      for await(const chunk of phrases()){
        if(signal.aborted||!this.ready)break;
        const text=cleanSpeech(chunk);if(!text||hasSlur(text))continue;
        // Synthesize only one phrase ahead while the previous one is playing.
        const pcm=await synthesize(spokenText(text,name),this.voice,signal);
        await playback;
        if(signal.aborted||!this.ready)break;
        playback=this.play(pcm,signal,said.length===0?started:undefined).then(()=>{
          if(!signal.aborted)said.push(text);
        }).catch(err=>{
          if(!signal.aborted){this.issue="Playback failed";console.error(this.issue,(err as Error).message);ctl.abort()}
        });
      }
    } catch(err){if(!signal.aborted){this.issue="Response failed";console.error(this.issue,(err as Error).message)}}
    finally{
      await playback;
      if(said.length&&this.ready&&this.generation===ctl){
        this.memory.push({role:"assistant",content:said.join(" ")});
        rememberOwn(said.join(" "));
      }
      if(this.generation===ctl)this.generation=undefined;
      this.schedule();
    }
  }
  private async play(pcm:Buffer,signal:AbortSignal,started?:number){
    if(signal.aborted)return;
    if(!pcm.length)throw Error("Speech service returned empty audio.");
    const deadline=Date.now()+15000;
    while(!audioReady(this.connection)){
      if(Date.now()>=deadline)throw Error("Discord voice session did not become ready.");
      await delay(100,undefined,{signal});
    }
    if(signal.aborted)return;
    const raw=upsample(pcm);
    const resource=createAudioResource(Readable.from([raw]),{inputType:StreamType.Raw});
    await new Promise<void>((resolve,reject)=>{
      const playing=()=>{if(started)this.latency="Last reply "+((performance.now()-started)/1000).toFixed(2)+"s"};
      const end=()=>{cleanup();resolve()};
      const fail=(e:Error)=>{cleanup();reject(e)};
      const abort=()=>{this.player.stop(true);end()};
      const cleanup=()=>{this.player.off(AudioPlayerStatus.Playing,playing);this.player.off(AudioPlayerStatus.Idle,end);this.player.off("error",fail);signal.removeEventListener("abort",abort)};
      this.player.once(AudioPlayerStatus.Playing,playing);
      this.player.once(AudioPlayerStatus.Idle,end);
      this.player.once("error",fail);signal.addEventListener("abort",abort,{once:true});
      this.player.play(resource);
    });
    if(!signal.aborted){
      if(!resource.playbackDuration)throw Error("Audio player did not play any frames.");
      this.played++;this.issue="";
      if(this.greeting)console.log("Greeting played for",resource.playbackDuration,"ms.");
    }
  }
}
async function handle(i:ChatInputCommandInteraction){
  if(i.guildId!==guildId||!i.inGuild())return;
  if(i.commandName==="help")return i.reply({content:helpText(name,{owner:butlerAllowed(i.user.id),voiceBridge:!!bridge}),flags:MessageFlags.Ephemeral});
  if(i.commandName==="profile")return profileCommand(i);
  if(i.commandName==="wrapped")return wrappedCommand(i);
  if(i.commandName==="whosaid")return whoSaidCommand(i);
  if(i.commandName==="server")return serverCommand(i);
  if(i.commandName==="birthday")return birthdayCommand(i);
  if(i.commandName==="patches")return patchesCommand(i);
  const member=await i.guild!.members.fetch(i.user.id);
  const channel=member.voice.channel;
  const reply=(content:string)=>i.reply({content,flags:MessageFlags.Ephemeral});
  if(bridge&&i.commandName!=="leave"&&!allowed(bridge,i.user.id,client.user!.id,i.user.bot))
    return reply("Your account isn't enabled for this voice bridge.");
  if(i.commandName==="model"){
    if(bridge)return reply("AmphionLive controls the remote model in bridge mode.");
    const next=(i.options.getString("name",false)||"").trim();
    const installed=await listInstalledModels().catch(()=>[] as string[]);
    if(!next){
      const list=installed.length?installed.map(m=>m===activeModel||m===activeModel+":latest"?`**${m}** (active)`:m).join(", "):"(none found)";
      return reply(`Active model: **${activeModel}**\nInstalled in Ollama: ${list}\nSwitch with \`/model name:<model>\`.`);
    }
    if(installed.length&&!installed.some(x=>x===next||x===next+":latest")){
      return reply(`\`${next}\` isn't pulled in Ollama yet. Installed: ${installed.join(", ")}\nRun \`ollama pull ${next}\` on the host first.`);
    }
    const old=activeModel;
    if(old!==next)await unloadModel(old).catch(()=>console.warn("Could not unload model "+old));
    setActiveModel(next);
    void warmModel().catch(()=>console.warn("Could not warm model "+next));
    return reply(`Switched active model to **${next}**.`);
  }
  if(i.commandName==="imagine"){
    const prompt=i.options.getString("prompt",true);
    if(sexualImageRequest(prompt))return reply(REFUSE_LINE);
    const att=i.options.getAttachment("image",false);
    if(att&&!isImageAttachment(att.contentType,att.name))return reply("Attach a PNG, JPG, WEBP, or GIF image to restyle.");
    await i.deferReply();
    const src=att?await fetchImageAsBase64(att.url):null;
    const plan=src?null:await planVisualRequest(prompt,/\bmeme\b|\bsaying\b/i.test(prompt));
    const png=await generateComfyImage({prompt:plan?.scene||prompt,sourceImage:src?.buffer,memeTop:plan?.memeTop,memeBottom:plan?.memeBottom});
    const label=src?"Reimagined":"Imagined";
    await i.editReply({
      content:`**${label}:** ${prompt}`,
      files:[new AttachmentBuilder(png,{name:"asa-imagine.png"})]
    });
    return;
  }
  if(i.commandName==="memory"){
    const action=i.options.getString("action",true);
    const text=(i.options.getString("text",false)||"").trim();
    // Only they see the answer, so it can include what they told her in private. Nobody else's.
    const me={userId:i.user.id,speaker:member.displayName,dm:true};
    if(action==="view"){
      const facts=store.listFacts(me);
      if(!facts.length)return reply("No saved memories yet. Tell me `remember that ...` or use `/memory action:Remember`.");
      const lines=facts.slice(-25).map(f=>`#${f.id} (${f.speaker}): ${f.text}${f.origin==="server"?"":" 🔒"}`).join("\n");
      return reply(`**Saved memories (${facts.length}):**\n${lines}`.slice(0,1880)+(facts.some(f=>f.origin!=="server")?"\n🔒 told to me in private: only you see it, and I won't bring it up in the server":""));
    }
    if(action==="remember"){
      if(!text)return reply("Provide `text` with what you want me to remember.");
      const added=store.addFact(member.displayName,text,{userId:i.user.id});
      return reply(added?`Remembered (#${added.id}): ${added.text}`:"I already have that saved.");
    }
    if(action==="forget"){
      if(!text)return reply("Provide `text` with the `#id` or keyword to forget.");
      const removed=store.removeFact(text,me);
      return reply(removed?`Forgot #${removed.id}: ${removed.text}`:"Couldn't find a matching memory.");
    }
    if(action==="clear"){
      const n=store.clearFacts(me);
      return reply(`Cleared ${n} saved memories.`);
    }
  }
  if(i.commandName==="style"){
    const action=i.options.getString("action",true);
    const text=(i.options.getString("text",false)||"").trim();
    if(action==="status"){
      refreshPreferences();
      return reply(store.styleSummary()+"\nLocal chat model trained on "+corpus.styleModel().count+" messages.\nPreference rounds saved: "+preferences.count);
    }
    if(action==="optout"){
      const n=corpus.optOut(i.user.id);
      reactionLog.forgetAuthor(i.user.id);
      profiles.optOut(i.user.id);
      planner.removeBirthday(i.user.id);
      return reply(`Done. I won't save your messages anymore, and I deleted ${n} I already had.`);
    }
    if(action==="optin"){corpus.optIn(i.user.id);profiles.optIn(i.user.id);return reply("Got it, I'll learn from your messages again.");}
    if(action==="history"||action==="history-all"){
      if(!messageContentEnabled)return reply("Turn on **Message Content Intent** in the Discord Developer Portal and set `MESSAGE_CONTENT_INTENT=true` in `.env` first.");
      if(!i.memberPermissions?.has("ManageMessages"))return reply("Only people with Manage Messages can run a full history scan.");
      const me=i.guild!.members.me||await i.guild!.members.fetchMe();
      const targets=action==="history"
        ?(i.channel&&"messages" in i.channel?[i.channel]:[])
        :[...i.guild!.channels.cache.values()].filter(ch=>ch.type===ChannelType.GuildText&&ch.permissionsFor(me)?.has(["ViewChannel","ReadMessageHistory"]));
      if(!targets.length)return reply("Run this inside a text channel I can read.");
      if(historyScanning)return reply("A history scan is already running.");
      await i.deferReply({flags:MessageFlags.Ephemeral});
      historyScanning=true;
      let lastEdit=0, total=0, added=0;
      try{
        for(const ch of targets){
          const r=await backfillChannel(ch as unknown as FetchableChannel,corpus,{botName:name,botId:client.user!.id,onProgress:read=>{
            if(Date.now()-lastEdit<5000)return;
            lastEdit=Date.now();
            void i.editReply(`Reading history… ${total+read} messages so far (in <#${ch.id}>).`).catch(()=>{});
          }});
          total+=r.read;added+=r.added;
        }
        console.log(`History scan: read ${total} messages, saved ${added} new lines (${corpus.size} total).`);
        await i.editReply(`Done. Read ${total} messages and saved ${added} new lines. I now have ${corpus.size} messages to learn from.`).catch(()=>{});
      }catch(err){
        await i.editReply("History scan stopped: "+(err as Error).message.slice(0,180)+". Run it again to continue where it left off.").catch(()=>{});
      }finally{historyScanning=false}
      return;
    }
    if(action==="on"){store.setStyleEnabled(true);return reply("Style mirroring enabled.");}
    if(action==="off"){store.setStyleEnabled(false);return reply("Style mirroring paused.");}
    if(action==="reset"){store.resetStyle();return reply("Cleared the speech and text summary. Chat history and local practice choices are kept separately.");}
    if(action==="sample"){
      if(!text)return reply("Provide `text` with an example of how your group talks.");
      const ok=store.observeUtterance(text,"text",name);
      return reply(ok?"Learned that phrasing sample.":"Sample was too short or contained only links/commands.");
    }
    if(action==="scan"){
      if(!i.channel||!("messages" in i.channel))return reply("Run `/style action:Scan` inside a text channel.");
      await i.deferReply({flags:MessageFlags.Ephemeral});
      const fetched=await i.channel.messages.fetch({limit:100}).catch(()=>null);
      if(!fetched)return await i.editReply("Couldn't fetch messages in this channel (check Read Message History permission).");
      const lines:string[]=[];
      for(const m of fetched.values()){
        if(m.author.bot||m.system||!m.content||m.webhookId||corpus.isOptedOut(m.author.id))continue;
        lines.push(stripBotMention(m.content,client.user!.id));
      }
      const learned=store.ingestBatch(lines.reverse(),"text",name);
      if(!lines.length){
        return await i.editReply(
          "Discord hid non-mention message text because **Message Content Intent** is off.\n" +
          "To scan full channels automatically: enable **Message Content Intent** under **Bot** in the Discord Developer Portal and uncomment `MESSAGE_CONTENT_INTENT=true` in `.env` — or run `npm run train-style -- your-chat-export.json`."
        );
      }
      return await i.editReply(`Scanned ${lines.length} readable messages and learned ${learned} style samples.\n\n${store.styleSummary()}`);
    }
  }
  if(!current&&i.commandName==="status")return reply(joining?"Connecting...":"Disconnected. "+lastEnd);
  if(i.commandName==="join"){
    if(!channel||channel.type!==ChannelType.GuildVoice)return reply("Join a regular voice channel first.");
    if(bridge?.channels.size&&!bridge.channels.has(channel.id))return reply("AmphionLive is disabled in this channel.");
    if(current||joining)return reply("The bot is already in a call or connecting.");
    if(!channel.joinable||!channel.speakable)return reply("I need permission to connect and speak in that voice channel. Check the channel permissions and user limit.");
    joining=true;
    let conn:VoiceConnection|undefined;
    try{
      await i.deferReply({flags:MessageFlags.Ephemeral});
      console.log("Received /join. Connecting to voice.");
      if(!bridge){
        const local=await health();
        if(!local.voices.includes(process.env.VOICE||"af_heart"))throw Error("Unknown configured VOICE.");
        // Calls have their own instructions: she reads them while she's joining.
        void primePrompt(voiceSystem({name,speaker:"",said:"",recent:[],opinions:[]},"",isTestRun?"":store.stylePromptSection("voice",corpus.size<200)))
          .then(()=>primePrompt(answerPrompt(name)))
          .catch(()=>console.warn("Could not preload the conversation model."));
      }
      conn=joinVoiceChannel({guildId:channel.guild.id,channelId:channel.id,adapterCreator:channel.guild.voiceAdapterCreator,selfDeaf:false,selfMute:false});
      conn.on("error",err=>console.error("Voice error:",err.message));
      await entersState(conn,VoiceConnectionStatus.Ready,20000);
      const call=bridge?new AmphionCall(channel,conn,bridge,reason=>{
        if(current===call)current=undefined;
        lastEnd="Last call ended ("+reason+").";
      }):new Call(channel,conn);
      current=call;
      call.leaveIfEmpty();
      if(!call.ready)return await i.editReply("The voice channel is empty. Disconnected.");
      // Discord needs an acknowledgement, but a successful join needs no text.
      // A failed interaction cleanup must never disconnect a working voice call.
      if(call instanceof Call)void call.greet();
      await i.deleteReply().catch(()=>console.warn("Could not clear the private /join indicator."));
    }catch(err){
      current?.close("join failed");if(conn&&conn.state.status!==VoiceConnectionStatus.Destroyed)conn.destroy();
      if(!i.deferred)throw err;
      await i.editReply("Couldn't join: "+(err as Error).message);
    }finally{joining=false}
    return;
  }
  if(!current||current.channel.id!==channel?.id)return reply("Join the bot's voice channel first.");
  const call=current;
  switch(i.commandName){
    case "leave":call.close("/leave");return reply("Disconnected and cleared session memory.");
    case "mode":
      if(call instanceof AmphionCall)return reply("AmphionLive controls the conversation mode.");
      call.mode=i.options.getString("style",true) as Mode;return reply("Mode: "+call.mode);
    case "voice":
      if(call instanceof AmphionCall)return reply("The AmphionLive voice is set when the session opens.");
      call.voice=i.options.getString("preset",true);return reply("Voice: "+call.voice);
    case "ask":call.ask(member.displayName,i.options.getString("message",true));return reply("Request queued.");
    case "status":return reply(call.status());
  }
}
client.on(Events.VoiceStateUpdate,(old:VoiceState,next:VoiceState)=>{
  if(!current||next.guild.id!==guildId)return;
  if(next.id===client.user?.id&&next.channelId!==current.channel.id){current.close(next.channelId?"channel move":"Discord voice removal");return}
  if(old.channelId===current.channel.id&&next.channelId!==current.channel.id){
    if(current instanceof AmphionCall)current.userLeft(next.id);
    current.leaveIfEmpty();
  }
});
// What was said to her and back, for conversations shared with Telegram. In Discord she reads the
// channel itself (channelConversation), which has everyone's lines in order and survives restarts.
const chatThreads=new Map<string,{updated:number;messages:Message[];telegram?:boolean}>();
/** Message id -> what its picture shows, so a later "make him taller" still makes sense. */
const pictureNotes=new Map<string,string>();
function notePicture(id:string|undefined,note:string){
  if(!id)return;
  pictureNotes.set(id,note);
  if(pictureNotes.size>300)pictureNotes.delete(pictureNotes.keys().next().value!);
}
/** The conversation leading up to `msg`, oldest first. */
async function channelConversation(msg:DiscordMessage):Promise<ChatLine[]>{
  const recent=await msg.channel.messages.fetch({limit:30,before:msg.id}).catch(()=>null);
  if(!recent)return [];
  const botId=client.user!.id;
  const speakerOf=(m:DiscordMessage)=>m.author.id===botId?name:(m.member?.displayName||m.author.globalName||m.author.username).slice(0,48)+(m.author.bot?" (another AI bot)":"");
  return currentConversation([...recent.values()].filter(m=>!m.system).map(m=>{
    const target=m.reference?.messageId?recent.get(m.reference.messageId):undefined;
    return {id:m.id,authorId:m.author.id,ts:m.createdTimestamp,speaker:speakerOf(m),text:stripBotMention(readableMentions(m),botId),own:m.author.id===botId,
      picture:pictureNotes.get(m.id),hasPicture:[...m.attachments.values()].some(a=>isImageAttachment(a.contentType,a.name)),
      ...(target?{replyTo:{speaker:speakerOf(target),said:stripBotMention(target.content||"",botId)}}:{})};
  }),msg.createdTimestamp);
}
/** Message text with @names instead of ids. */
function readableMentions(m:DiscordMessage):string{
  let text=m.content||"";
  for(const [id,user] of m.mentions.users){
    if(id===client.user?.id||!user)continue;
    text=text.replace(new RegExp("<@!?"+id+">","g"),"@"+(m.guild?.members.cache.get(id)?.displayName||user.globalName||user.username));
  }
  return text;
}
const botTalk=new Map<string,number[]>();
/** Her last replies anywhere, so she doesn't reuse a line or opener on the next person. */
const recentOwn:string[]=[];
/** And the ones before those. Kept in memory only: some were said in DMs. */
const olderOwn:string[]=[];
function rememberOwn(text:string){
  recentOwn.push(text);
  if(recentOwn.length>25)olderOwn.push(recentOwn.shift()!);
  if(olderOwn.length>400)olderOwn.shift();
}
const describedImages=new Set<string>();
let chatChain=Promise.resolve(), chatPending=0;
/** What can wait until nobody needs her: saving facts, and reading her instructions again before Ollama drops them. */
const quiet=new QuietTime(()=>chatPending>0||!!current||joining,(Number(process.env.QUIET_SECONDS)||15)*1000);
const primeHer=(stop?:AbortSignal)=>primePrompt(textSystemPrompt(name,false,"",""),stop).then(()=>primePrompt(answerPrompt(name),stop));
let primedAt=0;
function saveLater(speaker:string,said:string,from:{userId:string;dm?:boolean}){
  if(isTestRun)return;
  quiet.add(signal=>maybeExtractMemoryFact(speaker,said,from,signal));
  // Ollama keeps about ten prompts. After a long stretch of banter, her instructions for real questions are gone.
  if(!bridge&&Date.now()-primedAt>300_000){primedAt=Date.now();quiet.add(primeHer);}
}
// ---- Chiming in: sometimes joining a conversation nobody asked her into ----
const botSpoke=new Map<string,number>(), humanTimes=new Map<string,number[]>(), chimePending=new Set<string>();
const CHIME_NOTE="\nNobody asked you anything this time: you're jumping into the chat on your own, like a friend who's been reading along. "+
  "Add one short, natural message to the newest message (a reaction, a take, a joke, or a quick answer if they asked the group). "+
  "Don't greet anyone or announce yourself, and don't act like you're part of their plans. If you have nothing worth adding, reply with exactly SKIP.";
function noteHumanMessage(channelId:string){
  const now=Date.now();
  const times=(humanTimes.get(channelId)||[]).filter(t=>now-t<300_000);
  times.push(now);humanTimes.set(channelId,times);
}
function scheduleChimeIn(msg:DiscordMessage){
  if(!messageContentEnabled||isTestRun||!client.user||chimePending.has(msg.channelId))return;
  const ok=shouldChimeIn({
    text:msg.content||"",
    replyToSomeoneElse:!!msg.reference&&msg.mentions.repliedUser?.id!==client.user.id,
    msSinceBotSpoke:Date.now()-(botSpoke.get(msg.channelId)||0),
    recentHumanMessages:(humanTimes.get(msg.channelId)||[]).length,
    rate:Number(process.env.CHIME_RATE??"0.03"),
    cooldownMs:Number(process.env.CHIME_COOLDOWN_MIN??"45")*60_000,
    random:Math.random()
  });
  if(!ok)return;
  chimePending.add(msg.channelId);
  // Read along for a bit first, like a person would. If the chat moved on a lot, the moment passed.
  setTimeout(async()=>{
    try{
      const newer=await msg.channel.messages.fetch({limit:5,after:msg.id}).catch(()=>null);
      if(newer&&newer.size>=3)return;
      // Whatever was said last is what she'd be answering.
      msg=[...newer?.values()||[]].filter(m=>!m.author.bot&&!m.system&&m.content).sort((a,b)=>b.createdTimestamp-a.createdTimestamp)[0]??msg;
      if(Date.now()-(botSpoke.get(msg.channelId)||0)<60_000)return;
      const last={speaker:(msg.member?.displayName||msg.author.username).slice(0,48),text:stripBotMention(readableMentions(msg),client.user!.id),own:false};
      const lines=[...await channelConversation(msg),last];
      if(!openToAll(lines))return;
      const q=worthJoiningPrompt(lines,name);
      const worth=await chatReply([{role:"system",content:q.system},{role:"user",content:q.user}],AbortSignal.timeout(30_000),false,0,5).catch(()=>"no");
      if(!/yes/i.test(worth)||hushed(msg.channelId))return;
      botSpoke.set(msg.channelId,Date.now()); // the cooldown counts even if she decides to skip
      softStreak.delete(msg.channelId); // whoever answers what she jumped in with gets an answer
      await handleChatMessage(msg,true);
    }finally{chimePending.delete(msg.channelId)}
  },6000+Math.random()*14000);
}

/** Channels where someone told her to be quiet: until then she only answers when spoken to. */
const hushedUntil=new Map<string,number>();
const hushed=(channelId:string)=>Date.now()<(hushedUntil.get(channelId)||0);
const HUSH_MS=30*60_000;
/** Answers in a row nobody asked for by name or tag, and when she last dropped in on talk about her. */
const softStreak=new Map<string,number>(), overheardAt=new Map<string,number>();
/**
 * Who an untagged message is for. "her": said to her, or a comeback to what she just said.
 * "about": the others are talking about her. Otherwise it isn't hers.
 */
async function audienceOf(msg:DiscordMessage,named:boolean):Promise<"her"|"about"|"others">{
  const text=stripBotMention(readableMentions(msg),client.user!.id);
  if(named&&plainlyToHer(text,name))return "her";
  // Most messages come long after she last said something: no need to read the channel for those.
  if(!named&&Date.now()-(botSpoke.get(msg.channelId)||0)>130_000)return "others";
  const before=await channelConversation(msg);
  if(!named){
    // Only while it can still be about her line: within 2 minutes and 2 messages of it.
    const back=before.slice(-3).map(l=>l.own).lastIndexOf(true);
    const hers=before.slice(-3)[back];
    if(!hers||msg.createdTimestamp-hers.ts>120_000||otherTags(msg.content||"",client.user!.id).length)return "others";
    if(msg.reference)return "others"; // a Discord reply to someone else
    // Who she was answering: the last person to talk before her line.
    const at=before.lastIndexOf(hers), asker=before.slice(0,at).reverse().find(l=>!l.own);
    const samePerson=asker?.authorId===msg.author.id;
    if(!(samePerson&&pureReaction(text,name))&&!answersUntagged({text,samePerson,rightAfter:at===before.length-1,streak:softStreak.get(msg.channelId)||0,
      rate:Number(process.env.UNTAGGED_RATE??"0.12"),random:Math.random()}))return "others";
  }
  const last={speaker:(msg.member?.displayName||msg.author.username).slice(0,48),text,own:false};
  const q=named?talksToHerPrompt(before,last,name):reactsToHerPrompt(before,last,name);
  const answer=(await chatReply([{role:"system",content:q.system},{role:"user",content:q.user}],AbortSignal.timeout(25_000),false,0,5).catch(()=>"")).toLowerCase();
  if(named)return /about/.test(answer)?"about":"her";
  if(!answer)return await followsUpHerLastMessage(msg,client.user!.id)?"her":"others"; // too busy to think about it
  return /yes/.test(answer)?"her":"others";
}
/**
 * Quick messages from one person are answered together, like a friend who waits for you to finish.
 * A group stays open until her answer starts going out: a message that comes in while she's still
 * writing makes her start over with everything.
 */
interface MessageGroup{overheard?:boolean;msgs:DiscordMessage[];first:number;timer?:NodeJS.Timeout;running:boolean;sent:boolean;learned:boolean;stop:AbortController;holdUntil:number;settled?:boolean;dropped?:boolean}
const messageGroups=new Map<string,MessageGroup>();
const groupKey=(msg:DiscordMessage)=>msg.channelId+":"+msg.author.id;
/** Adds to this person's open group, if there is one. */
function joinGroup(msg:DiscordMessage):boolean{
  const g=messageGroups.get(groupKey(msg));
  if(!g||g.sent||g.msgs.length>=8)return false;
  g.msgs.push(msg);
  if(g.running){g.holdUntil=Math.min(Date.now()+pauseFor(msg),g.first+9000);g.stop.abort();}
  else waitForMore(g,msg);
  return true;
}
function collect(msg:DiscordMessage,overheard=false){
  if(joinGroup(msg))return;
  const g:MessageGroup={overheard,msgs:[msg],first:Date.now(),running:false,sent:false,learned:false,stop:new AbortController(),holdUntil:0};
  messageGroups.set(groupKey(msg),g);
  waitForMore(g,msg);
}
/** How long to give someone to add to this message. */
const pauseFor=(msg:DiscordMessage)=>moreComing(stripBotMention(msg.content||"",client.user!.id),name)&&!msg.attachments.size?4500:1200;
/** Waits until they've had time to add something; a new message ends it early. */
async function settle(g:MessageGroup|undefined){
  if(!g)return;
  const left=g.holdUntil-Date.now();
  if(left>0&&!g.stop.signal.aborted)await delay(left,undefined,{signal:g.stop.signal}).catch(()=>{});
  if(!g.stop.signal.aborted)g.settled=true;
}
function waitForMore(g:MessageGroup,msg:DiscordMessage){
  if(g.timer)clearTimeout(g.timer);
  const pause=pauseFor(msg);
  g.holdUntil=Math.min(Date.now()+pause,g.first+9000);
  // Usually nothing more comes, so she starts thinking right away and only holds the answer back.
  // "asa i got a question" is worth waiting for.
  g.timer=setTimeout(()=>void answerGroup(g).catch(err=>console.error("Answering a message group failed:",(err as Error).message)),
    pause>1200?Math.max(0,g.holdUntil-Date.now()):0);
}
async function answerGroup(g:MessageGroup){
  const key=groupKey(g.msgs[0]!);
  g.running=true;
  try{
    // Starting over is capped, so someone who never stops typing still gets an answer.
    for(let round=0;round<3;g.settled&&round++){
      await chatChain; // while she's busy with someone else, more lines can still join
      if(g.dropped)return;
      g.stop=new AbortController();
      g.settled=false;
      if(round===2&&messageGroups.get(key)===g)messageGroups.delete(key);
      await handleChatMessage(g.msgs[g.msgs.length-1]!,false,true,g);
      if(g.sent||g.dropped||!g.stop.signal.aborted)break;
    }
  }finally{if(messageGroups.get(key)===g)messageGroups.delete(key)}
}
/** "not you asa": stops what she was about to say to them, and anything here nobody tagged her for. */
function dropPending(msg:DiscordMessage):boolean{
  let any=false;
  for(const [key,g] of messageGroups){
    if(!key.startsWith(msg.channelId+":")||g.sent)continue;
    if(key!==groupKey(msg)&&g.msgs.some(m=>m.mentions.has(client.user!.id,{ignoreEveryone:true,ignoreRoles:true})||mentioned(m.content||"",name)))continue;
    if(g.timer)clearTimeout(g.timer);
    g.dropped=true;g.stop.abort();messageGroups.delete(key);any=true;
  }
  return any;
}
/** Chat that isn't aimed at her teaches her how people here talk. */
function learnFrom(msg:DiscordMessage){
  if(!messageContentEnabled||isTestRun||!store.styleEnabled||!msg.content||corpus.isOptedOut(msg.author.id))return;
  store.observeUtterance(msg.content,"text",name);
  corpus.add({id:msg.id,channelId:msg.channelId,authorId:msg.author.id,ts:msg.createdTimestamp,text:msg.content},name);
}
async function handleChatMessage(msg:DiscordMessage,chimeIn=false,waited=false,batch?:MessageGroup){
  if(msg.webhookId||msg.system||!client.user||msg.author.id===client.user.id)return;
  if(!("send" in msg.channel))return;
  const channel=msg.channel;
  const botId=client.user.id;
  const fromBot=msg.author.bot;
  if(fromBot){
    // Other bots (Grok and co.) get an answer only when they talk to or about her, in the server,
    // a few times per channel at most: two bots must never get stuck replying to each other.
    if(!msg.inGuild()||msg.guildId!==guildId||chimeIn)return;
    const tagged=msg.mentions.has(botId,{ignoreEveryone:true,ignoreRoles:true});
    if(!addressedToBot({tagged,repliedToBot:msg.mentions.repliedUser?.id===botId,text:msg.content||""},name))return;
    const times=botTalk.get(msg.channelId)||[];
    if(!botMayReply(times,Date.now()))return;
    botTalk.set(msg.channelId,[...times.filter(t=>Date.now()-t<600_000),Date.now()]);
  }else if(msg.inGuild()){
    if(msg.guildId!==guildId)return;
    const notHers=!chimeIn&&!waited&&!batch?notForHer(readableMentions(msg).replace(new RegExp("<@!?"+botId+">","g"),"@"+name),name):null;
    if(notHers){
      const around=dropPending(msg)||Date.now()-(botSpoke.get(msg.channelId)||0)<180_000;
      if(notHers.named||around||msg.mentions.has(botId,{ignoreEveryone:true,ignoreRoles:true})){
        // They're talking to each other: for a few minutes only a tag or her name brings her back.
        hushedUntil.set(msg.channelId,Math.max(hushedUntil.get(msg.channelId)||0,Date.now()+5*60_000));
        noteHumanMessage(msg.channelId);
        return learnFrom(msg);
      }
    }
    if(!chimeIn&&!waited){void maybeReact(msg);noteHumanMessage(msg.channelId);}
    if(bridge&&!allowed(bridge,msg.author.id,botId,msg.author.bot))return;
    // Like a person in the channel: answer a tag, a reply to one of her messages, or her name.
    const tagged=msg.mentions.has(botId,{ignoreEveryone:true,ignoreRoles:true});
    const repliedToBot=msg.mentions.repliedUser?.id===botId;
    const named=!tagged&&!repliedToBot&&mentioned(msg.content||"",name);
    let addressed=chimeIn||!!batch||tagged||repliedToBot;
    if(!addressed){
      // "asa" / "is the ps5 pro worth it": the second one belongs to the first.
      if(!waited&&!named&&joinGroup(msg))return learnFrom(msg);
      const audience=!named&&planner.answersWhen(msg.content||"",msg.author.id,msg.channelId)?"her":named||!hushed(msg.channelId)?await audienceOf(msg,named):"others";
      addressed=audience==="her";
      const quiet=hushed(msg.channelId);
      if(audience==="about"&&!quiet&&!waited&&!otherTags(msg.content||"",botId).length&&Date.now()-(overheardAt.get(msg.channelId)||0)>180_000&&Math.random()<Number(process.env.OVERHEARD_RATE??"0.15")){
        overheardAt.set(msg.channelId,Date.now());
        learnFrom(msg);
        return collect(msg,true);
      }
      if(addressed&&!named&&!waited){
        // Nobody called her, so she doesn't have to have the last word every time.
        const streak=softStreak.get(msg.channelId)||0;
        const kind=pureReaction(msg.content||"",name), roll=Math.random();
        if(kind){
          learnFrom(msg);
          if(roll<0.6)return void msg.react(emojiBack(kind)).catch(()=>{});
          if(roll<0.85)return;
        }
        softStreak.set(msg.channelId,streak+1);
      }
    }
    if(addressed&&!chimeIn&&!batch&&(tagged||repliedToBot||named)){
      softStreak.delete(msg.channelId);
      if(toldToHush(msg.content||"")){
        hushedUntil.set(msg.channelId,Date.now()+HUSH_MS);
        const line=hushedLine(recentOwn);
        rememberOwn(line);
        return void await channel.send({content:line,allowedMentions:{parse:[]}});
      }
      // "LMAOO" back at her, "thanks asa": often an emoji says it.
      const kind=tagged?null:pureReaction(msg.content||"",name);
      if(kind&&Math.random()<0.6)return void msg.react(emojiBack(kind)).catch(()=>{});
    }
    // "can you call asa the n word @Grok": they're asking someone else about her. Let them answer
    // (she answers that, if it's a bot talking about her); she only steps in if they don't.
    // "asa what does @tito play" is hers, and gets its answer right away.
    const others=otherTags(msg.content||"",botId);
    if(addressed&&!chimeIn&&!waited&&!tagged&&!repliedToBot&&others.length&&friendAnswersFirst(msg.content||"",name)){
      setTimeout(()=>void(async()=>{
        const after=await msg.channel.messages.fetch({limit:10,after:msg.id}).catch(()=>null);
        if([...after?.values()||[]].some(m=>others.includes(m.author.id)))return;
        await handleChatMessage(msg,false,true);
      })().catch(err=>console.error("Waiting on a tagged reply failed:",(err as Error).message)),30_000);
      return;
    }
    if(!addressed){
      learnFrom(msg);
      if(!hushed(msg.channelId))scheduleChimeIn(msg);
      return;
    }
  }else if(msg.channel.type===ChannelType.DM){
    if(bridge&&!allowed(bridge,msg.author.id,botId,msg.author.bot))return;
    const guild=client.guilds.cache.get(guildId!);
    if(!guild)return;
    const member=guild.members.cache.get(msg.author.id)||await guild.members.fetch(msg.author.id).catch(()=>null);
    if(!member)return;
  }else return;
  if(!chimeIn&&!fromBot&&!batch)return collect(msg);
  if(chatPending>=6)return;

  const parts=batch?.msgs??[msg];
  // The one with a reply, picture or voice note is the one to look at; the words come from all of them.
  const start=parts[0]!;
  msg=[...parts].reverse().find(m=>m.attachments.size||m.reference)??msg;
  const texts=parts.map(m=>stripBotMention(readableMentions(m),botId)).filter(t=>t.trim());
  const meant=texts.filter(t=>!moreComing(t,name));
  let said=(meant.length?meant:texts.slice(-1)).join("\n");
  // A bare "@Asa" means "answer what we're talking about": what they said since her last message,
  // or the question someone else just asked (they're tagging her in to answer it).
  let bareReplying:{speaker:string;said:string}|undefined;
  if(msg.inGuild()&&!chimeIn&&!said.trim()&&!msg.attachments.size&&!msg.reference){
    const asked=await bareTagQuestion(msg,botId);
    if(asked===null)return; // she is already answering it
    said=asked.said;
    bareReplying=asked.replyingTo;
  }

  const audioAtt=[...msg.attachments.values()].find(a=>isAudioAttachment(a.contentType,a.name));
  const ownImageAtt=[...msg.attachments.values()].find(a=>isImageAttachment(a.contentType,a.name));

  let ref:DiscordMessage|null=null;
  let replyingTo:{speaker:string;said:string}|undefined=bareReplying;
  if(msg.reference?.messageId){
    ref=await msg.fetchReference().catch(()=>null);
    if(ref){
      const refText=stripBotMention(ref.content||"",botId).slice(0,400);
      if(refText){
        const refSpeaker=ref.author.id===botId?name:(ref.member?.displayName||ref.author.globalName||ref.author.username);
        replyingTo={speaker:refSpeaker.slice(0,64),said:refText};
      }
    }
  }
  const refImageAtt=!ownImageAtt&&ref?[...ref.attachments.values()].find(a=>isImageAttachment(a.contentType,a.name)):undefined;
  let imageAttUrl=ownImageAtt?.url||refImageAtt?.url;
  // People often send the picture first and tag Asa in the next message: use their latest
  // picture from the last 3 minutes, unless it was already described in this conversation.
  if(!imageAttUrl&&!ref&&!chimeIn){
    const recent=await channel.messages.fetch({limit:8,before:msg.id}).catch(()=>null);
    for(const m of recent?.values()||[]){
      if(m.author.id!==msg.author.id||Date.now()-m.createdTimestamp>180_000)continue;
      const att=[...m.attachments.values()].find(a=>isImageAttachment(a.contentType,a.name));
      if(att){if(!describedImages.has(att.url))imageAttUrl=att.url;break}
    }
  }

  // A chime-in may end up skipped, so it only shows "typing..." once it has something to say.
  if(!chimeIn&&"sendTyping" in channel)void channel.sendTyping().catch(()=>{});
  const typing=!chimeIn&&"sendTyping" in channel?setInterval(()=>void channel.sendTyping().catch(()=>{}),7000):undefined;
  chatPending++;
  quiet.interrupt();
  const stop=batch?.stop.signal;
  const within=(ms:number)=>stop?AbortSignal.any([AbortSignal.timeout(ms),stop]):AbortSignal.timeout(ms);
  const job=chatChain.then(async()=>{
    try{
      // Pictures, voice notes and things to remember are only worth looking at once.
      if(audioAtt||imageAttUrl||/\b(?:remember|don.?t\s+forget|keep\s+in\s+mind)\b/i.test(said))await settle(batch);
      if(stop?.aborted)return;
      let incomingVoiceNote=false;
      if(audioAtt){
        const pcm16k=await decodeAudioUrlTo16kPcm(audioAtt.url,audioAtt.name);
        if(pcm16k){
          const transcript=await transcribe(pcm16k,AbortSignal.timeout(35000)).catch(()=>"");
          if(transcript){
            incomingVoiceNote=true;
            said=said?`${said} (voice note: "${transcript}")`:transcript;
          }
        }
      }
      if(!said&&imageAttUrl)said="What's going on in this image?";
      if(!said&&msg.attachments.size)said="[sent an attachment]";
      if(!said)said=replyingTo?"What do you think about this?":"Hey!";

      // She should know when it's another AI talking, so she answers it like one.
      const speaker=((msg.member?.displayName||msg.author.globalName||msg.author.username).slice(0,48)+(fromBot?" (another AI bot)":""));
      const learn=()=>{if(!isTestRun&&!chimeIn&&!fromBot&&!batch?.learned&&said!=="[sent an attachment]"&&said!=="What's going on in this image?"){
        // How people write is learned from the server only: those samples are shown to her there.
        if(msg.inGuild()&&!corpus.isOptedOut(msg.author.id))store.observeUtterance(said,incomingVoiceNote?"voice":"text",name);
        store.checkExplicitRemember(speaker,said,{userId:msg.author.id,dm:!msg.inGuild()});
        if(batch)batch.learned=true;
      }};
      if(!batch||batch.settled)learn(); // otherwise once it's sure they're done

      // These answers don't wait for the chat model, so from here on new messages get their own.
      const comeback=chimeIn?"":readyComeback(bareReplying?.said??said,recentOwn);
      const quick=!chimeIn&&!fromBot&&(!!comeback||(asksForVisual(said)&&sexualImageRequest(said))||!!parseImagineIntent(said,!!imageAttUrl));
      if(quick)await settle(batch);
      if(stop?.aborted)return;
      if(quick)learn();
      if(quick&&batch)batch.sent=true;
      // Reminders and birthdays are plain code, so they're exact and don't wait for the model.
      if(!chimeIn&&!fromBot&&!bareReplying&&!imageAttUrl){
        const asker:Asker={userId:msg.author.id,place:msg.inGuild()?{kind:"server",channelId:msg.channelId}:{kind:"dm"},now:msg.createdAt??new Date(),time:discordTime,...(msg.inGuild()?{names:memberIds()}:{})};
        if(planner.mightAnswer(said,asker)){
          await settle(batch);
          if(stop?.aborted)return;
          const line=planner.answer(said,asker);
          if(line){
            learn();
            if(batch)batch.sent=true;
            await channel.send({content:line,allowedMentions:{parse:[]}});
            botSpoke.set(channel.id,Date.now());
            return;
          }
        }
        // "remind dizzy to get on": she says it to them, word for word. Nobody gets pinged by her.
        const pass=weirdMessage(said)||seriousMessage(said)||hasSlur(said)||/\b(?:kys|kill|die|suicide)\b/i.test(said)?null:
          passOn(said,name,[...memberIds().values(),...[...msg.mentions.users.values()].map(u=>msg.guild?.members.cache.get(u.id)?.displayName||u.globalName||u.username)],speaker);
        if(pass){
          await settle(batch);
          if(stop?.aborted)return;
          learn();
          if(batch)batch.sent=true;
          const line=!msg.inGuild()?notFromHere(recentOwn):pass==="what"?askWhat(recentOwn):passedOn(pass,speaker,Math.random(),recentOwn);
          rememberOwn(line);
          await channel.send({content:line,allowedMentions:{parse:[]}});
          botSpoke.set(channel.id,Date.now());
          chatThreads.set(msg.channelId,{updated:Date.now(),telegram:chatThreads.get(msg.channelId)?.telegram,messages:[...chatThreads.get(msg.channelId)?.messages||[],
            {role:"user" as const,content:JSON.stringify({speaker,said:said.slice(0,700)})},{role:"assistant" as const,content:line}].slice(-16)});
          return;
        }
      }
      // 0. She doesn't make sexual pictures; say no before planning anything.
      if(!chimeIn&&!fromBot&&asksForVisual(said)&&sexualImageRequest(said)){
        await channel.send({content:REFUSE_LINE,allowedMentions:{parse:[]}});
        botSpoke.set(channel.id,Date.now());
        return;
      }
      // "who has the fattest ass" (or being tagged in on that): react, never pick a real friend.
      // Same for "replace the b in bigger with an n".
      if(comeback){
        const thread=chatThreads.get(msg.channelId)?.messages||[];
        const line=comeback;
        rememberOwn(line);
        await channel.send({content:line,allowedMentions:{parse:[]}});
        botSpoke.set(channel.id,Date.now());
        chatThreads.set(msg.channelId,{updated:Date.now(),messages:[...thread,
          {role:"user" as const,content:JSON.stringify({speaker,said:said.slice(0,700)})},{role:"assistant" as const,content:line}].slice(-16)});
        return;
      }
      const conversation=await channelConversation(start);
      const shared=chatThreads.get(msg.channelId);
      // A DM that continued on Telegram: Discord doesn't have those lines, the shared thread does.
      const history=!msg.inGuild()&&shared?.telegram?shared.messages:toTurns(conversation);

      // 1. Check for /imagine or conversational image restyling via local ComfyUI
      const imagine=chimeIn||fromBot?null:parseImagineIntent(said,!!imageAttUrl);
      if(imagine){
        const src=imagine.mode==="reimagine"&&imageAttUrl?await fetchImageAsBase64(imageAttUrl):null;
        // The recent conversation lets "generate that" or "show me how he'd look" mean something.
        const thread=chatThreads.get(msg.channelId)?.messages||[];
        const plan=await planVisualRequest(said,imagine.isMeme,undefined,conversationContext(history,name));
        const png=await generateComfyImage({
          prompt:src?imagine.prompt:plan.scene,
          sourceImage:src?.buffer,
          memeTop:plan.memeTop,
          memeBottom:plan.memeBottom
        });
        const file=new AttachmentBuilder(png,{name:imagine.isMeme?"asa-meme.png":"asa-imagine.png"});
        // Just the picture: no caption text above it, and a plain message rather than a Discord reply.
        notePicture((await channel.send({files:[file],allowedMentions:{parse:[]}})).id,src?imagine.prompt:plan.scene);
        botSpoke.set(channel.id,Date.now());
        // Keep the request and what was drawn in the thread, so follow-ups know about it.
        chatThreads.set(msg.channelId,{updated:Date.now(),messages:[...thread,
          {role:"user" as const,content:JSON.stringify({speaker,said:said.slice(0,700)})},
          {role:"assistant" as const,content:`[sent a picture: ${src?imagine.prompt:plan.scene}]`}].slice(-16)});
        return;
      }

      // 2. Group chat "catch me up" summary context if requested
      let catchupContext="";
      if(/\b(?:catch\s+me\s+up|what\s+did\s+i\s+miss|summarize\s+(?:the\s+)?(?:chat|messages|thread)|tl;?dr)\b/i.test(said)&&"messages" in channel){
        const recent=await channel.messages.fetch({limit:30}).catch(()=>null);
        if(recent){
          const lines=[...recent.values()]
            .filter(m=>m.id!==msg.id&&!m.system&&m.content)
            .reverse()
            .slice(-20)
            .map(m=>`${m.member?.displayName||m.author.username}: ${stripBotMention(m.content,botId).slice(0,180)}`);
          if(lines.length)catchupContext="\nRecent messages in this channel:\n"+lines.join("\n");
        }
      }

      const others=conversation.filter(l=>!l.own&&!l.speaker.endsWith("(another AI bot)"));
      const chatNames:string[]=[speaker.replace(/ \(another AI bot\)$/,""),...others.map(l=>l.speaker).reverse()];

      // 3. Vision + Live Web Search + Memory + Group Style Chat Reply
      const visionImg=imageAttUrl?await fetchImageAsBase64(imageAttUrl):null;
      let picture:string|undefined;
      if(visionImg&&imageAttUrl){
        picture=await describeImage(visionImg.base64,said,AbortSignal.timeout(pictureTimeoutMs)).catch(err=>{
          console.error("Image description failed:",(err as Error).message);return undefined;
        });
        if(picture)notePicture(ownImageAtt?msg.id:ref?.id,picture);
        describedImages.add(imageAttUrl);
        if(describedImages.size>200)describedImages.delete(describedImages.values().next().value!);
      }
      const serverInfo=!isTestRun&&!chimeIn?await serverContextFor(said,msg.author.id):"";
      // Her own taste, her friends and what was said in here aren't on the web.
      const knownNames=[...new Set([...others.map(l=>l.speaker),...[...memberNames.values()].map(m=>m.name),
        ...(msg.guild??client.guilds.cache.get(guildId!))?.members.cache.filter(m=>!m.user.bot).map(m=>m.displayName)??[]])].filter(Boolean);
      const somethingNew=!chimeIn&&!fromBot&&!visionImg&&!replyingTo&&(opinionOnNew(said,name)||patchOfWhat(said));
      const notes=isTestRun||serverInfo||chimeIn||fromBot||visionImg||asksAboutChat(said)||friendMentioned(said,knownNames)?undefined:
        await notesFor(said,name,history.map(m=>m.content));
      const lookItUp=notes===undefined&&!somethingNew&&!asksHerTaste(said)&&!asksAboutChat(said)&&!friendMentioned(said,knownNames);
      // How to do something in a game comes from its wiki; a web search for "best build" finds Best Buy.
      const wikiFirst=maybeGameTip(said)&&realQuestion(said,name);
      let searchResults=!isTestRun&&!serverInfo&&lookItUp&&!wikiFirst&&needsWebSearch(said)?await webSearch(said):[];
      const now=Date.now();
      for(const [key,thread] of chatThreads){
        if(now-thread.updated>3_600_000)chatThreads.delete(key);
      }
      // "what did u do to her", about her: she took it for some other girl.
      const herself=!chimeIn&&!fromBot&&meansHerself({said,before:others.map(l=>l.text),overheard:batch?.overheard,toHerLine:!!conversation.at(-1)?.own||replyingTo?.speaker===name,tagged:msg.mentions.has(botId,{ignoreEveryone:true,ignoreRoles:true})},name);
      const payloadObj={speaker,said:(herself?readAsHerself(said,name):said).slice(0,700),...(replyingTo?{replyingTo}:{}),...(picture?{picture_they_shared:picture}:{})};
      const storedTurn:Message={role:"user",content:JSON.stringify(payloadObj)};
      // If describing failed, fall back to handing the picture itself to the vision model.
      const liveTurn:Message=visionImg&&!picture?{...storedTurn,images:[visionImg.base64]}:storedTurn;
      const learnStyle=!isTestRun&&store.styleEnabled;
      // Asked who said what, old messages about "tonight" next to the real ones made her pick the wrong person.
      const examples=learnStyle&&!asksAboutChat(said)?corpus.examplesFor(said):{section:"",lines:[] as string[]};
      const group=learnStyle?corpus.styleModel():undefined;
      if(group)refreshPreferences();
      const style=(group?(group.prompt()||store.stylePromptSection("text",false)):"")+store.emojiPromptHint();
      const allowVisual=!chimeIn&&!fromBot&&asksForVisual(said);
      const opinions=fromBot?[]:persona.about(said+" "+(bareReplying?.said||""));
      const afterHers=!!conversation.at(-1)?.own; // they're answering what she just said
      const fun=!chimeIn&&funAboutSomeone(said+" "+(bareReplying?.said||""));
      // In the server: the people in this conversation. In DMs: only the person she's talking to.
      const profileIds=msg.inGuild()?[...(fromBot?[]:[msg.author.id]),...msg.mentions.users.keys(),...others.map(l=>l.authorId).reverse()]:[msg.author.id];
      const known=isTestRun?"":await knownPeopleSection(profileIds,fromBot?undefined:msg.author.id,fun,said+" "+(replyingTo?.said||bareReplying?.said||""));
      // "who's the worst driver in here": only what people really said, or what her notes say.
      const naming=msg.inGuild()&&!asksAboutChat(said)&&asksToNameSomeone(said+" "+(bareReplying?.said||""));
      const people:PersonFacts[]=naming?[...new Map(others.map(l=>[l.authorId,l.speaker])).entries()].map(([id,who])=>({name:who,
        said:others.filter(l=>l.authorId===id).map(l=>l.text),notes:(profiles.get(id)?.notes||[]).map(n=>n.text)})):[];
      if(naming&&!fromBot&&!people.some(p=>p.name===speaker))people.push({name:speaker,said:[],notes:(profiles.get(msg.author.id)?.notes||[]).map(n=>n.text)});
      // "what does dizzy do for fun": from her notes and what they said, or she doesn't know.
      const friend=!naming&&!herself&&!asksAboutChat(said)&&!fromBot&&!chimeIn?asksAboutFriend(said,knownNames,speaker):null;
      const friendId=friend===speaker?msg.author.id:others.find(l=>l.speaker===friend)?.authorId??[...memberNames].find(([,m])=>m.name===friend)?.[0]??
        (msg.guild??client.guilds.cache.get(guildId!))?.members.cache.find(m=>m.displayName===friend)?.id;
      const about:PersonFacts|null=friend?{name:friend,said:others.filter(l=>l.speaker===friend).map(l=>l.text),notes:[
        ...(friendId&&profiles.get(friendId)?.notes||[]).map(n=>n.text),
        ...store.listFacts({userId:msg.author.id,speaker,dm:!msg.inGuild()}).filter(f=>f.speaker===friend||f.userId===friendId).map(f=>f.text)]}:null;
      for(const u of msg.mentions.users.values())if(u.id!==botId)chatNames.push(msg.guild?.members.cache.get(u.id)?.displayName||u.globalName||u.username);
      if(replyingTo)chatNames.push(replyingTo.speaker);
      const sys=textSystemPrompt(name,allowVisual,said+" "+(replyingTo&&replyingTo.speaker!==name?replyingTo.said:""),
          weirdMood(said+" "+(bareReplying?.said||""),recentOwn),style+(group?preferences.prompt():"")+(history.length?CONVERSATION_NOTE:""))+
        (isTestRun?"":store.memoryPromptSection(name,{userId:msg.author.id,speaker,dm:!msg.inGuild(),said:said+" "+(replyingTo?.said||""),people:chatNames}))+known+(naming?peopleFacts(people,Math.random,said+" "+(bareReplying?.said||"")):"")+(about?friendFacts(about,speaker):"")+examples.section+
        formatSearchContext(searchResults)+(notes?patchPrompt(notes,said):"")+serverInfo+catchupContext+silverContext(said,replyingTo?.said)+(fun?funNote():"")+
        opinionsPrompt(opinions)+(chimeIn?CHIME_NOTE:"")+
        (chimeIn?(groupQuestion(said)?`\n${speaker} asked the group: "${said.slice(0,200)}". Answer it with one real, specific pick or opinion of yours.`:""):turnNote({speaker,said:herself?readAsHerself(said,name):said,replyingTo,taggedIn:!!bareReplying,afterHers,overheard:batch?.overheard||herself,chat:conversation,readIt:!!notes},name));
      // Everyday banter gets a random way of responding; real questions and lookups are left alone.
      // "the new patch": which game, or she hasn't seen it. Left to the model she made up what changed.
      const vague=somethingNew||notes!==undefined?asksWhich({name,speaker,said,recent:recentOwn,opinions:[],chat:history.map(m=>m.content),notes}):null;
      // A real question or a joke gets short instructions of its own instead of all her banter rules.
      const asked=bareReplying??{speaker,said};
      const hers=replyingTo?.speaker===name?replyingTo.said:afterHers?conversation.at(-1)?.text||"":"";
      const plain=!vague&&!notes&&!chimeIn&&!fromBot&&!allowVisual&&!visionImg&&!serverInfo&&!catchupContext&&!naming&&!about&&!opinions.length&&!batch?.overheard&&!herself&&!hasOwnAngle(asked.said,name,hers);
      // "pick one that works" with times on the table is a question too.
      const times=plain&&!jokeSetup(asked.said,name)&&/\b(?:which|when|what|time|pick|choose|so|or|works?|decide)\b/i.test(asked.said)?timesNote([...conversation.slice(-10),{speaker:asked.speaker,text:asked.said}]):"";
      const exact=plain?exactAnswer(asked.said,recentOwn):"";
      const smart=!plain||exact?null:times?"question" as const:await kindOf(asked.said,name,askOnce(within(chatTimeoutMs)));
      const banter=!smart&&!exact&&!vague&&!notes&&!chimeIn&&!allowVisual&&!visionImg&&!serverInfo&&!searchResults.length&&!catchupContext&&!bareReplying&&
        !weirdMessage(said)&&!asksToNameSomeone(said)&&!asksAboutChat(said)&&!about&&!swapsPart(said)&&casualTurn(said,"ok");

      // Words she keeps reusing across recent replies ("chopped" every time): tell her to give them a rest.
      const ownEarlier=history.filter(m=>m.role==="assistant").map(m=>m.content);
      const overused=overusedWords(ownEarlier.slice(-5));
      const baseSys=sys+(overused.length?`\nWords you've been overusing in your last replies (don't use them this time unless they bring them up): ${overused.join(", ")}.`:"");
      const toHer=afterHers||replyingTo?.speaker===name;
      // Someone saying she's wrong gets a reason, not a random angle.
      const arguing=toHer&&disagreesWithHer(said);
      // Advice, references and the like already come with a way to answer.
      const angled=banter&&!arguing&&(seriousMessage(said)||!hasOwnAngle(said,name,hers));
      const replySys=baseSys+(angled?casualAngle(said,Math.random(),toHer):"");
      // The oldest lines go first when a long chat and a web search don't both fit.
      const prompt=(system:string):Message[]=>[{role:"system",content:system},...fitTurns(history,system,liveTurn.content,promptBudget),liveTurn];
      // Looking something up in the chat isn't the time to be creative.
      // Puzzles and requests want an answer that holds up, not a creative one.
      const chatText=smart?transcript(conversation,asked.speaker,asked.said,name,bareReplying?undefined:replyingTo):"";
      const tips=smart==="question"&&!searchResults.length?await gameTips(asked.said,conversation.slice(-4).map(l=>l.text).filter(t=>t!==asked.said),recentOwn,(system,user)=>chatReply([{role:"system",content:system},{role:"user",content:user}],within(chatTimeoutMs),false,0,30)):null;
      if(!tips?.ready&&!tips?.facts&&smart&&wikiFirst&&lookItUp&&!isTestRun&&needsWebSearch(said))searchResults=await webSearch(said);
      const checkedFacts=(tips?.facts||"")+times, whose=smart?whoIsWho(conversation,asked.speaker,asked.said)+pickNote(asked.said)+wordsForSomeone(asked.said):"";
      const askSmart=(found="",onText?:(soFar:string)=>void)=>chatReply([{role:"system",content:smart==="joke"?jokePrompt(name,asked.said):answerPrompt(name,(isTestRun?"":store.memoryPromptSection(name,{userId:msg.author.id,speaker,dm:!msg.inGuild(),said:asked.said,people:chatNames}))+worthKnowing(chatText)+checkedFacts+whose+formatSearchContext(searchResults)+found,!checkedFacts&&needsWorking(asked.said),!checkedFacts&&!found&&!fixIt(asked.said,name))},
        {role:"user",content:chatText}],within(chatTimeoutMs),false,smart==="joke"?undefined:tips?.page?0.2:justPicking(asked.said)?1:0.4,undefined,onText);
      const task=!banter&&!chimeIn&&!naming&&!about&&!weirdMessage(said)&&!asksAdvice(said)&&!casualTurn(said,"ok");
      const heat=asksAboutChat(said)?0:task?0.3:undefined;
      // Asked about a friend she has nothing on: no point asking the model to admit it.
      const nothingOn=about&&!about.said.length&&!about.notes.length;
      const earlierLines=ownEarlier.flatMap(c=>c.split("\n"));
      const contextLines=others.map(l=>l.text);
      // Weird messages get the group's own lines on purpose, so there only her earlier replies count.
      // What someone said is also the right answer when they ask about it, or a reason to pick them.
      const shownLines=asksAboutChat(said)?[]:weirdMessage(said)||naming||about?earlierLines:[...earlierLines,...examples.lines,...contextLines];
      // What she was told, without the parts that quote people: those she may repeat.
      const told=textSystemPrompt(name,allowVisual,said,"")+CONVERSATION_NOTE+CHIME_NOTE;
      const recites=(text:string)=>recitesInstructions(text,told);
      const repeats=(text:string)=>allLinesCopied(text,shownLines)||reusedWords(text,overused,said).length>0||emptyComeback(text)||dodgesRequest(text,said)||tagsPeople(text,said)||strayScript(text,said)||hasSlur(text)||recites(text)||cannedOrEcho(text,said)||saysOwnName(text,name)||readsFromFile(text,opinions)||((banter||weirdMessage(said)||chimeIn)&&!seriousMessage(said)&&!asksHerTaste(said)&&soundsRepeated(text,recentOwn,olderOwn)); // facts, sympathy and her favorites may repeat
      // A longer answer starts going out while she's still writing the rest: on a server without a
      // graphics card the last sentence can be ten seconds behind the first.
      const heardSoFar=[...conversation.map(l=>l.text),said,replyingTo?.said].join(" ");
      const tidyPart=(text:string)=>withoutTheLost(stripLeadingAddress(likeTheGroup(dropCanned(cleanChatReply(text)),said),[...chatNames,name]),said);
      const canStart=!chimeIn&&!fromBot&&!vague&&!notes&&!naming&&!about&&!fun&&!herself&&!batch?.overheard&&!allowVisual&&!visionImg&&!opinions.length&&!asksHerTaste(said)&&!asksAboutChat(said)&&
        !wantsVoiceNoteReply(said,incomingVoiceNote)&&(smart?smart==="question"&&!tips?.page:task);
      const remember=(content:string)=>{
        if(!chatThreads.has(msg.channelId)&&chatThreads.size>=32){
          const oldest=chatThreads.keys().next().value;
          if(oldest)chatThreads.delete(oldest);
        }
        chatThreads.set(msg.channelId,{updated:Date.now(),telegram:shared?.telegram,
          messages:[...(shared?.messages||[]),storedTurn,{role:"assistant" as const,content}].slice(-16)});
      };
      let firstRaw="", firstSent="", going:Promise<void>|undefined;
      const sendFirst=async(part:string)=>{
        const text=tidyPart(part);
        if(!text||repeats(text)||/\p{Extended_Pictographic}/u.test(text)||guessesGender(text,heardSoFar))return;
        await settle(batch);
        if(stop?.aborted)return;
        learn();
        if(batch)batch.sent=true;
        firstSent=text;
        await channel.send({content:text,allowedMentions:{parse:[]}});
        botSpoke.set(channel.id,Date.now());
        if("sendTyping" in channel)void channel.sendTyping().catch(()=>{});
      };
      const onText=!canStart?undefined:(soFar:string)=>{
        if(firstRaw)return;
        const part=firstPart(outLoud(soFar),asked.said);
        if(part){firstRaw=part;going=sendFirst(part);going.catch(()=>{});}
      };
      let rawReply=nothingOn?(about.name===speaker?knowsNothingOfYou(recentOwn):noClue(about.name,recentOwn)):vague?vague:
        exact||tips?.ready||(smart==="joke"&&punComeback(asked.said,recentOwn)||(smart?afterThinking(await askSmart("",onText)):""));
      if(!rawReply&&!vague&&!nothingOn)rawReply=await chatReply(prompt(replySys),within(chatTimeoutMs),false,heat,undefined,onText);
      await going;
      if(firstSent){
        const whole=outLoud(rawReply), at=whole.indexOf(firstRaw);
        let rest=at<0?"":tidyPart(whole.slice(at+firstRaw.length));
        if(hasSlur(rest)||recites(rest)||/\[\[/.test(rest))rest="";
        const out=firstSent+(rest?"\n"+rest:"");
        rememberOwn(out);
        remember(out);
        if(rest){await channel.send({content:rest,allowedMentions:{parse:[]}});botSpoke.set(channel.id,Date.now());}
        saveLater(speaker,said,{userId:msg.author.id,dm:!msg.inGuild()});
        return;
      }
      // Whatever isn't on the wiki page came from memory, where her model is often wrong.
      if(tips?.page&&rawReply&&!/\[\[/.test(rawReply))rawReply=await checkedTip(rawReply,tips.page,asked.said,()=>chatReply([{role:"system",content:sayThis(tips.page!,asked.said)},{role:"user",content:asked.said}],within(chatTimeoutMs),false,0.2))||noTip(recentOwn);
      const searchReq=rawReply.match(/^\s*\[\[\s*SEARCH\s*:\s*([^\]]+?)\s*\]\]\s*$/i);
      let answerSys=replySys;
      if(searchReq&&lookItUp&&!isTestRun&&process.env.WEB_SEARCH!=="false"){
        const extraResults=await webSearch(searchReq[1].trim());
        answerSys=replySys+formatSearchContext(extraResults)+NO_MORE_SEARCH;
        rawReply=smart?afterThinking(await askSmart(formatSearchContext(extraResults)+NO_MORE_SEARCH)):"";
        if(!rawReply)rawReply=await chatReply(prompt(answerSys),within(chatTimeoutMs),false,heat);
      }
      rawReply=rawReply.replace(/\[\[\s*SEARCH\s*:[^\]]*\]\]/gi,"").trim();
      // Asking to search again (or nothing at all) left no answer: ask once more for a plain one,
      // so a direct question never ends in silence.
      if(!rawReply&&!chimeIn){
        console.warn("Reply was only a search request; asking for a direct answer.");
        rawReply=(await chatReply(prompt(answerSys+NO_MORE_SEARCH),within(chatTimeoutMs),false,heat))
          .replace(/\[\[\s*SEARCH\s*:[^\]]*\]\]/gi,"").trim();
      }
      const extracted=extractEmbeddedImagine(rawReply);
      // The small chat model sometimes adds image tags to ordinary replies; only render when the user asked for a picture.
      const embedded=extracted&&allowVisual?extracted:null;
      let out=cleanChatReply(extracted?extracted.cleanReply||(embedded?"here u go":"lol"):rawReply);
      // Match the server's learned emoji frequency instead of letting small models spam an emoji on every reply.
      // A short "what's wrong witchu 😭" keeps its 😭: that one is how the group reacts, not decoration.
      const cryReaction=/😭\s*$/u.test(out)&&out.trim().split(/\s+/).length<=6;
      if(!isTestRun&&store.styleEnabled&&!cryReaction&&/\p{Extended_Pictographic}/u.test(out)&&!/emoji/i.test(said)){
        if(Math.random()>Math.max(0.06,store.emojiRate())){
          const noEmoji=out.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu,"").replace(/[ \t]{2,}/g," ").replace(/ +([,.!?])/g,"$1").trim();
          if(noEmoji)out=noEmoji;
        }
      }
      // The model sometimes sends back a line it was shown: its own earlier reply, a style example,
      // or someone's message from the channel context ("yo mb pimp"), or leans on the same word again.
      // Ask once more for something new; if that's a copy too, say nothing rather than parrot.
      // Compare only casual drafts. Never shorten or replace a substantive answer for style.
      const compare=group && !allowVisual && !visionImg && !searchResults.length && !catchupContext &&
        banter && casualTurn(said,out) ? group : undefined;
      const repeated=!vague&&repeats(out);
      // Rephrasing every draft cost a second or three, and what came back was no better about half the time.
      const rerank=compare && compare.ready && (seriousMessage(said)||compare.score(out)<compare.cutoff);
      if(repeated||rerank){
        const avoid=reusedWords(out,overused,said);
        const feedback=repeated?"Write a fresh reply without copying previous messages."+(avoid.length?" Avoid these words this time. "+avoid.join(", "):""):
          "Rephrase your last draft in this group's everyday wording. Keep its meaning, subject and facts. Answer in one natural line. Return only the new message.";
        const retryMessages:Message[]=repeated?
          // Shown her opinion again she'd read it out again, so that retry goes without it.
          prompt((readsFromFile(out,opinions)?baseSys.replace(opinionsPrompt(opinions),""):baseSys)+"\n"+feedback+(angled?casualAngle(said,Math.random(),toHer):"")):
          [...prompt(replySys),{role:"assistant",content:out},{role:"user",content:feedback}];
        const retry=await chatReply(retryMessages,within(repeated?chatTimeoutMs:15000)).catch(()=>"");
        const retryText=cleanChatReply(extractEmbeddedImagine(retry)?.cleanReply??retry);
        if(retryText&&!repeats(retryText)&&!isSkip(retryText)&&
           (repeated || (compare && casualTurn(said,retryText) && styleScore(compare,preferences,said,retryText)>styleScore(compare,preferences,said,out))))out=retryText;
        // Someone who talked to her always gets an answer, even one she's used before.
        else if(allLinesCopied(out,shownLines))out=chimeIn||!allLinesCopied(out,earlierLines)?"":out;
      }
      out=dropCanned(out);
      // Nobody's profile says he or she, so when she guesses, the line is rewritten with "they".
      const heard=[...conversation.map(l=>l.text),said,replyingTo?.said,...profileIds.flatMap(id=>(profiles.get(id)?.notes||[]).map(n=>n.text))].join(" ");
      const neutral=async(text:string)=>{
        if(!msg.inGuild()||chimeIn||!guessesGender(text,heard)||!(naming||fun||canPlayAlong(said)||asksAboutChat(said)||chatNames.slice(1).some(n=>text.toLowerCase().includes(n.toLowerCase()))))return text;
        const they=cleanChatReply(await chatReply([{role:"system",content:THEY_PROMPT},{role:"user",content:text}],within(30_000),false,0).catch(()=>""));
        return they&&!guessesGender(they,heard)&&they.length<text.length*1.5+10?keepName(text,fixThey(they),knownNames):text;
      };
      // Hearing herself talked about, she sometimes answered about some "she".
      // Same when they tag her but call her "her" ("claude lobotomized her asa").
      if((batch?.overheard||herself)&&SHE.test(out)){
        const me=cleanChatReply(await chatReply([{role:"system",content:FIRST_PERSON_PROMPT},{role:"user",content:out}],within(30_000),false,0).catch(()=>""));
        out=me&&!SHE.test(me)&&me.length<out.length*1.5+10?me:asMyself(out);
      }
      // "he still hasn't replied to your message", when there was no message.
      if(!smart&&!exact&&!fun&&!vague&&!notes&&!asksAboutChat(said)&&madeUpMessage(out,heard)){
        const again=chimeIn?"":cleanChatReply(await chatReply(prompt(baseSys+"\nYour last try talked about a message nobody sent. Only what's in the chat happened: no messages, replies or quotes of anyone."),within(chatTimeoutMs)).catch(()=>""));
        out=again&&!madeUpMessage(again,heard)?again:chimeIn?"":friendMentioned(said,knownNames)?noClue(friendMentioned(said,knownNames)!,recentOwn):noFun(recentOwn);
      }
      out=await neutral(out);
      // Picking a friend is where she made things up, so that answer gets checked against what's
      // known. A second bad one becomes just the name.
      if(naming&&people.length&&!chimeIn){
        const names=people.map(p=>p.name), question=bareReplying?.said||said;
        const finish=(text:string)=>isOnlyName(text,names)?nameOnly(text,names):text;
        out=dropAskerName(out,speaker,names);
        if(inventedReason(out,people,question)){
          const again=await neutral(dropAskerName(cleanChatReply(await chatReply(prompt(baseSys+"\nYour last try made something up. Use only what's listed for the person, or give no reason."),within(chatTimeoutMs)).catch(()=>"")),speaker,names));
          out=again&&!inventedReason(again,people,question)?again:nameOnly(again||out,names);
        }
        out=finish(out);
      }
      if(about&&!nothingOn&&inventedReason(out,[about],said)){
        const again=await neutral(cleanChatReply(await chatReply(prompt(baseSys+"\nYour last try made something up about them. Say only what's listed, or that you don't know."),within(chatTimeoutMs),false,0.3).catch(()=>"")));
        out=again&&!inventedReason(again,[about],said)?again:about.name===speaker?knowsNothingOfYou(recentOwn):noClue(about.name,recentOwn);
      }
      // Made-up fun about a friend sometimes rambled, or quoted something nobody ever said.
      if(fun){
        const max=/\bbio\b|\bprofile\b|\bvillain\b|\barc\b/i.test(said)?30:22;
        let kept=tidyFun(out,heard,max);
        for(let i=0;!kept&&i<2;i++)kept=tidyFun(await neutral(cleanChatReply(await chatReply(prompt(baseSys+funNote()+" Nothing anyone says, no food."),within(chatTimeoutMs)).catch(()=>""))),heard,max);
        out=kept||noFun(recentOwn);
      }
      if(notes&&!vague)out=await factChecked(out,notes,said,async()=>cleanChatReply(await chatReply(prompt(baseSys+"\nYour last try said something the notes don't. Name one change, only what they say about it."),within(chatTimeoutMs),false,0.2)));
      await settle(batch);
      if(stop?.aborted)return; // they added something: start over with it
      learn();
      out=likeTheGroup(out,said);
      const draft=out;
      const ownRepeat=!chimeIn&&allLinesCopied(out,earlierLines);
      if(!ownRepeat)out=stripCopiedLines(out,shownLines);
      out=stripLeadingAddress(out,naming?[name]:[...chatNames,name]);
      if(weirdMessage(said)&&!chimeIn){
        out=out.replace(/^@\S+\s+(?=\S)/,""); // never points at anyone here
        out=tidyWeird(out,said,[...new Set([...chatNames,...knownNames])],canPlayAlong(said)?14:12)||weirdComeback(recentOwn);
      }
      // Cleaning can leave nothing behind, but someone who talked to her always gets an answer.
      if(!out&&!chimeIn)out=draft||cleanChatReply(rawReply)||"lol";
      // Nothing below changes the text anymore, so this is the last word on it.
      if(out)out=withoutTheLost(out,said);
      if(hasSlur(out)||recites(out))out=chimeIn?"":insteadOfSlur();
      if(!out||(chimeIn&&isSkip(out))){
        if(!chimeIn)console.warn("Dropped an empty or copied reply to:",said.slice(0,120));
        return;
      }

      // Still time to take it back: "wait not you asa" can come while she's typing.
      if(!embedded){
        const pause=typingDelayMs(splitIntoBursts(out)[0]||out,Date.now()-msg.createdTimestamp);
        if(pause>0)await delay(pause,undefined,{signal:stop}).catch(()=>{});
        if(stop?.aborted)return;
      }
      if(batch)batch.sent=true;
      rememberOwn(out);

      const files:AttachmentBuilder[]=[];
      let sentPicture=false;
      if(embedded){
        // The model decided to make a picture mid-conversation: render it for real. Caption text
        // goes on it only when they asked for a meme or for words on it.
        const wantsCaption=/\bmeme\b|\bsaying\b|\bthat\s+says\b|\bcaption/i.test(said);
        const png=await generateComfyImage({prompt:embedded.scene,memeTop:wantsCaption?embedded.memeTop:"",memeBottom:wantsCaption?embedded.memeBottom:""}).catch(err=>{
          console.error("Embedded image render failed:",(err as Error).message);return null;
        });
        if(png){files.push(new AttachmentBuilder(png,{name:"asa-imagine.png"}));sentPicture=true;}
      }
      remember(sentPicture?`[sent a picture: ${embedded!.scene}]`:out);
      if(wantsVoiceNoteReply(said,incomingVoiceNote)){
        const spoken=cleanSpeech(out).slice(0,460);
        if(spoken){
          const pcm=await synthesize(spokenText(spoken,name),process.env.VOICE||"asa",AbortSignal.timeout(35000)).catch(()=>null);
          if(pcm&&pcm.length>0)files.push(new AttachmentBuilder(pcm24kToWav(pcm),{name:"asa-voice.wav"}));
        }
      }

      // A picture goes out on its own, without the text above it. Text goes out like a person
      // types it: a short "typing..." pause, split into up to 3 messages at its line breaks.
      if(sentPicture){notePicture((await channel.send({files,allowedMentions:{parse:[]}})).id,embedded!.scene);botSpoke.set(channel.id,Date.now());}
      else{
        const bursts=splitIntoBursts(out);
        for(let b=0;b<bursts.length;b++){
          const wait=typingDelayMs(bursts[b],b===0?Date.now()-msg.createdTimestamp:0,b>0);
          if(wait>0){
            if("sendTyping" in channel)void channel.sendTyping().catch(()=>{});
            await delay(wait);
          }
          await channel.send({content:bursts[b],files:b===bursts.length-1?files:[],allowedMentions:{parse:[]}});
          botSpoke.set(channel.id,Date.now());
        }
      }

      if(!isTestRun&&!fromBot&&msg.inGuild()&&!opinions.length&&favoriteAsked(said))persona.decide(said,out);
      if(!fromBot)saveLater(speaker,said,{userId:msg.author.id,dm:!msg.inGuild()});
    }catch(err){
      if(stop?.aborted&&!batch?.sent)return;
      if(batch)batch.sent=true;
      console.error("Chat reply failed:",(err as Error).message);
      // The details are in the log; nobody in the chat needs a stack of code.
      const content=err instanceof ImageRefusedError?REFUSE_LINE:err instanceof ImageCooldownError?COOLDOWN_LINE:
        /timeout|abort/i.test((err as Error).name+(err as Error).message)?"that took me way too long, ask me again":"my brain lagged, say that again in a sec";
      if(!chimeIn)await channel.send({content,allowedMentions:{parse:[]}})
        .catch(()=>{});
    }
  }).finally(()=>{
    chatPending--;
    if(typing)clearInterval(typing);
  });
  chatChain=inTurn(job);
  await job;
}
/** The next message after hers, soon after, that questions what she said ("so is that a yes or no"). */
async function followsUpHerLastMessage(msg:DiscordMessage,botId:string):Promise<boolean>{
  if(!followsUpBot({text:msg.content||"",prevIsBot:true,msSincePrev:0}))return false;
  const prev=(await msg.channel.messages.fetch({limit:1,before:msg.id}).catch(()=>null))?.first();
  return !!prev&&followsUpBot({text:msg.content||"",prevIsBot:prev.author.id===botId,msSincePrev:msg.createdTimestamp-prev.createdTimestamp});
}
/**
 * For a message that is only a tag: what this person said since her last message (last 3 minutes),
 * or a note to weigh in on the conversation. null when those lines already reach her on their own
 * (they tagged or replied to her, or followed up on her answer), so she doesn't answer twice.
 */
async function bareTagQuestion(msg:DiscordMessage,botId:string):Promise<{said:string;replyingTo?:{speaker:string;said:string}}|null>{
  const recent=await msg.channel.messages.fetch({limit:12,before:msg.id}).catch(()=>null);
  const since:DiscordMessage[]=[];let hers:DiscordMessage|undefined;
  for(const m of recent?.values()||[]){ // newest first
    if(msg.createdTimestamp-m.createdTimestamp>180_000)break;
    if(m.author.id===botId){hers=m;break}
    since.unshift(m);
  }
  const theirs=since.filter(m=>m.author.id===msg.author.id&&m.content);
  const reachesHer=(m:DiscordMessage)=>m.mentions.has(botId,{ignoreEveryone:true,ignoreRoles:true})||m.mentions.repliedUser?.id===botId||
    (m===since[0]&&!!hers&&followsUpBot({text:m.content,prevIsBot:true,msSincePrev:m.createdTimestamp-hers.createdTimestamp}));
  const open=theirs.filter(m=>!reachesHer(m));
  if(theirs.length&&!open.length)return null;
  if(open.length)return {said:open.map(m=>stripBotMention(m.content,botId)).join("\n").slice(0,700)};
  // Nothing of their own: they're tagging her in on what someone else just said or asked.
  const others=since.filter(m=>m.author.id!==msg.author.id&&!m.author.bot&&m.content.trim());
  const target=pickOpenQuestion(others.map(m=>m.content))??-1;
  const m=target>=0?others[target]:undefined;
  if(m){
    const speaker=(m.member?.displayName||m.author.globalName||m.author.username).slice(0,64);
    return {said:`(tagged you so you'd answer ${speaker})`,replyingTo:{speaker,said:stripBotMention(m.content,botId).slice(0,400)}};
  }
  return {said:"(just tagged you with no message: say something about what everyone's talking about right now)"};
}
const NO_MORE_SEARCH="\nYou already looked this up: the web results above are all you get. Answer now in plain text and never write [[SEARCH: ...]] again.";
// The free image service only allows one picture every 45 seconds; say so like a person would.
const COOLDOWN_LINE="image gen's on cooldown rn, try again in a minute";
const REFUSE_LINE="nah i'm not drawing that 😭";
client.on(Events.MessageCreate,msg=>{void handleChatMessage(msg)});
// Keep the saved chat history in step with Discord: deleted messages are forgotten, edits re-saved.
client.on(Events.MessageDelete,msg=>{corpus.remove(msg.id);reactionLog.remove(msg.id)});
client.on(Events.MessageBulkDelete,msgs=>{for(const id of msgs.keys()){corpus.remove(id);reactionLog.remove(id)}});
client.on(Events.MessageUpdate,(_old,next)=>{if(next.content)corpus.update(next.id,next.content,name)});
// Learn which emoji people react with, live. Asa's own reactions don't count.
client.on(Events.MessageReactionAdd,(reaction,user)=>{
  const key=emojiKey(reaction.emoji);
  if(key&&user.id!==client.user?.id&&!user.bot)corpus.bumpReaction(reaction.message.id,key,1);
  void logReactions(reaction.message);
  if(user.id!==client.user?.id&&!user.bot)void maybeJoinReaction(reaction.message).catch(err=>console.error("Reaction join failed:",(err as Error).message));
});
client.on(Events.MessageReactionRemove,(reaction,user)=>{
  const key=emojiKey(reaction.emoji);
  if(key&&user.id!==client.user?.id&&!user.bot)corpus.bumpReaction(reaction.message.id,key,-1);
  void logReactions(reaction.message);
});
/** Keep the recap's reaction log current, for every kind of message (pictures too). */
async function logReactions(message:DiscordMessage|import("discord.js").PartialMessage){
  if(message.guildId!==guildId)return;
  const m=message.partial?await message.fetch().catch(()=>null):message;
  if(m)reactionLog.record(m as unknown as ReactableMessage,id=>corpus.isOptedOut(id));
}
// Sometimes react the way the group does: only when similar past messages clearly got that
// emoji (corpus.suggestReaction), at REACTION_RATE odds, at most once per channel every 90s.
const reactCooldown=new Map<string,number>();
async function maybeReact(msg:DiscordMessage){
  const rate=Number(process.env.REACTION_RATE??"0.25");
  if(!messageContentEnabled||isTestRun||!(rate>0)||!msg.content||!client.user)return;
  if(Date.now()-(reactCooldown.get(msg.channelId)||0)<90_000)return;
  const emoji=corpus.suggestReaction(stripBotMention(msg.content,client.user.id));
  if(!emoji||Math.random()>=rate)return;
  reactCooldown.set(msg.channelId,Date.now());
  reactionDecided.add(msg.id);
  await delay(1500+Math.random()*4000);
  await msg.react(emoji).catch(()=>{});
}

// When people react to something, she might join in like a friend would: the same emoji, a
// different one that fits better, or nothing if it doesn't land for her. Never on her own
// messages, once per message, and not more than every 45 seconds per channel.
const reactionDecided=new Set<string>();
const joinCooldown=new Map<string,number>();
async function maybeJoinReaction(message:DiscordMessage|import("discord.js").PartialMessage){
  const rate=Number(process.env.REACTION_JOIN_RATE??"0.6");
  if(isTestRun||!(rate>0)||!client.user||message.guildId!==guildId||reactionDecided.has(message.id))return;
  const msg=message.partial?await message.fetch().catch(()=>null):message;
  if(!msg||msg.author.id===client.user.id||msg.author.bot||msg.system)return;
  if(Date.now()-msg.createdTimestamp>30*60_000)return;
  const present=[...msg.reactions.cache.values()];
  if(present.some(r=>r.me))return; // she already reacted
  const reactors=present.reduce((n,r)=>n+(r.count||0),0);
  if(Math.random()>=joinReactionChance(reactors,rate))return; // maybe next time someone reacts
  if(Date.now()-(joinCooldown.get(msg.channelId)||0)<45_000)return;
  joinCooldown.set(msg.channelId,Date.now());
  reactionDecided.add(msg.id);
  if(reactionDecided.size>2000)reactionDecided.delete(reactionDecided.values().next().value!);
  await delay(2500+Math.random()*7500); // read it like a person, not instantly
  const emoji=await chooseReaction(msg);
  if(emoji)await msg.react(emoji).catch(()=>{});
}
/** Ask the model which emoji she'd add, from the ones already there and the group's favorites. */
async function chooseReaction(msg:DiscordMessage):Promise<string|null>{
  const guild=msg.guild!;
  const current=[...msg.reactions.cache.values()].filter(r=>r.count).map(r=>({emoji:r.emoji.toString(),count:r.count||0}));
  if(!current.length)return null;
  // The group's most-used reactions are her other choices (custom ones only if this server has them).
  const favorites=new Map<string,number>();
  for(const m of reactionLog.all())for(const [k,n] of Object.entries(m.reactions))favorites.set(k,(favorites.get(k)||0)+n);
  const palette=[...favorites.entries()].sort((a,b)=>b[1]-a[1]).map(([k])=>/^\d+$/.test(k)?guild.emojis.cache.get(k)?.toString():k)
    .filter((e):e is string=>!!e).slice(0,10);
  const options=[...new Set([...current.map(c=>c.emoji),...palette,"😭","💀","😂","🔥","👍"])].slice(0,14);
  const text=stripBotMention(msg.content||"",client.user!.id).slice(0,300);
  // A picture with no words: nothing to read, so mostly go with the crowd.
  if(!text)return Math.random()<0.7?current.sort((a,b)=>b.count-a.count)[0].emoji:null;
  const author=(msg.member?.displayName||msg.author.username).slice(0,48);
  const sys=`You are ${name}, a friend in a Discord group chat. People reacted to a message. Decide your own reaction like a real friend would: `+
    "if it's funny or you agree or like it, add the same emoji they used or a different one that fits it better; if it doesn't land for you, react with nothing. "+
    `Reply with exactly one emoji from this list, or the word none: ${options.join(" ")}`;
  const answer=await chatReply([{role:"system",content:sys},{role:"user",content:JSON.stringify({author,message:text,reactions:current.map(c=>`${c.emoji} x${c.count}`).join(", ")})}],
    AbortSignal.timeout(60_000)).catch(()=>"");
  return parseReactionChoice(answer,options);
}
client.on(Events.InteractionCreate,async i=>{
  if(i.isButton()&&i.customId.startsWith("ws:")){void whoSaidGuess(i).catch(err=>console.error("Who said it guess failed:",(err as Error).message));return}
  if(!i.isChatInputCommand())return;
  try{await handle(i)}catch(err){
    console.error("Command error:",(err as Error).message);
    const content=err instanceof ImageRefusedError?REFUSE_LINE:err instanceof ImageCooldownError?COOLDOWN_LINE:(err as Error).message;
    if(i.deferred||i.replied)await i.followUp({content,flags:MessageFlags.Ephemeral}).catch(()=>{});
    else await i.reply({content,flags:MessageFlags.Ephemeral}).catch(()=>{});
  }
});
async function autoScanGuildStyle(guild:import("discord.js").Guild){
  if(!messageContentEnabled||isTestRun)return;
  const me=guild.members.me||await guild.members.fetchMe().catch(()=>null);
  if(!me)return;
  const textChannels=[...guild.channels.cache.values()]
    .filter(ch=>ch.type===ChannelType.GuildText&&ch.permissionsFor(me)?.has(["ViewChannel","ReadMessageHistory"]))
    .slice(0,6);
  let totalRead=0, totalLearned=0, totalCorpus=0, scannedChannels=0;
  const needCorpus=corpus.size<150;
  for(const ch of textChannels){
    if(!("messages" in ch))continue;
    if(needCorpus){
      const bf=await backfillChannel(ch as unknown as FetchableChannel,corpus,{botName:name,botId:guild.client.user.id,maxMessages:300}).catch(()=>({added:0}));
      totalCorpus+=bf.added;
    }
    const fetched=await ch.messages.fetch({limit:75}).catch(()=>null);
    if(!fetched)continue;
    const lines:string[]=[];
    for(const m of fetched.values()){
      if(m.author.bot||m.system||!m.content||m.webhookId||corpus.isOptedOut(m.author.id))continue;
      lines.push(stripBotMention(m.content,guild.client.user.id));
    }
    if(lines.length){
      scannedChannels++;
      totalRead+=lines.length;
      totalLearned+=store.ingestBatch(lines.reverse(),"text",name);
    }
  }
  if(totalRead>0||totalCorpus>0){
    console.log(`Style auto-scan: read ${totalRead} messages across ${scannedChannels} channel(s), learned ${totalLearned} style samples, indexed ${totalCorpus} corpus lines.`);
  }
}
// ---- Shared helpers for Wrapped, Who said it?, the server butler and Telegram ----

const memberNames=new Map<string,{name:string;at:number}>();
/** Display names for user ids (cached 10 min). Fetched one by one, which needs no privileged intent. */
async function namesFor(guild:Guild,ids:string[]):Promise<Map<string,string|null>>{
  const out=new Map<string,string|null>();
  await Promise.all([...new Set(ids)].map(async id=>{
    const hit=memberNames.get(id);
    if(hit&&Date.now()-hit.at<600_000){out.set(id,hit.name||null);return}
    const m=await guild.members.fetch(id).catch(()=>null);
    memberNames.set(id,{name:m?.displayName||"",at:Date.now()});
    out.set(id,m?.displayName||null);
  }));
  return out;
}
/** Only channels everyone can read: lines from private channels never get quoted elsewhere. */
function publicChannel(guild:Guild,channelId:string):boolean{
  const ch=guild.channels.cache.get(channelId);
  if(!ch||!("permissionsFor" in ch))return false;
  return !!ch.permissionsFor(guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel);
}

// ---- Asa Wrapped ----

async function wrappedRoasts(awards:Award[],nameOf:(id:string)=>string):Promise<Record<string,string>>{
  if(!awards.length||isTestRun)return {};
  const list=awards.map(a=>`${a.title}: ${nameOf(a.userId)} (${a.detail})`).join("\n");
  const raw=await chatReply([
    {role:"system",content:textSystemPrompt(name,false)+"\nYou're handing out joke awards in the group chat recap. For each award line, write one short lowercase roast (under 12 words) of the winner, in the group's voice. Reply with exactly one line per award, formatted `award title: roast`, nothing else."},
    {role:"user",content:list}],AbortSignal.timeout(chatTimeoutMs)).catch(()=>"");
  const roasts:Record<string,string>={};
  for(const line of raw.split("\n")){
    const a=awards.find(x=>line.toLowerCase().replace(/[*_]/g,"").trim().startsWith(x.title.toLowerCase()+":"));
    const text=a?cleanChatReply(line.slice(line.indexOf(":")+1)).replace(/\n/g," ").trim():"";
    if(a&&text&&!sexualImageRequest(text)&&!hasSlur(text))roasts[a.title]=text.slice(0,120);
  }
  return roasts;
}
async function buildWrapped(guild:Guild,period:Period):Promise<{content:string;files:AttachmentBuilder[]}>{
  const stats=computeWrapped(corpus.allMessages(),period,{excludeIds:[client.user!.id],isPublic:id=>publicChannel(guild,id),reacted:reactionLog.all()});
  const ids=[...stats.topPeople.slice(0,5).map(p=>p.userId),...stats.signatureWords.slice(0,6).map(w=>w.userId),
    ...stats.awards.map(a=>a.userId),...(stats.mostReacted?[stats.mostReacted.entry.authorId]:[])];
  const names=await namesFor(guild,ids);
  const nameOf=(id:string)=>names.get(id)||"someone who left";
  const roasts=stats.messages>=20?await wrappedRoasts(stats.awards,nameOf):{};
  const content=formatWrapped(stats,nameOf,{guildId:guild.id,botName:name,roasts});
  // A winning picture gets shown again (Discord file links expire, so fetch it fresh).
  const files:AttachmentBuilder[]=[];
  const top=stats.messages>=20?stats.mostReacted?.entry:undefined;
  if(top?.media){
    const ch=await guild.channels.fetch(top.channelId).catch(()=>null);
    const m=ch?.isTextBased()?await ch.messages.fetch(top.id).catch(()=>null):null;
    const pic=m?[...m.attachments.values()].find(a=>isImageAttachment(a.contentType,a.name)&&a.size<8_000_000):undefined;
    if(pic)files.push(new AttachmentBuilder(pic.url,{name:pic.name||"most-reacted.png"}));
  }
  return {content,files};
}
async function wrappedCommand(i:ChatInputCommandInteraction){
  const choice=i.options.getString("period",true);
  const now=new Date();
  let period:Period;
  if(choice==="last-month")period=monthPeriod(now,-1);
  else if(choice==="this-month")period=monthPeriod(now,0);
  else if(choice==="this-year")period={...yearPeriod(now.getFullYear()),label:`${now.getFullYear()} so far`};
  else{
    const year=i.options.getInteger("year",false);
    if(!year)return i.reply({content:"pick a year too, like `/wrapped period:A past year year:2025`",flags:MessageFlags.Ephemeral});
    period=yearPeriod(year);
  }
  await i.deferReply();
  const recap=await buildWrapped(i.guild!,period);
  await i.editReply({...recap,allowedMentions:{parse:[]}});
}
function startWrappedSchedule(guild:Guild){
  const channelId=process.env.WRAPPED_CHANNEL_ID;
  if(!channelId)return;
  const tick=async()=>{
    const state=loadWrappedState();
    for(const period of dueRecaps(new Date(),state.posted)){
      const ch=await guild.channels.fetch(channelId).catch(()=>null);
      if(!ch||!ch.isTextBased())return console.warn("WRAPPED_CHANNEL_ID isn't a text channel Asa can see.");
      await ch.send({...await buildWrapped(guild,period),allowedMentions:{parse:[]}});
      state.posted.push(period.key);
      saveWrappedState(state);
      console.log("Posted Asa Wrapped for "+period.label);
    }
  };
  setInterval(()=>void tick().catch(err=>console.error("Wrapped post failed:",(err as Error).message)),3_600_000);
  void tick().catch(err=>console.error("Wrapped post failed:",(err as Error).message));
}

// ---- Reminders, birthdays and patch alerts ----

/** Members she knows of, by id. */
function memberIds():Map<string,string>{
  return new Map((client.guilds.cache.get(guildId!)?.members.cache.filter(m=>!m.user.bot).map(m=>[m.id,m.displayName] as [string,string]))||[]);
}
const managesServer=(i:ChatInputCommandInteraction)=>!!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
async function birthdayCommand(i:ChatInputCommandInteraction){
  const say=(content:string)=>i.reply({content,flags:MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
  const action=i.options.getString("action",true);
  if(action==="set"){
    const month=i.options.getInteger("month",false), day=i.options.getInteger("day",false);
    if(!month||!day)return say("pick a month and a day too, like `/birthday action:Set mine month:3 day:14`");
    if(day>new Date(2024,month,0).getDate())return say("that day doesn't exist");
    planner.setBirthday(i.user.id,month,day,i.channelId);
    return say(`got it, ${dateName(month,day)}. ill post something in ${planner.birthdayChannel?`<#${planner.birthdayChannel}>`:"here"} that day`);
  }
  if(action==="remove")return say(planner.removeBirthday(i.user.id)?"ok, forgot it":"i dont have ur birthday");
  if(action==="channel"){
    if(!managesServer(i))return say("only people with Manage Server can pick the channel");
    planner.birthdayChannel=i.channelId;
    return say("birthdays go in here now");
  }
  const found=await namesFor(i.guild!,planner.birthdayPeople()), names=new Map([...found].filter((e):e is [string,string]=>!!e[1]));
  return say(planner.birthdayList(names,new Date())||"nobody's told me their birthday yet");
}
async function patchesCommand(i:ChatInputCommandInteraction){
  if(!managesServer(i))return i.reply({content:"only people with Manage Server can change patch alerts",flags:MessageFlags.Ephemeral});
  const action=i.options.getString("action",true), game=(i.options.getString("game",false)||"").trim();
  await i.deferReply({flags:MessageFlags.Ephemeral});
  if((action==="add"||action==="remove")&&!game)return void await i.editReply("which game? put its name in `game`");
  const line=action==="add"?await patchAlerts.add(game):action==="remove"?patchAlerts.remove(game):action==="here"?patchAlerts.turnOn(i.channelId):action==="off"?patchAlerts.turnOff():patchAlerts.status();
  await i.editReply({content:line,allowedMentions:{parse:[]}});
}
function startPlanner(guild:Guild){
  void namesFor(guild,planner.birthdayPeople()); // so "when's juno's birthday" finds them after a restart
  const textChannel=async(id:string)=>{const ch=await guild.channels.fetch(id).catch(()=>null);return ch?.isTextBased()?ch:null};
  const every=(ms:number,what:string,tick:()=>Promise<void>)=>{
    const run=()=>void tick().catch(err=>console.error(what+" failed:",(err as Error).message));
    setInterval(run,ms);run();
  };
  every(15_000,"Reminders",()=>planner.sendDue(async(r,text)=>{
    if(r.place.kind==="telegram"&&telegram)return telegram.send(r.place.chatId,text(""));
    const ch=r.place.kind==="server"?await textChannel(r.place.channelId):null;
    // Someone who left the server isn't pinged in it, least of all every day.
    if(r.place.kind==="server"&&await guild.members.fetch(r.userId).then(()=>false,err=>(err as {code?:number}).code===10007))return "gone";
    if(ch)return void await ch.send({content:text(r.forAll?`yo everyone (<@${r.userId}>)`:`<@${r.userId}>`),allowedMentions:{users:[r.userId]}});
    await (await client.users.fetch(r.userId)).send({content:text(""),allowedMentions:{parse:[]}});
  }));
  every(300_000,"Birthdays",async()=>{
    const now=new Date();
    for(const {userId,channelId} of planner.birthdaysDue(now)){
      const ch=await textChannel(channelId);
      if(!ch||!await guild.members.fetch(userId).catch(()=>null))continue;
      await ch.send({content:birthdayWish(userId),allowedMentions:{users:[userId]}});
      planner.birthdayPosted(userId,now);
    }
  });
  every(3_600_000,"Patch alerts",()=>patchAlerts.check(async notes=>{
    const ch=await textChannel(patchAlerts.channelId!);
    if(!ch)throw Error("the patch alert channel is gone");
    const take=await patchTake(notes,name,messages=>chatReply(messages,AbortSignal.timeout(chatTimeoutMs),false,0.3));
    await ch.send({content:`**${notes.game}** just got a patch: ${notes.title}\n${take?take+"\n":""}${notes.url||""}`.trim(),allowedMentions:{parse:[]}});
  }));
}

// ---- Who said it? ----

const WHO_SAID_MS=30_000;
const whoSaidRounds=new Map<string,{id:string;authorId:string;choices:string[];guesses:Map<string,string>}>();
async function whoSaidCommand(i:ChatInputCommandInteraction){
  const guild=i.guild!;
  const board=loadScores();
  if(i.options.getString("action",false)==="leaderboard"){
    const names=await namesFor(guild,Object.keys(board.points));
    return i.reply({content:leaderboard(board,id=>names.get(id)||"someone who left"),allowedMentions:{parse:[]}});
  }
  if(whoSaidRounds.has(i.channelId))return i.reply({content:"a round's already going in here",flags:MessageFlags.Ephemeral});
  await i.deferReply();
  const entries=corpus.allMessages().filter(e=>e.authorId!==client.user!.id);
  const counts=new Map<string,number>();
  for(const e of entries)counts.set(e.authorId,(counts.get(e.authorId)||0)+1);
  const names=await namesFor(guild,[...counts.entries()].filter(([,n])=>n>=10).map(([id])=>id));
  const round=pickRound(entries,{isMember:id=>!!names.get(id),isPublic:id=>publicChannel(guild,id),recent:new Set(board.recent)});
  if(!round)return void i.editReply("not enough saved chat to play yet. run `/style action:History all` first");
  const id=Date.now().toString(36);
  const state={id,authorId:round.quote.authorId,choices:round.choices,guesses:new Map<string,string>()};
  whoSaidRounds.set(i.channelId,state);
  const row=new ActionRowBuilder<ButtonBuilder>().addComponents(round.choices.map((uid,n)=>
    new ButtonBuilder().setCustomId(`ws:${id}:${n}`).setLabel((names.get(uid)||"?").slice(0,80)).setStyle(ButtonStyle.Secondary)));
  const ends=Math.floor((Date.now()+WHO_SAID_MS)/1000);
  const quote=`**who said it?** 🤔\n> ${round.quote.text}\nguess before <t:${ends}:R>`;
  await i.editReply({content:quote,components:[row],allowedMentions:{parse:[]}});
  setTimeout(()=>void(async()=>{
    whoSaidRounds.delete(i.channelId);
    const guesses=[...state.guesses.entries()].map(([userId,choice])=>({userId,choice}));
    const points=scoreRound(state.authorId,guesses);
    const fresh=loadScores();
    for(const [uid,p] of points)fresh.points[uid]=(fresh.points[uid]||0)+p;
    fresh.rounds++;
    fresh.recent.push(round.quote.id);
    saveScores(fresh);
    const winners=await namesFor(guild,[...points.keys()]);
    const when=`<t:${Math.floor(round.quote.ts/1000)}:D>`;
    const result=points.size?"got it: "+[...points.entries()].map(([uid,p])=>`${winners.get(uid)||"?"} (+${p})`).join(", "):
      guesses.length?"nobody got it 💀":"nobody even guessed 💀";
    await i.editReply({content:`**who said it?**\n> ${round.quote.text}\nit was **${names.get(state.authorId)||"?"}** (${when})\n${result}`,components:[],allowedMentions:{parse:[]}});
  })().catch(err=>console.error("Who said it round failed:",(err as Error).message)),WHO_SAID_MS);
}
async function whoSaidGuess(i:ButtonInteraction){
  const [,id,idx]=i.customId.split(":");
  const state=whoSaidRounds.get(i.channelId);
  if(!state||state.id!==id)return i.reply({content:"that round's over",flags:MessageFlags.Ephemeral});
  if(i.user.id===state.authorId)return i.reply({content:"you can't guess your own line lol",flags:MessageFlags.Ephemeral});
  if(state.guesses.has(i.user.id))return i.reply({content:"you already locked in",flags:MessageFlags.Ephemeral});
  state.guesses.set(i.user.id,state.choices[Number(idx)]);
  return i.reply({content:"locked in",flags:MessageFlags.Ephemeral});
}

// ---- Server butler ----

const butler=butlerConfig();
let lastSnapshot:Snapshot|undefined;
/** People allowed to see server status: BUTLER_USER_IDS, or the Discord server's owner. */
function butlerAllowed(userId:string):boolean{
  const ids=(process.env.BUTLER_USER_IDS||"").split(/[,\s]+/).filter(Boolean);
  if(ids.length)return ids.includes(userId);
  return client.guilds.cache.get(guildId!)?.ownerId===userId;
}
async function serverContextFor(said:string,userId:string):Promise<string>{
  if(!butler.enabled||!butlerAllowed(userId)||!asksAboutServer(said,lastSnapshot?.serverName))return "";
  const snap=await takeSnapshot(butler,/\b(?:ram|memory|eating|using|usage|hog\w*)\b/i.test(said)).catch(()=>null);
  if(!snap)return "";
  return `\nLive status of ${snap.serverName}, the home server you run on (they're asking about it; answer from this, plainly, in your own voice):\n${describeSnapshot(snap)}`;
}
async function serverCommand(i:ChatInputCommandInteraction){
  if(!butlerAllowed(i.user.id))return i.reply({content:"that's for the server owner",flags:MessageFlags.Ephemeral});
  if(!butler.enabled)return i.reply({content:"I can't see the server yet. Mount Unraid's /var/local/emhttp and /var/run/docker.sock read-only (see UNRAID.md).",flags:MessageFlags.Ephemeral});
  await i.deferReply({flags:MessageFlags.Ephemeral});
  const snap=await takeSnapshot(butler,true);
  await i.editReply("```\n"+describeSnapshot(snap).slice(0,1900)+"\n```");
}
function startButler(guild:Guild){
  if(!butler.enabled)return;
  const memory=newAlertMemory();
  const tick=async()=>{
    const snap=await takeSnapshot(butler);
    const alerts=diffAlerts(lastSnapshot,snap,butler,memory);
    lastSnapshot=snap;
    if(!alerts.length)return;
    // Alerts are only useful to whoever runs the server, so they go to their DMs, never a channel.
    const text=`**${snap.serverName}**\n`+alerts.join("\n");
    const ids=(process.env.BUTLER_USER_IDS||guild.ownerId).split(/[,\s]+/).filter(Boolean);
    for(const id of ids){
      const user=await client.users.fetch(id).catch(()=>null);
      await user?.send(text).catch(()=>console.warn("Couldn't DM a server alert to "+id));
    }
  };
  console.log(`Server butler watching (${butler.stateDir?"Unraid state":"no Unraid state"}, ${butler.socket?"Docker":"no Docker"}).`);
  setInterval(()=>void tick().catch(err=>console.error("Server check failed:",(err as Error).message)),butler.intervalMs);
  void tick().catch(err=>console.error("Server check failed:",(err as Error).message));
}

/** One go at her model, for the short questions code asks it. */
const askOnce=(signal:AbortSignal):AskOnce=>(system,user,heat,max,onText)=>chatReply([{role:"system",content:system},{role:"user",content:user}],signal,false,heat,max,onText);
const askLive=(signal:AbortSignal):AskLive=>(system,user,heat)=>stream([{role:"system",content:system},{role:"user",content:user}],signal,heat,200);
/** Who said what, out of a kept thread. One turn can hold several people's lines. */
const saidLines=(thread:{role:string;content:string}[],speaker:string)=>thread.flatMap(l=>l.role==="assistant"?[{speaker:name,text:l.content,own:true}]:
  l.content.split("\n").map(line=>{try{const v=JSON.parse(line);return {speaker:String(v.speaker||speaker),text:String(v.said??""),own:false}}catch{return {speaker,text:line,own:false}}}));

// ---- Telegram ----

async function telegramReply(m:TelegramIncoming):Promise<TelegramReply>{
  const guild=client.guilds.cache.get(guildId!);
  const member=guild?await guild.members.fetch(m.discordUserId).catch(()=>null):null;
  const speaker=(member?.displayName||"them").slice(0,64);
  // Same thread as their Discord DMs, so a conversation carries over between the two.
  const dm=await (await client.users.fetch(m.discordUserId)).createDM();
  const key=dm.id;
  if(m.text&&asksForVisual(m.text)&&sexualImageRequest(m.text))return {text:REFUSE_LINE};
  const run=chatChain.then(async():Promise<TelegramReply>=>{
    // Voice notes become text and pictures become a description, the same way as on Discord.
    let said=m.text;
    if(m.voiceUrl){
      const pcm=await decodeAudioUrlTo16kPcm(m.voiceUrl,"voice.ogg");
      const transcript=pcm?await transcribe(pcm,AbortSignal.timeout(35000)).catch(()=>""):"";
      if(transcript)said=said?`${said} (voice note: "${transcript}")`:transcript;
      else if(!said&&!m.photoUrl)return {text:"couldn't make out that voice note, try again"};
    }
    const photo=m.photoUrl?await fetchImageAsBase64(m.photoUrl):null;
    let picture:string|undefined;
    if(photo){
      picture=await describeImage(photo.base64,said||"What's going on in this image?",AbortSignal.timeout(pictureTimeoutMs)).catch(err=>{
        console.error("Telegram image description failed:",(err as Error).message);return undefined;
      });
    }
    if(!said)said=photo?"What's going on in this image?":"Hey!";
    said=said.slice(0,700);
    store.checkExplicitRemember(speaker,said,{userId:m.discordUserId,dm:true});
    if(asksForVisual(said)&&sexualImageRequest(said))return {text:REFUSE_LINE};
    const thread=chatThreads.get(key)?.messages||[];
    const planned=photo?null:planner.answer(said,{userId:m.discordUserId,place:{kind:"telegram",chatId:m.chatId},now:new Date(),time:plainTime});
    const pass=photo?null:passOn(said,name,[...memberIds().values()],speaker);
    if(pass&&!planned)return {text:notFromHere([])};
    if(planned){
      chatThreads.set(key,{updated:Date.now(),telegram:true,messages:[...thread,{role:"user" as const,content:JSON.stringify({speaker,said})},{role:"assistant" as const,content:planned}].slice(-16)});
      return {text:planned};
    }
    const userTurn:Message={role:"user",content:JSON.stringify({speaker,said,...(picture?{picture_they_shared:picture}:{})})};
    const liveTurn:Message=photo&&!picture?{...userTurn,images:[photo.base64]}:userTurn;
    const imagine=parseImagineIntent(said,!!photo);
    if(imagine){
      const src=imagine.mode==="reimagine"?photo:null;
      const plan=await planVisualRequest(said,imagine.isMeme,undefined,conversationContext(thread,name));
      try{
        const png=await generateComfyImage({prompt:src?imagine.prompt:plan.scene,sourceImage:src?.buffer,memeTop:plan.memeTop,memeBottom:plan.memeBottom});
        chatThreads.set(key,{updated:Date.now(),telegram:true,messages:[...thread,userTurn,{role:"assistant" as const,content:`[sent a picture: ${plan.scene}]`}].slice(-16)});
        return {image:png};
      }catch(err){
        if(err instanceof ImageRefusedError)return {text:REFUSE_LINE};
        if(err instanceof ImageCooldownError)return {text:COOLDOWN_LINE};
        throw err;
      }
    }
    const serverInfo=await serverContextFor(said,m.discordUserId);
    const chat=thread.map(m=>m.content);
    const notes=serverInfo||asksAboutChat(said)?undefined:await notesFor(said,name,chat);
    const wikiFirst=maybeGameTip(said)&&realQuestion(said,name);
    const searchResults=!serverInfo&&notes===undefined&&!opinionOnNew(said,name)&&!asksHerTaste(said)&&!asksAboutChat(said)&&!wikiFirst&&needsWebSearch(said)?await webSearch(said):[];
    const learnStyle=store.styleEnabled;
    const examples=learnStyle?corpus.examplesFor(said):{section:"",lines:[] as string[]};
    const group=learnStyle?corpus.styleModel():undefined;
    const style=(group?(group.prompt()||store.stylePromptSection("text",false)):"")+store.emojiPromptHint();
    const turn:Turn={name,speaker,said,recent:recentOwn,older:olderOwn,opinions:persona.about(said),afterHers:thread.at(-1)?.role==="assistant",chat,notes};
    const sys=telegramSystem(turn,store.memoryPromptSection(name,{userId:m.discordUserId,speaker,dm:true,said,people:[speaker]})+await knownPeopleSection([m.discordUserId],m.discordUserId,false,said)+examples.section+formatSearchContext(searchResults)+serverInfo,style);
    // The first sentence of a longer answer, sent while she writes the rest.
    let started="", sending:Promise<void>|undefined;
    const early=(part:string)=>{
      const text=cleanChatReply(part);
      if(!m.say||!text||hasSlur(text)||recentOwn.includes(text))return false;
      started=text;sending=m.say(text);sending.catch(()=>{});
      return true;
    };
    // Runs her model once, looking something up first if she asks to.
    const ask=async(system:string,heat?:number)=>{
      let raw=await chatReply([{role:"system",content:system},...thread,liveTurn],AbortSignal.timeout(chatTimeoutMs),false,heat);
      const searchReq=raw.match(/^\s*\[\[\s*SEARCH\s*:\s*([^\]]+?)\s*\]\]\s*$/i);
      if(searchReq&&process.env.WEB_SEARCH!=="false"){
        raw=await chatReply([{role:"system",content:system+formatSearchContext(await webSearch(searchReq[1].trim()))+NO_MORE_SEARCH},...thread,liveTurn],AbortSignal.timeout(chatTimeoutMs),false,heat);
      }
      return cleanChatReply((extractEmbeddedImagine(raw)?.cleanReply??raw).replace(/\[\[\s*SEARCH\s*:[^\]]*\]\]/gi,"")).trim();
    };
    // An answer worked out first, like on Discord; her usual way when that comes to nothing.
    const worked=serverInfo||photo?"":cleanChatReply(await workedAnswer(turn,saidLines(thread,speaker),{results:searchResults,
      memory:store.memoryPromptSection(name,{userId:m.discordUserId,speaker,dm:true,said,people:[speaker]})},askOnce(AbortSignal.timeout(chatTimeoutMs)),q=>webSearch(q),early).catch(()=>"")).trim();
    await sending?.catch(()=>{started=""});
    let out=(worked&&!hasSlur(worked)?worked:"")||(await telegramAnswer(turn,sys,ask))||"lol";
    if(started&&!worked)out=started;
    if(hasSlur(out))out=insteadOfSlur();
    rememberOwn(out);
    chatThreads.set(key,{updated:Date.now(),telegram:true,messages:[...thread,userTurn,{role:"assistant" as const,content:out}].slice(-16)});
    saveLater(speaker,said,{userId:m.discordUserId,dm:true});
    // What's already there doesn't go out twice.
    if(!started)return {text:out};
    const rest=out.startsWith(started)?out.slice(started.length):out.includes("\n")?out.slice(out.indexOf("\n")):"";
    return {text:rest.trim()||undefined};
  });
  chatChain=inTurn(run);
  return run;
}
function startTelegram(){
  const token=process.env.TELEGRAM_BOT_TOKEN;
  if(!token||isTestRun)return;
  const bridge=telegram=new TelegramBridge(token,parseLinks(process.env.TELEGRAM_LINKS),telegramReply);
  void bridge.start().catch(err=>console.error("Telegram bridge stopped:",(err as Error).message));
}

/**
 * Reads each channel's whole history once for reactions (pictures and long posts included), so
 * Wrapped can count them. Slow and polite in the background; resumes after a restart.
 */
async function scanReactionHistory(guild:Guild){
  const me=guild.members.me||await guild.members.fetchMe().catch(()=>null);
  if(!me)return;
  const channels=[...guild.channels.cache.values()].filter(ch=>
    (ch.type===ChannelType.GuildText||ch.type===ChannelType.GuildAnnouncement)&&ch.permissionsFor(me)?.has(["ViewChannel","ReadMessageHistory"]));
  let total=0;
  for(const ch of channels){
    if(reactionLog.isScanned(ch.id)||!("messages" in ch))continue;
    total+=await scanChannelReactions(ch as unknown as Parameters<typeof scanChannelReactions>[0],reactionLog,{skip:id=>corpus.isOptedOut(id),pauseMs:250})
      .catch(err=>{console.warn(`Reaction scan of #${ch.name} stopped: ${(err as Error).message}`);return 0});
  }
  if(total)console.log(`Reaction scan: read ${total} messages; ${reactionLog.size} have reactions.`);
}

// ---- Old memories without an origin ----

/**
 * Facts saved before she tracked where she heard them count as private. If the same person said
 * something like it in the server around that time, it was never a secret. Runs once.
 */
async function placeOldFacts(guild:Guild){
  const old=store.factsWithoutOrigin();
  if(!old.length)return;
  const me=guild.members.me||await guild.members.fetchMe().catch(()=>null);
  if(!me)return;
  const channels=[...guild.channels.cache.values()].filter(ch=>ch.type===ChannelType.GuildText&&ch.permissionsFor(me)?.has(["ViewChannel","ReadMessageHistory"]));
  const keys=(t:string):string[]=>t.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)||[];
  let found=0;
  for(const f of old){
    let inServer=false;
    for(const ch of channels){
      if(!("messages" in ch)||inServer)continue;
      const around=String((BigInt(f.addedAt)-1420070400000n)<<22n); // a message id for that moment
      const near=await ch.messages.fetch({limit:40,around}).catch(()=>null);
      inServer=[...near?.values()||[]].some(m=>Math.abs(m.createdTimestamp-f.addedAt)<5*60_000&&!m.author.bot&&
        (m.member?.displayName||m.author.globalName||m.author.username)===f.speaker&&keys(m.content).some(w=>keys(f.text).includes(w)&&!f.speaker.toLowerCase().includes(w)));
      await delay(250);
    }
    store.setOrigin(f.id,inServer?"server":"dm");
    if(inServer)found++;
  }
  console.log(`Old memories: ${found} of ${old.length} were said in the server; the rest are now private to whoever told her.`);
}

// ---- Profiles ----

/** The notes block for these people (up to 6), and now and then something to ask the speaker about. */
async function knownPeopleSection(ids:string[],speakerId?:string,onlyCharacter=false,topic?:string):Promise<string>{
  const guild=client.guilds.cache.get(guildId!);
  if(!guild)return "";
  const unique=[...new Set(ids)].filter(id=>id!==client.user?.id&&profiles.get(id)).slice(0,6);
  if(!unique.length)return "";
  const names=await namesFor(guild,unique);
  const people=unique.map(id=>({name:names.get(id)||"someone",profile:profiles.get(id)!}));
  const speaker=speakerId?profiles.get(speakerId):undefined;
  const note=speaker&&!onlyCharacter?pickCallback(speaker,Date.now()):null;
  if(note&&speakerId)profiles.markAsked(speakerId,note.text);
  return profilesPromptSection(people,{onlyCharacter,topic,...(note&&speakerId?{callback:{name:names.get(speakerId)||"them",note}}:{})});
}
/**
 * Rebuilds the profiles of up to 2 people with enough new messages, from public channels only,
 * waiting its turn behind chat replies so nobody waits on it.
 */
async function refreshProfiles(guild:Guild){
  const botUser=client.user!.id;
  const msgs=corpus.allMessages().filter(e=>e.authorId!==botUser&&!profiles.isOptedOut(e.authorId)&&publicChannel(guild,e.channelId));
  const counts=new Map<string,{newMessages:number;total:number}>();
  for(const e of msgs){
    const c=counts.get(e.authorId)||{newMessages:0,total:0};
    c.total++;
    if(e.ts>(profiles.get(e.authorId)?.readUpTo||0))c.newMessages++;
    counts.set(e.authorId,c);
  }
  const due=dueForRefresh(counts,id=>profiles.get(id));
  if(!due.length)return;
  const names=await namesFor(guild,due);
  for(const id of due){
    if(!names.get(id))continue; // left the server
    const all=msgs.filter(e=>e.authorId===id), rest=msgs.filter(e=>e.authorId!==id);
    const current=profiles.get(id)?.notes||[];
    // In the background, behind anyone who's waiting for a reply.
    const ask=async(system:string,user:unknown):Promise<string|null>=>{
      const run=chatChain.then(()=>chatReply([{role:"system",content:system},{role:"user",content:JSON.stringify(user)}],AbortSignal.timeout(chatTimeoutMs),false,0.3,700));
      chatChain=inTurn(run);
      return run.catch(err=>{console.warn("Profile update failed:",(err as Error).message);return null});
    };
    const words=wordsTheyReturnTo(all,rest);
    const picked=words.length?await ask(TOPIC_PROMPT,words):"";
    if(picked===null)continue;
    const topics=parseTopics(picked,words), theirs=tellingMessages(all,topics);
    const answer=await ask(profileBuildPrompt(name),{name:names.get(id),current_notes:current.map(n=>({text:n.text,kind:n.kind})),topics,messages:theirs.map(e=>e.text)});
    if(answer===null)continue;
    const sayings=signatureSayings(all,rest).map(text=>({text:`says "${text}" a lot`,kind:"style"}));
    const backed=groundedNotes(parseProfileAnswer(answer),all,topics,Date.now(),names.get(id)||"");
    const notes=sanitizeNotes([...sayings,...backed],Date.now(),current);
    if(notes.length||!current.length)profiles.set(id,notes,all[all.length-1]?.ts||Date.now());
  }
}
function startProfileBuilder(guild:Guild){
  if(process.env.PROFILES==="false")return;
  const every=(Number(process.env.PROFILE_INTERVAL_MIN)||30)*60_000;
  const tick=()=>void refreshProfiles(guild).catch(err=>console.error("Profile refresh failed:",(err as Error).message));
  setInterval(tick,every);
  setTimeout(tick,5*60_000); // let startup scans settle first
}
async function profileCommand(i:ChatInputCommandInteraction){
  const action=i.options.getString("action",false)||"view";
  const say=(content:string)=>i.reply({content,flags:MessageFlags.Ephemeral});
  if(action==="optout"){profiles.optOut(i.user.id);return say("Done. I deleted my notes about you and won't keep new ones. `/profile action:Opt in` to undo.")}
  if(action==="optin"){profiles.optIn(i.user.id);return say("Got it, I'll get to know you again from what you say in the server.")}
  if(profiles.isOptedOut(i.user.id))return say("You opted out, so I don't keep notes about you. `/profile action:Opt in` to change that.");
  if(action==="clear"){profiles.clear(i.user.id);return say("Cleared. I'll start fresh from what you say from now on.")}
  if(action==="forget"){
    const n=i.options.getInteger("number",false);
    if(!n)return say("Pick which one, like `/profile action:Forget number:2` (numbers are in `/profile`).");
    const gone=profiles.forgetNote(i.user.id,n);
    return say(gone?`Forgot: ${gone}`:"There's no note with that number.");
  }
  const p=profiles.get(i.user.id);
  if(!p?.notes.length)return say("I don't have notes about you yet. I build them slowly from what you say in public channels (never DMs).");
  return say(["**What I've picked up about you**",...p.notes.map((n,k)=>`${k+1}. ${n.text}`),"",
    "From public channels only, never DMs. `/profile action:Forget number:N` deletes one, `Clear` deletes all, `Opt out` stops it."].join("\n"));
}

let extrasStarted=false;
function startExtras(guild:Guild){
  if(extrasStarted||isTestRun)return;
  extrasStarted=true;
  startWrappedSchedule(guild);
  startPlanner(guild);
  startProfileBuilder(guild);
  void placeOldFacts(guild).catch(err=>console.error("Sorting old memories failed:",(err as Error).message));
  void scanReactionHistory(guild);
  startButler(guild);
  startTelegram();
}

async function registerCommands(guild:import("discord.js").Guild){
  try{
    await guild.commands.set(commands.filter(x=>!bridge||!["mode","voice"].includes(x.name)).map(x=>x.toJSON()));
    console.log("Ready as "+guild.client.user.tag+"; commands registered in "+guild.name);
    void autoScanGuildStyle(guild);
    startExtras(guild);
  }catch(err){console.error("Command registration failed:",(err as Error).message)}
}
client.once(Events.ClientReady,c=>{
  // Her rules take about 10 seconds to read on a server without a graphics card: do it before anyone asks.
  if(!bridge&&!isTestRun)void primeHer().catch(()=>console.warn("Could not read her instructions ahead of time."));
  const guild=c.guilds.cache.get(guildId);
  if(guild) return void registerCommands(guild);
  console.log("Waiting for the bot to be added to the configured server. Use this Discord link:");
  console.log("https://discord.com/oauth2/authorize?client_id="+c.user.id+"&scope=bot%20applications.commands&permissions=3148800&guild_id="+guildId);
});
client.on(Events.GuildCreate,guild=>{
  if(client.isReady()&&guild.id===guildId) void registerCommands(guild);
});
for(const sig of ["SIGINT","SIGTERM"] as const)process.on(sig,()=>{current?.close();client.destroy();process.exit(0)});
try{
  await client.login(token);
}catch(err){
  const msg=((err as Error)?.message||"");
  if(messageContentEnabled&&/disallowed intents/i.test(msg)){
    console.warn("Message Content Intent isn't saved in Discord Developer Portal yet — starting without passive channel scan. Toggle Message Content Intent ON under Bot settings and restart.");
    client.destroy();
    client.options.intents=client.options.intents.remove(GatewayIntentBits.MessageContent);
    try{
      await client.login(token);
    }catch{
      console.error("Discord login failed. Check the bot token in .env and your connection.");
      client.destroy();
      process.exitCode=1;
    }
  }else{
    console.error("Discord login failed. Check the bot token in .env and your connection.");
    client.destroy();
    process.exitCode=1;
  }
}
